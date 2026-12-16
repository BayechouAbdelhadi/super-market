import { describe, expect, it } from "vitest";
import Anthropic from "@anthropic-ai/sdk";
import { checkAgentCitations, prepareSupportAgent, runSupportAgent } from "@/lib/support/agent";
import { SUPPORT_MAX_TOOL_ROUNDS, SUPPORT_TOOL_RULES } from "@/lib/support/config";
import { MemoryHandoffQueue } from "@/lib/support/handoff/file-queue";
import { DEFAULT_APP_SETTINGS } from "@/lib/settings/types";
import { checkOpeningTool } from "@/lib/support/tools/check-opening";
import type { OpeningHours } from "@/lib/store/opening-hours";

const day = [{ open: "08:30", close: "20:00" }];
const hours: OpeningHours = {
  weekly: { 0: [], 1: day, 2: day, 3: day, 4: day, 5: day, 6: day },
  closures: [{ id: "c1", startDate: "2026-12-25", endDate: "2026-12-25", reason: "Noël" }],
};
const tools = [checkOpeningTool(hours, new Date("2026-12-15T09:00:00Z"))];
const system = [{ type: "text" as const, text: "Tu es l'assistant." }];

type Block = Record<string, unknown>;
const reply = (stop_reason: string, content: Block[]) => ({
  id: "msg_test",
  type: "message",
  role: "assistant",
  model: "claude-opus-5-5",
  stop_reason,
  stop_sequence: null,
  content,
  usage: { input_tokens: 100, output_tokens: 20, cache_creation_input_tokens: 0, cache_read_input_tokens: 50 },
});
const askDate = (id: string, date: string) => ({ type: "tool_use", id, name: "check_opening", input: { date } });

/** A real SDK client whose HTTP calls return scripted responses, so the real tool runner drives the loop. */
function scriptedClient(responses: ReturnType<typeof reply>[]) {
  const requests: { messages: { role: string; content: unknown }[] }[] = [];
  const fetch = async (_url: string | URL | Request, init?: RequestInit) => {
    requests.push(JSON.parse(String(init?.body)));
    const next = responses.shift();
    if (!next) throw new Error("No scripted response left");
    return new Response(JSON.stringify(next), { status: 200, headers: { "content-type": "application/json" } });
  };
  return { client: new Anthropic({ apiKey: "test-key", fetch, maxRetries: 0 }), requests };
}

describe("runSupportAgent", () => {
  it("runs the tool Claude asks for, sends the result back, and returns the final answer", async () => {
    const { client, requests } = scriptedClient([
      reply("tool_use", [askDate("toolu_1", "2026-12-25")]),
      reply("end_turn", [{ type: "text", text: "Le 25 décembre, nous sommes fermés (Noël)." }]),
    ]);

    const answer = await runSupportAgent(client, "Ouvert le 25 ?", system, tools);

    expect(answer).toMatchObject({ outcome: "answered", stopReason: "end_turn", apiCalls: 2 });
    expect(answer.text).toBe("Le 25 décembre, nous sommes fermés (Noël).");
    expect(answer.toolCalls).toHaveLength(1);
    expect(answer.toolCalls[0]).toMatchObject({ name: "check_opening", input: { date: "2026-12-25" }, isError: false });
    expect(JSON.parse(answer.toolCalls[0].result)).toMatchObject({ open: false, closure: "Noël" });
    expect(answer.usage).toEqual({ input: 200, cacheRead: 100, cacheWrite: 0, output: 40 });

    // Second request = question, Claude's tool_use turn, then the tool_result with the same id.
    const second = requests[1].messages;
    expect(second.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(second[2].content).toEqual([
      expect.objectContaining({ type: "tool_result", tool_use_id: "toolu_1" }),
    ]);
  });

  it("returns a bad tool input to Claude as an error result, and keeps going", async () => {
    const { client, requests } = scriptedClient([
      reply("tool_use", [askDate("toolu_1", "25/12")]),
      reply("end_turn", [{ type: "text", text: "Pouvez-vous préciser la date ?" }]),
    ]);

    const answer = await runSupportAgent(client, "Ouvert le 25 ?", system, tools);

    expect(answer.outcome).toBe("answered");
    expect(answer.toolCalls[0].isError).toBe(true);
    expect(requests[1].messages[2].content).toEqual([expect.objectContaining({ tool_use_id: "toolu_1", is_error: true })]);
  });

  it("stops at the round limit instead of looping forever", async () => {
    const { client, requests } = scriptedClient(
      Array.from({ length: SUPPORT_MAX_TOOL_ROUNDS + 2 }, (_, i) => reply("tool_use", [askDate(`toolu_${i}`, "2026-12-18")]))
    );

    const answer = await runSupportAgent(client, "Ouvert quand ?", system, tools);

    expect(answer.outcome).toBe("round_limit");
    expect(requests).toHaveLength(SUPPORT_MAX_TOOL_ROUNDS);
    expect(answer.toolCalls).toHaveLength(SUPPORT_MAX_TOOL_ROUNDS - 1);
    // The unanswered turn is dropped, so the next question doesn't send a tool_use without its result.
    expect(answer.messages).toEqual([]);
  });

  it("returns the whole conversation, tool round included, to continue the chat", async () => {
    const { client, requests } = scriptedClient([
      reply("tool_use", [askDate("toolu_1", "2026-12-25")]),
      reply("end_turn", [{ type: "text", text: "Fermé le 25 [check_opening]." }]),
      reply("end_turn", [{ type: "text", text: "De rien !" }]),
    ]);

    const first = await runSupportAgent(client, "Ouvert le 25 ?", system, tools);
    expect(first.messages.map((m) => m.role)).toEqual(["user", "assistant", "user", "assistant"]);

    await runSupportAgent(client, [...first.messages, { role: "user", content: "Merci" }], system, tools);
    expect(requests[2].messages).toHaveLength(5);
  });
});

describe("prepareSupportAgent", () => {
  const prepared = prepareSupportAgent({
    storeData: { store: DEFAULT_APP_SETTINGS.store, hours: DEFAULT_APP_SETTINGS.hours, loyalty: DEFAULT_APP_SETTINGS.loyalty },
    now: new Date("2026-12-15T09:00:00Z"),
    appUrl: "https://shop.test",
    handoffQueue: new MemoryHandoffQueue(),
    confirm: async () => false,
  });

  it("gives two read-only tools and one action tool", () => {
    expect(prepared.tools.map((tool) => tool.name)).toEqual(["check_opening", "list_arrivals", "escalate_to_human"]);
  });

  it("puts the tool rules in the cached block, after the knowledge base", () => {
    const [cached] = prepared.system;
    expect(cached.cache_control).toEqual({ type: "ephemeral" });
    expect(cached.text.endsWith(SUPPORT_TOOL_RULES)).toBe(true);
  });

  it("accepts tool names as citations, and still flags invented ids", () => {
    const check = checkAgentCitations("Fermé [check_opening]. Voir [faq-1] et [promo-9].", prepared.docs, prepared.tools);
    expect(check.valid).toEqual(["check_opening", "faq-1"]);
    expect(check.unknown).toEqual(["promo-9"]);
  });
});
