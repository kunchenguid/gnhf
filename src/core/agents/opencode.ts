import {
  execFileSync,
  spawn,
  type ChildProcessWithoutNullStreams,
} from "node:child_process";
import { createWriteStream, type WriteStream } from "node:fs";
import { createServer } from "node:net";
import {
  buildAgentOutputSchema,
  parseAgentOutput,
  type Agent,
  type AgentOutput,
  type AgentOutputSchema,
  type AgentResult,
  type AgentRunOptions,
  type TokenUsage,
} from "./types.js";
import { appendDebugLog, serializeError } from "../debug-log.js";
import { shutdownChildProcess } from "./managed-process.js";

interface OpenCodeMessagePart {
  type?: string;
  text?: string;
  metadata?: {
    openai?: {
      phase?: string;
    };
  };
}

interface OpenCodeTokens {
  input?: number;
  output?: number;
  cache?: {
    read?: number;
    write?: number;
  };
}

interface OpenCodeMessageResponse {
  info?: {
    id?: string;
    role?: string;
    structured?: AgentOutput;
    tokens?: OpenCodeTokens;
  };
  parts?: OpenCodeMessagePart[];
}

interface OpenCodeSessionResponse {
  id?: string;
  data?: {
    id?: string;
  };
}

interface OpenCodeStreamErrorInfo {
  type?: string;
  code?: string;
  message?: string;
}

type OpenCodeStreamErrorPayload = OpenCodeStreamErrorInfo | string;

interface OpenCodeStreamEvent {
  directory?: string;
  type?: string;
  error?: OpenCodeStreamErrorPayload;
  data?: {
    sessionID?: string;
    assistantMessageID?: string;
    ordinal?: number;
    delta?: string;
    text?: string;
    tokens?: OpenCodeTokens;
    error?: OpenCodeStreamErrorPayload;
  };
  payload?: {
    type?: string;
    error?: OpenCodeStreamErrorPayload;
    properties?: {
      sessionID?: string;
      field?: string;
      delta?: string;
      partID?: string;
      error?: OpenCodeStreamErrorPayload;
      part?: {
        id?: string;
        messageID?: string;
        type?: string;
        text?: string;
        tokens?: OpenCodeTokens;
        metadata?: {
          openai?: {
            phase?: string;
          };
        };
      };
      info?: {
        id?: string;
        role?: string;
        structured?: AgentOutput;
        tokens?: OpenCodeTokens;
      };
    };
  };
}

const RETRYABLE_PROVIDER_ERROR_CODES = new Set(["server_is_overloaded"]);
const RETRYABLE_PROVIDER_ERROR_TYPES = new Set([
  "service_unavailable_error",
  "overloaded_error",
]);

function normalizeStreamError(
  error: OpenCodeStreamErrorPayload | undefined,
): OpenCodeStreamErrorInfo | null {
  if (typeof error === "string") {
    const trimmed = error.trim();
    return trimmed.length > 0 ? { message: trimmed } : null;
  }
  if (error && typeof error === "object") {
    return error;
  }
  return null;
}

function extractStreamError(
  event: OpenCodeStreamEvent,
  sessionId: string,
): OpenCodeStreamErrorInfo | null {
  if (event.type === "error") {
    const topLevelError = normalizeStreamError(event.error);
    if (topLevelError) return topLevelError;
  }
  if (
    event.data?.sessionID === sessionId &&
    (event.type === "session.execution.failed" ||
      event.type === "session.error")
  ) {
    return (
      normalizeStreamError(event.data.error) ??
      normalizeStreamError(event.error) ?? { message: event.type }
    );
  }
  const payload = event.payload;
  if (!payload) return null;
  if (payload.type === "error" || payload.type === "session.error") {
    if (payload.properties?.sessionID !== sessionId) return null;
    return (
      normalizeStreamError(payload.error) ??
      normalizeStreamError(payload.properties?.error)
    );
  }
  return null;
}

function isRetryableProviderError(error: OpenCodeStreamErrorInfo): boolean {
  if (error.code && RETRYABLE_PROVIDER_ERROR_CODES.has(error.code)) return true;
  if (error.type && RETRYABLE_PROVIDER_ERROR_TYPES.has(error.type)) return true;
  return false;
}

function buildProviderErrorMessage(error: OpenCodeStreamErrorInfo): string {
  const detail = error.message ?? error.type ?? error.code ?? "unknown error";
  if (error.code === "server_is_overloaded") {
    return `OpenCode provider overloaded: ${detail}`;
  }
  if (isRetryableProviderError(error)) {
    return `OpenCode provider error: ${detail}`;
  }
  return `OpenCode provider error: ${detail}`;
}

interface OpenCodeDeps {
  bin?: string;
  extraArgs?: string[];
  fetch?: typeof fetch;
  getPort?: () => Promise<number>;
  killProcess?: typeof process.kill;
  model?: string;
  platform?: NodeJS.Platform;
  schema?: AgentOutputSchema;
  spawn?: typeof spawn;
}

interface OpenCodeServer {
  apiVersion: 1 | 2;
  baseUrl: string;
  child: ChildProcessWithoutNullStreams;
  closed: boolean;
  cwd: string;
  detached: boolean;
  password?: string;
  passwordWaitCompleted: boolean;
  port: number;
  readyPromise: Promise<void>;
  stderr: string;
  stdout: string;
}

interface RequestOptions {
  method: "DELETE" | "GET" | "POST";
  body?: unknown;
  headers?: HeadersInit;
  signal?: AbortSignal;
  timeoutMs?: number;
}

interface OpenCodeTextPartState {
  phase?: string;
  text: string;
}

