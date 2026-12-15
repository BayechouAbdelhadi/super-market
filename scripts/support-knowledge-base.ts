/**
 * Lesson 2: read the live store data from the app's API, print the knowledge base as Claude will see it,
 * and count its tokens.
 *
 *   npm run support:kb
 */
import Anthropic from "@anthropic-ai/sdk";
import { SUPPORT_APP_URL, SUPPORT_MODEL } from "../lib/support/config";
import { buildKnowledgeBase, formatKnowledgeBase } from "../lib/support/knowledge-base";
import { fetchStoreData } from "../lib/support/store-data";

async function main() {
  const storeData = await fetchStoreData(SUPPORT_APP_URL);
  const docs = buildKnowledgeBase(storeData, new Date());
  const knowledgeBase = formatKnowledgeBase(docs);
  console.log(knowledgeBase);

  // Counting is free and sends nothing to a model: it tells us whether the prompt is over the
  // 512-token minimum that prompt caching needs on Opus 5.5.
  const client = new Anthropic();
  const { input_tokens } = await client.messages.countTokens({
    model: SUPPORT_MODEL,
    system: knowledgeBase,
    messages: [{ role: "user", content: "." }],
  });

  console.log("\n---");
  console.log(`source: ${SUPPORT_APP_URL}/api/settings`);
  console.log(`documents: ${docs.length} | characters: ${knowledgeBase.length} | tokens (with a 1-character question): ${input_tokens}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
