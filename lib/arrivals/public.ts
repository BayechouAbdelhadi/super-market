/**
 * Public projection of an arrival: what anyone may read about it, the same facts the home page shows.
 * Leaves out admin fields (creation date, manual closure) and turns stock counters into "units left".
 */
import { getArrivalPhase, remainingStock } from "./domain";
import type { Arrival, ArrivalPhase } from "./types";

export interface PublicArrivalItem {
  name: string;
  /** "barquette de 500 g" */
  unitLabel: string;
  /** Euros per unit. */
  unitPrice: number;
  /** Units still available to reserve. */
  remaining: number;
  /** Most units one customer may reserve; null for no limit. */
  maxPerCustomer: number | null;
}

export interface PublicArrival {
  id: string;
  title: string;
  description: string | null;
  /** Only SCHEDULED or OPEN arrivals are public. */
  phase: Extract<ArrivalPhase, "SCHEDULED" | "OPEN">;
  reservationOpensAt: string;
  reservationClosesAt: string;
  /** Store-local day of the pickup, "YYYY-MM-DD". */
  pickupDate: string;
  items: PublicArrivalItem[];
}

/** `arrival` must be visible on the site (see `isVisibleOnSite`), which `getVisibleArrivals` guarantees. */
export function toPublicArrival(arrival: Arrival, now: Date): PublicArrival {
  const phase = getArrivalPhase(arrival, now);
  return {
    id: arrival.id,
    title: arrival.title,
    description: arrival.description,
    phase: phase === "SCHEDULED" ? "SCHEDULED" : "OPEN",
    reservationOpensAt: arrival.reservationOpensAt,
    reservationClosesAt: arrival.reservationClosesAt,
    pickupDate: arrival.pickupDate,
    items: [...arrival.items]
      .sort((a, b) => a.position - b.position)
      .map((item) => ({
        name: item.name,
        unitLabel: item.unitLabel,
        unitPrice: item.unitPrice,
        remaining: remainingStock(item),
        maxPerCustomer: item.maxPerCustomer,
      })),
  };
}
