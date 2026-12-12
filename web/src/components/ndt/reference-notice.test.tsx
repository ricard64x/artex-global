import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Transcript } from "@/components/transcript";
import { latestReferenceIssue, rejectedReference } from "@/lib/reference-diagnostics";
import type { Activity } from "@/lib/types";

import es from "../../../messages/es.json";
import { ReferenceNotice } from "./reference-notice";

const output =
  "parent_id 60 不存在于本任务或直接关联任务：parent_ids 必须是已存在的【事实(fact)/发现(finding)】节点 id";
const row: Activity = Object.freeze({
  seq: 123,
  kind: "tool_result",
  ts: "",
  worker: "planner",
  tool: "add_intent",
  summary: output,
  is_error: true,
});

afterEach(cleanup);

describe("missing reference diagnostics", () => {
  it("reads an identifier without losing precision or rewriting the event", () => {
    expect(rejectedReference(row)).toBe("60");
    expect(rejectedReference({ ...row, summary: "", detail: output.replace("60", "9007199254740993") })).toBe(
      "9007199254740993",
    );
    expect(row.summary).toBe(output);
  });

  it("ignores unrelated errors, user input and successful results", () => {
    expect(rejectedReference({ ...row, summary: "parent_id 60: connection lost" })).toBeUndefined();
    expect(rejectedReference({ ...row, kind: "tool_use" }, output)).toBeUndefined();
    expect(rejectedReference({ ...row, kind: "user" })).toBeUndefined();
    expect(rejectedReference({ ...row, is_error: false })).toBeUndefined();
  });

  it("counts only the latest rejected ID across out-of-order history and live duplicates", () => {
    const other = { ...row, seq: 120, summary: output.replace("60", "61") };
    const inherited = { ...row, seq: 126, inherited: true };
    expect(latestReferenceIssue([row, other, row, inherited, { ...row, seq: 110 }])).toEqual({
      id: "60",
      count: 2,
      seq: 123,
    });
  });

  it("counts a lazy reference once and drops it when its failed event leaves the session", () => {
    const cached = { 123: "60" };
    expect(latestReferenceIssue([{ ...row, summary: "Error" }], cached)).toEqual({ id: "60", seq: 123, count: 1 });
    expect(latestReferenceIssue([row, row], cached)?.count).toBe(1);
    expect(latestReferenceIssue([{ ...row, is_error: false }], cached)).toBeUndefined();
    expect(latestReferenceIssue([], cached)).toBeUndefined();
  });

  it("automatically displays one Spanish notice, then removes it for a clean session", () => {
    const view = (activity: Activity[]) => (
      <NextIntlClientProvider locale="es" messages={es} timeZone="UTC">
        <ReferenceNotice activity={activity} />
      </NextIntlClientProvider>
    );
    const { rerender } = render(view([row]));
    expect(screen.getByRole("status")).toHaveTextContent("No se encontró el hecho o hallazgo #60");
    expect(screen.getByRole("status")).toHaveTextContent("Un rechazo");
    rerender(view([row, { ...row, seq: 125 }]));
    expect(screen.getByRole("status")).toHaveTextContent("2 rechazos");
    expect(screen.getByRole("status")).toHaveTextContent("#125");
    expect(screen.getByRole("status")).not.toHaveTextContent(output);
    rerender(view([]));
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("labels failures before expansion without requesting private detail", () => {
    const fetchDetail = vi.fn();
    render(
      <NextIntlClientProvider locale="es" messages={es} timeZone="UTC">
        <Transcript activity={[row]} fetchDetail={fetchDetail} />
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole("button")).toHaveTextContent("Referencia #60 rechazada");
    expect(fetchDetail).not.toHaveBeenCalled();
  });

  it("also recognizes lazy output while retaining the complete raw audit record", async () => {
    const fetchDetail = vi.fn().mockResolvedValue(output);
    render(
      <NextIntlClientProvider locale="es" messages={es} timeZone="UTC">
        <Transcript activity={[{ ...row, summary: "Error" }]} fetchDetail={fetchDetail} />
      </NextIntlClientProvider>,
    );
    fireEvent.click(screen.getByRole("button"));
    expect(await screen.findByText(/No se encontró el hecho o hallazgo #60/)).toBeInTheDocument();
    expect(screen.getByText(/parent_id 60/)).toHaveTextContent(output);
    expect(fetchDetail).toHaveBeenCalledTimes(1);
    expect(fetchDetail).toHaveBeenCalledWith(row.seq);
  });
});
