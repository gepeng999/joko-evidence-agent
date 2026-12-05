// Command line for the evidence agent.
//
//   npm run scan            — list competition markets ranked as research targets (no key needed)
//   npm run plan            — dry run: show exactly what facts.json would submit, market by market
//   npm run submit          — submit for real (needs DELPHI_API_ACCESS_KEY; terms gate applies)
//   npm run status          — limits + our submissions so far (needs the key)

import { fetchMarkets, rankTargets } from "./markets.js";
import { loadFacts } from "./facts.js";
import { ensureTerms, makeClient, showLimits, submitFacts } from "./agent.js";

const cmd = process.argv[2];

async function scan(): Promise<void> {
  const markets = await fetchMarkets();
  const targets = rankTargets(markets);
  console.log(`${markets.length} markets listed, ${targets.length} open for evidence. Top targets:\n`);
  for (const t of targets.slice(0, 15)) {
    console.log(`#${t.score.toFixed(0)}  ${t.market.address}`);
    console.log(`     ${t.market.question}`);
    console.log(`     ${t.reasons.join(" · ")} · cutoff ${t.market.evidenceCutoffAt}`);
    if (t.market.dataSources?.length) console.log(`     sources: ${t.market.dataSources.join(", ")}`);
  }
}

async function plan(): Promise<void> {
  const facts = await loadFacts();
  console.log(`${facts.length} researched fact(s) loaded. Dry run:\n`);
  await submitFacts(null as never, facts, { live: false }).catch((e) => {
    // submitFacts in dry mode never touches the client; guard anyway.
    throw e;
  });
}

async function submit(): Promise<void> {
  const client = makeClient();
  await showLimits(client);
  if (!(await ensureTerms(client))) return;
  const facts = await loadFacts();
  console.log(`submitting ${facts.length} researched fact(s)…\n`);
  const outcomes = await submitFacts(client, facts, { live: true });
  const sent = outcomes.filter((o) => o.submission).length;
  console.log(`\ndone: ${sent} submitted, ${outcomes.length - sent} skipped.`);
}

async function status(): Promise<void> {
  const client = makeClient();
  await showLimits(client);
  const { data } = await client.listSubmissions({ agentId: process.env.AGENT_ID ?? "joko-evidence-agent", limit: 50 });
  console.log(`\n${data.items.length} submission(s) by this agent:`);
  for (const s of data.items) {
    const m = s.markets?.[0];
    console.log(`- ${s.id} [${s.status}] ${m ? `verdict=${m.verdict ?? "—"} bounty=${m.bounty?.amount ?? "—"} (${m.bounty?.state ?? "—"})` : ""} ${s.note ?? ""}`);
  }
}

const commands: Record<string, () => Promise<void>> = { scan, plan, submit, status };
const run = commands[cmd ?? ""];
if (!run) {
  console.error(`usage: cli.ts <${Object.keys(commands).join("|")}>`);
  process.exit(1);
}
run().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
