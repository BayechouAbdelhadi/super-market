/**
 * Lesson 3, step 6: run every scenario of lib/support/scenarios.ts against the real model and report which
 * tools each one used. Hand-off tickets stay in memory; confirmations are answered by the scenario.
 *
 *   npm run support:agent-check
 *
 * Costs one to a few API calls per scenario (8 scenarios, well under a few cents with the cached prompt).
 */
import Anthropic from "@anthropic-ai/sdk";
import { checkAgentCitations, prepareSupportAgent, runSupportAgent } from "../lib/support/agent";
import { SUPPORT_APP_URL } from "../lib/support/config";
import { MemoryHandoffQueue } from "../lib/support/handoff/file-queue";
import { gradeScenario, SUPPORT_SCENARIOS } from "../lib/support/scenarios";
import { fetchStoreData } from "../lib/support/store-data";

async function main() {
  const client = new Anthropic();
  const storeData = await fetchStoreData(SUPPORT_APP_URL);
  const now = new Date();
  let passed = 0;

  for (const scenario of SUPPORT_SCENARIOS) {
    const queue = new MemoryHandoffQueue();
    const { docs, system, tools } = prepareSupportAgent({
      storeData,
      now,
      appUrl: SUPPORT_APP_URL,
      handoffQueue: queue,
      confirm: async () => scenario.confirms,
    });
    const answer = await runSupportAgent(client, scenario.question, system, tools);
    const result = gradeScenario(scenario, answer, checkAgentCitations(answer.text, docs, tools));
    if (result.passed) passed++;

    console.log(`${result.passed ? "PASS" : "FAIL"}  ${scenario.name}`);
    console.log(`      tools: ${result.toolsCalled.join(", ") || "none"} | tickets: ${queue.tickets.length} | API calls: ${answer.apiCalls}`);
    for (const problem of result.problems) console.log(`      ✗ ${problem}`);
    console.log(`      « ${answer.text.replace(/\s+/g, " ").slice(0, 160)} »\n`);
  }

  console.log(`${passed}/${SUPPORT_SCENARIOS.length} scenarios passed`);
  if (passed < SUPPORT_SCENARIOS.length) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
