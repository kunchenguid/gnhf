import { EventEmitter } from "node:events";
import type { ChildProcessWithoutNullStreams } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Mock } from "vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("node:child_process", () => ({
  execFileSync: vi.fn(),
  spawn: vi.fn(),
}));

vi.mock("../debug-log.js", () => ({
  appendDebugLog: vi.fn(),
  initDebugLog: vi.fn(),
  serializeError: vi.fn((err: unknown) =>
    err instanceof Error
      ? { name: err.name, message: err.message }
      : { value: String(err) },
  ),
}));

import { execFileSync, spawn } from "node:child_process";
import { appendDebugLog } from "../debug-log.js";
import { OpenCodeAgent } from "./opencode.js";
import { buildAgentOutputSchema } from "./types.js";

const DEFAULT_AGENT_OUTPUT_SCHEMA = buildAgentOutputSchema({
  includeStopField: false,
});

const STOP_AGENT_OUTPUT_SCHEMA = buildAgentOutputSchema({
  includeStopField: true,
});

const mockSpawn = vi.mocked(spawn);

function createMockProcess() {
  const proc = Object.assign(new EventEmitter(), {
    stdout: new EventEmitter(),
    stderr: new EventEmitter(),
    stdin: null,
    kill: vi.fn((signal: number | NodeJS.Signals | undefined) => {
      void signal;
      return true;
    }),
  });
  return proc as unknown as ChildProcessWithoutNullStreams;
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json" },
  });
}

function sseResponse(chunks: string | string[]): Response {
  const values = Array.isArray(chunks) ? chunks : [chunks];
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const chunk of values) {
          controller.enqueue(encoder.encode(chunk));
        }
        controller.close();
      },
    }),
    {
      headers: { "content-type": "text/event-stream" },
    },
  );
}

function finalMessageResponse(
  summary: string,
  usage: { input: number; output: number; read: number; write: number },
  messageId = "msg-123",
  structuredOnly = false,
) {
  return jsonResponse({
    info: {
      id: messageId,
      sessionID: "session-123",
      role: "assistant",
      structured: {
        success: true,
        summary,
        key_changes_made: [],
        key_learnings: [],
      },
      tokens: {
        input: usage.input,
        output: usage.output,
        cache: {
          read: usage.read,
          write: usage.write,
        },
      },
    },
    parts: structuredOnly
      ? []
      : [
          {
            id: "part-final",
            type: "text",
            text: JSON.stringify({
              success: true,
              summary,
              key_changes_made: [],
              key_learnings: [],
            }),
            metadata: {
              openai: {
                phase: "final_answer",
              },
            },
          },
        ],
  });
}

function promptAsyncResponse() {
  return new Response(null, { status: 204 });
}

function finalAnswerEvents(
  summary: string,
  usage: { input: number; output: number; read: number; write: number },
  messageId = "msg-123",
  sessionId = "session-123",
): string {
  return [
    `data: {"directory":"/repo","payload":{"type":"message.part.updated","properties":{"sessionID":"${sessionId}","part":{"id":"part-final","type":"text","text":"","metadata":{"openai":{"phase":"final_answer"}}}}}}`,
    "",
    `data: ${JSON.stringify({
      directory: "/repo",
      payload: {
        type: "message.part.delta",
        properties: {
          sessionID: sessionId,
          partID: "part-final",
          field: "text",
          delta: JSON.stringify({
            success: true,
            summary,
            key_changes_made: [],
            key_learnings: [],
          }),
        },
      },
    })}`,
    "",
    `data: ${JSON.stringify({
      directory: "/repo",
      payload: {
        type: "message.updated",
        properties: {
          sessionID: sessionId,
          info: {
            id: messageId,
            role: "assistant",
            structured: {
              success: true,
              summary,
              key_changes_made: [],
              key_learnings: [],
            },
            tokens: {
              input: usage.input,
              output: usage.output,
              cache: { read: usage.read, write: usage.write },
            },
          },
        },
      },
    })}`,
    "",
    `data: ${JSON.stringify({
      directory: "/repo",
      payload: {
        type: "message.part.updated",
        properties: {
          sessionID: sessionId,
          part: {
            id: "finish-1",
            messageID: messageId,
            type: "step-finish",
            tokens: {
              input: usage.input,
              output: usage.output,
              cache: { read: usage.read, write: usage.write },
            },
          },
        },
      },
    })}`,
    "",
    `data: {"directory":"/repo","payload":{"type":"session.idle","properties":{"sessionID":"${sessionId}"}}}`,
    "",
  ].join("\n");
}

