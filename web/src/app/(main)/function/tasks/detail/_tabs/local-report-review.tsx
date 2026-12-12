"use client";

import * as React from "react";

import { useLocale } from "next-intl";

import { MAX_REPORT_BYTES, summarizeLocalReport } from "@/lib/local-report-summary";

export function LocalReportReview() {
  const es = useLocale().startsWith("es");
  const [summary, setSummary] = React.useState<ReturnType<typeof summarizeLocalReport> | null>(null);
  const [status, setStatus] = React.useState<"idle" | "loading" | "error">("idle");
  const generation = React.useRef(0);
  async function read(file: File | undefined) {
    const id = ++generation.current;
    setSummary(null);
    setStatus("idle");
    if (!file) return;
    setStatus("loading");
    try {
      if (file.size > MAX_REPORT_BYTES) throw new Error("size");
      const result = summarizeLocalReport(await file.text());
      if (id !== generation.current) return;
      setSummary(result);
      setStatus("idle");
    } catch {
      if (id === generation.current) setStatus("error");
    }
  }
  const errorLabel = es ? "Estado del reporte: error operativo informado" : "Report status: operational error reported";
  const unverifiedLabel = es ? "Estado del reporte: no verificado" : "Report status: unverified";
  return (
    <section className="mt-4 space-y-2 rounded-md border p-4 text-sm">
      <h3 className="font-medium">{es ? "Revisión local de reportes JSON/SARIF" : "Local JSON/SARIF report review"}</h3>
      <p className="text-muted-foreground">
        {es
          ? "Solo lectura en este navegador. No inicia tareas, no envía archivos y no verifica hallazgos ni cobertura."
          : "Read-only in this browser. No tasks are started, no files are uploaded, and neither findings nor coverage are verified."}
      </p>
      <input
        aria-label={es ? "Seleccionar reporte local" : "Select local report"}
        type="file"
        accept=".json,.sarif,application/json"
        onChange={(event) => {
          void read(event.currentTarget.files?.[0]);
        }}
      />
      {status === "loading" && <p role="status">{es ? "Leyendo reporte…" : "Reading report…"}</p>}
      {status === "error" && (
        <p role="alert">
          {es
            ? "Reporte inválido o demasiado grande (máx. 10 MiB / 10.000 registros)."
            : "Invalid or oversized report (max. 10 MiB / 10,000 records)."}
        </p>
      )}
      {summary && (
        <div role="status" className="space-y-1">
          <p className="font-medium">
            {summary.reviewStatus === "operational_error_reported" ? errorLabel : unverifiedLabel}
          </p>
          <p>
            {es ? "Registros leídos" : "Records read"}: {summary.records}
          </p>
          <p>
            {es ? "Hallazgos reportados (no verificados)" : "Reported findings (unverified)"}:{" "}
            {summary.reportedFindings}
          </p>
          <p>
            {es ? "Errores operativos CONFIG_NOT_FOUND" : "CONFIG_NOT_FOUND operational errors"}:{" "}
            {summary.configurationErrors}
          </p>
          <p className="text-muted-foreground">
            {es
              ? "Cobertura: no determinada. Cero hallazgos no demuestra ausencia de vulnerabilidades."
              : "Coverage: undetermined. Zero findings do not establish the absence of vulnerabilities."}
          </p>
        </div>
      )}
    </section>
  );
}