interface StreamTelemetry {
  eventCounts: Record<string, number>;
  firstEventAtMs: number | null;
  lastEventAtMs: number | null;
  lastHeartbeatAtMs: number | null;
  msSinceLastEvent: number | null;
  phaseTransitions: Array<{ phase: string; atMs: number }>;
  currentPhase: string | null;
  sawSessionIdle: boolean;
}

type MessageRequestResult =
  | { ok: true; body: string }
  | { ok: false; error: unknown };

const BLANKET_PERMISSION_RULESET = [
  { permission: "*", pattern: "*", action: "allow" },
] as const;

const V2_BLANKET_PERMISSION_RULESET = [
  { action: "*", resource: "*", effect: "allow" },
] as const;

function extractServerPassword(stdout: string): string | undefined {
  // Wait for a newline-terminated line so split stdout chunks never capture
  // a truncated password prefix.
  const match = stdout.match(/server password[ \t]+(\S+)\r?\n/);
  return match?.[1];
}

function redactServerOutput(text: string, password?: string): string {
  let redacted = text.replace(/(server password[ \t]+)\S+/g, "$1<redacted>");
  if (password) {
    redacted = redacted.split(password).join("<redacted>");
  }
  return redacted;
}

function redactServerOutputTail(
  text: string,
  password?: string,
  maxLength = 2048,
): string {
  return redactServerOutput(text, password).slice(-maxLength);
}

function buildStructuredOutputFormat(schema: AgentOutputSchema) {
  return {
    type: "json_schema",
    schema,
    retryCount: 1,
  } as const;
}

function toOpenCodeModel(model: string): {
  providerID: string;
  modelID: string;
} {
  const slashIndex = model.indexOf("/");
  if (slashIndex <= 0 || slashIndex === model.length - 1) {
    throw new Error("OpenCode model must use provider/model.");
  }
  return {
    providerID: model.slice(0, slashIndex),
    modelID: model.slice(slashIndex + 1),
  };
}

function toOpenCodeV2Model(model: string): {
  providerID: string;
  id: string;
} {
  const { providerID, modelID } = toOpenCodeModel(model);
  return { providerID, id: modelID };
}

function buildOpencodeChildEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env.OPENCODE_SERVER_USERNAME;
  delete env.OPENCODE_SERVER_PASSWORD;
  return env;
}

function buildPrompt(prompt: string, schema: AgentOutputSchema): string {
  return [
    prompt,
    "",
    "When you finish, reply with only valid JSON.",
    "Do not wrap the JSON in markdown fences.",
    "Do not include any prose before or after the JSON.",
    `The JSON must match this schema exactly: ${JSON.stringify(schema)}`,
  ].join("\n");
}

/**
 * On Windows with `shell: true`, `child.pid` is the `cmd.exe` wrapper, not
 * the actual server process.  `taskkill /T` terminates the entire process
 * tree rooted at that PID so the real server doesn't survive shutdown.
 */
async function killWindowsProcessTree(pid: number): Promise<void> {
  try {
    execFileSync("taskkill", ["/T", "/F", "/PID", String(pid)], {
      stdio: "ignore",
    });
  } catch {
    // Best-effort: the process may have already exited.
  }
}

function createAbortError(): Error {
  return new Error("Agent was aborted");
}

function isAgentAbortError(error: unknown): boolean {
  return error instanceof Error && error.message === "Agent was aborted";
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function toNonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function getAvailablePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close();
        reject(new Error("Failed to allocate a port for opencode"));
        return;
      }

      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(address.port);
      });
    });
  });
}

async function delay(ms: number, signal?: AbortSignal): Promise<void> {
  if (!signal) {
    await new Promise((resolve) => setTimeout(resolve, ms));
    return;
  }

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);

    const onAbort = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      reject(createAbortError());
    };

    if (signal.aborted) {
      onAbort();
      return;
    }

    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function toUsage(tokens?: OpenCodeTokens): TokenUsage {
  return {
    inputTokens: tokens?.input ?? 0,
    outputTokens: tokens?.output ?? 0,
    cacheReadTokens: tokens?.cache?.read ?? 0,
    cacheCreationTokens: tokens?.cache?.write ?? 0,
  };
}

class EmptyAgentResponseError extends Error {
  usage: TokenUsage;

  constructor(usage: TokenUsage) {
    super("OpenCode produced no final answer");
    this.name = "EmptyAgentResponseError";
    this.usage = usage;
  }
}

function addUsage(a: TokenUsage, b: TokenUsage): TokenUsage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens,
    cacheCreationTokens: a.cacheCreationTokens + b.cacheCreationTokens,
  };
}

function subtractUsage(total: TokenUsage, prior?: TokenUsage): TokenUsage {
  if (!prior) return total;
  return {
    inputTokens: Math.max(0, total.inputTokens - prior.inputTokens),
    outputTokens: Math.max(0, total.outputTokens - prior.outputTokens),
    cacheReadTokens: Math.max(0, total.cacheReadTokens - prior.cacheReadTokens),
    cacheCreationTokens: Math.max(
      0,
      total.cacheCreationTokens - prior.cacheCreationTokens,
    ),
  };
}

const EMPTY_RESPONSE_CONTINUATION_PROMPT =
  "You did not produce a final answer. Continue and provide your final summary now.";

function withTimeoutSignal(
  signal: AbortSignal | undefined,
  timeoutMs: number | undefined,
): AbortSignal | undefined {
  if (timeoutMs === undefined) return signal;

  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
}

export class OpenCodeAgent implements Agent {
  name = "opencode";

