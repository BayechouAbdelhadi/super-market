/**
 * Lesson 3, tool 3: `escalate_to_human`, the assistant's only ACTION tool: it creates a hand-off ticket for the
 * staff. The two read-only tools run as soon as Claude asks; this one asks a person first.
 *
 * - Confirmation: `run` calls `confirm()` before acting. Declined, it returns an error result and creates nothing.
 * - Idempotent: the ticket is keyed by the tool call id, so a retried call can't create a second ticket.
 * - Identity: `contact` is only what the customer typed in the conversation; the tool never looks anyone up.
 */
import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import { ToolError } from "@anthropic-ai/sdk/lib/tools/ToolError";
import { z } from "zod";
import { SUPPORT_HANDOFF_SUMMARY_MAX_LENGTH } from "../config";
import { HANDOFF_REASONS, type HandoffQueue } from "../handoff/ports";

/** Asks the person in front of the assistant a yes/no question. The harness decides how (terminal, button…). */
export type ConfirmAction = (question: string) => Promise<boolean>;

export const EscalateInputSchema = z.object({
  reason: z
    .enum(HANDOFF_REASONS)
    .describe(
      "question_sans_reponse : ni les documents ni les outils ne répondent ; reclamation : produit, service ou " +
        "commande dont le client se plaint ; demande_du_client : le client veut parler à quelqu'un ; " +
        "sujet_sensible : santé, sécurité, litige, données personnelles."
    ),
  summary: z
    .string()
    .describe(`Résumé de la demande pour l'équipe, en français, ${SUPPORT_HANDOFF_SUMMARY_MAX_LENGTH} caractères au plus.`)
    .refine((value) => value.trim().length > 0, "Le résumé est vide.")
    .refine(
      (value) => value.length <= SUPPORT_HANDOFF_SUMMARY_MAX_LENGTH,
      `Le résumé dépasse ${SUPPORT_HANDOFF_SUMMARY_MAX_LENGTH} caractères : raccourcis-le.`
    ),
  contact: z
    .string()
    .nullable()
    .describe("Téléphone ou email que le client a écrit lui-même dans la conversation, sinon null. Ne l'invente jamais."),
});

export const HANDOFF_DECLINED = "Le client n'a pas confirmé : aucune demande n'a été transmise. Ne dis pas qu'elle l'a été.";

export function escalateToHumanTool(queue: HandoffQueue, confirm: ConfirmAction) {
  return betaZodTool({
    name: "escalate_to_human",
    description:
      "Transmet la conversation à l'équipe du magasin, qui recontacte le client. À utiliser quand le client demande " +
      "un humain, fait une réclamation, aborde un sujet sensible, ou quand ni les documents ni les autres outils ne " +
      "répondent. Le client doit confirmer avant l'envoi : s'il refuse, rien n'est transmis. Avant l'appel, demande au " +
      "client s'il veut laisser un téléphone ou un email ; sinon mets contact à null.",
    inputSchema: EscalateInputSchema,
    strict: true,
    run: async ({ reason, summary, contact }, context) => {
      const contactLine = contact ? ` Contact laissé : ${contact}.` : " Sans contact laissé.";
      const confirmed = await confirm(`Transmettre cette demande à l'équipe du magasin ?\n« ${summary} »${contactLine}`);
      if (!confirmed) throw new ToolError(HANDOFF_DECLINED);
      const requestId = context?.toolUse.id ?? crypto.randomUUID();
      const ticket = await queue.add({ requestId, reason, summary: summary.trim(), contact });
      return JSON.stringify({ transmis: true, ticket: ticket.id });
    },
  });
}
