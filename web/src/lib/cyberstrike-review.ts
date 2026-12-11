// Local review of normalized, already collected assessment results.
export const severities = ["critical", "high", "medium", "low", "info", "unknown"] as const;
export type Severity = (typeof severities)[number];

export interface ReviewFinding {
  title: string;
  asset: string;
  severity: Severity;
  cvss: number | null;
  cve: string;
  cwe: string;
  description: string;
  evidenceSummary: string;
  remediation: string;
  status: string;
}

const fields = (v: unknown, max = 2000) => (typeof v === "string" ? v.trim().slice(0, max) : "");
export const MAX_REPORT_BYTES = 2 * 1024 * 1024;

export function parseReviewReport(raw: string): ReviewFinding[] {
  if (new TextEncoder().encode(raw).length > MAX_REPORT_BYTES) throw new Error("El informe supera 2 MB.");
  const data: unknown = JSON.parse(raw);
  let rows: unknown = null;
  if (Array.isArray(data)) rows = data;
  else if (data && typeof data === "object" && "findings" in data) rows = data.findings;
  if (!Array.isArray(rows) || rows.length > 1000) throw new Error("Se requiere un arreglo findings de hasta 1000 registros.");
  return rows
    .map((row: unknown, i: number) => {
      if (!row || typeof row !== "object" || Array.isArray(row)) throw new Error("Hallazgo inválido: " + (i + 1));
      const r = row as Record<string, unknown>;
      const title = fields(r.title ?? r.name, 200);
      if (!title) throw new Error("Falta el título del hallazgo " + (i + 1));
      const severity = fields(r.severity, 30).toLowerCase() as Severity;
      const cvss =
        typeof r.cvss === "number" && Number.isFinite(r.cvss) && r.cvss >= 0 && r.cvss <= 10 ? r.cvss : null;
      return {
        title,
        asset: fields(r.asset, 250),
        severity: severities.includes(severity) ? severity : ("unknown" as const),
        cvss,
        cve: fields(r.cve, 120),
        cwe: fields(r.cwe, 120),
        description: fields(r.description),
        evidenceSummary: fields(r.evidence_summary),
        remediation: fields(r.remediation),
        status: fields(r.status, 80) || "Pendiente de revisión",
      };
    })
    .sort((a, b) => severities.indexOf(a.severity) - severities.indexOf(b.severity));
}

export function reviewCounts(rows: ReviewFinding[]): Record<Severity, number> {
  const counts: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0, info: 0, unknown: 0 };
  for (const row of rows) counts[row.severity]++;
  return counts;
}

export function executiveSummary(rows: ReviewFinding[]): string {
  const c = reviewCounts(rows);
  return [
    "Informe de revisión de seguridad — datos importados, sin validación independiente",
    "Total: " + rows.length,
    ...severities.map((s) => s + ": " + c[s]),
    "Solicitar a la IA únicamente priorización defensiva, responsables, mitigaciones y criterios de cierre. No ejecutar acciones ni inferir datos ausentes.",
  ].join("\n");
}