  private bin: string;
  private extraArgs?: string[];
  private fetchFn: typeof fetch;
  private getPortFn: () => Promise<number>;
  private killProcessFn: typeof process.kill;
  private model?: string;
  private platform: NodeJS.Platform;
  private schema: AgentOutputSchema;
  private spawnFn: typeof spawn;
  private server: OpenCodeServer | null = null;
  private closingPromise: Promise<void> | null = null;

  constructor(deps: OpenCodeDeps = {}) {
    this.bin = deps.bin ?? "opencode";
    this.extraArgs = deps.extraArgs;
    this.fetchFn = deps.fetch ?? fetch;
    this.getPortFn = deps.getPort ?? getAvailablePort;
    this.killProcessFn = deps.killProcess ?? process.kill.bind(process);
    this.model = deps.model;
    this.platform = deps.platform ?? process.platform;
    this.schema =
      deps.schema ?? buildAgentOutputSchema({ includeStopField: false });
    this.spawnFn = deps.spawn ?? spawn;
  }

  async run(
    prompt: string,
    cwd: string,
    options?: AgentRunOptions,
  ): Promise<AgentResult> {
    const { onUsage, onMessage, signal, logPath } = options ?? {};
    const logStream = logPath ? createWriteStream(logPath) : null;
    const runController = new AbortController();
    let sessionId: string | null = null;
    const runStartedAt = Date.now();

    appendDebugLog("opencode:run:start", {
      cwd,
      promptLength: prompt.length,
      hasLogPath: logPath !== undefined,
    });

    const onAbort = () => {
      runController.abort();
    };

    if (signal?.aborted) {
      logStream?.end();
      appendDebugLog("opencode:run:aborted-early", {});
      throw createAbortError();
    }

    signal?.addEventListener("abort", onAbort, { once: true });

    try {
      const server = await this.ensureServer(cwd, runController.signal);
      sessionId = await this.createSession(server, cwd, runController.signal);
      let result: AgentResult;
      try {
        result = await this.streamMessage(
          server,
          sessionId,
          buildPrompt(prompt, this.schema),
          runController.signal,
          logStream,
          onUsage,
          onMessage,
        );
      } catch (error) {
        if (!(error instanceof EmptyAgentResponseError)) {
          throw error;
        }

        appendDebugLog("opencode:output:continuation", {
          sessionId,
          attempt: 1,
          prompt: EMPTY_RESPONSE_CONTINUATION_PROMPT,
        });
        const continuation = await this.streamMessage(
          server,
          sessionId,
          EMPTY_RESPONSE_CONTINUATION_PROMPT,
          runController.signal,
          logStream,
          (usage) => onUsage?.(addUsage(error.usage, usage)),
          onMessage,
          error.usage,
        );
        result = {
          output: continuation.output,
          usage: addUsage(error.usage, continuation.usage),
        };
      }
      appendDebugLog("opencode:run:end", {
        sessionId,
        elapsedMs: Date.now() - runStartedAt,
        inputTokens: result.usage.inputTokens,
        outputTokens: result.usage.outputTokens,
      });
      return result;
    } catch (error) {
      if (runController.signal.aborted || isAbortError(error)) {
        appendDebugLog("opencode:run:aborted", {
          sessionId,
          elapsedMs: Date.now() - runStartedAt,
        });
        throw createAbortError();
      }
      appendDebugLog("opencode:run:error", {
        sessionId,
        elapsedMs: Date.now() - runStartedAt,
        error: serializeError(error),
        serverStderr: this.server
          ? redactServerOutputTail(this.server.stderr, this.server.password)
          : undefined,
        serverStdout: this.server
          ? redactServerOutputTail(this.server.stdout, this.server.password)
          : undefined,
        serverClosed: this.server?.closed ?? true,
      });
      throw error;
    } finally {
      signal?.removeEventListener("abort", onAbort);
      logStream?.end();
      if (this.server && sessionId) {
        if (runController.signal.aborted) {
          await this.abortSession(this.server, sessionId);
        }
        await this.deleteSession(this.server, sessionId);
      }
    }
  }

  async close(): Promise<void> {
    await this.shutdownServer();
  }

