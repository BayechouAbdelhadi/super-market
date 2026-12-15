/**
 * Lesson 2: answer one customer question from the store's knowledge base.
 *
 *   npm run support:ask -- "Vous êtes ouverts dimanche ?"
 */
import Anthropic from "@anthropic-ai/sdk";
import { askSupport, buildSystemPrompt, formatUsage } from "../lib/support/ask";
import { SUPPORT_APP_URL } from "../lib/support/config";
import { buildKnowledgeBase } from "../lib/support/knowledge-base";
import { fetchStoreData } from "../lib/support/store-data";

const question = process.argv.slice(2).join(" ").trim();
if (!question) {
  console.error('Usage: npm run support:ask -- "your question"');
  process.exit(1);
}

async function main() {
  const now = new Date();
  const storeData = await fetchStoreData(SUPPORT_APP_URL);
  const docs = buildKnowledgeBase(storeData, now);
  const system = buildSystemPrompt(docs, storeData.store.storeName, now);

  // Reads ANTHROPIC_API_KEY from the environment (or an `ant auth login` profile).
  const answer = await askSupport(new Anthropic(), question, docs, system);

  console.log(answer.text);
  console.log("\n---");
  console.log(`sources: ${answer.citations.valid.join(", ") || "none"}`);
  if (answer.citations.unknown.length > 0) {
    console.warn(`WARNING: cited ids not in the knowledge base: ${answer.citations.unknown.join(", ")}`);
  }
  console.log(`model: ${answer.model} | stop_reason: ${answer.stopReason}`);
  console.log(formatUsage(answer.usage));
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
