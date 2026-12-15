import { describe, expect, it } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";
import { askSupport, buildSystemPrompt, checkCitations } from "@/lib/support/ask";
import type { KnowledgeDocument } from "@/lib/support/knowledge-base";

const docs: KnowledgeDocument[] = [
  { id: "faq-2", title: "Dimanche ?", text: "Oui, de 9h à 19h30." },
  { id: "contact", title: "Contact", text: "Téléphone : 06 00 00 00 00." },
];

describe("buildSystemPrompt", () => {
  const morning = buildSystemPrompt(docs, "Super Market Calais", new Date("2026-12-15T08:00:00Z"));
  const nextDay = buildSystemPrompt(docs, "Super Market Calais", new Date("2026-12-16T08:00:00Z"));

  it("puts the knowledge base first, then the rules with the store name, as the cached block", () => {
    const [cached] = morning;
    expect(cached.cache_control).toEqual({ type: "ephemeral" });
    expect(cached.text.indexOf("<knowledge_base>")).toBe(0);
    expect(cached.text.indexOf("<instructions>")).toBeGreaterThan(cached.text.indexOf("</knowledge_base>"));
    expect(cached.text).toContain("Super Market Calais");
    expect(cached.text).not.toContain("{storeName}");
  });

  it("keeps the date after the breakpoint, so a new day doesn't change the cached block", () => {
    expect(morning[1].text).toBe("Nous sommes le mardi 15 décembre 2026.");
    expect(morning[1].cache_control).toBeUndefined();
    expect(nextDay[0].text).toBe(morning[0].text);
  });
});

describe("checkCitations", () => {
  it("separates real ids from invented ones, in order of first use", () => {
    const answer = "Oui, le dimanche de 9h à 19h30 [faq-2]. Appelez-nous [contact, faq-2] ou voyez [promo-1].";
    expect(checkCitations(answer, docs)).toEqual({ valid: ["faq-2", "contact"], unknown: ["promo-1"] });
  });

  it("finds nothing in an answer without citations", () => {
    expect(checkCitations("Je ne sais pas.", docs)).toEqual({ valid: [], unknown: [] });
  });
});

describe("askSupport", () => {
  it("sends the cached system prompt and the question, and checks the answer's citations", async () => {
    const requests: unknown[] = [];
    const client = {
      beta: {
        messages: {
          create: async (params: unknown) => {
            requests.push(params);
            return {
              model: "claude-opus-5-5",
              stop_reason: "end_turn",
              content: [{ type: "text", text: "Oui [faq-2] [faq-99]" }],
              usage: { input_tokens: 12, output_tokens: 8, cache_creation_input_tokens: 0, cache_read_input_tokens: 900 },
            };
          },
        },
      },
    } as unknown as Anthropic;
    const system = buildSystemPrompt(docs, "Super Market Calais", new Date("2026-12-15T08:00:00Z"));

    const answer = await askSupport(client, "Ouvert dimanche ?", docs, system);

    expect(requests[0]).toMatchObject({ system, messages: [{ role: "user", content: "Ouvert dimanche ?" }] });
    expect(answer.citations).toEqual({ valid: ["faq-2"], unknown: ["faq-99"] });
    expect(answer.usage.cache_read_input_tokens).toBe(900);
  });
});
