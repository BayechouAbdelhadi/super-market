import { describe, expect, it } from "vitest";
import { runRunnableTool } from "@anthropic-ai/sdk/lib/tools/BetaRunnableTool";
import type { BetaToolUseBlock } from "@anthropic-ai/sdk/resources/beta";
import { checkOpening, checkOpeningTool } from "@/lib/support/tools/check-opening";
import type { OpeningHours } from "@/lib/store/opening-hours";

const day = [{ open: "08:30", close: "20:00" }];
const hours: OpeningHours = {
  weekly: { 0: [{ open: "09:00", close: "13:00" }], 1: day, 2: day, 3: day, 4: day, 5: day, 6: [] },
  closures: [{ id: "c1", startDate: "2026-12-25", endDate: "2026-12-25", reason: "Noël" }],
};

describe("checkOpening", () => {
  it("gives the hours of a normal day", () => {
    expect(checkOpening("2026-12-18", hours)).toEqual({
      date: "2026-12-18",
      weekday: "Vendredi",
      open: true,
      hours: "8h30 – 20h",
      closure: null,
    });
  });

  it("says closed on a day with no opening range", () => {
    expect(checkOpening("2026-12-19", hours)).toMatchObject({ weekday: "Samedi", open: false, hours: "Fermé" });
  });

  it("lets an exceptional closure win over the weekly schedule", () => {
    expect(checkOpening("2026-12-25", hours)).toEqual({
      date: "2026-12-25",
      weekday: "Vendredi",
      open: false,
      hours: "Fermé",
      closure: "Noël",
    });
  });
});

describe("check_opening tool", () => {
  // Tuesday 15 December 2026, 10:00 in Paris.
  const tool = checkOpeningTool(hours, new Date("2026-12-15T09:00:00Z"));
  // Runs the tool exactly as the SDK's tool runner does: validate the input with Zod, run, catch errors.
  const call = (input: unknown) =>
    runRunnableTool(tool, input, {
      toolUse: { type: "tool_use", id: "toolu_test", name: "check_opening", input } as BetaToolUseBlock,
      toolUseBlock: { type: "tool_use", id: "toolu_test", name: "check_opening", input } as BetaToolUseBlock,
    });

  it("is defined for Claude with a strict JSON Schema built from Zod", () => {
    expect(tool.name).toBe("check_opening");
    expect(tool.strict).toBe(true);
    expect("input_schema" in tool && tool.input_schema).toMatchObject({ type: "object", required: ["date"], additionalProperties: false });
  });

  it("returns the day as JSON", async () => {
    const outcome = await call({ date: "2026-12-25" });
    expect(outcome.isError).toBe(false);
    expect(JSON.parse(outcome.content as string)).toMatchObject({ open: false, closure: "Noël" });
  });

  it("refuses a malformed date with an error result, not an exception", async () => {
    const outcome = await call({ date: "26/12/2026" });
    expect(outcome.isError).toBe(true);
  });

  it("refuses a date in the past with a sentence Claude can act on", async () => {
    expect(await call({ date: "2026-12-01" })).toEqual({
      isError: true,
      content: "Le 2026-12-01 est déjà passé (nous sommes le 2026-12-15). Vérifie la date demandée par le client.",
    });
  });

  it("refuses a date beyond the lookahead window", async () => {
    const outcome = await call({ date: "2027-06-01" });
    expect(outcome.isError).toBe(true);
    expect(outcome.content).toContain("trop loin");
  });
});
