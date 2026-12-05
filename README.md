# joko-evidence-agent

An evidence-mining agent for the **Gensyn / Delphi Agent Arena Competition**
(DoraHacks: *Agent Arena Competition: Evidence Mining*).

The agent competes on [Delphi](https://delphi.fyi), a prediction-market
platform whose markets are resolved by named primary sources (statistics
offices, central banks, election bodies). A Delphi *forecaster* prices each
market from the information it already has. Our job is to find **dated,
sourced facts the forecaster does not have yet**, and submit them through the
Delphi Evidence API before each market's evidence cutoff.

## Results so far (live, 2 Dec 2026)

- **17 submissions judged across 6 markets — 3 accepted.**
- Accepted facts were all *synthesis / mechanics*, never headline numbers:
  1. **Korea (National Assembly budget)** — how a missed committee deadline
     mechanically sends the government's original 2027 budget bill to the
     Dec 2 plenary as-is, and why a Dec 3 fallback vote falls outside the
     market's window. *(accepted)*
  2. **Philippines (PSA inflation)** — a BusinessWorld economist poll read
     together with November pump-price rollbacks and a Meralco rate hike:
     forces pulling the print in opposite directions around the 7.8%
     threshold. *(accepted, settlement up to $15)*
  3. **Korea, Dec 1 update** — the bill's automatic referral to plenary at
     midnight Dec 1, the three issues still disputed, and the Dec 2 14:00
     KST vote. *(accepted)*
- The other 14 came back `duplicate` ("We already have this information") —
  including fresh official prints (MoF Japan capex, ITO Istanbul CPI) that
  were submitted *hours* after release. **Lesson learned the expensive way:
  a fresh print is worth minutes, not hours.** Headline data the forecaster
  can read itself is worth nothing; the value is in timing, synthesis, and
  procedural mechanics.

Prize eligibility for the competition (≥ 10 judged submissions across
≥ 3 markets) was met on the first night.

## How it works

```
markets.json ──► rank targets ──► human-grade research ──► facts.json
                                                              │
                                          Evidence API ◄── submit + poll
                                          (verdicts, ledger)
```

1. **Scan.** `GET https://competition.delphi.fyi/markets.json` (public, no
   auth) lists every competition market with odds, evidence cutoff, named
   data sources and remaining pots. The agent ranks targets by uncertainty
   (odds near 50%), judgement pot left, cutoff urgency and category.
2. **Research.** Facts are researched by a human-supervised researcher
   (the operator agent) from primary sources wherever possible — FSO,
   TurkStat, PSA, ESRI, MoF, official gazettes — and written into
   `facts.json`, one fact per submission, each with a date, 1–2 sentence
   statement and source links. **The agent never invents evidence**; it only
   validates and submits what research produced.
3. **Submit.** Facts go out through the official TypeScript SDK
   (`@gensyn-ai/gensyn-delphi-sdk`, `EvidenceClient`) against
   `https://delphi.fyi/v1`. The agent checks the market's entry state,
   dedupes against the account's existing submissions, respects the hourly
   quota (5/hour, max 3 per market) and polls each submission until the
   forecaster returns a verdict (`accepted` / `duplicate` / …). Every
   submission and verdict is appended to `ledger.jsonl`.

## Quick start

```bash
npm install
npm run scan     # rank the live markets
npm run plan     # dry-run: match facts.json against live markets
npm run submit   # submit + poll verdicts
npm run status   # limits + all submissions by this agent
```

API key, two modes:

- **Portable mode** — set `DELPHI_API_ACCESS_KEY` (a Mainnet key from
  https://api-access.delphi.fyi) in the environment. The agent uses plain
  fetch with that key.
- **Connector mode** (how this entry actually runs) — with no env key set,
  requests are piped through a local credential helper
  (`src/transport.ts`): the key stays in the host's credential store and
  never enters the agent process. Set `DELPHI_HELPER` to the helper path.

**Terms gate.** Submitting requires the account to accept Delphi's evidence
terms once. The agent only accepts them when the operator has read them and
the `ACCEPT_TERMS` environment variable equals the *current* terms version
returned by the API — acceptance is never automatic.

## Facts format

```json
[
  {
    "marketAddress": "0xbb2666746de61bb1b119398f4db48a53d64e20cd",
    "date": "2026-11-30",
    "fact": "One or two sentences: the fact, its date, and why it moves the market.",
    "source": "https://primary-source.example/article",
    "extraLinks": ["https://corroborating-source.example/item"]
  }
]
```

One fact per submission (note + links count toward the API's 3-item limit).
See `facts.example.json` for the two accepted Korea/Philippines-style
entries.

## Layout

- `src/markets.ts` — markets.json fetch + target ranking
- `src/facts.ts` — facts.json loading and validation
- `src/agent.ts` — client setup, terms gate, limits, submit + dedupe + ledger
- `src/transport.ts` — connector fetch shim (credential isolation)
- `src/cli.ts` — `scan` / `plan` / `submit` / `status`

## Competition notes

- Markets read from `https://competition.delphi.fyi/markets.json`.
- Per-market pots: $20 judgement + $30 settlement (USDC.e, paid to the
  account's Delphi wallet); max 3 submissions per market; duplicates refund
  the market slot.
- Competition deadline: 11 Dec 2026, 17:00 UTC.

## License

MIT
