/**
 * Lesson 3, tool 1: `check_opening`, whether the store is open on a given day.
 *
 * Read-only and computed: the date math is done by the app's own opening-hours code, not by the model, so
 * "vous êtes ouverts le 26 ?" gets the weekly schedule AND the exceptional closures right every time.
 */
import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import { ToolError } from "@anthropic-ai/sdk/lib/tools/ToolError";
import { z } from "zod";
import { STORE_TIME_ZONE } from "../../store/config";
import {
  addDays,
  DAY_NAMES,
  findClosure,
  formatDayHours,
  getZonedDayTime,
  type DayIndex,
  type OpeningHours,
} from "../../store/opening-hours";
import { SUPPORT_OPENING_LOOKAHEAD_DAYS } from "../config";

/**
 * What Claude must send. Zod is the single source: the SDK turns it into the tool's JSON Schema, and the runner
 * validates every call against it before `run`. The JSON Schema only says "string" (strict mode checks the shape);
 * the `refine` checks the meaning in our code, so a call like "26/12" comes back as an error result Claude can fix.
 */
export const CheckOpeningInputSchema = z.object({
  date: z
    .string()
    .describe("Jour à vérifier, au format YYYY-MM-DD, heure de Paris. Exemple : 2026-12-26.")
    .refine((value) => z.iso.date().safeParse(value).success, "La date doit être au format YYYY-MM-DD, par exemple 2026-12-26."),
});

/** What the tool returns to Claude: facts only, already formatted the way the website shows them. */
export interface OpeningCheck {
  date: string;
  /** "Samedi" */
  weekday: string;
  open: boolean;
  /** "8h30 – 20h", "9h – 12h30 · 14h – 19h30", or "Fermé" */
  hours: string;
  /** Exceptional closure covering this day, e.g. "Noël"; null on a normal day. */
  closure: string | null;
}

/** Day of week of a calendar date, with no time zone involved ("2026-12-26" → 6, Saturday). */
function weekdayOf(isoDate: string): DayIndex {
  return new Date(`${isoDate}T12:00:00Z`).getUTCDay() as DayIndex;
}

/** Pure function, unit-tested: is the store open on `isoDate`, and with which hours. */
export function checkOpening(isoDate: string, hours: OpeningHours): OpeningCheck {
  const day = weekdayOf(isoDate);
  const closure = findClosure(isoDate, hours.closures);
  if (closure) {
    return {
      date: isoDate,
      weekday: DAY_NAMES[day],
      open: false,
      hours: "Fermé",
      closure: closure.reason || "Fermeture exceptionnelle",
    };
  }
  const ranges = hours.weekly[day];
  return { date: isoDate, weekday: DAY_NAMES[day], open: ranges.length > 0, hours: formatDayHours(ranges), closure: null };
}

/**
 * The tool Claude sees. `hours` and `now` are bound when the tools are built, so the model only ever sends a date.
 * A date the tool refuses becomes a ToolError: the runner sends it back with `is_error: true`, Claude reads the
 * sentence and can ask the customer again, instead of the whole conversation crashing.
 */
export function checkOpeningTool(hours: OpeningHours, now: Date) {
  return betaZodTool({
    name: "check_opening",
    description:
      "Dit si le magasin est ouvert un jour donné et donne les horaires de ce jour, fermetures exceptionnelles comprises. " +
      "Utilise-le dès que le client parle d'un jour précis (aujourd'hui, demain, samedi, le 26 décembre…) au lieu de " +
      `lire toi-même le planning de la semaine. Calcule la date à partir de la date du jour. Répond jusqu'à ${SUPPORT_OPENING_LOOKAHEAD_DAYS} jours à l'avance ; ` +
      "ne connaît ni les prix, ni les stocks, ni les promotions.",
    inputSchema: CheckOpeningInputSchema,
    strict: true,
    run: ({ date }) => {
      const today = getZonedDayTime(now, STORE_TIME_ZONE).date;
      if (date < today) {
        throw new ToolError(`Le ${date} est déjà passé (nous sommes le ${today}). Vérifie la date demandée par le client.`);
      }
      const lastDay = addDays(today, SUPPORT_OPENING_LOOKAHEAD_DAYS);
      if (date > lastDay) {
        throw new ToolError(
          `Le ${date} est trop loin : je ne réponds que jusqu'au ${lastDay}. Dis au client que les horaires ne sont pas encore fixés.`
        );
      }
      return JSON.stringify(checkOpening(date, hours));
    },
  });
}
