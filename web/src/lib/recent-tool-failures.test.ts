import { describe, expect, it } from "vitest";

import { recentToolFailures } from "./recent-tool-failures";

describe("recent tool failures", () => {
  it("warns after three failed tool results even with a successful read", () => {
    expect(
      recentToolFailures([
        { seq: 1, kind: "tool_result", is_error: true },
        { seq: 2, kind: "tool_result", is_error: true },
        { seq: 3, kind: "tool_result", is_error: false },
        { seq: 4, kind: "tool_result", is_error: true },
      ]),
    ).toEqual({ checked: 4, failures: 3, warn: true });
  });
  it("does not count duplicate results or non-result events", () => {
    expect(
      recentToolFailures([
        { seq: 1, kind: "tool_result", is_error: true },
        { seq: 1, kind: "tool_result", is_error: true },
        { seq: 2, kind: "text", is_error: true },
      ]),
    ).toEqual({ checked: 1, failures: 1, warn: false });
  });
  it("only evaluates the latest ten results", () => {
    const items = Array.from({ length: 15 }, (_, i) => ({
      seq: i,
      kind: "tool_result",
      is_error: i < 5,
    }));
    expect(recentToolFailures(items)).toEqual({ checked: 10, failures: 0, warn: false });
  });
});
