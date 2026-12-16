# Customer support assistant (course project)

A Claude-powered assistant that answers Super Market Calais customers, built one lesson at a time.
It sits next to the store app and does not change it.

| Lesson | What it adds |
|---|---|
| 1 | One question in, one answer out |
| 2 | Answers only from the store's knowledge base, cites its sources, says when it doesn't know, caches the prompt |
| 3 | Tools and the agent loop: opening check, live arrivals, hand-off to a human |
| 4 | Conversation memory and guardrails |
| 5 | Evals: measuring answer quality |
| 6 | Deploy |

## Files

- `lib/support/config.ts`: app URL to read the store data from, model, reply length cap, effort, time zone and the assistant's rules (`SUPPORT_INSTRUCTIONS`).
- `lib/support/store-data.ts`: reads the live store settings (name, contact, hours, closures, loyalty rules) from the app's own API, `GET /api/settings`, and validates them with Zod.
- `lib/support/knowledge-base.ts`: turns that data plus the departments (`lib/store`) into citable documents (`faq-2`, `contact`, `fermetures`, `rayon-surgeles`, …) and renders them as `<knowledge_base>` XML.
- `scripts/support-knowledge-base.ts` (`npm run support:kb`): prints the `<knowledge_base>` XML and counts its tokens. Reads the live site by default; set `SUPPORT_APP_URL=http://localhost:3000` in `.env` to use `npm run dev`.
- `lib/support/ask.ts`: builds the system prompt (knowledge base + rules as the cached block, today's date after it), sends a question, checks the cited ids.
- `scripts/ask-support.ts` (`npm run support:ask`): answers one question and prints its sources and token usage, cache included.
- `scripts/support-check.ts` (`npm run support:check`): runs the edge questions (in and out of the knowledge base) one after the other; from the second one, "cache read" should be above 0.
- `lib/support/tools/check-opening.ts`: lesson 3's first tool, `check_opening`. A pure `checkOpening(date, hours)` plus the tool Claude sees, defined with Zod (`betaZodTool`); a bad or out-of-range date comes back to Claude as an error result (`ToolError`).
- `lib/support/agent.ts`: the agent. `buildSupportTools()` binds the tools to the live store data; `runSupportAgent()` lets the SDK's tool runner drive the loop (call, run tools, send results, repeat), capped at `SUPPORT_MAX_TOOL_ROUNDS`, then checks the final `stop_reason` and logs every tool call.
- `scripts/support-agent.ts` (`npm run support:agent`): answers one question with tools and prints each tool call and its result.

## Run it

1. Install dependencies: `npm install`
2. Give it credentials, either:
   - `ant auth login` (browser sign-in to the Claude Console, no key to copy), or
   - `cp .env.example .env` and paste an API key from https://platform.claude.com/settings/keys into `.env`. `.env` is git-ignored: never commit it.
3. Ask a question:

```bash
npm run support:ask -- "Vous êtes ouverts le dimanche ?"
npm run support:check
npm run support:agent -- "Vous êtes ouverts le 26 décembre ?"
```

Each call is billed to the Console account (a short question costs well under a cent).
