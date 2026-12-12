#!/usr/bin/env python3
"""Offline summary of imported security reports. Never invokes a scanner."""
import argparse
import collections
import hashlib
import json
import pathlib
import sys

MAX_BYTES = 10 * 1024 * 1024
MAX_FINDINGS = 10000
LEVELS = {"critical": "critical", "high": "high", "medium": "medium",
          "low": "low", "info": "info", "informational": "info",
          "error": "high", "warning": "medium", "note": "info"}

def obj(value):
    if not isinstance(value, dict):
        raise ValueError("Se esperaba un objeto JSON")
    return value

def arr(value):
    if not isinstance(value, list):
        raise ValueError("Se esperaba una lista JSON")
    return value

def summarize(raw):
    if len(raw) > MAX_BYTES:
        raise ValueError("El archivo supera 10 MiB")
    doc = obj(json.loads(raw))
    counts = collections.Counter()
    diagnostics = collections.Counter()
    total = 0

    def add(item, sarif=False):
        nonlocal total
        item = obj(item)
        total += 1
        if total > MAX_FINDINGS:
            raise ValueError("Demasiados registros")
        if not sarif:
            evidence = item.get("evidence")
            if isinstance(evidence, str) and "ENOENT" in evidence and "config.json" in evidence:
                diagnostics["CONFIG_NOT_FOUND"] += 1
                return
        level = item.get("level" if sarif else "severity", "")
        level = level.lower().strip() if isinstance(level, str) else ""
        counts[LEVELS.get(level, "unknown")] += 1

    if doc.get("version") == "2.1.0" and "runs" in doc:
        kind = "sarif-2.1.0"
        for run in arr(doc["runs"]):
            for result in arr(obj(run).get("results", [])):
                add(result, sarif=True)
    elif "findings" in doc:
        kind = "generic-json"
        for finding in arr(doc["findings"]):
            add(finding)
    elif isinstance(doc.get("evidence"), str) and "ENOENT" in doc["evidence"] and "config.json" in doc["evidence"]:
        kind = "operational-error-json"
        add(doc)
    else:
        raise ValueError("Formato no reconocido: SARIF 2.1.0, JSON con findings o error operativo reconocido")

    return {"schema": "offline-report-summary-v1", "format": kind,
            "sha256": hashlib.sha256(raw).hexdigest(),
            "records": total, "findings": sum(counts.values()),
            "by_severity": dict(sorted(counts.items())),
            "operational_errors": dict(sorted(diagnostics.items())),
            "verification": "imported_unverified"}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", type=pathlib.Path)
    args = parser.parse_args()
    try:
        with args.report.open("rb") as stream:
            summary = summarize(stream.read(MAX_BYTES + 1))
        print(json.dumps(summary, ensure_ascii=False, indent=2))
        return 0
    except (OSError, ValueError, RecursionError) as exc:
        print("Importación rechazada: " + str(exc), file=sys.stderr)
        return 2

if __name__ == "__main__":
    sys.exit(main())