  private async ensureServer(
    cwd: string,
    signal?: AbortSignal,
  ): Promise<OpenCodeServer> {
    if (this.server && !this.server.closed) {
      if (this.server.cwd !== cwd) {
        await this.shutdownServer();
      } else {
        await this.server.readyPromise;
        return this.server;
      }
    }

    if (this.server && !this.server.closed) {
      await this.server.readyPromise;
      return this.server;
    }

    const port = await this.getPortFn();
    const isWindows = this.platform === "win32";
    const detached = !isWindows;
    const child = this.spawnFn(
      this.bin,
      [
        "serve",
        ...(this.extraArgs ?? []),
        "--hostname",
        "127.0.0.1",
        "--port",
        String(port),
        "--print-logs",
      ],
      {
        cwd,
        detached,
        shell: isWindows,
        stdio: ["ignore", "pipe", "pipe"],
        env: buildOpencodeChildEnv(),
      },
    ) as unknown as ChildProcessWithoutNullStreams;

    const server: OpenCodeServer = {
      apiVersion: 1,
      baseUrl: `http://127.0.0.1:${port}`,
      child,
      closed: false,
      cwd,
      detached,
      passwordWaitCompleted: false,
      port,
      readyPromise: Promise.resolve(),
      stderr: "",
      stdout: "",
    };

    const maxOutput = 64 * 1024;
    const maxMirroredLineLength = 2048;
    const maxMirroredLinesPerRun = 500;
    let mirroredLineCount = 0;
    let mirroredSuppressionLogged = false;
    const stderrLineBuffer = { tail: "" };

    const mirrorStderrChunk = (chunk: string) => {
      stderrLineBuffer.tail += chunk;
      let newlineIndex = stderrLineBuffer.tail.indexOf("\n");
      while (newlineIndex !== -1) {
        const rawLine = stderrLineBuffer.tail.slice(0, newlineIndex);
        stderrLineBuffer.tail = stderrLineBuffer.tail.slice(newlineIndex + 1);
        const line = rawLine.replace(/\r$/, "");
        if (line.length > 0) {
          if (mirroredLineCount >= maxMirroredLinesPerRun) {
            if (!mirroredSuppressionLogged) {
              appendDebugLog("opencode:server:stderr:suppressed", {
                port: server.port,
                cap: maxMirroredLinesPerRun,
              });
              mirroredSuppressionLogged = true;
            }
          } else {
            mirroredLineCount += 1;
            const redactedLine = redactServerOutput(line, server.password);
            appendDebugLog("opencode:server:stderr", {
              port: server.port,
              line:
                redactedLine.length > maxMirroredLineLength
                  ? `${redactedLine.slice(0, maxMirroredLineLength)}…`
                  : redactedLine,
              truncated: redactedLine.length > maxMirroredLineLength,
            });
          }
        }
        newlineIndex = stderrLineBuffer.tail.indexOf("\n");
      }
    };

    child.stdout.on("data", (data: Buffer) => {
      server.stdout += data.toString();
      if (!server.password) {
        const pw = extractServerPassword(server.stdout);
        if (pw) {
          server.password = pw;
        }
      }
      if (server.stdout.length > maxOutput) {
        server.stdout = (
          server.password
            ? redactServerOutput(server.stdout, server.password)
            : server.stdout
        ).slice(-maxOutput);
      }
    });

    child.stderr.on("data", (data: Buffer) => {
      const text = data.toString();
      server.stderr += text;
      if (server.stderr.length > maxOutput) {
        server.stderr = redactServerOutput(
          server.stderr,
          server.password,
        ).slice(-maxOutput);
      }
      mirrorStderrChunk(text);
    });

    child.on("close", (code, closeSignal) => {
      server.closed = true;
      if (stderrLineBuffer.tail.length > 0) {
        mirrorStderrChunk("\n");
      }
      appendDebugLog("opencode:server:close", {
        cwd: server.cwd,
        port: server.port,
        code,
        signal: closeSignal,
        stderr: redactServerOutputTail(server.stderr, server.password),
        stdout: redactServerOutputTail(server.stdout, server.password),
      });
      if (this.server === server) {
        this.server = null;
      }
    });

    this.server = server;
    const spawnedAt = Date.now();
    appendDebugLog("opencode:spawn", {
      cwd,
      port,
      detached,
      pid: child.pid,
      bin: this.bin,
    });
    server.readyPromise = this.waitForHealthy(server, signal)
      .then(() => {
        appendDebugLog("opencode:server:ready", {
          port,
          elapsedMs: Date.now() - spawnedAt,
        });
      })
      .catch(async (error) => {
        appendDebugLog("opencode:server:ready-failed", {
          port,
          elapsedMs: Date.now() - spawnedAt,
          error: serializeError(error),
          stderr: redactServerOutputTail(server.stderr, server.password),
          stdout: redactServerOutputTail(server.stdout, server.password),
        });
        await this.shutdownServer();
        throw error;
      });

    await server.readyPromise;
    return server;
  }

  private async waitForHealthy(
    server: OpenCodeServer,
    signal?: AbortSignal,
  ): Promise<void> {
    const deadline = Date.now() + 30_000;
    let spawnErrorMessage: string | null = null;

    server.child.once("error", (error) => {
      spawnErrorMessage = error.message;
    });

    while (Date.now() < deadline) {
      if (signal?.aborted) {
        throw createAbortError();
      }

      if (spawnErrorMessage) {
        throw new Error(`Failed to spawn opencode: ${spawnErrorMessage}`);
      }

      if (server.closed) {
        const output = redactServerOutput(
          server.stderr.trim() || server.stdout.trim(),
          server.password,
        );
        throw new Error(
          output
            ? `opencode exited before becoming ready: ${output}`
            : "opencode exited before becoming ready",
        );
      }

      try {
        const perRequestSignal = withTimeoutSignal(signal, 5_000);
        const response = await this.fetchFn(`${server.baseUrl}/global/health`, {
          method: "GET",
          signal: perRequestSignal,
        });
        if (response.ok) return;
      } catch (error) {
        if (isAbortError(error)) {
          throw createAbortError();
        }
      }

      await delay(250, signal);
    }

    throw new Error(
      `Timed out waiting for opencode serve to become ready on port ${server.port}`,
    );
  }

  private async createSession(
    server: OpenCodeServer,
    cwd: string,
    signal?: AbortSignal,
  ): Promise<string> {
    const buildV2SessionBody = () => ({
      location: { directory: cwd },
      permissions: V2_BLANKET_PERMISSION_RULESET,
      ...(this.model ? { model: toOpenCodeV2Model(this.model) } : {}),
    });

    let response: OpenCodeSessionResponse;
    if (server.apiVersion === 2) {
      response = await this.requestJSON<OpenCodeSessionResponse>(
        server,
        "/api/session",
        {
          method: "POST",
          body: buildV2SessionBody(),
          signal,
        },
      );
    } else {
      try {
        response = await this.requestJSON<OpenCodeSessionResponse>(
          server,
          "/session",
          {
            method: "POST",
            body: {
              directory: cwd,
              permission: BLANKET_PERMISSION_RULESET,
            },
            signal,
          },
        );
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        if (!/failed with (404|405):/.test(msg)) {
          throw error;
        }
        server.apiVersion = 2;
        response = await this.requestJSON<OpenCodeSessionResponse>(
          server,
          "/api/session",
          {
            method: "POST",
            body: buildV2SessionBody(),
            signal,
          },
        );
      }
    }

    const sessionId = response.id ?? response.data?.id;
    if (!sessionId) {
      throw new Error("opencode createSession returned no session id");
    }
    appendDebugLog("opencode:session:create", {
      sessionId,
      apiVersion: server.apiVersion,
    });
    return sessionId;
  }

