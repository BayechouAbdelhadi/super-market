/**
 * Lesson 3: answer one customer question with the knowledge base AND tools, and show every tool call.
 *
 *   npm run support:agent -- "Vous êtes ouverts le 26 décembre ?"
 */
import Anthropic from "@anthropic-ai/sdk";
import { buildSupportTools, runSupportAgent } from "../lib/support/agent";
import { buildSystemPrompt } from "../lib/support/ask";
import { SUPPORT_APP_URL } from "../lib/support/config";
import { buildKnowledgeBase } from "../lib/support/knowledge-base";
import { fetchStoreData } from "../lib/support/store-data";

const question = process.argv.slice(2).join(" ").trim();
if (!question) {
  console.error('Usage: npm run support:agent -- "your question"');
  process.exit(1);
}

async function main() {
  const now = new Date();
  const storeData = await fetchStoreData(SUPPORT_APP_URL);
  const system = buildSystemPrompt(buildKnowledgeBase(storeData, now), storeData.store.storeName, now);
  const tools = buildSupportTools(storeData, now);

  // Reads ANTHROPIC_API_KEY from the environment (or an `ant auth login` profile).
  const answer = await runSupportAgent(new Anthropic(), question, system, tools);

  for (const call of answer.toolCalls) {
    console.log(`[tool] ${call.name}(${JSON.stringify(call.input)})${call.isError ? " ERROR" : ""}`);
    console.log(`   → ${call.result}`);
  }
  if (answer.toolCalls.length > 0) console.log();
  console.log(answer.text || "(no text)");
  console.log("\n---");
  console.log(`outcome: ${answer.outcome} | stop_reason: ${answer.stopReason} | API calls: ${answer.apiCalls}`);
  const { input, cacheRead, cacheWrite, output } = answer.usage;
  console.log(`tokens in: ${input} | cache written: ${cacheWrite} | cache read: ${cacheRead} | tokens out: ${output}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
