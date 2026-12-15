/**
 * Lesson 1: send one customer question to Claude and print the answer.
 *
 *   npm run support:ask -- "Vous êtes ouverts dimanche ?"
 */
import Anthropic from "@anthropic-ai/sdk";
import {
  SUPPORT_EFFORT,
  SUPPORT_MAX_TOKENS,
  SUPPORT_MODEL,
  SUPPORT_SYSTEM_PROMPT,
} from "../lib/support/config";

const question = process.argv.slice(2).join(" ").trim();
if (!question) {
  console.error('Usage: npm run support:ask -- "your question"');
  process.exit(1);
}

async function main() {
  // Reads ANTHROPIC_API_KEY from the environment (or an `ant auth login` profile).
  const client = new Anthropic();

  const response = await client.beta.messages.create({
    model: SUPPORT_MODEL,
    max_tokens: SUPPORT_MAX_TOKENS,
    output_config: { effort: SUPPORT_EFFORT },
    system: SUPPORT_SYSTEM_PROMPT,
    messages: [{ role: "user", content: question }],
    // If a safety check declines the request, let the API retry it on a suitable fallback model.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  });

  // The reply is a list of content blocks; we only print the text ones.
  for (const block of response.content) {
    if (block.type === "text") console.log(block.text);
  }

  console.log("\n---");
  console.log(`model: ${response.model} | stop_reason: ${response.stop_reason}`);
  console.log(`tokens in: ${response.usage.input_tokens} | tokens out: ${response.usage.output_tokens}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
