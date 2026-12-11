"use client";

import { type ChangeEvent, useState } from "react";

import {
  executiveSummary,
  MAX_REPORT_BYTES,
  parseReviewReport,
  type ReviewFinding,
  reviewCounts,
  severities,
} from "@/lib/cyberstrike-review";

const labels = {
  critical: "Crítica",
  high: "Alta",
  medium: "Media",
  low: "Baja",
  info: "Informativa",
  unknown: "Sin clasificar",
};
const example = {
  findings: [
    {
      title: "Configuración de seguridad pendiente",
      asset: "laboratorio.example",
      severity: "medium",
      cvss: 5.3,
      cwe: "CWE-16",
      description: "Ejemplo ficticio de control de configuración.",
      evidence_summary: "Revisión documental; sin datos reales.",
      remediation: "Revisar configuración y validar con el responsable.",
      status: "Pendiente",
    },
  ],
};

export default function CyberstrikeReviewPage() {
  const [rows, setRows] = useState<ReviewFinding[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const [source, setSource] = useState("");
  const counts = reviewCounts(rows);
  const visible = rows.filter(
    (r) =>
      (filter === "all" || filter === r.severity) &&
      [r.title, r.asset, r.cve, r.cwe].join(" ").toLowerCase().includes(query.toLowerCase()),
  );

  function load(raw: string, name: string) {
    setError("");
    setNotice("");
    setRows([]);
    setLoaded(false);
    setSource("");
    try {
      setRows(parseReviewReport(raw));
      setLoaded(true);
      setSource(name);
      setFilter("all");
      setQuery("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Informe inválido.");
    }
  }

  function onFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > MAX_REPORT_BYTES) {
      setRows([]);
      setLoaded(false);
      setError("El informe supera 2 MB.");
      return;
    }
    void f.text().then(
      (raw) => load(raw, f.name),
      () => {
        setRows([]);
        setLoaded(false);
        setError("No fue posible leer el archivo.");
      },
    );
  }

  function exportJson() {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            findings: visible.map((r) => ({
              title: r.title,
              asset: r.asset,
              severity: r.severity,
              cvss: r.cvss,
              cve: r.cve,
              cwe: r.cwe,
              description: r.description,
              evidence_summary: r.evidenceSummary,
              remediation: r.remediation,
              status: r.status,
            })),
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "nandutest-revision.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function copySummary() {
    if (!navigator.clipboard) {
      setNotice("Selecciona y copia el resumen manualmente.");
      return;
    }
    void navigator.clipboard.writeText(executiveSummary(rows)).then(
      () => setNotice("Resumen copiado."),
      () => setNotice("Selecciona y copia el resumen manualmente."),
    );
  }

  return (
    <main className="mx-auto max-w-6xl space-y-5 p-6">
      <header>
        <h1 className="font-semibold text-2xl">CyberStrike · Revisión de informes</h1>
        <p className="text-muted-foreground text-sm">
          Importa resultados autorizados ya recopilados. Vista local, sin ejecutar pruebas ni enviar información a terceros.
        </p>
      </header>
      <section className="space-y-3 rounded-lg border p-4">
        <h2 className="font-semibold">1. Cargar informe normalizado</h2>
        <p className="text-sm">
          JSON de hasta 2 MB y 1.000 hallazgos. No incluir credenciales, datos personales, solicitudes completas ni contenido
          sensible.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <input
            aria-label="Cargar informe JSON"
            type="file"
            accept=".json,application/json"
            onChange={onFile}
            className="max-w-full text-sm"
          />
          <button
            type="button"
            className="rounded border px-3 py-2 text-sm"
            onClick={() => load(JSON.stringify(example), "Ejemplo ficticio")}
          >
            Probar con ejemplo
          </button>
        </div>
        <details className="text-sm">
          <summary>Ver formato de importación</summary>
          <pre className="mt-2 overflow-auto whitespace-pre-wrap rounded border p-3">
            {JSON.stringify(example, null, 2)}
          </pre>
        </details>
        {error && <p role="alert" className="text-red-600 text-sm">{error}</p>}
        {loaded && (
          <p className="text-sm">
            Informe cargado: {source} · {rows.length} registros. Criticidad declarada por la fuente; no verificada.
          </p>
        )}
      </section>
      {loaded && (
        <>
          <section className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6" aria-label="Resumen de criticidad">
            {severities.map((s) => (
              <button
                type="button"
                key={s}
                className="rounded-lg border p-3 text-left"
                aria-pressed={filter === s}
                onClick={() => setFilter(filter === s ? "all" : s)}
              >
                <span className="text-sm">{labels[s]}</span>
                <div className="font-semibold text-2xl">{counts[s]}</div>
              </button>
            ))}
          </section>
          <section className="space-y-3 rounded-lg border p-4">
            <h2 className="font-semibold">2. Revisar hallazgos</h2>
            <div className="flex flex-wrap gap-2">
              <input
                aria-label="Buscar"
                placeholder="Título, activo, CVE o CWE"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="rounded border bg-background p-2 text-sm"
              />
              <select
                aria-label="Criticidad"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                className="rounded border bg-background p-2 text-sm"
              >
                <option value="all">Todas</option>
                {severities.map((s) => (
                  <option key={s} value={s}>
                    {labels[s]}
                  </option>
                ))}
              </select>
              <button type="button" className="rounded border px-3 text-sm" onClick={exportJson}>
                Exportar selección
              </button>
            </div>
            <p className="text-muted-foreground text-sm">{visible.length} hallazgos visibles</p>
            {visible.map((r, i) => (
              <details key={i} className="rounded border p-3">
                <summary className="cursor-pointer font-medium">
                  {labels[r.severity]} · {r.title} · {r.asset || "Activo sin informar"}
                </summary>
                <dl className="mt-3 space-y-2 text-sm">
                  {Object.entries({
                    CVSS: r.cvss === null ? "No informado" : String(r.cvss),
                    CVE: r.cve,
                    CWE: r.cwe,
                    Estado: r.status,
                    Descripción: r.description,
                    "Evidencia resumida": r.evidenceSummary,
                    Remediación: r.remediation,
                  }).map(([k, v]) => (
                    <div key={k}>
                      <dt className="font-medium">{k}</dt>
                      <dd className="whitespace-pre-wrap break-words">{v || "No informado"}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            ))}
          </section>
          <section className="space-y-2 rounded-lg border p-4">
            <h2 className="font-semibold">3. Resumen para revisión con IA</h2>
            <p className="text-sm">Solo métricas agregadas; no se transmite el informe ni se invoca una IA automáticamente.</p>
            <pre className="whitespace-pre-wrap text-sm">{executiveSummary(rows)}</pre>
            <button type="button" className="rounded border px-3 py-2 text-sm" onClick={copySummary}>
              Copiar resumen para IA
            </button>
            {notice && <p role="status" className="text-sm">{notice}</p>}
          </section>
        </>
      )}
    </main>
  );
}
