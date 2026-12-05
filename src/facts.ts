// Researched facts, one entry per intended submission.
//
// Research is the product in this competition: a fact only earns if it is
// dated, tied to a primary source, relevant to the market's resolution
// criteria, and not already priced by the forecaster. Facts are prepared in
// `facts.json` next to the project root (see facts.example.json) so every
// submission is deliberate and reviewable before it is sent — the agent never
// invents evidence on its own.

import { readFile } from "node:fs/promises";

export interface ResearchedFact {
  /** Market contract address the fact is for. */
  marketAddress: string;
  /** The date the fact is true on / was published, `YYYY-MM-DD`. */
  date: string;
  /** One or two sentences: the dated fact itself, with the key figures. */
  fact: string;
  /** Primary source URL for the fact. */
  source: string;
  /** Optional extra source URLs (a submission holds at most 3 items total:
   *  the note plus every link and file, so keep note + links <= 3). */
  extraLinks?: string[];
}

export async function loadFacts(path = process.env.FACTS_FILE ?? "facts.json"): Promise<ResearchedFact[]> {
  const raw = await readFile(path, "utf8");
  const parsed = JSON.parse(raw) as ResearchedFact[];
  if (!Array.isArray(parsed)) throw new Error(`${path}: expected a JSON array of facts`);
  for (const [i, f] of parsed.entries()) {
    if (!f.marketAddress || !f.date || !f.fact || !f.source) {
      throw new Error(`${path}: fact #${i} is missing marketAddress, date, fact or source`);
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date)) {
      throw new Error(`${path}: fact #${i} has a bad date "${f.date}" (want YYYY-MM-DD)`);
    }
    const items = 1 + 1 + (f.extraLinks?.length ?? 0);
    if (items > 3) throw new Error(`${path}: fact #${i} uses ${items} submission items; the limit is 3`);
  }
  return parsed;
}

/** The note text sent with a submission, following the starter's convention. */
export const factToNote = (f: ResearchedFact): string => `As of ${f.date}: ${f.fact}`;

export const factToLinks = (f: ResearchedFact): string[] => [f.source, ...(f.extraLinks ?? [])];
