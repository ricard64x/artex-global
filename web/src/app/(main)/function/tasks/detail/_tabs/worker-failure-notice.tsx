"use client";

import { useLocale } from "next-intl";

import { recentToolFailures } from "@/lib/recent-tool-failures";

export function WorkerFailureNotice({
  activity,
  live,
}: {
  activity: Parameters<typeof recentToolFailures>[0];
  live: boolean;
}) {
  const es = useLocale().startsWith("es");
  const { checked, failures, warn } = recentToolFailures(activity);
  if (!live || !warn) return null;
  return (
    <div role="alert" className="border-destructive/50 bg-muted mx-4 my-2 rounded-md border p-3 text-sm">
      <p className="font-medium">
        {es ? "Errores repetidos: se recomienda pausar la tarea" : "Repeated errors: pause the task"}
      </p>
      <p>
        {es ? "Resultados fallidos recientes" : "Recent failed results"}: {failures}/{checked}.
      </p>
      <p>
        {es
          ? "Conserve las evidencias y revise los errores antes de continuar. Esta alerta no detiene el Worker."
          : "Preserve evidence and review errors before continuing. This alert does not stop the Worker."}
      </p>
    </div>
  );
}
