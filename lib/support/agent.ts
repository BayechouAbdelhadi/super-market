/**
 * Lesson 3: the support assistant as an agent. Claude gets the knowledge base (lesson 2) AND tools, and the
 * SDK's tool runner drives the loop: call the API, run the tools Claude asks for, send back the results,
 * repeat until Claude answers. We keep the parts the runner leaves to us: the round limit, the final
 * `stop_reason` check, and a log of every tool call.
 */
import type Anthropic from "@anthropic-ai/sdk";
import type { BetaRunnableTool } from "@anthropic-ai/sdk/lib/tools/BetaRunnableTool";
import { SUPPORT_EFFORT, SUPPORT_MAX_TOKENS, SUPPORT_MAX_TOOL_ROUNDS, SUPPORT_MODEL } from "./config";
import type { StoreData } from "./store-data";
import { checkOpeningTool } from "./tools/check-opening";

type SystemBlock = Anthropic.Beta.Messages.BetaTextBlockParam;
type Message = Anthropic.Beta.Messages.BetaMessage;

/** The assistant's tools, bound to the live store data and the current time. */
export function buildSupportTools(storeData: StoreData, now: Date): BetaRunnableTool[] {
  return [checkOpeningTool(storeData.hours, now)];
}

/** One tool call as Claude made it, and what the tool answered. */
export interface ToolCallLog {
  name: string;
  input: unknown;
  result: string;
  isError: boolean;
}

/** Why the loop ended: a real answer, or one of the ways it can stop early. */
export type AgentOutcome = "answered" | "round_limit" | "max_tokens" | "refusal" | "unexpected_stop";

export interface AgentAnswer {
  text: string;
  outcome: AgentOutcome;
  stopReason: string | null;
  toolCalls: ToolCallLog[];
  /** API calls made: one per round of tool use, plus the final answer. */
  apiCalls: number;
  usage: { input: number; cacheRead: number; cacheWrite: number; output: number };
}

const textOf = (message: Message) =>
  message.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("");

/** Maps the last response's `stop_reason` to an outcome. Anything we don't know stops the agent, never loops. */
function outcomeOf(message: Message): AgentOutcome {
  switch (message.stop_reason) {
    case "end_turn":
      return "answered";
    case "tool_use":
      return "round_limit"; // the runner stopped at max_iterations while Claude still wanted tools
    case "max_tokens":
      return "max_tokens";
    case "refusal":
      return "refusal";
    default:
      return "unexpected_stop";
  }
}

/** Pairs each `tool_use` of a response with its `tool_result` from the runner's reply message. */
function logToolCalls(message: Message, toolResponse: Anthropic.Beta.Messages.BetaUserMessageParam): ToolCallLog[] {
  const results = typeof toolResponse.content === "string" ? [] : toolResponse.content;
  return message.content.flatMap((block) => {
    if (block.type !== "tool_use") return [];
    const result = results.find((r) => r.type === "tool_result" && r.tool_use_id === block.id);
    if (result?.type !== "tool_result") return [];
    const content = typeof result.content === "string" ? result.content : JSON.stringify(result.content);
    return [{ name: block.name, input: block.input, result: content, isError: result.is_error === true }];
  });
}

/** Answers one customer question, using tools when Claude decides it needs them. */
export async function runSupportAgent(
  client: Anthropic,
  question: string,
  system: SystemBlock[],
  tools: BetaRunnableTool[]
): Promise<AgentAnswer> {
  const runner = client.beta.messages.toolRunner({
    model: SUPPORT_MODEL,
    max_tokens: SUPPORT_MAX_TOKENS,
    output_config: { effort: SUPPORT_EFFORT },
    system,
    tools,
    messages: [{ role: "user", content: question }],
    max_iterations: SUPPORT_MAX_TOOL_ROUNDS,
    // Send the whole history on every call, as in the course support (the default keeps it server-side).
    thread: false,
    // If a safety check declines the request, let the API retry it on a suitable fallback model.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  });

  const toolCalls: ToolCallLog[] = [];
  const usage = { input: 0, cacheRead: 0, cacheWrite: 0, output: 0 };
  let last: Message | undefined;
  let apiCalls = 0;

  // The runner yields each response BEFORE running its tools. `generateToolResponse()` runs them now (the runner
  // reuses that result for its next request, nothing runs twice), so we can log what each tool answered.
  for await (const message of runner) {
    last = message;
    apiCalls++;
    usage.input += message.usage.input_tokens;
    usage.cacheRead += message.usage.cache_read_input_tokens ?? 0;
    usage.cacheWrite += message.usage.cache_creation_input_tokens ?? 0;
    usage.output += message.usage.output_tokens;
    // Past the last round the runner stops without sending results, so don't run tools nobody will read.
    if (message.stop_reason !== "tool_use" || apiCalls >= SUPPORT_MAX_TOOL_ROUNDS) continue;
    const toolResponse = await runner.generateToolResponse();
    if (toolResponse) toolCalls.push(...logToolCalls(message, toolResponse));
  }

  if (!last) throw new Error("The tool runner returned no response.");
  return { text: textOf(last), outcome: outcomeOf(last), stopReason: last.stop_reason, toolCalls, apiCalls, usage };
}
