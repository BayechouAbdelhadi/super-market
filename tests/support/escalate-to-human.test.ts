import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { FileHandoffQueue, MemoryHandoffQueue } from "@/lib/support/handoff/file-queue";
import { escalateToHumanTool, HANDOFF_DECLINED } from "@/lib/support/tools/escalate-to-human";
import { callTool } from "./tool-harness";

const input = { reason: "reclamation", summary: "Barquette de poulet abîmée achetée samedi.", contact: "06 00 00 00 00" };

describe("escalate_to_human tool", () => {
  it("asks first, then creates one ticket", async () => {
    const queue = new MemoryHandoffQueue();
    const questions: string[] = [];
    const tool = escalateToHumanTool(queue, async (q) => (questions.push(q), true));

    const outcome = await callTool(tool, input, "toolu_1");

    expect(questions[0]).toContain("Barquette de poulet abîmée");
    expect(outcome.isError).toBe(false);
    expect(JSON.parse(outcome.content as string)).toEqual({ transmis: true, ticket: queue.tickets[0].id });
    expect(queue.tickets[0]).toMatchObject({ requestId: "toolu_1", reason: "reclamation", contact: "06 00 00 00 00" });
  });

  it("creates nothing when the customer declines, and says so to Claude", async () => {
    const queue = new MemoryHandoffQueue();
    const outcome = await callTool(escalateToHumanTool(queue, async () => false), input);
    expect(outcome).toEqual({ isError: true, content: HANDOFF_DECLINED });
    expect(queue.tickets).toHaveLength(0);
  });

  it("is idempotent: the same tool call retried gives the same ticket", async () => {
    const queue = new MemoryHandoffQueue();
    const tool = escalateToHumanTool(queue, async () => true);
    await callTool(tool, input, "toolu_1");
    await callTool(tool, input, "toolu_1");
    expect(queue.tickets).toHaveLength(1);
  });

  it("rejects a reason outside the list and an empty summary before asking anyone", async () => {
    let asked = false;
    const tool = escalateToHumanTool(new MemoryHandoffQueue(), async () => (asked = true));
    expect((await callTool(tool, { ...input, reason: "urgent" })).isError).toBe(true);
    expect((await callTool(tool, { ...input, summary: "  " })).isError).toBe(true);
    expect(asked).toBe(false);
  });

  it("takes no customer id: identity never comes from the model", () => {
    const tool = escalateToHumanTool(new MemoryHandoffQueue(), async () => true);
    expect("input_schema" in tool && Object.keys(tool.input_schema.properties ?? {})).toEqual(["reason", "summary", "contact"]);
  });
});

describe("FileHandoffQueue", () => {
  let dir = "";
  afterEach(async () => dir && rm(dir, { recursive: true, force: true }));

  it("appends one JSON line per ticket and finds a retried request", async () => {
    dir = await mkdtemp(path.join(tmpdir(), "handoff-"));
    const queue = new FileHandoffQueue(path.join(dir, "nested", "handoffs.jsonl"));
    const draft = { requestId: "toolu_1", reason: "demande_du_client" as const, summary: "Parler à un responsable.", contact: null };

    const first = await queue.add(draft);
    const again = await queue.add(draft);

    expect(again.id).toBe(first.id);
    const lines = (await readFile(path.join(dir, "nested", "handoffs.jsonl"), "utf8")).trim().split("\n");
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0])).toMatchObject({ requestId: "toolu_1", contact: null });
  });
});
