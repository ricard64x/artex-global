import type { Activity } from "./types";

// Only classify the server's missing-reference error. Never infer a failure from
// command arguments or expose arbitrary tool output in a session notification.
export function missingReference(text?: string) {
  return text?.slice(0, 512).match(/\bparent_id\s+(-?\d{1,20})\s+不存在于本任务或直接关联任务/u)?.[1];
}

export function rejectedReference(row?: Activity, loadedOutput?: string) {
  if (row?.kind !== "tool_result" || !row.is_error) return undefined;
  return missingReference(loadedOutput) ?? missingReference(row.detail) ?? missingReference(row.summary);
}

// The session can contain history and live copies of the same event. Counts are
// scoped to loaded events, never to the entire task or to inherited sessions.
export type ReferenceIds = Readonly<Record<number, string>>;

export function latestReferenceIssue(rows: readonly Activity[], loadedIds?: ReferenceIds) {
  const counts = new Map<string, number>();
  const seen = new Set<number>();
  let latest: { id: string; seq: number } | undefined;
  for (const row of rows) {
    if (row.inherited || row.kind !== "tool_result" || !row.is_error || seen.has(row.seq)) continue;
    const id = loadedIds?.[row.seq] ?? rejectedReference(row);
    if (!id) continue;
    seen.add(row.seq);
    counts.set(id, (counts.get(id) ?? 0) + 1);
    if (!latest || row.seq > latest.seq) latest = { id, seq: row.seq };
  }
  return latest && { ...latest, count: counts.get(latest.id) ?? 1 };
}