  private async streamMessage(
    server: OpenCodeServer,
    sessionId: string,
    prompt: string,
    signal: AbortSignal,
    logStream: WriteStream | null,
    onUsage?: (usage: TokenUsage) => void,
    onMessage?: (text: string) => void,
    priorSessionUsage?: TokenUsage,
  ): Promise<AgentResult> {
    const streamAbortController = new AbortController();
    const streamSignal = AbortSignal.any([
      signal,
      streamAbortController.signal,
    ]);
    const streamStartedAt = Date.now();
    appendDebugLog("opencode:stream:start", { sessionId });
    const eventPath = server.apiVersion === 2 ? "/api/event" : "/global/event";
    const eventResponse = await this.request(server, eventPath, {
      method: "GET",
      headers: { accept: "text/event-stream" },
      signal: streamSignal,
    });

    if (!eventResponse.body) {
      appendDebugLog("opencode:stream:no-body", { sessionId });
      throw new Error("opencode returned no event stream body");
    }

    const usage: TokenUsage = {
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheCreationTokens: 0,
    };
    const usageByMessageId = new Map<string, TokenUsage>();
    const textParts = new Map<string, OpenCodeTextPartState>();
    let lastFinalAnswerText: string | null = null;
    let lastUsageSignature = "0:0:0:0";
    let structuredOutputFromSSE: AgentOutput | null = null;
    let streamErrorInfo: OpenCodeStreamErrorInfo | null = null;

    // Telemetry: capture "what was happening on the stream right up until
    // the failure" so the debug log can answer questions like "did the
    // model fall silent 4 minutes before the timeout fired?" or "were we
    // stuck in the final_answer phase?"
    const eventCounts: Record<string, number> = {};
    let firstEventAtMs: number | null = null;
    let lastEventAtMs: number | null = null;
    let lastHeartbeatAtMs: number | null = null;
    const phaseTransitions: Array<{ phase: string; atMs: number }> = [];
    let currentPhase: string | null = null;

    const noteEvent = (type: string | undefined) => {
      const key = type ?? "unknown";
      eventCounts[key] = (eventCounts[key] ?? 0) + 1;
      const nowMs = Date.now() - streamStartedAt;
      if (type === "server.heartbeat") {
        lastHeartbeatAtMs = nowMs;
        return;
      }
      if (firstEventAtMs === null) {
        firstEventAtMs = nowMs;
      }
      lastEventAtMs = nowMs;
    };

    const notePhase = (phase: string | undefined) => {
      if (!phase || phase === currentPhase) return;
      currentPhase = phase;
      phaseTransitions.push({ phase, atMs: Date.now() - streamStartedAt });
    };

    const buildTelemetry = (): StreamTelemetry => ({
      eventCounts: { ...eventCounts },
      firstEventAtMs,
      lastEventAtMs,
      lastHeartbeatAtMs,
      msSinceLastEvent:
        lastEventAtMs === null
          ? null
          : Date.now() - streamStartedAt - lastEventAtMs,
      phaseTransitions: [...phaseTransitions],
      currentPhase,
      sawSessionIdle:
        (eventCounts["session.idle"] ?? 0) > 0 ||
        (eventCounts["session.execution.succeeded"] ?? 0) > 0,
    });

    const messagePostStartedAt = Date.now();
    appendDebugLog("opencode:message-post:start", {
      sessionId,
      promptLength: prompt.length,
    });
    let messageRequestError: unknown = null;
    const messageRequest = (async (): Promise<MessageRequestResult> => {
      try {
        const promptPath =
          server.apiVersion === 2
            ? `/api/session/${sessionId}/prompt`
            : `/session/${sessionId}/prompt_async`;
        const promptBody =
          server.apiVersion === 2
            ? {
                text: prompt,
              }
            : {
                role: "user",
                parts: [{ type: "text", text: prompt }],
                format: buildStructuredOutputFormat(this.schema),
                ...(this.model ? { model: toOpenCodeModel(this.model) } : {}),
              };
        await this.request(server, promptPath, {
          method: "POST",
          body: promptBody,
          signal,
        });
        appendDebugLog("opencode:message-post:end", {
          sessionId,
          elapsedMs: Date.now() - messagePostStartedAt,
        });
        return { ok: true, body: "" };
      } catch (error) {
        messageRequestError = error;
        appendDebugLog("opencode:message-post:error", {
          sessionId,
          elapsedMs: Date.now() - messagePostStartedAt,
          error: serializeError(error),
          serverClosed: server.closed,
          serverStderr: redactServerOutputTail(server.stderr, server.password),
          streamTelemetry: buildTelemetry(),
        });
        streamAbortController.abort();
        return { ok: false, error };
      }
    })();

    // Stall watchdog: if the SSE stream goes silent (no non-heartbeat
    // events) for longer than a threshold, emit a single warning per
    // threshold crossing. This lets the log show silence accumulating in
    // real time rather than only noticing when the final fetch timeout
    // fires.
    const STALL_THRESHOLDS_MS = [60_000, 120_000, 240_000, 480_000];
    let nextStallThresholdIndex = 0;
    const stallTimer = setInterval(() => {
      if (nextStallThresholdIndex >= STALL_THRESHOLDS_MS.length) return;
      const threshold = STALL_THRESHOLDS_MS[nextStallThresholdIndex]!;
      const referencePointMs = lastEventAtMs ?? firstEventAtMs ?? 0;
      const silenceMs = Date.now() - streamStartedAt - referencePointMs;
      if (silenceMs < threshold) return;
      nextStallThresholdIndex += 1;
      appendDebugLog("opencode:stream:stall", {
        sessionId,
        thresholdMs: threshold,
        silenceMs,
        currentPhase,
        lastEventAtMs,
        lastHeartbeatAtMs,
        eventCounts: { ...eventCounts },
      });
    }, 15_000);
    stallTimer.unref?.();

    let hasCumulativeSessionUsage = false;

    const applyUsage = (
      messageId: string | undefined,
      nextUsage: TokenUsage,
    ) => {
      if (!messageId) return;
      usageByMessageId.set(messageId, nextUsage);

      let nextInputTokens = 0;
      let nextOutputTokens = 0;
      let nextCacheReadTokens = 0;
      let nextCacheCreationTokens = 0;
      for (const messageUsage of usageByMessageId.values()) {
        nextInputTokens += messageUsage.inputTokens;
        nextOutputTokens += messageUsage.outputTokens;
        nextCacheReadTokens += messageUsage.cacheReadTokens;
        nextCacheCreationTokens += messageUsage.cacheCreationTokens;
      }

      const signature = [
        nextInputTokens,
        nextOutputTokens,
        nextCacheReadTokens,
        nextCacheCreationTokens,
      ].join(":");
      usage.inputTokens = nextInputTokens;
      usage.outputTokens = nextOutputTokens;
      usage.cacheReadTokens = nextCacheReadTokens;
      usage.cacheCreationTokens = nextCacheCreationTokens;
      if (signature !== lastUsageSignature) {
        lastUsageSignature = signature;
        onUsage?.({ ...usage });
      }
    };

    const updateUsage = (
      messageId: string | undefined,
      tokens?: OpenCodeTokens,
    ) => {
      if (!messageId || !tokens) return;
      applyUsage(messageId, toUsage(tokens));
    };

    const emitText = (partId: string, nextText: string, phase?: string) => {
      const trimmed = nextText.trim();
      textParts.set(partId, { text: nextText, phase });
      notePhase(phase);
      if (!trimmed) return;
      // Reasoning-phase text and echoed user-prompt text used to leak into
      // the fallback parse path and got reported as JSON parse failures
      // (issue #141). Only assistant final_answer text is a candidate for
      // structured output - everything else is just transcript noise.
      if (phase === "final_answer") {
        lastFinalAnswerText = nextText;
      }
      onMessage?.(trimmed);
    };

    const handleEvent = (event: OpenCodeStreamEvent) => {
      const errorInfo = extractStreamError(event, sessionId);
      if (errorInfo) {
        streamErrorInfo = errorInfo;
        appendDebugLog("opencode:stream:provider-error", {
          sessionId,
          type: errorInfo.type ?? null,
          code: errorInfo.code ?? null,
          message: errorInfo.message ?? null,
          retryable: isRetryableProviderError(errorInfo),
        });
        return false;
      }

      const v2Data = event.data;
      if (
        v2Data &&
        v2Data.sessionID === sessionId &&
        typeof event.type === "string"
      ) {
        const partKey = `${v2Data.assistantMessageID ?? "v2"}:${v2Data.ordinal ?? 0}`;
        if (
          event.type === "session.text.delta" &&
          typeof v2Data.delta === "string"
        ) {
          const current = textParts.get(partKey);
          emitText(
            partKey,
            `${current?.text ?? ""}${v2Data.delta}`,
            "final_answer",
          );
          return false;
        }
        if (
          event.type === "session.text.ended" &&
          typeof v2Data.text === "string"
        ) {
          emitText(partKey, v2Data.text, "final_answer");
          return false;
        }
        if (event.type === "session.usage.updated" && v2Data.tokens) {
          hasCumulativeSessionUsage = true;
          usageByMessageId.clear();
          applyUsage(
            sessionId,
            subtractUsage(toUsage(v2Data.tokens), priorSessionUsage),
          );
          return false;
        }
        if (
          event.type === "session.step.ended" &&
          v2Data.tokens &&
          !hasCumulativeSessionUsage
        ) {
          updateUsage(v2Data.assistantMessageID ?? sessionId, v2Data.tokens);
          return false;
        }
        return event.type === "session.execution.succeeded";
      }

      const payload = event.payload;
      const properties = payload?.properties;
      if (!properties || properties.sessionID !== sessionId) return false;

      if (
        payload?.type === "message.part.delta" &&
        properties.field === "text" &&
        typeof properties.partID === "string" &&
        typeof properties.delta === "string"
      ) {
        const current = textParts.get(properties.partID);
        emitText(
          properties.partID,
          `${current?.text ?? ""}${properties.delta}`,
          current?.phase,
        );
        return false;
      }

      if (payload?.type === "message.part.updated") {
        const part = properties.part;
        if (!part) return false;

        if (part.type === "text" && typeof part.id === "string") {
          emitText(part.id, part.text ?? "", part.metadata?.openai?.phase);
          return false;
        }

        if (part.type === "step-finish") {
          updateUsage(part.messageID, part.tokens);
          return false;
        }

        return false;
      }

      if (payload?.type === "message.updated") {
        if (properties.info?.role === "assistant") {
          updateUsage(properties.info.id, properties.info.tokens);
        }
        if (properties.info?.structured) {
          structuredOutputFromSSE = properties.info.structured;
        }
        return false;
      }

      return payload?.type === "session.idle";
    };

    const decoder = new TextDecoder();
    const reader = eventResponse.body.getReader();
    let buffer = "";
    let sawSessionIdle = false;

    const processRawEvent = (rawEvent: string) => {
      if (!rawEvent.trim()) return;

      const dataLines = rawEvent
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice("data:".length).trimStart());
      if (dataLines.length === 0) return;

      try {
        const event = JSON.parse(dataLines.join("\n")) as OpenCodeStreamEvent;
        noteEvent(event.payload?.type ?? event.type);
        if (handleEvent(event)) {
          sawSessionIdle = true;
        }
      } catch {
        // Ignore malformed SSE events.
      }
    };

