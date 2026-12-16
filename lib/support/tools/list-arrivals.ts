/**
 * Lesson 3, tool 2: `list_arrivals`, the live chicken arrivals and the units left.
 *
 * Read-only and live: stock changes every time someone reserves, so it can't sit in the cached knowledge base.
 * The data comes from the app's public API (`GET /api/arrivals`), never straight from the database: the assistant
 * is one more client of the app's backend, like the website.
 */
import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import { ToolError } from "@anthropic-ai/sdk/lib/tools/ToolError";
import { z } from "zod";

/** Shape of `GET /api/arrivals` (lib/arrivals/public.ts), validated before anything reaches Claude. */
const ArrivalsResponseSchema = z.object({
  arrivals: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      description: z.string().nullable(),
      phase: z.enum(["SCHEDULED", "OPEN"]),
      reservationOpensAt: z.string(),
      reservationClosesAt: z.string(),
      pickupDate: z.string(),
      items: z.array(
        z.object({
          name: z.string(),
          unitLabel: z.string(),
          unitPrice: z.number(),
          remaining: z.number(),
          maxPerCustomer: z.number().nullable(),
        })
      ),
    })
  ),
});

export type ArrivalsResponse = z.infer<typeof ArrivalsResponseSchema>;

/** What Claude reads: the arrivals plus the page where the customer reserves each one. */
export interface ArrivalsForClaude {
  arrivals: (ArrivalsResponse["arrivals"][number] & { reserveUrl: string })[];
  /** Set when there is nothing to show, so Claude doesn't read an empty list as an error. */
  note?: string;
}

const NO_ARRIVALS = "Aucun arrivage n'est annoncé en ce moment.";

/** Reads the arrivals from a running instance of the app. A disabled feature (404) means "none right now". */
export async function fetchArrivals(appUrl: string, fetcher: typeof fetch = fetch): Promise<ArrivalsForClaude> {
  const base = appUrl.replace(/\/+$/, "");
  const response = await fetcher(`${base}/api/arrivals`, { headers: { accept: "application/json" } });
  if (response.status === 404) return { arrivals: [], note: NO_ARRIVALS };
  if (!response.ok) throw new Error(`GET /api/arrivals failed: HTTP ${response.status}`);
  const parsed = ArrivalsResponseSchema.safeParse(await response.json());
  if (!parsed.success) throw new Error("Unexpected /api/arrivals response");
  const arrivals = parsed.data.arrivals.map((arrival) => ({ ...arrival, reserveUrl: `${base}/arrivages/${arrival.id}` }));
  return arrivals.length > 0 ? { arrivals } : { arrivals, note: NO_ARRIVALS };
}

/** The tool Claude sees. No input: it always returns every public arrival (at most a handful, bounded by the app). */
export function listArrivalsTool(appUrl: string, fetcher: typeof fetch = fetch) {
  return betaZodTool({
    name: "list_arrivals",
    description:
      "Donne les arrivages de poulet frais en cours ou à venir, en direct : produits, prix par barquette, nombre de " +
      "barquettes restantes, limite par client, dates de réservation, jour de retrait et lien pour réserver. " +
      "Utilise-le dès que le client parle d'arrivage, de poulet, de stock restant ou de réservation de produits. " +
      "Ne réserve rien : la réservation se fait par le client sur le lien reserveUrl, avec son compte.",
    inputSchema: z.object({}),
    strict: true,
    run: async () => {
      try {
        return JSON.stringify(await fetchArrivals(appUrl, fetcher));
      } catch {
        throw new ToolError(
          "Les arrivages sont momentanément indisponibles. Ne donne aucun stock ; propose au client de réessayer plus tard ou de contacter le magasin."
        );
      }
    },
  });
}
