// Market discovery for the Delphi evidence competition.
//
// The competition site publishes the full market list as JSON. Each market
// carries everything the agent needs to decide where research effort pays:
// the question, the resolution criteria, the primary data sources the market
// names, the forecaster's current odds, the evidence cutoff, and how much of
// the judgement pot is still unclaimed.

export interface MarketCard {
  address: string;
  question: string;
  delphiUrl?: string;
  category?: string;
  categoryLabel?: string;
  marketTier?: string;
  wave?: number;
  status: string;
  odds: { yes: number; no: number };
  closesAt?: string;
  evidenceCutoffAt: string;
  evidenceOpen: boolean;
  resolutionCriteria?: string;
  dataSources?: string[];
  pots?: { judgement: string; settlement: string };
  potsRemaining?: { judgement: string; settlement: string };
  listedAt?: string;
  settled?: boolean;
}

export const COMPETITION_SITE_URL =
  process.env.COMPETITION_SITE_URL ?? "https://competition.delphi.fyi";

export async function fetchMarkets(
  siteUrl = COMPETITION_SITE_URL,
  fetchFn: typeof fetch = fetch,
): Promise<MarketCard[]> {
  const res = await fetchFn(new URL("/markets.json", siteUrl).toString(), {
    headers: { "User-Agent": "delphi-evidence-agent/0.1" },
  });
  if (!res.ok) throw new Error(`GET /markets.json failed: ${res.status}`);
  const body = (await res.json()) as MarketCard[] | { markets: MarketCard[] };
  return Array.isArray(body) ? body : body.markets;
}

export interface TargetScore {
  market: MarketCard;
  score: number;
  reasons: string[];
  hoursToCutoff: number;
  judgementPotLeftUsd: number;
}

/**
 * Rank markets by expected value of one research hour:
 * - evidence must still be open and the cutoff comfortably ahead;
 * - odds near 50% mean the forecaster is uncertain, so a strong fact moves it most;
 * - judgement pot remaining is the money actually on the table;
 * - niche / local-language / official-statistics markets are the least crowded.
 */
export function rankTargets(markets: MarketCard[], now = Date.now()): TargetScore[] {
  const scored: TargetScore[] = [];
  for (const m of markets) {
    if (m.status !== "open" || !m.evidenceOpen) continue;
    const cutoff = Date.parse(m.evidenceCutoffAt);
    if (!Number.isFinite(cutoff) || cutoff <= now) continue;
    const hoursToCutoff = (cutoff - now) / 3_600_000;
    const p = m.odds?.yes ?? NaN;
    if (!Number.isFinite(p)) continue;

    const reasons: string[] = [];
    let score = 0;

    // Forecaster uncertainty peaks at 50/50.
    const uncertainty = 1 - Math.abs(p - 0.5) * 2; // 1 at 0.5, 0 at 0/1
    score += uncertainty * 40;
    reasons.push(`odds ${(p * 100).toFixed(0)}% yes (uncertainty ${(uncertainty * 100).toFixed(0)}%)`);

    // Money left in the judgement pot (base units, 6 decimals).
    const potLeft = m.potsRemaining?.judgement
      ? Number(m.potsRemaining.judgement) / 1e6
      : m.pots?.judgement
        ? Number(m.pots.judgement) / 1e6
        : 0;
    score += Math.min(potLeft, 20); // pot is $20 at most
    reasons.push(`judgement pot left $${potLeft.toFixed(2)}`);

    // Urgency: cutoffs inside 48h deserve attention now, but leave a buffer.
    if (hoursToCutoff < 2) {
      score -= 30;
      reasons.push("cutoff too close (<2h) — skip unless the fact is already in hand");
    } else if (hoursToCutoff <= 48) {
      score += 10;
      reasons.push(`cutoff in ${hoursToCutoff.toFixed(0)}h — urgent`);
    }

    // Less crowded categories first.
    const quiet = new Set(["niche_communities", "local_language", "official_statistics", "releases_standards"]);
    if (m.category && quiet.has(m.category)) {
      score += 8;
      reasons.push(`category ${m.category} (typically less crowded)`);
    }

    scored.push({ market: m, score, reasons, hoursToCutoff, judgementPotLeftUsd: potLeft });
  }
  return scored.sort((a, b) => b.score - a.score);
}
