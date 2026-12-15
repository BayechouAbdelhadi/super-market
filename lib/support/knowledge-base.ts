/**
 * Lesson 2: the assistant's knowledge base, built from the same store data as the website
 * (FAQ, departments, opening hours, loyalty ratio) so it can never drift from it.
 */
import { LOYALTY_CONFIG } from "../loyalty/config";
import { DEFAULT_OPENING_HOURS } from "../store/config";
import { DEPARTMENTS } from "../store/departments";
import { buildStoreFaq, type FaqItem } from "../store/faq";
import { SUPPORT_STORE } from "./config";

/** One entry Claude can answer from and cite by its `id`. */
export interface KnowledgeDocument {
  /** Stable id, cited by Claude as `[id]`, e.g. "faq-2", "rayon-surgeles", "rayon-surgeles-faq-1". */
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

/**
 * Every document, always in the same order: the order and the ids must not change between runs,
 * or citations stop matching and the cached prompt prefix changes.
 */
export function buildKnowledgeBase(): KnowledgeDocument[] {
  const storeFaq = buildStoreFaq({
    storeName: SUPPORT_STORE.name,
    address: SUPPORT_STORE.address,
    weekly: DEFAULT_OPENING_HOURS,
    euroToPointsRatio: LOYALTY_CONFIG.conversion.euroToPointsRatio,
  });

  const departments = DEPARTMENTS.flatMap((department) => [
    {
      id: `rayon-${department.slug}`,
      title: department.title,
      text: `${department.summary} Produits : ${department.products.join(", ")}.`,
    },
    ...faqDocuments(`rayon-${department.slug}-faq`, department.faq),
  ]);

  return [...faqDocuments("faq", storeFaq), ...departments];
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
