import { describe, expect, it } from "vitest";

import { executiveSummary, MAX_REPORT_BYTES, parseReviewReport, reviewCounts } from "./cyberstrike-review";

describe("CyberStrike normalized review", () => {
  it("sorts severity and preserves unknown status without fabricating CVSS", () => {
    const rows = parseReviewReport(
      JSON.stringify({
        findings: [
          { title: "A", severity: "invalid", cvss: 12 },
          { title: "B", severity: "HIGH", cvss: 8.1 },
        ],
      }),
    );
    expect(rows[0].severity).toBe("high");
    expect(rows[0].cvss).toBe(8.1);
    expect(rows[1].severity).toBe("unknown");
    expect(rows[1].cvss).toBeNull();
    expect(reviewCounts(rows).unknown).toBe(1);
  });

  it("rejects malformed, oversized and untitled reports", () => {
    expect(() => parseReviewReport("{")).toThrow();
    expect(() => parseReviewReport("{}")).toThrow();
    expect(() => parseReviewReport(JSON.stringify([{ severity: "high" }]))).toThrow();
    expect(() => parseReviewReport(" ".repeat(MAX_REPORT_BYTES + 1))).toThrow();
  });

  it("does not include raw report fields or private values in aggregate AI summary", () => {
    const rows = parseReviewReport(
      JSON.stringify([
        {
          title: "Synthetic example",
          asset: "private.example",
          evidence_summary: "Example secret",
          raw_request: "not retained",
        },
      ]),
    );
    expect(rows[0]).not.toHaveProperty("raw_request");
    expect(executiveSummary(rows)).not.toContain("private.example");
    expect(executiveSummary(rows)).not.toContain("Example secret");
  });
});
