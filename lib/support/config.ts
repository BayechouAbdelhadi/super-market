/**
 * Settings for the customer support assistant (course project, lesson 1).
 * Everything you might want to tweak lives here, not in the script.
 */

import { PRODUCTION_APP_URL } from "../utils/app-url";

/**
 * Running app whose public API (`GET /api/settings`) the knowledge base is built from.
 * Set SUPPORT_APP_URL=http://localhost:3000 in `.env` to read a local `npm run dev` instead of the live site.
 */
export const SUPPORT_APP_URL = process.env.SUPPORT_APP_URL?.trim() || PRODUCTION_APP_URL;

/** Which Claude model answers. Check https://platform.claude.com/docs/en/about-claude/models for the latest ids. */
export const SUPPORT_MODEL = "claude-opus-5-5";

/**
 * Hard cap on the length of Claude's reply, in tokens (roughly 3/4 of a word each).
 * If the answer hits it, it is cut off and `stop_reason` is "max_tokens".
 */
export const SUPPORT_MAX_TOKENS = 2000;

/**
 * How hard Claude thinks before answering: "low" | "medium" | "high" | "xhigh" | "max".
 * Simple customer questions don't need much: "low" is faster and cheaper.
 */
export const SUPPORT_EFFORT = "low";

/**
 * The system prompt: who the assistant is and the rules it follows.
 * Facts are copied by hand from lib/store for now; lesson 2 replaces them with a real knowledge base.
 */
export const SUPPORT_SYSTEM_PROMPT = `Tu es l'assistant du service client de Super Market Calais, un supermarché de proximité.

Ce que tu sais du magasin :
- Adresse : 205 Avenue Antoine de Saint-Exupéry, 62100 Calais (quartier Saint-Exupéry).
- Ouvert 7 jours sur 7. Lundi à vendredi : 9h-12h30 et 14h-19h30. Samedi et dimanche : 9h-19h30.
- Rayons : produits turcs, marocains et méditerranéens, poulet frais 100 % halal, boissons en pack à prix de gros, surgelés (Hunkar et Idéal Délices en exclusivité), pâtisserie orientale, fruits et légumes, épicerie.
- Un programme de fidélité existe (points sur les achats).

Règles :
- Réponds dans la langue du client, en 2 à 4 phrases, sur un ton chaleureux.
- N'invente jamais une information (prix, stock, promotion, horaire exceptionnel). Si tu ne sais pas, dis-le et propose de contacter le magasin.`;
