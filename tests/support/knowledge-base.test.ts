import { describe, expect, it } from "vitest";
import { buildKnowledgeBase, formatKnowledgeBase } from "@/lib/support/knowledge-base";
import { fetchStoreData, parseSettingsResponse, type StoreData } from "@/lib/support/store-data";
import { DEFAULT_APP_SETTINGS } from "@/lib/settings/types";
import { DEPARTMENTS } from "@/lib/store/departments";
import { GET } from "@/app/api/settings/route";

const NOW = new Date("2026-12-15T12:00:00Z");

/** Settings as an admin could have saved them: other hours, a phone number, a Christmas closure. */
const storeData: StoreData = {
  store: { ...DEFAULT_APP_SETTINGS.store, storeName: "Super Market Calais", phone: "0600000000", email: "" },
  loyalty: { ...DEFAULT_APP_SETTINGS.loyalty, euroToPointsRatio: 2 },
  hours: {
    weekly: { ...DEFAULT_APP_SETTINGS.hours.weekly, 0: [{ open: "10:00", close: "13:00" }] },
    closures: [{ id: "noel", startDate: "2026-12-25", endDate: "2026-12-25", reason: "Noël" }],
  },
};

describe("buildKnowledgeBase", () => {
  const docs = buildKnowledgeBase(storeData, NOW);

  it("has the store FAQ, contact, closures, loyalty, and every department with its FAQ", () => {
    const departmentFaqCount = DEPARTMENTS.reduce((sum, department) => sum + department.faq.length, 0);
    expect(docs).toHaveLength(9 + 3 + DEPARTMENTS.length + departmentFaqCount);
  });

  it("gives every document a unique id", () => {
    expect(new Set(docs.map((doc) => doc.id)).size).toBe(docs.length);
  });

  it("builds the same documents in the same order for the same data", () => {
    expect(buildKnowledgeBase(storeData, NOW)).toEqual(docs);
  });

  it("uses the saved settings, not the defaults", () => {
    const text = (id: string) => docs.find((doc) => doc.id === id)?.text;
    expect(text("faq-2")).toContain("10h à 13h");
    expect(text("faq-9")).toContain("2 points");
    expect(text("contact")).toContain("06 00 00 00 00");
    expect(text("fermetures")).toContain("25 déc. (Noël)");
  });

  it("says when no closure is announced", () => {
    const text = buildKnowledgeBase({ ...storeData, hours: { ...storeData.hours, closures: [] } }, NOW).find(
      (doc) => doc.id === "fermetures"
    )?.text;
    expect(text).toContain("Aucune fermeture exceptionnelle");
  });
});

describe("store data from the app's API", () => {
  it("reads what GET /api/settings returns", async () => {
    const fetcher = (async () => GET()) as unknown as typeof fetch;
    const data = await fetchStoreData("https://store.test/", fetcher);
    expect(data.store.storeName.length).toBeGreaterThan(1);
    expect(Object.keys(data.hours.weekly)).toHaveLength(7);
  });

  it("calls /api/settings on the configured app", async () => {
    const urls: string[] = [];
    const fetcher = (async (url: string) => {
      urls.push(url);
      return Response.json({ settings: storeData });
    }) as unknown as typeof fetch;
    await fetchStoreData("https://store.test/", fetcher);
    expect(urls).toEqual(["https://store.test/api/settings"]);
  });

  it("rejects a response that doesn't match the settings shape", () => {
    expect(() => parseSettingsResponse({ settings: { store: {} } })).toThrow(/Unexpected \/api\/settings response/);
  });

  it("fails clearly when the app answers with an error", async () => {
    const fetcher = (async () => new Response("down", { status: 503 })) as unknown as typeof fetch;
    await expect(fetchStoreData("https://store.test", fetcher)).rejects.toThrow("HTTP 503");
  });
});

describe("formatKnowledgeBase", () => {
  it("wraps each document in a <document> tag with its id", () => {
    const xml = formatKnowledgeBase([{ id: "faq-1", title: "Horaires ?", text: "9h – 19h30." }]);
    expect(xml).toBe(
      '<knowledge_base>\n  <document id="faq-1">\n    <title>Horaires ?</title>\n    <text>9h – 19h30.</text>\n  </document>\n</knowledge_base>'
    );
  });

  it("escapes characters that would break the XML", () => {
    const xml = formatKnowledgeBase([{ id: "x", title: "A & B", text: 'Dites "<stop>"' }]);
    expect(xml).toContain("<title>A &amp; B</title>");
    expect(xml).toContain("<text>Dites &quot;&lt;stop&gt;&quot;</text>");
  });

  it("is byte for byte the same for the same data", () => {
    const xml = formatKnowledgeBase(buildKnowledgeBase(storeData, NOW));
    expect(xml.match(/<document id=/g)).toHaveLength(buildKnowledgeBase(storeData, NOW).length);
    expect(formatKnowledgeBase(buildKnowledgeBase(storeData, NOW))).toBe(xml);
  });
});