    const processBufferedEvents = (flushRemainder = false) => {
      while (true) {
        const lfBoundary = buffer.indexOf("\n\n");
        const crlfBoundary = buffer.indexOf("\r\n\r\n");
        let boundary: number;
        let separatorLen: number;

        if (lfBoundary === -1 && crlfBoundary === -1) break;
        if (
          crlfBoundary !== -1 &&
          (lfBoundary === -1 || crlfBoundary < lfBoundary)
        ) {
          boundary = crlfBoundary;
          separatorLen = 4;
        } else {
          boundary = lfBoundary;
          separatorLen = 2;
        }

        processRawEvent(buffer.slice(0, boundary));
        buffer = buffer.slice(boundary + separatorLen);
        if (sawSessionIdle || streamErrorInfo) return;
      }

      if (flushRemainder && buffer.trim()) {
        processRawEvent(buffer);
        buffer = "";
      }
    };

    let bytesRead = 0;
    try {
      while (!sawSessionIdle && !streamErrorInfo) {
        let readResult: ReadableStreamReadResult<Uint8Array>;
        try {
          readResult = await reader.read();
        } catch (error) {
          if (messageRequestError) {
            appendDebugLog("opencode:stream:error", {
              sessionId,
              elapsedMs: Date.now() - streamStartedAt,
              bytesRead,
              reason: "message-post-failed",
              error: serializeError(messageRequestError),
              telemetry: buildTelemetry(),
            });
            if (
              isAbortError(messageRequestError) ||
              isAgentAbortError(messageRequestError)
            ) {
              throw createAbortError();
            }
            throw messageRequestError;
          }
          appendDebugLog("opencode:stream:error", {
            sessionId,
            elapsedMs: Date.now() - streamStartedAt,
            bytesRead,
            reason: "reader-read-failed",
            error: serializeError(error),
            serverClosed: server.closed,
            serverStderr: redactServerOutputTail(
              server.stderr,
              server.password,
            ),
            telemetry: buildTelemetry(),
          });
          if (isAbortError(error)) {
            throw createAbortError();
          }
          throw error;
        }

        if (readResult.done) {
          const tail = decoder.decode();
          if (tail) {
            logStream?.write(tail);
            buffer += tail;
            bytesRead += tail.length;
          }
          processBufferedEvents(true);
          break;
        }

        const chunk = decoder.decode(readResult.value, { stream: true });
        logStream?.write(chunk);
        buffer += chunk;
        bytesRead += chunk.length;
        processBufferedEvents();
      }
    } finally {
      clearInterval(stallTimer);
      streamAbortController.abort();
      await reader.cancel().catch(() => undefined);
    }

