import { describe, expect, it } from "vitest";
import { toPublicArrival } from "@/lib/arrivals/public";
import type { Arrival } from "@/lib/arrivals/types";

const arrival: Arrival = {
  id: "33333333-3333-4333-8333-333333333333",
  title: "Poulet frais du 19 décembre",
  description: null,
  category: "CHICKEN",
  reservationOpensAt: "2026-12-10T08:00:00Z",
  reservationClosesAt: "2026-12-18T18:00:00Z",
  pickupDate: "2026-12-19",
  closedAt: null,
  createdAt: "2026-12-01T08:00:00Z",
  items: [
    { id: "b", name: "Ailes de poulet", unitLabel: "barquette de 1 kg", weightGrams: 1000, unitPrice: 8, stockTotal: 5, stockReserved: 7, maxPerCustomer: null, position: 2 },
    { id: "a", name: "Filet de poulet", unitLabel: "barquette de 500 g", weightGrams: 500, unitPrice: 12.5, stockTotal: 20, stockReserved: 3, maxPerCustomer: 4, position: 1 },
  ],
};

describe("toPublicArrival", () => {
  it("keeps the public facts, in display order, with the units left instead of the stock counters", () => {
    const pub = toPublicArrival(arrival, new Date("2026-12-15T09:00:00Z"));
    expect(pub).toEqual({
      id: arrival.id,
      title: "Poulet frais du 19 décembre",
      description: null,
      phase: "OPEN",
      reservationOpensAt: "2026-12-10T08:00:00Z",
      reservationClosesAt: "2026-12-18T18:00:00Z",
      pickupDate: "2026-12-19",
      items: [
        { name: "Filet de poulet", unitLabel: "barquette de 500 g", unitPrice: 12.5, remaining: 17, maxPerCustomer: 4 },
        { name: "Ailes de poulet", unitLabel: "barquette de 1 kg", unitPrice: 8, remaining: 0, maxPerCustomer: null },
      ],
    });
    expect(pub).not.toHaveProperty("createdAt");
  });

  it("marks an arrival whose reservations haven't opened yet as SCHEDULED", () => {
    expect(toPublicArrival(arrival, new Date("2026-12-05T09:00:00Z")).phase).toBe("SCHEDULED");
  });
});
