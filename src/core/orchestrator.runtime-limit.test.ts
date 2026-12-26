// --max-run-time is a deadline, not just a gate on starting iterations: a
// provider-reported reset (hours away) must never keep the run asleep past it.
// A usage-limit result that arrives after the deadline must end the run without
// starting a wait, and a wait that starts before it must be cut at the deadline.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("./git.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./git.js")>();
  return {
    ...actual,
    commitAll: vi.fn(),
    getBranchCommitCount: vi.fn(() => 0),
    getCurrentBranch: vi.fn(() => "gnhf/run-abc"),
    getHeadCommit: vi.fn(() => "head123"),
    pushCurrentBranch: vi.fn(),
    resetHard: vi.fn(),
  };
});

vi.mock("./run.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./run.js")>();
  return { ...actual, appendNotes: vi.fn() };
});

vi.mock("./debug-log.js", () => ({
  appendDebugLog: vi.fn(),
  initDebugLog: vi.fn(),
  serializeError: vi.fn((err: unknown) =>
    err instanceof Error
      ? { name: err.name, message: err.message }
      : { value: String(err) },
  ),
}));

vi.mock("../templates/iteration-prompt.js", () => ({
  buildIterationPrompt: vi.fn(() => "iteration prompt"),
}));

import { appendDebugLog } from "./debug-log.js";
import { Orchestrator } from "./orchestrator.js";
import { RateLimitAgentError, type Agent } from "./agents/types.js";
import type { Config } from "./config.js";
import type { RunInfo } from "./run.js";

const mockAppendDebugLog = vi.mocked(appendDebugLog);

const config: Config = {
  agent: "claude",
  agentPathOverride: {},
  agentModel: {},
  agentArgsOverride: {},
  acpRegistryOverrides: {},
  maxConsecutiveFailures: 3,
  preventSleep: true,
} as Config;

const runInfo: RunInfo = {
  runId: "run-abc",
  runDir: "/repo/.gnhf/runs/run-abc",
  promptPath: "/repo/.gnhf/runs/run-abc/prompt.md",
  notesPath: "/repo/.gnhf/runs/run-abc/notes.md",
  schemaPath: "/repo/.gnhf/runs/run-abc/output-schema.json",
  logPath: "/repo/.gnhf/runs/run-abc/gnhf.log",
  baseCommit: "base123",
  baseCommitPath: "/repo/.gnhf/runs/run-abc/base-commit",
  stopWhenPath: "/repo/.gnhf/runs/run-abc/stop-when",
  stopWhen: undefined,
  commitMessagePath: "/repo/.gnhf/runs/run-abc/commit-message",
  commitMessage: undefined,
} as RunInfo;

function waitStarts(): string[] {
  return mockAppendDebugLog.mock.calls
    .map(([event]) => String(event))
    .filter((event) => event.endsWith(":wait:start"));
}

describe("a run never waits past its runtime limit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("ends with the runtime-limit reason when the agent is rate-limited after the deadline", async () => {
    const resumeAt = new Date(Date.now() + 5 * 60 * 60_000);
    const agent: Agent = {
      name: "claude",
      run: vi.fn(async () => {
        // The attempt runs past the 30s deadline, then the provider rejects it.
        vi.advanceTimersByTime(60_000);
        throw new RateLimitAgentError(
          "claude usage limit reached",
          "claude exited with code 1: usage limit",
          resumeAt,
        );
      }),
    };
    const orchestrator = new Orchestrator(
      config,
      agent,
      runInfo,
      "ship it",
      "/repo",
      0,
      { maxRunTimeMs: 30_000 },
    );
    const abort = vi.fn();
    orchestrator.on("abort", abort);

    const startPromise = orchestrator.start();
    // Let the loop settle without moving the clock: a correct run has already
    // ended; a run in the usage-window wait is still sleeping.
    await vi.advanceTimersByTimeAsync(0);

    expect(waitStarts()).toEqual([]);
    expect(orchestrator.getState().status).not.toBe("waiting");
    expect(abort).toHaveBeenCalledWith("max run time reached (30000ms)");
    expect(agent.run).toHaveBeenCalledTimes(1);
    await startPromise;
  });

  it("does not sleep past the deadline when a usage-window wait starts before it", async () => {
    const resumeAt = new Date(Date.now() + 5 * 60 * 60_000);
    const agent: Agent = {
      name: "claude",
      run: vi.fn(async () => {
        vi.advanceTimersByTime(10_000);
        throw new RateLimitAgentError(
          "claude usage limit reached",
          "claude exited with code 1: usage limit",
          resumeAt,
        );
      }),
    };
    const orchestrator = new Orchestrator(
      config,
      agent,
      runInfo,
      "ship it",
      "/repo",
      0,
      { maxRunTimeMs: 60_000 },
    );
    const abort = vi.fn();
    orchestrator.on("abort", abort);

    const startPromise = orchestrator.start();
    // Move the clock just past the deadline, far short of the 5h reset.
    await vi.advanceTimersByTimeAsync(60_000);

    expect(abort).toHaveBeenCalledWith("max run time reached (60000ms)");
    expect(agent.run).toHaveBeenCalledTimes(1);
    await startPromise;
  });
});
