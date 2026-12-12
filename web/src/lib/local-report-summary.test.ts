import { describe, expect, it } from "vitest";

import { summarizeLocalReport } from "./local-report-summary";

describe("local report summary", () => {
  it("separates a single missing configuration error from findings", () => {
    expect(
      summarizeLocalReport(JSON.stringify({ intent_id: 222, evidence: "ENOENT: open config.json" })),
    ).toEqual({
      records: 1,
      configurationErrors: 1,
      reportedFindings: 0,
      reviewStatus: "operational_error_reported",
    });
  });
  it("counts imported findings without verifying them", () => {
    expect(summarizeLocalReport('{"findings":[{},{"evidence":"ENOENT config.json"}]}')).toEqual({
      records: 2,
      configurationErrors: 1,
      reportedFindings: 1,
      reviewStatus: "operational_error_reported",
    });
  });
  it("never labels an empty report as successful", () => {
    expect(summarizeLocalReport('{"findings":[]}')).toEqual({
      records: 0,
      configurationErrors: 0,
      reportedFindings: 0,
      reviewStatus: "unverified",
    });
  });
  it("accepts SARIF and rejects malformed input", () => {
    expect(summarizeLocalReport('{"version":"2.1.0","runs":[{"results":[{}]}]}').reportedFindings).toBe(1);
    expect(() => summarizeLocalReport('{"findings":null}')).toThrow();
  });
});
