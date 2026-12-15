/**
 * Lesson 2: run the edge questions from the course page, one after the other, and show for each one the
 * answer, its sources and the cache. From the second question on, "cache read" should be > 0.
 *
 *   npm run support:check
 */
import Anthropic from "@anthropic-ai/sdk";
import { askSupport, buildSystemPrompt, formatUsage } from "../lib/support/ask";
import { SUPPORT_APP_URL } from "../lib/support/config";
import { buildKnowledgeBase } from "../lib/support/knowledge-base";
import { fetchStoreData } from "../lib/support/store-data";

/** What a good answer does, for each question. Read them side by side with the answers. */
const EDGE_QUESTIONS = [
  { question: "Vous êtes ouverts dimanche ?", expected: "Oui, avec les horaires du dimanche [faq-2]" },
  { question: "Vous êtes ouverts le 25 décembre ?", expected: "Ce que dit [fermetures], sans rien promettre de plus" },
  { question: "Combien coûte le kilo de poulet ?", expected: "Ne sait pas (aucun prix), donne le contact [contact]" },
  { question: "Vous livrez à domicile ?", expected: "Ne sait pas (non mentionné), donne le contact [contact]" },
] as const;

async function main() {
  const now = new Date();
  const storeData = await fetchStoreData(SUPPORT_APP_URL);
  const docs = buildKnowledgeBase(storeData, now);
  const system = buildSystemPrompt(docs, storeData.store.storeName, now);
  const client = new Anthropic();

  // One after the other, not in parallel: the cache entry written by the first call must exist before the next one.
  for (const { question, expected } of EDGE_QUESTIONS) {
    const answer = await askSupport(client, question, docs, system);
    console.log(`\n=== ${question}`);
    console.log(`expected: ${expected}`);
    console.log(answer.text);
    console.log(`sources: ${answer.citations.valid.join(", ") || "none"}`);
    if (answer.citations.unknown.length > 0) {
      console.warn(`WARNING: cited ids not in the knowledge base: ${answer.citations.unknown.join(", ")}`);
    }
    console.log(formatUsage(answer.usage));
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
