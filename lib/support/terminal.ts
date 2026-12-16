/**
 * Terminal helpers for the course CLIs: the human-in-the-loop confirmation and the printing of one agent turn.
 * Node-only (readline); nothing here is imported by the app.
 */
import type { Interface } from "node:readline/promises";
import type { AgentAnswer } from "./agent";
import type { CitationCheck } from "./ask";
import type { ConfirmAction } from "./tools/escalate-to-human";

/** Asks the question in the terminal; only "o", "oui", "y" or "yes" count as yes. */
export function terminalConfirm(rl: Interface): ConfirmAction {
  return async (question) => {
    const answer = (await rl.question(`\n${question}\n(o/n) > `)).trim().toLowerCase();
    return ["o", "oui", "y", "yes"].includes(answer);
  };
}

/** Each tool call, the answer, its sources and the cost of the turn. */
export function printAgentAnswer(answer: AgentAnswer, citations: CitationCheck): void {
  for (const call of answer.toolCalls) {
    console.log(`[tool] ${call.name}(${JSON.stringify(call.input)})${call.isError ? " ERROR" : ""}`);
    console.log(`   → ${call.result}`);
  }
  if (answer.toolCalls.length > 0) console.log();
  console.log(answer.text || "(no text)");
  console.log("\n---");
  console.log(`sources: ${citations.valid.join(", ") || "none"}`);
  if (citations.unknown.length > 0) console.warn(`WARNING: unknown sources cited: ${citations.unknown.join(", ")}`);
  console.log(`outcome: ${answer.outcome} | stop_reason: ${answer.stopReason} | API calls: ${answer.apiCalls}`);
  const { input, cacheRead, cacheWrite, output } = answer.usage;
  console.log(`tokens in: ${input} | cache written: ${cacheWrite} | cache read: ${cacheRead} | tokens out: ${output}`);
}