describe("OpenCodeAgent", () => {
  let fetchMock: Mock;
  let getPort: Mock;
  let agent: OpenCodeAgent;
  let tempDir: string;
  let originalServerUsername: string | undefined;
  let originalServerPassword: string | undefined;

  beforeEach(() => {
    vi.clearAllMocks();
    fetchMock = vi.fn();
    getPort = vi.fn().mockResolvedValue(8765);
    tempDir = mkdtempSync(join(tmpdir(), "gnhf-opencode-test-"));
    originalServerUsername = process.env.OPENCODE_SERVER_USERNAME;
    originalServerPassword = process.env.OPENCODE_SERVER_PASSWORD;
    agent = new OpenCodeAgent({
      fetch: fetchMock as typeof fetch,
      getPort,
    });
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
    if (originalServerUsername === undefined) {
      delete process.env.OPENCODE_SERVER_USERNAME;
    } else {
      process.env.OPENCODE_SERVER_USERNAME = originalServerUsername;
    }
    if (originalServerPassword === undefined) {
      delete process.env.OPENCODE_SERVER_PASSWORD;
    } else {
      process.env.OPENCODE_SERVER_PASSWORD = originalServerPassword;
    }
  });

  it("has name 'opencode'", () => {
    expect(agent.name).toBe("opencode");
  });

  it("strips OpenCode server auth env vars from the spawned child", async () => {
    process.env.OPENCODE_SERVER_USERNAME = "local-user";
    process.env.OPENCODE_SERVER_PASSWORD = "local-pass";

    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(jsonResponse({ id: "session-123" }))
      .mockResolvedValueOnce(
        sseResponse(
          finalAnswerEvents("done", { input: 1, output: 1, read: 0, write: 0 }),
        ),
      )
      .mockResolvedValueOnce(
        finalMessageResponse("done", {
          input: 1,
          output: 1,
          read: 0,
          write: 0,
        }),
      )
      .mockResolvedValueOnce(jsonResponse(true));

    await agent.run("test prompt", "/repo");

    const spawnedEnv = mockSpawn.mock.calls[0]?.[2]?.env as NodeJS.ProcessEnv;
    expect(spawnedEnv.OPENCODE_SERVER_USERNAME).toBeUndefined();
    expect(spawnedEnv.OPENCODE_SERVER_PASSWORD).toBeUndefined();
  });

  it("streams text, usage, and transcript data before the message request completes", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);

    let resolveMessageResponse!: (response: Response) => void;
    const messageResponse = new Promise<Response>((resolve) => {
      resolveMessageResponse = resolve;
    });

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(jsonResponse({ id: "session-123" }))
      .mockResolvedValueOnce(
        sseResponse(
          finalAnswerEvents("done", {
            input: 10,
            output: 4,
            read: 3,
            write: 2,
          }),
        ),
      )
      .mockImplementationOnce(() => messageResponse)
      .mockResolvedValueOnce(jsonResponse(true));

    const onUsage = vi.fn();
    const onMessage = vi.fn();
    const logPath = join(tempDir, "iteration-1.jsonl");

    const runPromise = agent.run("test prompt", "/repo", {
      onUsage,
      onMessage,
      logPath,
    });

    await vi.waitFor(() => {
      expect(onMessage).toHaveBeenCalledWith(
        '{"success":true,"summary":"done","key_changes_made":[],"key_learnings":[]}',
      );
    });
    expect(onUsage).toHaveBeenCalledWith({
      inputTokens: 10,
      outputTokens: 4,
      cacheReadTokens: 3,
      cacheCreationTokens: 2,
    });
    await vi.waitFor(() => {
      expect(readFileSync(logPath, "utf-8")).toContain("message.part.delta");
    });

    resolveMessageResponse(
      finalMessageResponse("done", { input: 10, output: 4, read: 3, write: 2 }),
    );

    const result = await runPromise;
    expect(result.output.summary).toBe("done");
  });

  it("processes a final idle SSE event even when EOF arrives without a trailing separator", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(jsonResponse({ id: "session-123" }))
      .mockResolvedValueOnce(
        sseResponse([
          'data: {"directory":"/repo","payload":{"type":"message.part.updated","properties":{"sessionID":"session-123","part":{"id":"finish-1","messageID":"msg-123","type":"step-finish","tokens":{"input":10,"output":4,"cache":{"read":3,"write":2}}}}}}\n\n',
          'data: {"directory":"/repo","payload":{"type":"message.part.updated","properties":{"sessionID":"session-123","part":{"id":"part-final","type":"text","text":"{\\"success\\":true,\\"summary\\":\\"done\\",\\"key_changes_made\\":[],\\"key_learnings\\":[]}","metadata":{"openai":{"phase":"final_answer"}}}}}}\n\n',
          'data: {"directory":"/repo","payload":{"type":"session.idle","properties":{"sessionID":"session-123"}}}',
        ]),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          info: {
            id: "msg-123",
            sessionID: "session-123",
            role: "assistant",
            tokens: {
              input: 10,
              output: 4,
              cache: { read: 3, write: 2 },
            },
          },
          parts: [],
        }),
      )
      .mockResolvedValueOnce(jsonResponse(true));

    await expect(agent.run("test prompt", "/repo")).resolves.toEqual({
      output: {
        success: true,
        summary: "done",
        key_changes_made: [],
        key_learnings: [],
      },
      usage: {
        inputTokens: 10,
        outputTokens: 4,
        cacheReadTokens: 3,
        cacheCreationTokens: 2,
      },
    });
  });

  it("starts the server, creates a wildcard-approval session, and parses the final answer", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(
        jsonResponse({
          id: "session-123",
          directory: "/repo",
          permission: [{ permission: "*", pattern: "*", action: "allow" }],
        }),
      )
      .mockResolvedValueOnce(
        sseResponse([
          'data: {"directory":"/repo","payload":{"type":"message.part.updated","properties":{"sessionID":"session-123","part":{"id":"part-commentary","type":"text","text":"Inspecting the repository first.","metadata":{"openai":{"phase":"commentary"}}}}}}\n\n',
          `${finalAnswerEvents("done", { input: 100, output: 20, read: 7, write: 3 })}`,
        ]),
      )
      .mockResolvedValueOnce(promptAsyncResponse())
      .mockResolvedValueOnce(jsonResponse(true));

    const onUsage = vi.fn();
    const onMessage = vi.fn();

    const result = await agent.run("test prompt", "/repo", {
      onUsage,
      onMessage,
    });

    expect(mockSpawn).toHaveBeenCalledWith(
      "opencode",
      ["serve", "--hostname", "127.0.0.1", "--port", "8765", "--print-logs"],
      expect.objectContaining({
        cwd: "/repo",
        detached: process.platform !== "win32",
        stdio: ["ignore", "pipe", "pipe"],
        env: process.env,
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "http://127.0.0.1:8765/global/health",
      expect.objectContaining({ method: "GET" }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "http://127.0.0.1:8765/session",
      expect.objectContaining({ method: "POST" }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      "http://127.0.0.1:8765/global/event",
      expect.objectContaining({ method: "GET" }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      "http://127.0.0.1:8765/session/session-123/prompt_async",
      expect.objectContaining({ method: "POST" }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      5,
      "http://127.0.0.1:8765/session/session-123",
      expect.objectContaining({ method: "DELETE" }),
    );

    const createSessionBody = JSON.parse(
      String(fetchMock.mock.calls[1]?.[1]?.body ?? ""),
    );
    expect(createSessionBody).toEqual({
      directory: "/repo",
      permission: [{ permission: "*", pattern: "*", action: "allow" }],
    });

    const messageBody = JSON.parse(
      String(fetchMock.mock.calls[3]?.[1]?.body ?? ""),
    );
    expect(messageBody.role).toBe("user");
    expect(messageBody.parts).toEqual([
      expect.objectContaining({
        type: "text",
        text: expect.stringContaining("test prompt"),
      }),
    ]);
    expect(messageBody.parts[0]?.text).toContain("reply with only valid JSON");
    expect(messageBody.format).toEqual({
      type: "json_schema",
      schema: DEFAULT_AGENT_OUTPUT_SCHEMA,
      retryCount: 1,
    });
    expect(
      new Headers(fetchMock.mock.calls[2]?.[1]?.headers).get("accept"),
    ).toBe("text/event-stream");

    expect(result).toEqual({
      output: {
        success: true,
        summary: "done",
        key_changes_made: [],
        key_learnings: [],
      },
      usage: {
        inputTokens: 100,
        outputTokens: 20,
        cacheReadTokens: 7,
        cacheCreationTokens: 3,
      },
    });
    expect(onUsage).toHaveBeenCalledWith({
      inputTokens: 100,
      outputTokens: 20,
      cacheReadTokens: 7,
      cacheCreationTokens: 3,
    });
    expect(onMessage).toHaveBeenNthCalledWith(
      1,
      "Inspecting the repository first.",
    );
    expect(onMessage).toHaveBeenCalledWith(
      '{"success":true,"summary":"done","key_changes_made":[],"key_learnings":[]}',
    );
  });

  it("uses the configured schema in both the prompt text and request format", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);
    const configuredAgent = new OpenCodeAgent({
      fetch: fetchMock as typeof fetch,
      getPort,
      schema: STOP_AGENT_OUTPUT_SCHEMA,
    });

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(
        jsonResponse({
          id: "session-123",
          directory: "/repo",
          permission: [{ permission: "*", pattern: "*", action: "allow" }],
        }),
      )
      .mockResolvedValueOnce(
        sseResponse(
          finalAnswerEvents("done", {
            input: 100,
            output: 20,
            read: 0,
            write: 0,
          }),
        ),
      )
      .mockResolvedValueOnce(promptAsyncResponse())
      .mockResolvedValueOnce(jsonResponse(true));

    await configuredAgent.run("test prompt", "/repo");

    const messageBody = JSON.parse(
      String(fetchMock.mock.calls[3]?.[1]?.body ?? ""),
    );
    expect(messageBody.parts[0]?.text).toContain(
      JSON.stringify(STOP_AGENT_OUTPUT_SCHEMA),
    );
    expect(messageBody.format).toEqual({
      type: "json_schema",
      schema: STOP_AGENT_OUTPUT_SCHEMA,
      retryCount: 1,
    });
  });

  it("sends the configured model in the prompt_async body, split into providerID and modelID", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);
    const configuredAgent = new OpenCodeAgent({
      fetch: fetchMock as typeof fetch,
      getPort,
      model: "fireworks-ai/accounts/fireworks/models/qwen3p6-plus",
    });

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(
        jsonResponse({
          id: "session-123",
          directory: "/repo",
          permission: [{ permission: "*", pattern: "*", action: "allow" }],
        }),
      )
      .mockResolvedValueOnce(
        sseResponse(
          finalAnswerEvents("done", {
            input: 100,
            output: 20,
            read: 0,
            write: 0,
          }),
        ),
      )
      .mockResolvedValueOnce(promptAsyncResponse())
      .mockResolvedValueOnce(jsonResponse(true));

    await configuredAgent.run("test prompt", "/repo");

    expect(mockSpawn).toHaveBeenCalledWith(
      "opencode",
      ["serve", "--hostname", "127.0.0.1", "--port", "8765", "--print-logs"],
      expect.objectContaining({ cwd: "/repo" }),
    );

    const messageBody = JSON.parse(
      String(fetchMock.mock.calls[3]?.[1]?.body ?? ""),
    );
    expect(messageBody.model).toEqual({
      providerID: "fireworks-ai",
      modelID: "accounts/fireworks/models/qwen3p6-plus",
    });
  });

  it("rejects a model without a provider", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);
    const configuredAgent = new OpenCodeAgent({
      fetch: fetchMock as typeof fetch,
      getPort,
      model: "gpt-5",
    });

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(
        jsonResponse({
          id: "session-123",
          directory: "/repo",
          permission: [{ permission: "*", pattern: "*", action: "allow" }],
        }),
      )
      .mockResolvedValueOnce(
        sseResponse(
          finalAnswerEvents("done", {
            input: 100,
            output: 20,
            read: 0,
            write: 0,
          }),
        ),
      )
      .mockResolvedValueOnce(promptAsyncResponse())
      .mockResolvedValueOnce(jsonResponse(true));

    await expect(configuredAgent.run("test prompt", "/repo")).rejects.toThrow(
      "OpenCode model must use provider/model.",
    );
  });

  it("passes configured extra args through to opencode serve", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);
    const configuredAgent = new OpenCodeAgent({
      extraArgs: ["--cors", "https://example.com"],
      fetch: fetchMock as typeof fetch,
      getPort,
    });

    fetchMock.mockResolvedValueOnce(
      jsonResponse({ healthy: true, version: "1.3.13" }),
    );

    await expect(
      configuredAgent["ensureServer"]("/repo"),
    ).resolves.toMatchObject({
      cwd: "/repo",
      port: 8765,
    });

    expect(mockSpawn).toHaveBeenCalledWith(
      "opencode",
      [
        "serve",
        "--cors",
        "https://example.com",
        "--hostname",
        "127.0.0.1",
        "--port",
        "8765",
        "--print-logs",
      ],
      expect.objectContaining({
        cwd: "/repo",
      }),
    );
  });

  it("uses a shell on Windows so PATH-resolved .cmd shims can launch", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);

    const windowsAgent = new OpenCodeAgent({
      fetch: fetchMock as typeof fetch,
      getPort,
      platform: "win32",
    });

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(
        jsonResponse({
          id: "session-123",
          directory: "/repo",
          permission: [{ permission: "*", pattern: "*", action: "allow" }],
        }),
      )
      .mockResolvedValueOnce(
        sseResponse(
          finalAnswerEvents("done", {
            input: 1,
            output: 1,
            read: 0,
            write: 0,
          }),
        ),
      )
      .mockResolvedValueOnce(
        finalMessageResponse("done", {
          input: 1,
          output: 1,
          read: 0,
          write: 0,
        }),
      )
      .mockResolvedValueOnce(jsonResponse(true));

    await windowsAgent.run("test prompt", "/repo");

    expect(mockSpawn).toHaveBeenCalledWith(
      "opencode",
      ["serve", "--hostname", "127.0.0.1", "--port", "8765", "--print-logs"],
      expect.objectContaining({
        cwd: "/repo",
        detached: false,
        shell: true,
        stdio: ["ignore", "pipe", "pipe"],
      }),
    );
  });

  it("kills the full process tree on Windows so the opencode server does not survive shutdown", async () => {
    const proc = createMockProcess();
    Object.defineProperty(proc, "pid", { value: 5678 });
    mockSpawn.mockReturnValue(proc);

    const windowsAgent = new OpenCodeAgent({
      fetch: fetchMock as typeof fetch,
      getPort,
      platform: "win32",
    });

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(jsonResponse({ id: "session-123" }))
      .mockResolvedValueOnce(
        sseResponse(
          finalAnswerEvents("done", { input: 1, output: 1, read: 0, write: 0 }),
        ),
      )
      .mockResolvedValueOnce(
        finalMessageResponse("done", {
          input: 1,
          output: 1,
          read: 0,
          write: 0,
        }),
      )
      .mockResolvedValueOnce(jsonResponse(true));

    await windowsAgent.run("test", "/repo");
    await windowsAgent.close();

    expect(vi.mocked(execFileSync)).toHaveBeenCalledWith(
      "taskkill",
      ["/T", "/F", "/PID", "5678"],
      { stdio: "ignore" },
    );
    expect(proc.kill).not.toHaveBeenCalled();
  });

  it("reuses the existing server process across runs in the same cwd", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(jsonResponse({ id: "session-123" }))
      .mockResolvedValueOnce(
        sseResponse(
          finalAnswerEvents("one", { input: 1, output: 1, read: 0, write: 0 }),
        ),
      )
      .mockResolvedValueOnce(
        finalMessageResponse("one", { input: 1, output: 1, read: 0, write: 0 }),
      )
      .mockResolvedValueOnce(jsonResponse(true))
      .mockResolvedValueOnce(jsonResponse({ id: "session-123" }))
      .mockResolvedValueOnce(
        sseResponse(
          finalAnswerEvents("two", { input: 2, output: 2, read: 0, write: 0 }),
        ),
      )
      .mockResolvedValueOnce(
        finalMessageResponse("two", { input: 2, output: 2, read: 0, write: 0 }),
      )
      .mockResolvedValueOnce(jsonResponse(true));

    await agent.run("first", "/repo-one");
    await agent.run("second", "/repo-one");

    expect(mockSpawn).toHaveBeenCalledTimes(1);
    expect(getPort).toHaveBeenCalledTimes(1);

    const secondCreateSessionBody = JSON.parse(
      String(fetchMock.mock.calls[5]?.[1]?.body ?? ""),
    );
    expect(secondCreateSessionBody.directory).toBe("/repo-one");
  });

  it("restarts the server when cwd changes between runs", async () => {
    const firstProc = createMockProcess();
    const secondProc = createMockProcess();
    firstProc.kill = vi.fn(() => {
      firstProc.emit("close", 0, null);
      return true;
    }) as typeof firstProc.kill;
    mockSpawn.mockReturnValueOnce(firstProc).mockReturnValueOnce(secondProc);
    getPort.mockResolvedValueOnce(8765).mockResolvedValueOnce(8766);

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(jsonResponse({ id: "session-123" }))
      .mockResolvedValueOnce(
        sseResponse(
          finalAnswerEvents("one", { input: 1, output: 1, read: 0, write: 0 }),
        ),
      )
      .mockResolvedValueOnce(promptAsyncResponse())
      .mockResolvedValueOnce(jsonResponse(true))
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(jsonResponse({ id: "session-456" }))
      .mockResolvedValueOnce(
        sseResponse(
          finalAnswerEvents(
            "two",
            { input: 2, output: 2, read: 0, write: 0 },
            "msg-456",
            "session-456",
          ),
        ),
      )
      .mockResolvedValueOnce(promptAsyncResponse())
      .mockResolvedValueOnce(jsonResponse(true));

    await agent.run("first", "/repo-one");
    await agent.run("second", "/repo-two");

    expect(mockSpawn).toHaveBeenCalledTimes(2);
    expect(getPort).toHaveBeenCalledTimes(2);
    expect(firstProc.kill).toHaveBeenCalledWith("SIGTERM");
    expect(mockSpawn.mock.calls[1]?.[2]).toEqual(
      expect.objectContaining({ cwd: "/repo-two" }),
    );
  });

  it("accumulates token usage across multiple assistant messages in one session", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(jsonResponse({ id: "session-123" }))
      .mockResolvedValueOnce(
        sseResponse([
          'data: {"directory":"/repo","payload":{"type":"message.updated","properties":{"sessionID":"session-123","info":{"id":"msg-1","role":"assistant","tokens":{"input":0,"output":0,"cache":{"read":0,"write":0}}}}}}\n\n',
          'data: {"directory":"/repo","payload":{"type":"message.part.updated","properties":{"sessionID":"session-123","part":{"id":"finish-1","messageID":"msg-1","type":"step-finish","tokens":{"input":10,"output":4,"cache":{"read":3,"write":2}}}}}}\n\n',
          'data: {"directory":"/repo","payload":{"type":"message.updated","properties":{"sessionID":"session-123","info":{"id":"msg-2","role":"assistant","tokens":{"input":0,"output":0,"cache":{"read":0,"write":0}}}}}}\n\n',
          'data: {"directory":"/repo","payload":{"type":"message.part.updated","properties":{"sessionID":"session-123","part":{"id":"part-final","type":"text","text":"{\\"success\\":true,\\"summary\\":\\"done\\",\\"key_changes_made\\":[],\\"key_learnings\\":[]}","metadata":{"openai":{"phase":"final_answer"}}}}}}\n\n',
          'data: {"directory":"/repo","payload":{"type":"message.updated","properties":{"sessionID":"session-123","info":{"id":"msg-2","role":"assistant","structured":{"success":true,"summary":"done","key_changes_made":[],"key_learnings":[]},"tokens":{"input":20,"output":6,"cache":{"read":5,"write":1}}}}}}\n\n',
          'data: {"directory":"/repo","payload":{"type":"message.part.updated","properties":{"sessionID":"session-123","part":{"id":"finish-2","messageID":"msg-2","type":"step-finish","tokens":{"input":20,"output":6,"cache":{"read":5,"write":1}}}}}}\n\n',
          'data: {"directory":"/repo","payload":{"type":"session.idle","properties":{"sessionID":"session-123"}}}\n\n',
        ]),
      )
      .mockResolvedValueOnce(promptAsyncResponse())
      .mockResolvedValueOnce(jsonResponse(true));

    const onUsage = vi.fn();

    const result = await agent.run("test", "/repo", { onUsage });

    expect(onUsage).toHaveBeenNthCalledWith(1, {
      inputTokens: 10,
      outputTokens: 4,
      cacheReadTokens: 3,
      cacheCreationTokens: 2,
    });
    expect(onUsage).toHaveBeenNthCalledWith(2, {
      inputTokens: 30,
      outputTokens: 10,
      cacheReadTokens: 8,
      cacheCreationTokens: 3,
    });
    expect(result.usage).toEqual({
      inputTokens: 30,
      outputTokens: 10,
      cacheReadTokens: 8,
      cacheCreationTokens: 3,
    });
  });

  it("rejects when the final text is not valid JSON", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(jsonResponse({ id: "session-123" }))
      .mockResolvedValueOnce(
        sseResponse([
          'data: {"directory":"/repo","payload":{"type":"message.part.updated","properties":{"sessionID":"session-123","part":{"id":"part-final","type":"text","text":"not json","metadata":{"openai":{"phase":"final_answer"}}}}}}\n\n',
          'data: {"directory":"/repo","payload":{"type":"session.idle","properties":{"sessionID":"session-123"}}}\n\n',
        ]),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          info: {
            id: "msg-123",
            sessionID: "session-123",
            role: "assistant",
          },
          parts: [{ type: "text", text: "not json" }],
        }),
      )
      .mockResolvedValueOnce(jsonResponse(true));

    await expect(agent.run("test", "/repo")).rejects.toThrow(
      "Failed to parse opencode output",
    );
  });

  it("recovers JSON when final_answer text has a prose preamble", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(jsonResponse({ id: "session-123" }))
      .mockResolvedValueOnce(
        sseResponse([
          'data: {"directory":"/repo","payload":{"type":"message.part.updated","properties":{"sessionID":"session-123","part":{"id":"part-final","type":"text","text":"Good - all tests pass.\\n\\n{\\"success\\":true,\\"summary\\":\\"done\\",\\"key_changes_made\\":[],\\"key_learnings\\":[]}","metadata":{"openai":{"phase":"final_answer"}}}}}}\n\n',
          'data: {"directory":"/repo","payload":{"type":"session.idle","properties":{"sessionID":"session-123"}}}\n\n',
        ]),
      )
      .mockResolvedValueOnce(promptAsyncResponse())
      .mockResolvedValueOnce(jsonResponse(true));

    await expect(agent.run("test", "/repo")).resolves.toMatchObject({
      output: {
        success: true,
        summary: "done",
      },
    });
  });

  it("recovers fenced JSON when final_answer text has prose before the fence", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(jsonResponse({ id: "session-123" }))
      .mockResolvedValueOnce(
        sseResponse([
          'data: {"directory":"/repo","payload":{"type":"message.part.updated","properties":{"sessionID":"session-123","part":{"id":"part-final","type":"text","text":"Done.\\n\\n```json\\n{\\"success\\":true,\\"summary\\":\\"done\\",\\"key_changes_made\\":[],\\"key_learnings\\":[]}\\n```","metadata":{"openai":{"phase":"final_answer"}}}}}}\n\n',
          'data: {"directory":"/repo","payload":{"type":"session.idle","properties":{"sessionID":"session-123"}}}\n\n',
        ]),
      )
      .mockResolvedValueOnce(promptAsyncResponse())
      .mockResolvedValueOnce(jsonResponse(true));

    await expect(agent.run("test", "/repo")).resolves.toMatchObject({
      output: {
        success: true,
        summary: "done",
      },
    });
  });

  it("continues the same session once when the first turn has no final answer", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(jsonResponse({ id: "session-123" }))
      .mockResolvedValueOnce(
        sseResponse([
          'data: {"directory":"/repo","payload":{"type":"message.updated","properties":{"sessionID":"session-123","info":{"id":"empty-1","role":"assistant","tokens":{"input":2,"output":1,"cache":{"read":0,"write":0}}}}}}\n\n',
          'data: {"directory":"/repo","payload":{"type":"session.idle","properties":{"sessionID":"session-123"}}}\n\n',
        ]),
      )
      .mockResolvedValueOnce(promptAsyncResponse())
      .mockResolvedValueOnce(
        sseResponse(
          finalAnswerEvents("recovered", {
            input: 3,
            output: 4,
            read: 5,
            write: 6,
          }),
        ),
      )
      .mockResolvedValueOnce(
        finalMessageResponse("recovered", {
          input: 3,
          output: 4,
          read: 5,
          write: 6,
        }),
      )
      .mockResolvedValueOnce(jsonResponse(true));

    const onUsage = vi.fn();
    const result = await agent.run("test", "/repo", { onUsage });

    expect(result).toMatchObject({
      output: { summary: "recovered" },
      usage: {
        inputTokens: 5,
        outputTokens: 5,
        cacheReadTokens: 5,
        cacheCreationTokens: 6,
      },
    });
    expect(onUsage).toHaveBeenCalledTimes(2);
    expect(onUsage).toHaveBeenNthCalledWith(2, result.usage);
    expect(fetchMock).toHaveBeenNthCalledWith(
      6,
      "http://127.0.0.1:8765/session/session-123/prompt_async",
      expect.objectContaining({ method: "POST" }),
    );
    const continuationBody = JSON.parse(
      String(fetchMock.mock.calls[5]?.[1]?.body ?? ""),
    );
    expect(continuationBody.parts).toEqual([
      {
        type: "text",
        text: "You did not produce a final answer. Continue and provide your final summary now.",
      },
    ]);
  });

  it("does not continue a session whose event stream closes before idle", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(jsonResponse({ id: "session-123" }))
      .mockResolvedValueOnce(
        sseResponse(
          'data: {"directory":"/repo","payload":{"type":"message.updated","properties":{"sessionID":"session-123","info":{"id":"incomplete-1","role":"assistant"}}}}\n\n',
        ),
      )
      .mockResolvedValueOnce(promptAsyncResponse())
      .mockResolvedValueOnce(jsonResponse(true));

    await expect(agent.run("test", "/repo")).rejects.toThrow(
      "OpenCode produced no final answer",
    );
    expect(
      fetchMock.mock.calls.filter(
        ([url]) =>
          url === "http://127.0.0.1:8765/session/session-123/prompt_async",
      ),
    ).toHaveLength(1);
  });

  it.each([
    { continuation: false, format: "structured" },
    { continuation: false, format: "final_answer" },
    { continuation: true, format: "structured" },
    { continuation: true, format: "final_answer" },
  ])(
    "rejects incomplete $format output (continuation: $continuation)",
    async ({ continuation, format }) => {
      mockSpawn.mockReturnValue(createMockProcess());
      const output = {
        success: true,
        summary: "premature success",
        key_changes_made: [],
        key_learnings: [],
      };
      const idle = (sessionID: string) =>
        `data: ${JSON.stringify({ payload: { type: "session.idle", properties: { sessionID } } })}\n\n`;
      const answer = {
        payload: {
          type:
            format === "structured"
              ? "message.updated"
              : "message.part.updated",
          properties: {
            sessionID: "session-123",
            ...(format === "structured"
              ? { info: { id: "msg-1", role: "assistant", structured: output } }
              : {
                  part: {
                    id: "part-final",
                    type: "text",
                    text: JSON.stringify(output),
                    metadata: { openai: { phase: "final_answer" } },
                  },
                }),
          },
        },
      };
      fetchMock
        .mockResolvedValueOnce(
          jsonResponse({ healthy: true, version: "1.3.13" }),
        )
        .mockResolvedValueOnce(jsonResponse({ id: "session-123" }));
      if (continuation) {
        fetchMock
          .mockResolvedValueOnce(sseResponse(idle("session-123")))
          .mockResolvedValueOnce(promptAsyncResponse());
      }
      fetchMock
        .mockResolvedValueOnce(
          sseResponse([
            `data: ${JSON.stringify(answer)}\n\n`,
            idle("other-session"),
          ]),
        )
        .mockResolvedValueOnce(promptAsyncResponse())
        .mockResolvedValueOnce(jsonResponse(true));

      await expect(agent.run("test", "/repo")).rejects.toThrow(
        "OpenCode produced no final answer",
      );
      expect(
        fetchMock.mock.calls.filter(
          ([url]) =>
            url === "http://127.0.0.1:8765/session/session-123/prompt_async",
        ),
      ).toHaveLength(continuation ? 2 : 1);
    },
  );

  it("continues instead of parsing reasoning-phase text as a final answer", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(jsonResponse({ id: "session-123" }))
      .mockResolvedValueOnce(
        sseResponse([
          'data: {"directory":"/repo","payload":{"type":"message.part.updated","properties":{"sessionID":"session-123","part":{"id":"part-reasoning","type":"text","text":"**Writing a failing test**","metadata":{"openai":{"phase":"commentary"}}}}}}\n\n',
          'data: {"directory":"/repo","payload":{"type":"session.idle","properties":{"sessionID":"session-123"}}}\n\n',
        ]),
      )
      .mockResolvedValueOnce(promptAsyncResponse())
      .mockResolvedValueOnce(
        sseResponse(
          finalAnswerEvents("recovered after reasoning", {
            input: 1,
            output: 1,
            read: 0,
            write: 0,
          }),
        ),
      )
      .mockResolvedValueOnce(
        finalMessageResponse("recovered after reasoning", {
          input: 1,
          output: 1,
          read: 0,
          write: 0,
        }),
      )
      .mockResolvedValueOnce(jsonResponse(true));

    await expect(agent.run("test", "/repo")).resolves.toMatchObject({
      output: { summary: "recovered after reasoning" },
    });
  });

  it("fails after one continuation when echoed user text remains the only output", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);

    // Simulates OpenCode echoing the user prompt back as a part with no
    // phase metadata. This used to leak into the fallback parse path and
    // got reported as `Failed to parse opencode output:` (issue #141).
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(jsonResponse({ id: "session-123" }))
      .mockResolvedValueOnce(
        sseResponse([
          'data: {"directory":"/repo","payload":{"type":"message.part.updated","properties":{"sessionID":"session-123","part":{"id":"part-echo","type":"text","text":"please ship the feature"}}}}\n\n',
          'data: {"directory":"/repo","payload":{"type":"session.idle","properties":{"sessionID":"session-123"}}}\n\n',
        ]),
      )
      .mockResolvedValueOnce(promptAsyncResponse())
      .mockResolvedValueOnce(
        sseResponse(
          'data: {"directory":"/repo","payload":{"type":"session.idle","properties":{"sessionID":"session-123"}}}\n\n',
        ),
      )
      .mockResolvedValueOnce(promptAsyncResponse())
      .mockResolvedValueOnce(jsonResponse(true));

    await expect(agent.run("test", "/repo")).rejects.toThrow(
      "OpenCode produced no final answer",
    );
    expect(fetchMock).toHaveBeenCalledTimes(7);
  });

  it("prefers structured output from message.updated over final_answer text", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(jsonResponse({ id: "session-123" }))
      .mockResolvedValueOnce(
        sseResponse([
          // final_answer text would be unparseable on its own.
          'data: {"directory":"/repo","payload":{"type":"message.part.updated","properties":{"sessionID":"session-123","part":{"id":"part-final","type":"text","text":"not json","metadata":{"openai":{"phase":"final_answer"}}}}}}\n\n',
          // But message.updated with `info.structured` should win.
          'data: {"directory":"/repo","payload":{"type":"message.updated","properties":{"sessionID":"session-123","info":{"id":"msg-1","role":"assistant","structured":{"success":true,"summary":"from-structured","key_changes_made":[],"key_learnings":[]},"tokens":{"input":1,"output":1,"cache":{"read":0,"write":0}}}}}}\n\n',
          'data: {"directory":"/repo","payload":{"type":"session.idle","properties":{"sessionID":"session-123"}}}\n\n',
        ]),
      )
      .mockResolvedValueOnce(promptAsyncResponse())
      .mockResolvedValueOnce(jsonResponse(true));

    const result = await agent.run("test", "/repo");
    expect(result.output.summary).toBe("from-structured");
  });

  it("surfaces a top-level provider-overload error event as a clear retryable error", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);

    // Reproduces the SSE shape from issue #141: a top-level error frame
    // with no payload wrapper.
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(jsonResponse({ id: "session-123" }))
      .mockResolvedValueOnce(
        sseResponse([
          `data: ${JSON.stringify({
            type: "error",
            sequence_number: 2,
            error: {
              type: "service_unavailable_error",
              code: "server_is_overloaded",
              message:
                "Our servers are currently overloaded. Please try again later.",
              param: null,
            },
          })}\n\n`,
        ]),
      )
      .mockResolvedValueOnce(promptAsyncResponse())
      .mockResolvedValueOnce(jsonResponse(true));

    await expect(agent.run("test", "/repo")).rejects.toThrow(
      /OpenCode provider overloaded: Our servers are currently overloaded/,
    );
  });

  it("does not throw a JSON parse error when an overload event arrives mid-stream alongside reasoning text", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(jsonResponse({ id: "session-123" }))
      .mockResolvedValueOnce(
        sseResponse([
          'data: {"directory":"/repo","payload":{"type":"message.part.updated","properties":{"sessionID":"session-123","part":{"id":"part-reasoning","type":"text","text":"**Writing a failing test**","metadata":{"openai":{"phase":"commentary"}}}}}}\n\n',
          `data: ${JSON.stringify({
            type: "error",
            error: {
              type: "service_unavailable_error",
              code: "server_is_overloaded",
              message: "Our servers are currently overloaded.",
            },
          })}\n\n`,
        ]),
      )
      .mockResolvedValueOnce(promptAsyncResponse())
      .mockResolvedValueOnce(jsonResponse(true));

    const error = await agent.run("test", "/repo").then(
      () => null,
      (err: unknown) => err as Error,
    );
    expect(error).toBeInstanceOf(Error);
    expect(error?.message).toMatch(/OpenCode provider overloaded/);
    expect(error?.message).not.toMatch(/Failed to parse opencode output/);
  });

  it("surfaces a payload-wrapped session.error event as a clear error", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(jsonResponse({ id: "session-123" }))
      .mockResolvedValueOnce(
        sseResponse([
          `data: ${JSON.stringify({
            payload: {
              type: "session.error",
              properties: {
                sessionID: "session-123",
                error: {
                  type: "service_unavailable_error",
                  code: "server_is_overloaded",
                  message: "wrapped overload",
                },
              },
            },
          })}\n\n`,
        ]),
      )
      .mockResolvedValueOnce(promptAsyncResponse())
      .mockResolvedValueOnce(jsonResponse(true));

    await expect(agent.run("test", "/repo")).rejects.toThrow(
      /OpenCode provider overloaded: wrapped overload/,
    );
  });

  it("ignores payload-wrapped session.error events for other sessions", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(jsonResponse({ id: "session-123" }))
      .mockResolvedValueOnce(
        sseResponse([
          `data: ${JSON.stringify({
            payload: {
              type: "session.error",
              properties: {
                sessionID: "other-session",
                error: {
                  type: "service_unavailable_error",
                  code: "server_is_overloaded",
                  message: "other session overload",
                },
              },
            },
          })}\n\n`,
          'data: {"directory":"/repo","payload":{"type":"message.part.updated","properties":{"sessionID":"session-123","part":{"id":"part-final","type":"text","text":"{\\"success\\":true,\\"summary\\":\\"done\\",\\"key_changes_made\\":[],\\"key_learnings\\":[]}","metadata":{"openai":{"phase":"final_answer"}}}}}}\n\n',
          'data: {"directory":"/repo","payload":{"type":"session.idle","properties":{"sessionID":"session-123"}}}\n\n',
        ]),
      )
      .mockResolvedValueOnce(promptAsyncResponse())
      .mockResolvedValueOnce(jsonResponse(true));

    const result = await agent.run("test", "/repo");
    expect(result.output.summary).toBe("done");
  });

  it("force terminates opencode if shutdown exceeds the timeout", async () => {
    vi.useFakeTimers();
    const proc = createMockProcess();
    vi.mocked(proc.kill).mockImplementation(
      (signal?: number | NodeJS.Signals) => {
        if (signal === "SIGKILL") {
          queueMicrotask(() => {
            proc.emit("close", 0, null);
          });
        }
        return true;
      },
    );
    mockSpawn.mockReturnValue(proc);

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(jsonResponse({ id: "session-123" }))
      .mockResolvedValueOnce(
        sseResponse(
          finalAnswerEvents("done", { input: 1, output: 1, read: 0, write: 0 }),
        ),
      )
      .mockResolvedValueOnce(
        finalMessageResponse("done", {
          input: 1,
          output: 1,
          read: 0,
          write: 0,
        }),
      )
      .mockResolvedValueOnce(jsonResponse(true));

    await agent.run("test", "/repo");

    const closePromise = agent.close();
    expect(proc.kill).toHaveBeenCalledWith("SIGTERM");

    await vi.advanceTimersByTimeAsync(2_999);
    expect(proc.kill).not.toHaveBeenCalledWith("SIGKILL");

    await vi.advanceTimersByTimeAsync(1);
    expect(proc.kill).toHaveBeenCalledWith("SIGKILL");

    await closePromise;
    vi.useRealTimers();
  });

  it("aborts the session before deleting it and normalizes abort errors", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);

    let rejectStreamRead!: (error: unknown) => void;
    const streamResponse = new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"directory":"/repo","payload":{"type":"message.part.updated","properties":{"sessionID":"session-123","part":{"id":"part-1","type":"text","text":"working"}}}}\n\n',
            ),
          );
        },
        cancel() {
          // noop
        },
      }),
      {
        headers: { "content-type": "text/event-stream" },
      },
    );
    Object.defineProperty(streamResponse.body!, "getReader", {
      value: () => ({
        read: vi.fn(
          () =>
            new Promise<ReadableStreamReadResult<Uint8Array>>(
              (_resolve, reject) => {
                rejectStreamRead = reject;
              },
            ),
        ),
        cancel: vi.fn(() => Promise.resolve()),
      }),
    });

    let rejectMessageRequest!: (reason?: unknown) => void;
    const messageRequest = new Promise<Response>((_resolve, reject) => {
      rejectMessageRequest = reject;
    });

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(jsonResponse({ id: "session-123" }))
      .mockResolvedValueOnce(streamResponse)
      .mockImplementationOnce(() => messageRequest)
      .mockResolvedValueOnce(jsonResponse(true))
      .mockResolvedValueOnce(jsonResponse(true));

    const controller = new AbortController();
    const runPromise = agent.run("test", "/repo", {
      signal: controller.signal,
    });

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(4);
    });

    controller.abort();
    const abortError = new DOMException(
      "This operation was aborted",
      "AbortError",
    );
    rejectMessageRequest(abortError);
    rejectStreamRead(abortError);

    await expect(runPromise).rejects.toThrow("Agent was aborted");
    expect(fetchMock).toHaveBeenNthCalledWith(
      5,
      "http://127.0.0.1:8765/session/session-123/abort",
      expect.objectContaining({ method: "POST" }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      6,
      "http://127.0.0.1:8765/session/session-123",
      expect.objectContaining({ method: "DELETE" }),
    );
  });

  it("retries the health check when a request rejects with a per-request timeout error", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);

    fetchMock
      .mockImplementationOnce(() => {
        // Simulate a health request that times out: reject exactly the way
        // fetch does when aborted by AbortSignal.timeout (a TimeoutError, whose
        // name is not "AbortError"), so it must not be treated as a fatal abort.
        return Promise.reject(
          new DOMException("The operation timed out", "TimeoutError"),
        );
      })
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(jsonResponse({ id: "session-123" }))
      .mockResolvedValueOnce(
        sseResponse(
          finalAnswerEvents("done", { input: 1, output: 1, read: 0, write: 0 }),
        ),
      )
      .mockResolvedValueOnce(
        finalMessageResponse("done", {
          input: 1,
          output: 1,
          read: 0,
          write: 0,
        }),
      )
      .mockResolvedValueOnce(jsonResponse(true));

    const result = await agent.run("test prompt", "/repo");

    expect(result.output.summary).toBe("done");
    // The timed-out request must be retried, not treated as a fatal abort.
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "http://127.0.0.1:8765/global/health",
      expect.objectContaining({ method: "GET" }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "http://127.0.0.1:8765/global/health",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("recovers from a hung health check by aborting it after the per-request timeout", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);

    fetchMock
      .mockImplementationOnce((_url: unknown, opts: RequestInit) => {
        // Model a genuinely hung request: it only settles if something aborts
        // the signal. Pre-fix the signal was undefined, so this never resolved.
        return new Promise((_resolve, reject) => {
          const sig = opts.signal ?? undefined;
          if (!sig) return;
          sig.addEventListener("abort", () => reject(sig.reason), {
            once: true,
          });
        });
      })
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(jsonResponse({ id: "session-123" }))
      .mockResolvedValueOnce(
        sseResponse(
          finalAnswerEvents("done", { input: 1, output: 1, read: 0, write: 0 }),
        ),
      )
      .mockResolvedValueOnce(
        finalMessageResponse("done", {
          input: 1,
          output: 1,
          read: 0,
          write: 0,
        }),
      )
      .mockResolvedValueOnce(jsonResponse(true));

    const result = await agent.run("test prompt", "/repo");

    expect(result.output.summary).toBe("done");
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8765/global/health",
    );
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      "http://127.0.0.1:8765/global/health",
    );
  }, 15_000);

  it("supports OpenCode v2 API (/api/session, Basic auth from server password, /api/event, /prompt, /interrupt)", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);

    const v2Sse = [
      `data: ${JSON.stringify({ id: "e1", type: "server.connected", data: { stream: "s1" } })}\n\n`,
      `data: ${JSON.stringify({ id: "e2", type: "session.text.delta", data: { sessionID: "ses_v2", assistantMessageID: "msg_1", ordinal: 0, delta: '{"success":true,"summary":"v2 ' } })}\n\n`,
      `data: ${JSON.stringify({ id: "e3", type: "session.text.delta", data: { sessionID: "ses_v2", assistantMessageID: "msg_1", ordinal: 0, delta: 'ok","key_changes_made":[],"key_learnings":[]}' } })}\n\n`,
      `data: ${JSON.stringify({ id: "e4", type: "session.step.ended", data: { sessionID: "ses_v2", assistantMessageID: "msg_1", tokens: { input: 42, output: 7, cache: { read: 10, write: 2 } } } })}\n\n`,
      `data: ${JSON.stringify({ id: "e5", type: "session.execution.succeeded", data: { sessionID: "ses_v2" } })}\n\n`,
    ];

    const expectedAuth = `Basic ${Buffer.from("opencode:secret-pw").toString("base64")}`;
    fetchMock.mockImplementation(async (input: unknown, init?: RequestInit) => {
      const url = new URL(String(input)).pathname;
      const method = init?.method ?? "GET";
      if (url === "/global/health") {
        proc.stdout.emit(
          "data",
          Buffer.from(
            "server listening on http://127.0.0.1:8765\nserver password secret-pw\n",
          ),
        );
        return new Response("<!doctype html>", { status: 200 });
      }
      if (url === "/session" && method === "POST") {
        return new Response('{"_tag":"NotFound"}', { status: 405 });
      }
      if (url === "/api/session" && method === "POST") {
        const hdrs = new Headers(init?.headers);
        expect(hdrs.get("authorization")).toBe(expectedAuth);
        return jsonResponse({ data: { id: "ses_v2" } });
      }
      if (url === "/api/event") {
        return sseResponse(v2Sse);
      }
      if (url === "/api/session/ses_v2/prompt" && method === "POST") {
        expect(String(init?.body)).toContain('"text":"test v2');
        return jsonResponse({ data: { id: "msg_user" } });
      }
      if (url === "/api/session/ses_v2" && method === "DELETE") {
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    const result = await agent.run("test v2", "/repo");

    expect(result.output.summary).toBe("v2 ok");
    expect(result.usage).toEqual({
      inputTokens: 42,
      outputTokens: 7,
      cacheReadTokens: 10,
      cacheCreationTokens: 2,
    });
    expect(fetchMock.mock.calls.map((c) => String(c[0]))).toEqual([
      "http://127.0.0.1:8765/global/health",
      "http://127.0.0.1:8765/session",
      "http://127.0.0.1:8765/api/session",
      "http://127.0.0.1:8765/api/event",
      "http://127.0.0.1:8765/api/session/ses_v2/prompt",
      "http://127.0.0.1:8765/api/session/ses_v2",
    ]);
  });

  it("redacts the v2 server password from debug logs and startup errors", async () => {
    const proc = createMockProcess();
    proc.kill = vi.fn(() => {
      proc.emit("close", 0, null);
      return true;
    }) as never;
    mockSpawn.mockReturnValue(proc);
    vi.mocked(appendDebugLog).mockClear();

    const agent = new OpenCodeAgent({
      schema: DEFAULT_AGENT_OUTPUT_SCHEMA,
      fetch: fetchMock as never,
    });

    fetchMock.mockImplementation(async (input: unknown) => {
      const url = new URL(String(input)).pathname;
      if (url === "/global/health") {
        proc.stdout.emit(
          "data",
          Buffer.from(
            "server listening on http://127.0.0.1:8765\nserver password super-secret-pw-123\n",
          ),
        );
        return new Response("ok", { status: 200 });
      }
      return new Response("boom", { status: 500 });
    });

    await expect(agent.run("test", "/repo")).rejects.toThrow();
    await agent.close();

    const serializedLogs = JSON.stringify(vi.mocked(appendDebugLog).mock.calls);
    expect(serializedLogs).not.toContain("super-secret-pw-123");
    expect(serializedLogs).toContain("server password <redacted>");
  });

  it("redacts the v2 server password from startup errors and ready-failed logs", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);
    vi.mocked(appendDebugLog).mockClear();

    const agent = new OpenCodeAgent({
      schema: DEFAULT_AGENT_OUTPUT_SCHEMA,
      fetch: fetchMock as never,
    });

    fetchMock.mockImplementation(async () => {
      proc.stdout.emit(
        "data",
        Buffer.from(
          "server listening on http://127.0.0.1:8765\nserver password super-secret-pw-123\n",
        ),
      );
      proc.emit("close", 1, null);
      throw new Error("connection refused");
    });

    let caughtError: unknown;
    try {
      await agent.run("test", "/repo");
    } catch (error) {
      caughtError = error;
    }

    expect(caughtError).toBeInstanceOf(Error);
    expect((caughtError as Error).message).not.toContain("super-secret-pw-123");
    expect((caughtError as Error).message).toContain(
      "server password <redacted>",
    );

    const serializedLogs = JSON.stringify(vi.mocked(appendDebugLog).mock.calls);
    expect(serializedLogs).not.toContain("super-secret-pw-123");
    expect(serializedLogs).toContain("opencode:server:ready-failed");
  });

  it("waits for a newline-terminated v2 server password when stdout chunks are split", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);

    const agent = new OpenCodeAgent({
      schema: DEFAULT_AGENT_OUTPUT_SCHEMA,
      fetch: fetchMock as never,
    });

    const v2Sse = [
      `data: ${JSON.stringify({ id: "e1", type: "session.text.delta", data: { sessionID: "ses_v2", assistantMessageID: "msg_1", ordinal: 0, delta: '{"success":true,"summary":"split ok","key_changes_made":[],"key_learnings":[]}' } })}\n\n`,
      `data: ${JSON.stringify({ id: "e2", type: "session.execution.succeeded", data: { sessionID: "ses_v2" } })}\n\n`,
    ];

    const expectedAuth = `Basic ${Buffer.from("opencode:secret-pw").toString("base64")}`;
    fetchMock.mockImplementation(async (input: unknown, init?: RequestInit) => {
      const url = new URL(String(input)).pathname;
      const method = init?.method ?? "GET";
      if (url === "/global/health") {
        proc.stdout.emit(
          "data",
          Buffer.from(
            "server listening on http://127.0.0.1:8765\nserver password sec",
          ),
        );
        return new Response("ok", { status: 200 });
      }
      if (url === "/session" && method === "POST") {
        setTimeout(() => {
          proc.stdout.emit("data", Buffer.from("ret-pw\n"));
        }, 10);
        return new Response('{"_tag":"NotFound"}', { status: 405 });
      }
      if (url === "/api/session" && method === "POST") {
        const hdrs = new Headers(init?.headers);
        expect(hdrs.get("authorization")).toBe(expectedAuth);
        return jsonResponse({ data: { id: "ses_v2" } });
      }
      if (url === "/api/event") {
        return sseResponse(v2Sse);
      }
      if (url === "/api/session/ses_v2/prompt" && method === "POST") {
        return jsonResponse({ data: { id: "msg_user" } });
      }
      if (url === "/api/session/ses_v2" && method === "DELETE") {
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    const result = await agent.run("test split pw", "/repo");
    expect(result.output.summary).toBe("split ok");
  });

  it("ignores parent OPENCODE_SERVER_USERNAME and OPENCODE_SERVER_PASSWORD when authenticating v2", async () => {
    const prevUser = process.env.OPENCODE_SERVER_USERNAME;
    const prevPass = process.env.OPENCODE_SERVER_PASSWORD;
    process.env.OPENCODE_SERVER_USERNAME = "custom-user";
    process.env.OPENCODE_SERVER_PASSWORD = "stale-env-password";

    try {
      const proc = createMockProcess();
      mockSpawn.mockReturnValue(proc);

      const agent = new OpenCodeAgent({
        schema: DEFAULT_AGENT_OUTPUT_SCHEMA,
        fetch: fetchMock as never,
      });

      const v2Sse = [
        `data: ${JSON.stringify({ id: "e1", type: "session.text.delta", data: { sessionID: "ses_v2", assistantMessageID: "msg_1", ordinal: 0, delta: '{"success":true,"summary":"env ignored","key_changes_made":[],"key_learnings":[]}' } })}\n\n`,
        `data: ${JSON.stringify({ id: "e2", type: "session.execution.succeeded", data: { sessionID: "ses_v2" } })}\n\n`,
      ];

      const expectedAuth = `Basic ${Buffer.from("opencode:stdout-pw").toString("base64")}`;
      fetchMock.mockImplementation(
        async (input: unknown, init?: RequestInit) => {
          const url = new URL(String(input)).pathname;
          const method = init?.method ?? "GET";
          if (url === "/global/health") {
            return new Response("ok", { status: 200 });
          }
          if (url === "/session" && method === "POST") {
            setTimeout(() => {
              proc.stdout.emit(
                "data",
                Buffer.from("server password stdout-pw\n"),
              );
            }, 10);
            return new Response('{"_tag":"NotFound"}', { status: 405 });
          }
          if (url === "/api/session" && method === "POST") {
            const hdrs = new Headers(init?.headers);
            expect(hdrs.get("authorization")).toBe(expectedAuth);
            return jsonResponse({ data: { id: "ses_v2" } });
          }
          if (url === "/api/event") {
            return sseResponse(v2Sse);
          }
          if (url === "/api/session/ses_v2/prompt" && method === "POST") {
            return jsonResponse({ data: { id: "msg_user" } });
          }
          if (url === "/api/session/ses_v2" && method === "DELETE") {
            return new Response(null, { status: 204 });
          }
          throw new Error(`Unexpected fetch: ${method} ${url}`);
        },
      );

      const result = await agent.run("test env ignored", "/repo");
      expect(result.output.summary).toBe("env ignored");
    } finally {
      if (prevUser === undefined) delete process.env.OPENCODE_SERVER_USERNAME;
      else process.env.OPENCODE_SERVER_USERNAME = prevUser;
      if (prevPass === undefined) delete process.env.OPENCODE_SERVER_PASSWORD;
      else process.env.OPENCODE_SERVER_PASSWORD = prevPass;
    }
  });

  it("redacts server passwords before tail slicing and across all stderr debug logs", async () => {
    const proc = createMockProcess();
    proc.kill = vi.fn(() => {
      proc.emit("close", 0, null);
      return true;
    }) as never;
    mockSpawn.mockReturnValue(proc);
    vi.mocked(appendDebugLog).mockClear();

    const secret = "super-secret-token-xyz";
    const stderrSecret = "stderr-inline-secret-456";
    let rejectRead!: (err: unknown) => void;
    let promptAttempt = 0;
    const makeFailingStream = (signal?: AbortSignal | null) => {
      const stream = new Response(
        new ReadableStream({
          start() {
            // Wait until read rejects.
          },
        }),
        { headers: { "content-type": "text/event-stream" } },
      );
      Object.defineProperty(stream.body!, "getReader", {
        value: () => ({
          read: vi.fn(
            () =>
              new Promise<ReadableStreamReadResult<Uint8Array>>(
                (_resolve, reject) => {
                  rejectRead = reject;
                  signal?.addEventListener(
                    "abort",
                    () => reject(new DOMException("aborted", "AbortError")),
                    { once: true },
                  );
                },
              ),
          ),
          cancel: vi.fn(() => Promise.resolve()),
        }),
      });
      return stream;
    };

    fetchMock.mockImplementation(async (input: unknown, init?: RequestInit) => {
      const url = new URL(String(input)).pathname;
      const method = init?.method ?? "GET";
      if (url === "/global/health") {
        // Pad stdout so slice(-2048) would start in the middle of the password token.
        proc.stdout.emit(
          "data",
          Buffer.from(`server password ${secret}\n${"a".repeat(2038)}\n`),
        );
        proc.stderr.emit(
          "data",
          Buffer.from(
            `auth debug ${secret}\nserver password ${stderrSecret}\n`,
          ),
        );
        return new Response("ok", { status: 200 });
      }
      if (url === "/session" && method === "POST") {
        return new Response("not found", { status: 405 });
      }
      if (url === "/api/session" && method === "POST") {
        return jsonResponse({ data: { id: "ses_v2" } });
      }
      if (url === "/api/event") {
        return makeFailingStream(init?.signal);
      }
      if (url === "/api/session/ses_v2/prompt" && method === "POST") {
        promptAttempt += 1;
        if (promptAttempt === 1) {
          rejectRead(new Error("stream broke"));
          return jsonResponse({ data: { id: "msg_user" } });
        }
        return new Response("post failed", { status: 500 });
      }
      if (url === "/api/session/ses_v2" && method === "DELETE") {
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    await expect(agent.run("stream failure", "/repo")).rejects.toThrow(
      "stream broke",
    );
    await expect(agent.run("post failure", "/repo")).rejects.toThrow(
      "failed with 500",
    );
    await agent.close();

    const calls = vi.mocked(appendDebugLog).mock.calls;
    const serializedLogs = JSON.stringify(calls);
    expect(serializedLogs).not.toContain(secret);
    expect(serializedLogs).not.toContain("token-xyz");
    expect(serializedLogs).not.toContain(stderrSecret);
    expect(calls.some(([event]) => event === "opencode:server:stderr")).toBe(
      true,
    );
    expect(
      calls.some(([event]) => event === "opencode:message-post:error"),
    ).toBe(true);
    expect(
      calls.some(
        ([event, data]) =>
          event === "opencode:stream:error" &&
          (data as Record<string, unknown>)?.reason === "reader-read-failed",
      ),
    ).toBe(true);
    expect(calls.some(([event]) => event === "opencode:run:error")).toBe(true);
    expect(calls.some(([event]) => event === "opencode:server:close")).toBe(
      true,
    );
  });

  it("keeps the initial server password after 64KB stdout eviction and ignores newline-separated lines", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);
    vi.mocked(appendDebugLog).mockClear();

    const v2Sse = (summary: string) => [
      `data: ${JSON.stringify({ id: "e1", type: "session.text.delta", data: { sessionID: "ses_v2", assistantMessageID: "msg_1", ordinal: 0, delta: JSON.stringify({ success: true, summary, key_changes_made: [], key_learnings: [] }) } })}\n\n`,
      `data: ${JSON.stringify({ id: "e2", type: "session.execution.succeeded", data: { sessionID: "ses_v2" } })}\n\n`,
    ];

    const expectedAuth = `Basic ${Buffer.from("opencode:real-initial-pw").toString("base64")}`;
    const seenAuthHeaders: Array<string | null> = [];
    let runCount = 0;

    fetchMock.mockImplementation(async (input: unknown, init?: RequestInit) => {
      const url = new URL(String(input)).pathname;
      const method = init?.method ?? "GET";
      if (url === "/global/health") {
        proc.stdout.emit(
          "data",
          Buffer.from(
            "server password\nnot-a-password\nserver password real-initial-pw\n",
          ),
        );
        return new Response("ok", { status: 200 });
      }
      if (url === "/session" && method === "POST") {
        return new Response("not found", { status: 405 });
      }
      if (url === "/api/session" && method === "POST") {
        runCount += 1;
        seenAuthHeaders.push(new Headers(init?.headers).get("authorization"));
        return jsonResponse({ data: { id: "ses_v2" } });
      }
      if (url === "/api/event") {
        return sseResponse(v2Sse(`run-${runCount}`));
      }
      if (url === "/api/session/ses_v2/prompt" && method === "POST") {
        return jsonResponse({ data: { id: "msg_user" } });
      }
      if (url === "/api/session/ses_v2" && method === "DELETE") {
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    const first = await agent.run("first", "/repo");
    expect(first.output.summary).toBe("run-1");

    // Evict the startup line from the 64KB buffer and emit a decoy password line.
    proc.stdout.emit(
      "data",
      Buffer.from(`${"x".repeat(70 * 1024)}\nserver password fake-later-pw\n`),
    );

    const second = await agent.run("second", "/repo");
    expect(second.output.summary).toBe("run-2");
    expect(seenAuthHeaders).toEqual([expectedAuth, expectedAuth]);
  });

  it("waits at most once per v2 server without a password and exits immediately when already aborted", async () => {
    vi.useFakeTimers();
    try {
      const proc = createMockProcess();
      mockSpawn.mockReturnValue(proc);

      const v2Sse = [
        `data: ${JSON.stringify({ id: "e1", type: "session.text.delta", data: { sessionID: "ses_v2", assistantMessageID: "msg_1", ordinal: 0, delta: '{"success":true,"summary":"no-pw ok","key_changes_made":[],"key_learnings":[]}' } })}\n\n`,
        `data: ${JSON.stringify({ id: "e2", type: "session.execution.succeeded", data: { sessionID: "ses_v2" } })}\n\n`,
      ];

      const abortController = new AbortController();
      let apiSessionCalls = 0;

      fetchMock.mockImplementation(
        async (input: unknown, init?: RequestInit) => {
          const url = new URL(String(input)).pathname;
          const method = init?.method ?? "GET";
          if (url === "/global/health") {
            return new Response("ok", { status: 200 });
          }
          if (url === "/session" && method === "POST") {
            abortController.abort();
            return new Response("not found", { status: 405 });
          }
          if (url === "/api/session" && method === "POST") {
            apiSessionCalls += 1;
            if (init?.signal?.aborted) {
              throw new DOMException("The operation was aborted", "AbortError");
            }
            return jsonResponse({ data: { id: "ses_v2" } });
          }
          if (url === "/api/event") {
            return sseResponse(v2Sse);
          }
          if (url === "/api/session/ses_v2/prompt" && method === "POST") {
            return jsonResponse({ data: { id: "msg_user" } });
          }
          if (url === "/api/session/ses_v2" && method === "DELETE") {
            return new Response(null, { status: 204 });
          }
          throw new Error(`Unexpected fetch: ${method} ${url}`);
        },
      );

      // First run aborts right before POST /api/session enters waitForServerPassword;
      // it must reject without advancing the 2,000 ms timer.
      await expect(
        agent.run("aborted run", "/repo", { signal: abortController.signal }),
      ).rejects.toThrow("Agent was aborted");
      expect(apiSessionCalls).toBe(1);

      // Second run on the same server has no password printed: it waits once (2,000 ms)
      // on /api/session, and all subsequent v2 requests complete without re-stalling.
      const secondRunPromise = agent.run("second run", "/repo");
      await vi.advanceTimersByTimeAsync(2_000);
      const result = await secondRunPromise;

      expect(result.output.summary).toBe("no-pw ok");
    } finally {
      vi.useRealTimers();
    }
  });

  it("logs provider-error and preserves string error payloads for v2 SSE error events", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);
    vi.mocked(appendDebugLog).mockClear();

    const v2ErrorSse = [
      `data: ${JSON.stringify({ id: "e1", type: "session.execution.failed", data: { sessionID: "other-session", error: "ignore me" } })}\n\n`,
      `data: ${JSON.stringify({ id: "e2", type: "session.execution.failed", data: { sessionID: "ses_v2", error: "quota exceeded" } })}\n\n`,
    ];

    fetchMock.mockImplementation(async (input: unknown, init?: RequestInit) => {
      const url = new URL(String(input)).pathname;
      const method = init?.method ?? "GET";
      if (url === "/global/health") {
        proc.stdout.emit("data", Buffer.from("server password pw\n"));
        return new Response("ok", { status: 200 });
      }
      if (url === "/session" && method === "POST") {
        return new Response("not found", { status: 405 });
      }
      if (url === "/api/session" && method === "POST") {
        return jsonResponse({ data: { id: "ses_v2" } });
      }
      if (url === "/api/event") {
        return sseResponse(v2ErrorSse);
      }
      if (url === "/api/session/ses_v2/prompt" && method === "POST") {
        return jsonResponse({ data: { id: "msg_user" } });
      }
      if (url === "/api/session/ses_v2" && method === "DELETE") {
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    await expect(agent.run("test v2 error", "/repo")).rejects.toThrow(
      "OpenCode provider error: quota exceeded",
    );

    expect(vi.mocked(appendDebugLog)).toHaveBeenCalledWith(
      "opencode:stream:provider-error",
      {
        sessionId: "ses_v2",
        type: null,
        code: null,
        message: "quota exceeded",
        retryable: false,
      },
    );
  });

  it("keeps v1 routes when POST /session succeeds with data.id", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ healthy: true, version: "1.3.13" }))
      .mockResolvedValueOnce(jsonResponse({ data: { id: "session-123" } }))
      .mockResolvedValueOnce(
        sseResponse(
          finalAnswerEvents("v1 ok", {
            input: 1,
            output: 1,
            read: 0,
            write: 0,
          }),
        ),
      )
      .mockResolvedValueOnce(promptAsyncResponse())
      .mockResolvedValueOnce(jsonResponse(true));

    const result = await agent.run("test", "/repo");

    expect(result.output.summary).toBe("v1 ok");
    expect(fetchMock.mock.calls.map((c) => String(c[0]))).toEqual([
      "http://127.0.0.1:8765/global/health",
      "http://127.0.0.1:8765/session",
      "http://127.0.0.1:8765/global/event",
      "http://127.0.0.1:8765/session/session-123/prompt_async",
      "http://127.0.0.1:8765/session/session-123",
    ]);
  });

  it("sends v2 location, permissions, and model on POST /api/session and avoids double-counting session.usage.updated", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);

    const v2Agent = new OpenCodeAgent({
      model: "localmock/local-test",
      schema: DEFAULT_AGENT_OUTPUT_SCHEMA,
      fetch: fetchMock as never,
    });

    const v2Sse = [
      `data: ${JSON.stringify({ id: "e1", type: "session.usage.updated", data: { sessionID: "ses_v2", tokens: { input: 120, output: 45, cache: { read: 0, write: 0 } } } })}\n\n`,
      `data: ${JSON.stringify({ id: "e2", type: "session.text.delta", data: { sessionID: "ses_v2", assistantMessageID: "msg_1", ordinal: 0, delta: '{"success":true,"summary":"v2 model ok","key_changes_made":[],"key_learnings":[]}' } })}\n\n`,
      `data: ${JSON.stringify({ id: "e3", type: "session.step.ended", data: { sessionID: "ses_v2", assistantMessageID: "msg_1", tokens: { input: 120, output: 45, cache: { read: 0, write: 0 } } } })}\n\n`,
      `data: ${JSON.stringify({ id: "e4", type: "session.usage.updated", data: { sessionID: "ses_v2", tokens: { input: 240, output: 90, cache: { read: 10, write: 2 } } } })}\n\n`,
      `data: ${JSON.stringify({ id: "e5", type: "session.execution.succeeded", data: { sessionID: "ses_v2" } })}\n\n`,
    ];

    let sessionBody: unknown = null;
    let promptBody: unknown = null;
    fetchMock.mockImplementation(async (input: unknown, init?: RequestInit) => {
      const url = new URL(String(input)).pathname;
      const method = init?.method ?? "GET";
      if (url === "/global/health") {
        proc.stdout.emit("data", Buffer.from("server password pw\n"));
        return new Response("ok", { status: 200 });
      }
      if (url === "/session" && method === "POST") {
        return new Response("not found", { status: 405 });
      }
      if (url === "/api/session" && method === "POST") {
        sessionBody = JSON.parse(String(init?.body));
        return jsonResponse({ data: { id: "ses_v2" } });
      }
      if (url === "/api/event") {
        return sseResponse(v2Sse);
      }
      if (url === "/api/session/ses_v2/prompt" && method === "POST") {
        promptBody = JSON.parse(String(init?.body));
        return jsonResponse({ data: { id: "msg_user" } });
      }
      if (url === "/api/session/ses_v2" && method === "DELETE") {
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    const result = await v2Agent.run("test v2 model", "/repo");

    expect(result.output.summary).toBe("v2 model ok");
    expect(sessionBody).toEqual({
      location: { directory: "/repo" },
      permissions: [{ action: "*", resource: "*", effect: "allow" }],
      model: { providerID: "localmock", id: "local-test" },
    });
    expect(promptBody).toEqual({
      text: expect.stringContaining("test v2 model"),
    });
    expect(promptBody).not.toHaveProperty("model");
    expect(result.usage).toEqual({
      inputTokens: 240,
      outputTokens: 90,
      cacheReadTokens: 10,
      cacheCreationTokens: 2,
    });
  });

  it("does not double-count cumulative session.usage.updated across a v2 continuation turn", async () => {
    const proc = createMockProcess();
    mockSpawn.mockReturnValue(proc);

    let eventCall = 0;
    fetchMock.mockImplementation(async (input: unknown, init?: RequestInit) => {
      const url = new URL(String(input)).pathname;
      const method = init?.method ?? "GET";
      if (url === "/global/health") {
        proc.stdout.emit("data", Buffer.from("server password pw\n"));
        return new Response("ok", { status: 200 });
      }
      if (url === "/session" && method === "POST") {
        return new Response("not found", { status: 405 });
      }
      if (url === "/api/session" && method === "POST") {
        return jsonResponse({ data: { id: "ses_v2" } });
      }
      if (url === "/api/event") {
        eventCall += 1;
        if (eventCall === 1) {
          return sseResponse([
            `data: ${JSON.stringify({ id: "e1", type: "session.step.ended", data: { sessionID: "ses_v2", assistantMessageID: "msg_1", tokens: { input: 100, output: 20, cache: { read: 0, write: 0 } } } })}\n\n`,
            `data: ${JSON.stringify({ id: "e2", type: "session.usage.updated", data: { sessionID: "ses_v2", tokens: { input: 100, output: 20, cache: { read: 0, write: 0 } } } })}\n\n`,
            `data: ${JSON.stringify({ id: "e3", type: "session.execution.succeeded", data: { sessionID: "ses_v2" } })}\n\n`,
          ]);
        }
        return sseResponse([
          `data: ${JSON.stringify({ id: "e4", type: "session.text.ended", data: { sessionID: "ses_v2", assistantMessageID: "msg_2", ordinal: 0, text: '{"success":true,"summary":"continued ok","key_changes_made":[],"key_learnings":[]}' } })}\n\n`,
          `data: ${JSON.stringify({ id: "e5", type: "session.step.ended", data: { sessionID: "ses_v2", assistantMessageID: "msg_2", tokens: { input: 80, output: 15, cache: { read: 0, write: 0 } } } })}\n\n`,
          `data: ${JSON.stringify({ id: "e6", type: "session.usage.updated", data: { sessionID: "ses_v2", tokens: { input: 180, output: 35, cache: { read: 0, write: 0 } } } })}\n\n`,
          `data: ${JSON.stringify({ id: "e7", type: "session.execution.succeeded", data: { sessionID: "ses_v2" } })}\n\n`,
        ]);
      }
      if (url === "/api/session/ses_v2/prompt" && method === "POST") {
        return jsonResponse({ data: { id: "msg_user" } });
      }
      if (url === "/api/session/ses_v2" && method === "DELETE") {
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    const result = await agent.run("empty first turn", "/repo");

    expect(result.output.summary).toBe("continued ok");
    expect(result.usage).toEqual({
      inputTokens: 180,
      outputTokens: 35,
      cacheReadTokens: 0,
      cacheCreationTokens: 0,
    });
  });
});
