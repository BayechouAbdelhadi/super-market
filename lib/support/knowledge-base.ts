/**
 * Lesson 2: the assistant's knowledge base, built from the same data the website uses: the live settings
 * read through the app's API (name, contact, hours, closures, loyalty rules) and the store's departments.
 */
import { formatPhone } from "../store/contact";
import { STORE_TIME_ZONE, UPCOMING_CLOSURES_WINDOW_DAYS } from "../store/config";
import { DEPARTMENTS } from "../store/departments";
import { buildStoreFaq, type FaqItem } from "../store/faq";
import { formatClosureDates, getUpcomingClosures } from "../store/opening-hours";
import type { StoreData } from "./store-data";

/** One entry Claude can answer from and cite by its `id`. */
export interface KnowledgeDocument {
  /** Stable id, cited by Claude as `[id]`, e.g. "faq-2", "contact", "rayon-surgeles-faq-1". */
  id: string;
  title: string;
  text: string;
}

/** FAQ items → documents "<prefix>-1", "<prefix>-2", … in their display order. */
function faqDocuments(prefix: string, items: FaqItem[]): KnowledgeDocument[] {
  return items.map((item, index) => ({
    id: `${prefix}-${index + 1}`,
    title: item.question,
    text: item.answer,
  }));
}

/** How to reach the store: what the assistant hands over when it doesn't know. */
function contactDocument({ store }: StoreData): KnowledgeDocument {
  const lines = [
    store.phone && `Téléphone : ${formatPhone(store.phone)}.`,
    store.email && `Email : ${store.email}.`,
    store.address && `Adresse : ${store.address}.`,
  ].filter(Boolean);
  return { id: "contact", title: `Contacter ${store.storeName}`, text: lines.join(" ") };
}

/** Loyalty rules beyond the FAQ's points ratio: what points are worth and when they can be used. */
function loyaltyDocument({ loyalty }: StoreData): KnowledgeDocument {
  const maxDiscount =
    loyalty.maxDiscountPerTransactionEuro > 0
      ? `La réduction est limitée à ${loyalty.maxDiscountPerTransactionEuro} € par passage en caisse.`
      : "La réduction n'est pas plafonnée.";
  return {
    id: "fidelite",
    title: "Valeur et utilisation des points de fidélité",
    text:
      `1 point vaut ${loyalty.pointValueInEuro} € de réduction. ` +
      `Les points s'utilisent en caisse à partir de ${loyalty.minPointsToRedeem} points. ${maxDiscount}`,
  };
}

/** Exceptional closures announced on the site (same window as the website), or a clear "none". */
function closuresDocument({ hours }: StoreData, now: Date): KnowledgeDocument {
  const upcoming = getUpcomingClosures(now, hours.closures, STORE_TIME_ZONE, UPCOMING_CLOSURES_WINDOW_DAYS);
  const text =
    upcoming.length === 0
      ? `Aucune fermeture exceptionnelle n'est annoncée pour les ${UPCOMING_CLOSURES_WINDOW_DAYS} prochains jours.`
      : `Fermetures exceptionnelles annoncées : ${upcoming
          .map((closure) => `${formatClosureDates(closure)}${closure.reason ? ` (${closure.reason})` : ""}`)
          .join(" ; ")}.`;
  return { id: "fermetures", title: "Fermetures exceptionnelles à venir", text };
}

/**
 * Every document, always in the same order: the ids must not change between runs (Claude cites them),
 * and the same data must give the same text (the cached prompt prefix depends on it).
 * `now` only decides which exceptional closures count as upcoming.
 */
export function buildKnowledgeBase(data: StoreData, now: Date): KnowledgeDocument[] {
  const storeFaq = buildStoreFaq({
    storeName: data.store.storeName,
    address: data.store.address,
    weekly: data.hours.weekly,
    euroToPointsRatio: data.loyalty.euroToPointsRatio,
  });

  const departments = DEPARTMENTS.flatMap((department) => [
    {
      id: `rayon-${department.slug}`,
      title: department.title,
      text: `${department.summary} Produits : ${department.products.join(", ")}.`,
    },
    ...faqDocuments(`rayon-${department.slug}-faq`, department.faq),
  ]);

  return [
    ...faqDocuments("faq", storeFaq),
    contactDocument(data),
    closuresDocument(data, now),
    loyaltyDocument(data),
    ...departments,
  ];
}

/** Escapes the characters that would break the XML structure (`&`, `<`, `>`, `"`). */
function escapeXml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * Renders the documents as the `<knowledge_base>` block of the system prompt: one `<document>` per entry,
 * its `id` as an attribute so Claude can cite it. Same input → byte-for-byte same output (needed for caching).
 */
export function formatKnowledgeBase(docs: KnowledgeDocument[]): string {
  const documents = docs.map(
    (doc) =>
      `  <document id="${escapeXml(doc.id)}">\n` +
      `    <title>${escapeXml(doc.title)}</title>\n` +
      `    <text>${escapeXml(doc.text)}</text>\n` +
      `  </document>`
  );
  return `<knowledge_base>\n${documents.join("\n")}\n</knowledge_base>`;
}
