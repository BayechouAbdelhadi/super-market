import { NextResponse } from "next/server";
import { featureDisabledResponse } from "@/lib/arrivals/api-errors";
import { isArrivalsCustomerEnabled } from "@/lib/arrivals/flags";
import { toPublicArrival } from "@/lib/arrivals/public";
import { getVisibleArrivals } from "@/lib/arrivals/service";

export const dynamic = "force-dynamic";

/**
 * Public, read-only: the arrivals the home page shows (reservations open or about to open), with the units
 * left per product. No session needed, like `GET /api/settings`: it exposes nothing the home page doesn't.
 * Bounded by ARRIVALS_CONFIG.homeMaxCount inside `getVisibleArrivals`, which never throws (empty list instead).
 */
export async function GET() {
  if (!isArrivalsCustomerEnabled()) return featureDisabledResponse();
  const now = new Date();
  const arrivals = await getVisibleArrivals(now);
  return NextResponse.json({ arrivals: arrivals.map((arrival) => toPublicArrival(arrival, now)) });
}
