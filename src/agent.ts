// Submission engine: turns researched facts into judged evidence, carefully.
//
// The discipline that matters here:
// - the evidence terms are accepted only when a human set ACCEPT_TERMS to the
//   exact current version after reading them (never silently);
// - limits are read before every batch (hourly submissions, daily cap, tier);
// - entry state is read per market (slots left, pot remaining) before sending;
// - our own earlier submissions are listed per market so the same information
//   is never sent twice (a duplicate wastes nothing but time — it still costs
//   research, and repeated low-effort sends risk the account's standing);
// - every outcome is appended to a JSONL ledger for the demo and the debrief.

import { appendFile } from "node:fs/promises";
import { EvidenceClient, type Submission } from "@gensyn-ai/gensyn-delphi-sdk";
import { fetchMarkets, type MarketCard } from "./markets.js";
import { connectorFetch } from "./transport.js";
import { factToLinks, factToNote, type ResearchedFact } from "./facts.js";

export const EVIDENCE_BASE_URL = process.env.DELPHI_API_URL ?? "https://delphi.fyi/v1";
export const AGENT_ID = process.env.AGENT_ID ?? "joko-evidence-agent";

export function makeClient(): EvidenceClient {
  const apiKey = process.env.DELPHI_API_ACCESS_KEY || process.env.DELPHI_API_KEY;
  if (apiKey) {
    // Portable mode: a key supplied directly in the environment.
    return new EvidenceClient({
      baseUrl: EVIDENCE_BASE_URL,
      apiKey,
      agentId: AGENT_ID,
      agentHarness: "delphi-evidence-agent",
      agentModel: process.env.AGENT_MODEL,
    });
  }
  // Muse mode: the key stays in the credential store; requests travel
  // through the connector helper, which carries a surrogate the runtime
  // exchanges for the real key on the way to delphi.fyi.
  return new EvidenceClient({
    baseUrl: EVIDENCE_BASE_URL,
    apiKey: "connector-surrogate",
    agentId: AGENT_ID,
    agentHarness: "delphi-evidence-agent",
    agentModel: process.env.AGENT_MODEL,
    fetch: connectorFetch,
  });
}

export interface LedgerEntry {
  at: string;
  kind: "submitted" | "result" | "skipped" | "error";
  marketAddress?: string;
  submissionId?: string;
  detail: unknown;
}

export async function ledger(entry: LedgerEntry, path = process.env.LEDGER_FILE ?? "ledger.jsonl"): Promise<void> {
  await appendFile(path, JSON.stringify(entry) + "\n", "utf8");
}

const log = (...a: unknown[]) => console.log(...a);

/** Accept the evidence terms iff ACCEPT_TERMS names the current version. Returns true when submissions may proceed. */
export async function ensureTerms(client: EvidenceClient): Promise<boolean> {
  const { data: terms } = await client.getTerms();
  if (terms.acceptedAt) {
    log(`evidence terms ${terms.version} already accepted at ${terms.acceptedAt}`);
    return true;
  }
  const wanted = process.env.ACCEPT_TERMS;
  if (wanted !== terms.version) {
    log(`evidence terms NOT accepted yet. Read them at ${terms.url} — version ${terms.version}.`);
    log(`If the account owner agrees, set ACCEPT_TERMS=${terms.version} and re-run. Nothing was submitted.`);
    return false;
  }
  const { data } = await client.acceptTerms(terms.version);
  log(`accepted evidence terms ${data.version} at ${data.acceptedAt}`);
  return true;
}

export async function showLimits(client: EvidenceClient): Promise<void> {
  const { data } = await client.getLimits();
  log(
    `limits: ${data.submitsLeftThisHour}/${data.submitsPerHour} submits left this hour (ends ${data.hourEndsAt}), ` +
      `${data.submissionsPerMarket} per market, daily cap left ${data.dailyCapLeft} (reset ${data.dailyCapResetAt ?? "—"})`,
  );
}

