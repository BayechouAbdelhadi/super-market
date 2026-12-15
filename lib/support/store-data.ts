/**
 * Lesson 2: the live store data the knowledge base is built from, read from the app's own public API
 * (`GET /api/settings`), so the assistant sees exactly what the website shows: name, contact, opening hours,
 * exceptional closures and loyalty rules as the admins last saved them.
 */
import { z } from "zod";
import { AppSettingsSchema, OpeningHoursSchema } from "../settings/validation";
import type { AppSettings } from "../settings/types";

/** The part of the app settings the assistant needs. */
export type StoreData = Pick<AppSettings, "store" | "hours" | "loyalty">;

/** Shape of `GET /api/settings`, validated before anything reaches the prompt. */
const SettingsResponseSchema = z.object({
  settings: z.object({
    store: AppSettingsSchema.shape.store,
    loyalty: AppSettingsSchema.shape.loyalty,
    hours: OpeningHoursSchema,
  }),
});

/** Validates a `GET /api/settings` response body; throws with the first problem found. */
export function parseSettingsResponse(body: unknown): StoreData {
  const parsed = SettingsResponseSchema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error(`Unexpected /api/settings response at "${issue.path.join(".")}": ${issue.message}`);
  }
  const { store, loyalty, hours } = parsed.data.settings;
  return { store, loyalty, hours };
}

/** Reads the store data from a running instance of the app, e.g. "https://supermarketcalais.com". */
export async function fetchStoreData(appUrl: string, fetcher: typeof fetch = fetch): Promise<StoreData> {
  const url = `${appUrl.replace(/\/+$/, "")}/api/settings`;
  const response = await fetcher(url, { headers: { accept: "application/json" } });
  if (!response.ok) {
    throw new Error(`GET ${url} failed: HTTP ${response.status}`);
  }
  return parseSettingsResponse(await response.json());
}
