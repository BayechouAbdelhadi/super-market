import { describe, expect, it } from "vitest";
import { buildKnowledgeBase, formatKnowledgeBase } from "@/lib/support/knowledge-base";
import { DEPARTMENTS } from "@/lib/store/departments";

describe("buildKnowledgeBase", () => {
  const docs = buildKnowledgeBase();

  it("has one document per store FAQ item, department and department FAQ item", () => {
    const departmentFaqCount = DEPARTMENTS.reduce((sum, department) => sum + department.faq.length, 0);
    expect(docs).toHaveLength(9 + DEPARTMENTS.length + departmentFaqCount);
  });

  it("gives every document a unique id", () => {
    expect(new Set(docs.map((doc) => doc.id)).size).toBe(docs.length);
  });

  it("builds the same documents in the same order on every call", () => {
    expect(buildKnowledgeBase()).toEqual(docs);
  });

  it("takes the opening hours from the store settings", () => {
    expect(docs.find((doc) => doc.id === "faq-2")?.text).toContain("19h30");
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

  it("renders all 28 documents, byte for byte the same on every call", () => {
    const xml = formatKnowledgeBase(buildKnowledgeBase());
    expect(xml.match(/<document id=/g)).toHaveLength(buildKnowledgeBase().length);
    expect(formatKnowledgeBase(buildKnowledgeBase())).toBe(xml);
  });
});
