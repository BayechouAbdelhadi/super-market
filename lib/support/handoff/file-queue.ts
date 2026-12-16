/**
 * Adapter: hand-off tickets as JSON lines in a local file (git-ignored `.support/handoffs.jsonl`).
 * Good enough for the course CLI; a deployed assistant would use an adapter that emails the staff or writes
 * to the database behind an API route.
 */
import { randomUUID } from "node:crypto";
import { appendFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { HandoffQueue, HandoffTicket, HandoffTicketDraft } from "./ports";

export class FileHandoffQueue implements HandoffQueue {
  constructor(private readonly filePath: string) {}

  private async readAll(): Promise<HandoffTicket[]> {
    try {
      const text = await readFile(this.filePath, "utf8");
      return text
        .split("\n")
        .filter((line) => line.trim() !== "")
        .map((line) => JSON.parse(line) as HandoffTicket);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
  }

  async add(draft: HandoffTicketDraft): Promise<HandoffTicket> {
    const existing = (await this.readAll()).find((ticket) => ticket.requestId === draft.requestId);
    if (existing) return existing;
    const ticket: HandoffTicket = { ...draft, id: randomUUID(), createdAt: new Date().toISOString() };
    await mkdir(path.dirname(this.filePath), { recursive: true });
    await appendFile(this.filePath, `${JSON.stringify(ticket)}\n`, "utf8");
    return ticket;
  }
}

/** In memory, for tests and the scenario check: nothing is written anywhere. */
export class MemoryHandoffQueue implements HandoffQueue {
  readonly tickets: HandoffTicket[] = [];

  async add(draft: HandoffTicketDraft): Promise<HandoffTicket> {
    const existing = this.tickets.find((ticket) => ticket.requestId === draft.requestId);
    if (existing) return existing;
    const ticket: HandoffTicket = { ...draft, id: randomUUID(), createdAt: new Date().toISOString() };
    this.tickets.push(ticket);
    return ticket;
  }
}
