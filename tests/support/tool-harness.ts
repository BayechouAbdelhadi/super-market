import { runRunnableTool, type BetaRunnableTool } from "@anthropic-ai/sdk/lib/tools/BetaRunnableTool";
import type { BetaToolUseBlock } from "@anthropic-ai/sdk/resources/beta";

/** Runs a tool exactly as the SDK's tool runner does: validate the input with Zod, run, turn throws into errors. */
export function callTool(tool: BetaRunnableTool, input: unknown, id = "toolu_test") {
  const toolUse = { type: "tool_use", id, name: tool.name, input } as BetaToolUseBlock;
  return runRunnableTool(tool, input, { toolUse, toolUseBlock: toolUse });
}
