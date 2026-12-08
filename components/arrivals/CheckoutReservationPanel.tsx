"use client";

import { useEffect, useState } from "react";
import { BellRing, ShoppingBasket } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { isActiveReservation } from "@/lib/arrivals/domain";
import type { CheckoutReservation, Reservation } from "@/lib/arrivals/types";
import { ReservationActions } from "./ReservationActions";
import { ReservationLines } from "./ReservationLines";
import { ReservationStatusBadge } from "./ReservationStatusBadge";
import { ReservationTimeline } from "./ReservationTimeline";
import { formatDateTime, formatDay } from "./format";

/**
 * Customer's reservations waiting for pickup, on the checkout customer page
 * (cashier and admin). Due ones (pickup today or past) come first, flagged. Hidden when there is none.
 */
export function CheckoutReservationPanel({ customerId }: { customerId: string }) {
  const [reservations, setReservations] = useState<CheckoutReservation[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/loyalty/customers/${customerId}/reservation`)
      .then((res) => (res.ok ? res.json() : { reservations: [] }))
      .then((data) => {
        if (!cancelled) setReservations(data.reservations ?? []);
      })
      .catch((err) => console.error("Erreur chargement réservations :", err));
    return () => {
      cancelled = true;
    };
  }, [customerId]);

  const handleChanged = (updated: Reservation) =>
    setReservations((current) => current.map((r) => (r.id === updated.id ? { ...updated, due: r.due } : r)));

  if (reservations.length === 0) return null;

  return (
    <div className="flex flex-col gap-4">
      {reservations.map((reservation) => (
        <ReservationCard key={reservation.id} reservation={reservation} onChanged={handleChanged} />
      ))}
    </div>
  );
}

function ReservationCard({
  reservation,
  onChanged,
}: {
  reservation: CheckoutReservation;
  onChanged: (updated: Reservation) => void;
}) {
  const highlighted = reservation.due && isActiveReservation(reservation.status);

  return (
    <Card
      padded="lg"
      className={highlighted ? "gap-5 border-2 border-primary bg-warning-subtle shadow-primary" : "gap-5"}
      data-due={highlighted || undefined}
    >
      {highlighted && (
        <Badge variant="brand" size="lg" className="w-fit">
          <BellRing aria-hidden className="size-4" />À remettre maintenant
        </Badge>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-hover text-text">
            <ShoppingBasket aria-hidden className="size-5" />
          </span>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-primary-ink">Réservation</p>
            <h2 className="text-lg font-bold text-text">{reservation.arrival.title}</h2>
            <p className="text-sm text-text-muted">Retrait le {formatDay(reservation.arrival.pickupDate)}</p>
            {reservation.history.length < 2 && (
              <p className="text-xs text-text-muted">Réservée le {formatDateTime(reservation.createdAt)}</p>
            )}
          </div>
        </div>
        <ReservationStatusBadge status={reservation.status} />
      </div>

      <ReservationTimeline history={reservation.history} orientation="horizontal" />

      <ReservationLines lines={reservation.lines} totalAmount={reservation.totalAmount} />

      {isActiveReservation(reservation.status) && <ReservationActions reservation={reservation} onChanged={onChanged} />}
    </Card>
  );
}
