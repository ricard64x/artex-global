import { MAX_REPORT_BYTES, summarizeLocalReport } from "./local-report-summary.js";

const byId = (id) => document.getElementById(id);
let generation = 0;
byId("report").addEventListener("change", async (event) => {
  const id = ++generation;
  byId("summary").hidden = true;
  byId("status").textContent = "";
  const file = event.currentTarget.files[0];
  if (!file) return;
  try {
    if (file.size > MAX_REPORT_BYTES) throw new Error("size");
    byId("status").textContent = "Leyendo reporte...";
    const result = summarizeLocalReport(await file.text());
    if (generation !== id) return;
    byId("records").textContent = String(result.records);
    byId("findings").textContent = String(result.reportedFindings);
    byId("errors").textContent = String(result.configurationErrors);
    byId("review").textContent = result.reviewStatus === "operational_error_reported"
      ? "Error operativo informado" : "No verificado";
    byId("summary").hidden = false;
    byId("status").textContent = "Reporte leído localmente.";
  } catch {
    if (generation === id) byId("status").textContent = "Reporte inválido o fuera de los límites admitidos.";
  }
});
