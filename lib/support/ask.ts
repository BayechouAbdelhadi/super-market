/**
 * Lesson 2: ask Claude a customer question, grounded in the knowledge base, with the knowledge base cached
 * and the cited document ids checked.
 */
import type Anthropic from "@anthropic-ai/sdk";
import {
  SUPPORT_EFFORT,
  SUPPORT_INSTRUCTIONS,
  SUPPORT_MAX_TOKENS,
  SUPPORT_MODEL,
  SUPPORT_TIME_ZONE,
} from "./config";
import { formatKnowledgeBase, type KnowledgeDocument } from "./knowledge-base";

type SystemBlock = Anthropic.Beta.Messages.BetaTextBlockParam;

/**
 * The system prompt as two text blocks:
 * 1. knowledge base + rules, the same bytes on every call, marked as the cache breakpoint;
 * 2. today's date, which changes, so it sits after the breakpoint and never invalidates the cache.
 */
export function buildSystemPrompt(
  docs: KnowledgeDocument[],
  storeName: string,
  now: Date,
  /** Extra stable rules appended to the cached block, e.g. lesson 3's SUPPORT_TOOL_RULES. */
  extraRules = ""
): SystemBlock[] {
  const today = new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeZone: SUPPORT_TIME_ZONE }).format(now);
  return [
    {
      type: "text",
      text: [formatKnowledgeBase(docs), SUPPORT_INSTRUCTIONS.replace("{storeName}", storeName), extraRules]
        .filter(Boolean)
        .join("\n\n"),
      cache_control: { type: "ephemeral" },
    },
    { type: "text", text: `Nous sommes le ${today}.` },
  ];
}

export interface CitationCheck {
  /** Ids Claude cited that exist in the knowledge base, in order of first use. */
  valid: string[];
  /** Ids Claude cited that don't exist: an invented source. */
  unknown: string[];
}

/** Reads the `[id]` and `[id, id]` citations in an answer and checks each one against the knowledge base. */
export function checkCitations(answer: string, docs: KnowledgeDocument[]): CitationCheck {
  const known = new Set(docs.map((doc) => doc.id));
  const cited = new Set<string>();
  for (const match of answer.matchAll(/\[([a-z0-9_-]+(?:\s*,\s*[a-z0-9_-]+)*)\]/gi)) {
    for (const id of match[1].split(",")) cited.add(id.trim());
  }
  const ids = [...cited];
  return { valid: ids.filter((id) => known.has(id)), unknown: ids.filter((id) => !known.has(id)) };
}

export interface SupportAnswer {
  text: string;
  citations: CitationCheck;
  model: string;
  stopReason: string | null;
  usage: Anthropic.Beta.Messages.BetaUsage;
}

/** Sends one question with the grounded system prompt and returns the answer, its citations and usage. */
export async function askSupport(
  client: Anthropic,
  question: string,
  docs: KnowledgeDocument[],
  system: SystemBlock[]
): Promise<SupportAnswer> {
  const response = await client.beta.messages.create({
    model: SUPPORT_MODEL,
    max_tokens: SUPPORT_MAX_TOKENS,
    output_config: { effort: SUPPORT_EFFORT },
    system,
    messages: [{ role: "user", content: question }],
    // If a safety check declines the request, let the API retry it on a suitable fallback model.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  });

  const text = response.content
    .flatMap((block) => (block.type === "text" ? [block.text] : []))
    .join("");
  return {
    text,
    citations: checkCitations(text, docs),
    model: response.model,
    stopReason: response.stop_reason,
    usage: response.usage,
  };
}

/** One line of token usage, cache included: written on the first call, read on the next ones. */
export function formatUsage(usage: Anthropic.Beta.Messages.BetaUsage): string {
  return (
    `tokens in: ${usage.input_tokens} | cache written: ${usage.cache_creation_input_tokens ?? 0}` +
    ` | cache read: ${usage.cache_read_input_tokens ?? 0} | tokens out: ${usage.output_tokens}`
  );
}