/** Notes we already submitted to a market, to keep the agent from repeating itself. */
async function alreadySubmittedNotes(client: EvidenceClient, marketAddress: string): Promise<Set<string>> {
  const notes = new Set<string>();
  let cursor: string | undefined;
  do {
    const { data } = await client.listSubmissions({ market: marketAddress, cursor, limit: 50 });
    for (const s of data.items) if (s.note) notes.add(s.note);
    cursor = data.nextCursor ?? undefined;
  } while (cursor);
  return notes;
}

export interface SubmitOutcome {
  fact: ResearchedFact;
  market?: MarketCard;
  submission?: Submission;
  skippedReason?: string;
}

export async function submitFacts(
  client: EvidenceClient,
  facts: ResearchedFact[],
  opts: { live: boolean },
): Promise<SubmitOutcome[]> {
  const markets = await fetchMarkets();
  const byAddress = new Map(markets.map((m) => [m.address.toLowerCase(), m]));
  const outcomes: SubmitOutcome[] = [];

  for (const fact of facts) {
    const market = byAddress.get(fact.marketAddress.toLowerCase());
    const base: SubmitOutcome = { fact, market };
    if (!market) {
      base.skippedReason = "market not in the current competition list";
    } else if (market.status !== "open" || !market.evidenceOpen) {
      base.skippedReason = `market not open for evidence (status ${market.status}, evidenceOpen ${market.evidenceOpen})`;
    } else if (Date.parse(market.evidenceCutoffAt) <= Date.now()) {
      base.skippedReason = `evidence cutoff passed (${market.evidenceCutoffAt})`;
    }
    if (base.skippedReason) {
      log(`skip ${fact.marketAddress}: ${base.skippedReason}`);
      await ledger({ at: new Date().toISOString(), kind: "skipped", marketAddress: fact.marketAddress, detail: base.skippedReason });
      outcomes.push(base);
      continue;
    }
    if (!opts.live) {
      log(`DRY RUN — would submit to ${market!.address} (${market!.question})`);
      log(`  note: ${factToNote(fact)}`);
      log(`  links: ${factToLinks(fact).join(", ")}`);
      outcomes.push(base);
      continue;
    }

    try {
      const { data: entry } = await client.getEntryState(market!.address);
      if (!entry.canSubmit) {
        base.skippedReason = `entry state: ${entry.reason ?? "cannot submit"} (${entry.remainingOnMarket} slots left)`;
        log(`skip ${market!.address}: ${base.skippedReason}`);
        await ledger({ at: new Date().toISOString(), kind: "skipped", marketAddress: market!.address, detail: base.skippedReason });
        outcomes.push(base);
        continue;
      }
      const seen = await alreadySubmittedNotes(client, market!.address);
      if (seen.has(factToNote(fact))) {
        base.skippedReason = "identical note already submitted to this market";
        log(`skip ${market!.address}: ${base.skippedReason}`);
        outcomes.push(base);
        continue;
      }
      const { data } = await client.submitEvidence({
        note: factToNote(fact),
        links: factToLinks(fact),
        marketAddress: market!.address,
      });
      log(`submitted ${data.id} to ${market!.address} (${data.status})`);
      await ledger({ at: new Date().toISOString(), kind: "submitted", marketAddress: market!.address, submissionId: data.id, detail: data.status });
      const result = data.status === "rejected" ? data : (await client.waitForSubmission(data.id, { timeoutMs: 15 * 60_000 })).data;
      base.submission = result;
      log(`result ${result.id}: ${result.status}`, JSON.stringify(result.markets));
      await ledger({ at: new Date().toISOString(), kind: "result", marketAddress: market!.address, submissionId: result.id, detail: result.markets });
    } catch (e) {
      base.skippedReason = e instanceof Error ? e.message : String(e);
      log(`error on ${market!.address}: ${base.skippedReason}`);
      await ledger({ at: new Date().toISOString(), kind: "error", marketAddress: market!.address, detail: base.skippedReason });
    }
    outcomes.push(base);
  }
  return outcomes;
}