    appendDebugLog("opencode:stream:end", {
      sessionId,
      elapsedMs: Date.now() - streamStartedAt,
      bytesRead,
      sawSessionIdle,
      telemetry: buildTelemetry(),
    });

    const messageResult = await messageRequest;
    if (!messageResult.ok) {
      if (
        isAbortError(messageResult.error) ||
        isAgentAbortError(messageResult.error)
      ) {
        throw createAbortError();
      }
      throw messageResult.error;
    }

    const body = messageResult.body;
    if (body) {
      try {
        JSON.parse(body) as OpenCodeMessageResponse;
      } catch (error) {
        appendDebugLog("opencode:response:parse-error", {
          sessionId,
          bodyLength: body.length,
          bodySample: body.slice(0, 512),
          error: serializeError(error),
        });
      }
    }

    if (streamErrorInfo) {
      throw new Error(buildProviderErrorMessage(streamErrorInfo));
    }

    // A stream that closes before turn completion (`session.idle` in v1 or
    // `session.execution.succeeded` in v2) is not a finished turn, so
    // both success returns below stay gated on it even when answer text or
    // structured output already arrived. This must also stay a plain Error:
    // only the completed-but-empty case further down raises
    // EmptyAgentResponseError, which is what earns the one recovery attempt.
    if (!sawSessionIdle) {
      throw new Error("OpenCode produced no final answer");
    }

    if (structuredOutputFromSSE) {
      appendDebugLog("opencode:output:structured", {
        sessionId,
        source: "sse",
      });
      return {
        output: structuredOutputFromSSE,
        usage,
      };
    }

    const finalOutputText = toNonEmptyString(lastFinalAnswerText);

    if (finalOutputText === null) {
      appendDebugLog("opencode:output:missing", {
        sessionId,
        hasStructuredOutput: structuredOutputFromSSE !== null,
      });
      throw new EmptyAgentResponseError(usage);
    }

