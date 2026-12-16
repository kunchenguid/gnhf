import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const readNormalized = (url: URL) =>
  readFileSync(url, "utf-8").replace(/\r\n/g, "\n");

const golden = readNormalized(
  new URL("./bootstrap-config.golden.yml", import.meta.url),
);

describe("bootstrap config golden template", () => {
  it("documents the bootstrap defaults under Configuration in the reference", () => {
    const reference = readNormalized(
      new URL("../../docs/reference.md", import.meta.url),
    );
    const block = reference.match(
      /## Configuration[\s\S]*?```yaml\n([\s\S]*?)```/,
    );
    expect(
      block,
      "docs/reference.md must contain a yaml block under ## Configuration",
    ).not.toBeNull();
    expect(block?.[1]).toBe(golden);
  });
});
