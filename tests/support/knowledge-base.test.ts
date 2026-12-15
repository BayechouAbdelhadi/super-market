import { describe, expect, it } from "vitest";
import { buildKnowledgeBase } from "@/lib/support/knowledge-base";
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
