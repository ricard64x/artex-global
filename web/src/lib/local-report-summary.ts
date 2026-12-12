export const MAX_REPORT_BYTES = 10 * 1024 * 1024;
export const MAX_REPORT_RECORDS = 10000;

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid");
  return value as Record<string, unknown>;
}

function list(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Error("invalid");
  return value;
}

function configMissing(item: Record<string, unknown>): boolean {
  return (
    typeof item.evidence === "string" &&
    item.evidence.includes("ENOENT") &&
    item.evidence.includes("config.json")
  );
}

export function summarizeLocalReport(text: string) {
  if (new TextEncoder().encode(text).length > MAX_REPORT_BYTES) throw new Error("size");
  const input = record(JSON.parse(text));
  let records = 0;
  let configurationErrors = 0;
  let reportedFindings = 0;
  function add(value: unknown, sarif = false) {
    if (++records > MAX_REPORT_RECORDS) throw new Error("size");
    const item = record(value);
    if (!sarif && configMissing(item)) configurationErrors++;
    else reportedFindings++;
  }
  if (input.version === "2.1.0" && "runs" in input) {
    for (const run of list(input.runs)) {
      for (const result of list(record(run).results ?? [])) add(result, true);
    }
  } else if ("findings" in input) {
    for (const item of list(input.findings)) add(item);
  } else if (configMissing(input)) {
    add(input);
  } else {
    throw new Error("invalid");
  }
  const reviewStatus = configurationErrors > 0 ? "operational_error_reported" : "unverified";
  return { records, configurationErrors, reportedFindings, reviewStatus };
}