    try {
      const output = parseAgentOutput(finalOutputText, this.schema, "opencode");
      appendDebugLog("opencode:output:structured", {
        sessionId,
        source: "final_answer",
        outputTextLength: finalOutputText.length,
      });
      return {
        output,
        usage,
      };
    } catch (error) {
      appendDebugLog("opencode:output:parse-error", {
        sessionId,
        outputTextLength: finalOutputText.length,
        outputTextSample: finalOutputText.slice(0, 512),
        error: serializeError(error),
      });
      throw new Error(
        `Failed to parse opencode output: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async deleteSession(
    server: OpenCodeServer,
    sessionId: string,
  ): Promise<void> {
    try {
      const path =
        server.apiVersion === 2
          ? `/api/session/${sessionId}`
          : `/session/${sessionId}`;
      await this.request(server, path, {
        method: "DELETE",
        timeoutMs: 1_000,
      });
      appendDebugLog("opencode:session:delete", { sessionId });
    } catch (error) {
      appendDebugLog("opencode:session:delete-failed", {
        sessionId,
        error: serializeError(error),
      });
      // Best effort only.
    }
  }

  private async abortSession(
    server: OpenCodeServer,
    sessionId: string,
  ): Promise<void> {
    try {
      const path =
        server.apiVersion === 2
          ? `/api/session/${sessionId}/interrupt`
          : `/session/${sessionId}/abort`;
      await this.request(server, path, {
        method: "POST",
        timeoutMs: 1_000,
      });
      appendDebugLog("opencode:session:abort", { sessionId });
    } catch (error) {
      appendDebugLog("opencode:session:abort-failed", {
        sessionId,
        error: serializeError(error),
      });
      // Best effort only.
    }
  }

  private async shutdownServer(): Promise<void> {
    if (!this.server || this.server.closed) {
      this.server = null;
      return;
    }

    if (this.closingPromise) {
      await this.closingPromise;
      return;
    }

    const server = this.server;
    const shutdownStartedAt = Date.now();
    appendDebugLog("opencode:shutdown", {
      cwd: server.cwd,
      port: server.port,
      pid: server.child.pid,
    });

    this.closingPromise = (
      this.platform === "win32" && server.child.pid
        ? killWindowsProcessTree(server.child.pid)
        : shutdownChildProcess(server.child, {
            detached: server.detached,
            killProcess: this.killProcessFn,
            timeoutMs: 3_000,
          })
    ).finally(() => {
      if (this.server === server) {
        this.server = null;
      }
      this.closingPromise = null;
      appendDebugLog("opencode:shutdown:done", {
        port: server.port,
        elapsedMs: Date.now() - shutdownStartedAt,
      });
    });

    await this.closingPromise;
  }

  private async requestJSON<T>(
    server: OpenCodeServer,
    path: string,
    options: RequestOptions,
  ): Promise<T> {
    const body = await this.requestText(server, path, options);
    return JSON.parse(body) as T;
  }

  private async requestText(
    server: OpenCodeServer,
    path: string,
    options: RequestOptions,
  ): Promise<string> {
    const response = await this.request(server, path, options);
    return await response.text();
  }

  private async waitForServerPassword(
    server: OpenCodeServer,
    signal?: AbortSignal,
  ): Promise<void> {
    if (
      server.password ||
      server.closed ||
      server.passwordWaitCompleted ||
      signal?.aborted
    ) {
      return;
    }
    const existing = extractServerPassword(server.stdout);
    if (existing) {
      server.password = existing;
      server.passwordWaitCompleted = true;
      return;
    }
    await new Promise<void>((resolve) => {
      let settled = false;
      const cleanup = () => {
        clearTimeout(timer);
        server.child.stdout.off("data", onData);
        server.child.off("close", onComplete);
        signal?.removeEventListener("abort", onAbort);
      };
      const onComplete = () => {
        if (settled) return;
        settled = true;
        server.passwordWaitCompleted = true;
        cleanup();
        resolve();
      };
      const onAbort = () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve();
      };
      const onData = () => {
        if (!server.password) {
          const pw = extractServerPassword(server.stdout);
          if (pw) {
            server.password = pw;
          }
        }
        if (server.password) {
          onComplete();
        }
      };
      const timer = setTimeout(onComplete, 2_000);
      server.child.stdout.on("data", onData);
      server.child.on("close", onComplete);
      signal?.addEventListener("abort", onAbort, { once: true });
    });
  }

  private async request(
    server: OpenCodeServer,
    path: string,
    options: RequestOptions,
  ): Promise<Response> {
    const signal = withTimeoutSignal(options.signal, options.timeoutMs);
    if (server.apiVersion === 2) {
      await this.waitForServerPassword(server, signal);
    }
    const headers = new Headers(options.headers);
    if (!server.password) {
      server.password = extractServerPassword(server.stdout);
    }
    const serverPassword = server.password;
    if (serverPassword && !headers.has("authorization")) {
      headers.set(
        "authorization",
        `Basic ${Buffer.from(`opencode:${serverPassword}`).toString("base64")}`,
      );
    }
    if (options.body !== undefined) {
      headers.set("content-type", "application/json");
    }

    const startedAt = Date.now();
    let response: Response;
    try {
      response = await this.fetchFn(`${server.baseUrl}${path}`, {
        method: options.method,
        headers,
        body:
          options.body === undefined ? undefined : JSON.stringify(options.body),
        signal,
      });
    } catch (error) {
      appendDebugLog("opencode:request:error", {
        method: options.method,
        path,
        elapsedMs: Date.now() - startedAt,
        timeoutMs: options.timeoutMs,
        error: serializeError(error),
        serverClosed: server.closed,
      });
      throw error;
    }

    if (!response.ok) {
      const body = await response.text();
      appendDebugLog("opencode:request:non-ok", {
        method: options.method,
        path,
        status: response.status,
        elapsedMs: Date.now() - startedAt,
        bodySample: body.slice(0, 1024),
      });
      throw new Error(
        `opencode ${options.method} ${path} failed with ${response.status}: ${body}`,
      );
    }

    return response;
  }
}
