import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/loyalty/api-auth";
import { readCustomerId } from "@/lib/loyalty/route-params";
import { getActiveReservationsForCustomer } from "@/lib/arrivals/service";
import { arrivalErrorResponse, featureDisabledResponse } from "@/lib/arrivals/api-errors";
import { isArrivalsCustomerEnabled } from "@/lib/arrivals/flags";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

/** The customer's reservations still waiting for pickup, due ones first (empty when none), shown at the checkout. */
export async function GET(_req: NextRequest, { params }: RouteParams) {
  const auth = await requireAuth(["ADMIN", "CASHIER"]);
  if (!auth.authorized) return auth.response;
  if (!isArrivalsCustomerEnabled()) return featureDisabledResponse();

  const { id, response } = await readCustomerId(params);
  if (response) return response;

  try {
    const reservations = await getActiveReservationsForCustomer(id);
    return NextResponse.json({ reservations });
  } catch (err) {
    return arrivalErrorResponse(
      err,
      "GET /api/loyalty/customers/[id]/reservation",
      "FETCH_FAILED",
      "Impossible de récupérer les réservations du client."
    );
  }
}
