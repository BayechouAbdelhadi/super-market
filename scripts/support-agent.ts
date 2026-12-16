/**
 * Lesson 3: answer one customer question with the knowledge base AND tools, and show every tool call.
 *
 *   npm run support:agent -- "Vous êtes ouverts le 26 décembre ?"
 *
 * An action (escalate_to_human) asks for confirmation in the terminal; tickets go to .support/handoffs.jsonl.
 */
import Anthropic from "@anthropic-ai/sdk";
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { checkAgentCitations, prepareSupportAgent, runSupportAgent } from "../lib/support/agent";
import { SUPPORT_APP_URL, SUPPORT_HANDOFF_FILE } from "../lib/support/config";
import { FileHandoffQueue } from "../lib/support/handoff/file-queue";
import { fetchStoreData } from "../lib/support/store-data";
import { printAgentAnswer, terminalConfirm } from "../lib/support/terminal";

const question = process.argv.slice(2).join(" ").trim();
if (!question) {
  console.error('Usage: npm run support:agent -- "your question"');
  process.exit(1);
}

async function main() {
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    const storeData = await fetchStoreData(SUPPORT_APP_URL);
    const { docs, system, tools } = prepareSupportAgent({
      storeData,
      now: new Date(),
      appUrl: SUPPORT_APP_URL,
      handoffQueue: new FileHandoffQueue(SUPPORT_HANDOFF_FILE),
      confirm: terminalConfirm(rl),
    });

    // Reads ANTHROPIC_API_KEY from the environment (or an `ant auth login` profile).
    const answer = await runSupportAgent(new Anthropic(), question, system, tools);
    printAgentAnswer(answer, checkAgentCitations(answer.text, docs, tools));
  } finally {
    rl.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
