import { ShieldAlertIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { latestReferenceIssue, type ReferenceIds } from "@/lib/reference-diagnostics";
import type { Activity } from "@/lib/types";

export function ReferenceNotice({ activity, loadedIds }: { activity: readonly Activity[]; loadedIds?: ReferenceIds }) {
  const t = useTranslations("transcript.reference");
  const issue = latestReferenceIssue(activity, loadedIds);
  if (!issue) return null;
  return (
    <div role="status" className="flex items-start gap-2 border-b bg-amber-500/10 px-4 py-2 text-xs">
      <ShieldAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-400" />
      <div className="min-w-0 break-words">
        <p className="font-medium">{t("missing", { id: issue.id })}</p>
        <p className="mt-0.5 text-muted-foreground">{t("history", { count: issue.count, seq: String(issue.seq) })}</p>
      </div>
    </div>
  );
}
