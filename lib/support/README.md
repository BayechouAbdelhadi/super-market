# Customer support assistant (course project)

A Claude-powered assistant that answers Super Market Calais customers, built one lesson at a time.
It sits next to the store app and does not change it.

| Lesson | What it adds |
|---|---|
| 1 | One question in, one answer out |
| 2 | Answers from a real FAQ / knowledge base (in progress) |
| 3 | Tools: order lookup, hand-off to a human |
| 4 | Conversation memory and guardrails |
| 5 | Evals: measuring answer quality |
| 6 | Deploy |

## Files

- `lib/support/config.ts`: store identity, model, reply length cap, effort and the system prompt.
- `lib/support/knowledge-base.ts`: turns the store FAQ and departments (`lib/store`) into citable documents (`faq-2`, `rayon-surgeles`, …) and renders them as `<knowledge_base>` XML.
- `scripts/support-knowledge-base.ts` (`npm run support:kb`): prints the `<knowledge_base>` XML and counts its tokens.
- `scripts/ask-support.ts`: sends a question to Claude and prints the answer and token usage.

## Run it

1. Install dependencies: `npm install`
2. Give it credentials, either:
   - `ant auth login` (browser sign-in to the Claude Console, no key to copy), or
   - `cp .env.example .env` and paste an API key from https://platform.claude.com/settings/keys into `.env`. `.env` is git-ignored: never commit it.
3. Ask a question:

```bash
npm run support:ask -- "Vous êtes ouverts le dimanche ?"
```

Each call is billed to the Console account (a short question costs well under a cent).
