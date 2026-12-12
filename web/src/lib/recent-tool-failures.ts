type ToolActivity = { seq: number; kind: string; is_error?: boolean };

export function recentToolFailures(items: readonly ToolActivity[]) {
  const seen = new Set<number>();
  let checked = 0;
  let failures = 0;
  for (let i = items.length - 1; i >= 0 && checked < 10; i--) {
    const item = items[i];
    if (item.kind !== "tool_result" || seen.has(item.seq)) continue;
    seen.add(item.seq);
    checked++;
    if (item.is_error === true) failures++;
  }
  return { checked, failures, warn: failures >= 3 };
}
