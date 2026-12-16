/**
 * Lesson 3: the hand-off to a human, as a port. The tool depends on this interface, not on where tickets go,
 * so the local file of this lesson can later become an email to the staff or a table in Supabase (an adapter)
 * without touching the tool.
 */

/** Why the assistant hands the conversation over. Claude must pick one of these (an enum in the tool schema). */
export const HANDOFF_REASONS = ["question_sans_reponse", "reclamation", "demande_du_client", "sujet_sensible"] as const;
export type HandoffReason = (typeof HANDOFF_REASONS)[number];

export interface HandoffTicketDraft {
  /** Id of the tool call that asked for it: a retried call finds its ticket instead of creating a second one. */
  requestId: string;
  reason: HandoffReason;
  /** Claude's summary of the request, for the staff member who picks it up. */
  summary: string;
  /** Phone or email the customer gave in the conversation, or null. Never invented by the model. */
  contact: string | null;
}

export interface HandoffTicket extends HandoffTicketDraft {
  id: string;
  createdAt: string;
}

export interface HandoffQueue {
  /** Adds the ticket, or returns the existing one with the same `requestId` (idempotent). */
  add(draft: HandoffTicketDraft): Promise<HandoffTicket>;
}
