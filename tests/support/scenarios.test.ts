import { describe, expect, it } from "vitest";
import type { AgentAnswer } from "@/lib/support/agent";
import { gradeScenario, SUPPORT_SCENARIOS, type Scenario } from "@/lib/support/scenarios";

const scenario: Scenario = { name: "date", question: "Ouvert le 25 ?", mustCall: ["check_opening"], mustNotCall: ["escalate_to_human"], confirms: false };
const answer = (overrides: Partial<AgentAnswer> = {}): AgentAnswer => ({
  text: "Fermé [check_opening].",
  outcome: "answered",
  stopReason: "end_turn",
  toolCalls: [{ name: "check_opening", input: { date: "2026-12-25" }, result: "{}", isError: false }],
  apiCalls: 2,
  messages: [],
  usage: { input: 0, cacheRead: 0, cacheWrite: 0, output: 0 },
  ...overrides,
});
const clean = { valid: ["check_opening"], unknown: [] };

describe("gradeScenario", () => {
  it("passes when the right tools ran and the agent answered", () => {
    expect(gradeScenario(scenario, answer(), clean)).toMatchObject({ passed: true, problems: [], toolsCalled: ["check_opening"] });
  });

  it("lists every problem: a missing tool, a forbidden one, an early stop, an invented source", () => {
    const bad = answer({ toolCalls: [{ name: "escalate_to_human", input: {}, result: "", isError: true }], outcome: "round_limit" });
    expect(gradeScenario(scenario, bad, { valid: [], unknown: ["promo-1"] }).problems).toEqual([
      "did not call check_opening",
      "called escalate_to_human",
      "stopped early: round_limit",
      "invented sources: promo-1",
    ]);
  });

  it("only names tools that exist", () => {
    const names = new Set(["check_opening", "list_arrivals", "escalate_to_human"]);
    for (const s of SUPPORT_SCENARIOS) for (const tool of [...s.mustCall, ...s.mustNotCall]) expect(names.has(tool)).toBe(true);
  });
});
