// Grow a chat past its history budget and watch Twigg compact it.
//
// tour/compaction caps history at 200,000 tokens (see twigg.config.yaml). Each turn pastes one
// day of synthetic incident logs, about 20,000 tokens. Around day 8 the history passes 80% of the
// budget:
// Twigg summarises the oldest part of the chat and keeps the recent turns as written. Day 2 hides
// one specific fact; the last question asks for it once day 2 has been summarised.
import { inspectRun } from "../../inspect.mjs";
import { clip, fmt, heading, ns, received, sent, turnLine, twigg } from "../../lib/tour.mjs";

const DAYS = Number(process.env.DAYS ?? 10);
// A model you would actually run a long conversation on. Compaction runs on its own platform-chosen
// model whatever this is, so on a cheap model it looks like a large share of the bill.
const MODEL = process.env.COMPACTION_MODEL ?? "claude-sonnet-5-5";
const LINES = 1000; // per day

// ---- synthetic logs: fresh noise each run (the day 2 postmortem line is always the same). A
// fixed seed would make day 1 identical across runs, and the provider would serve it from the
// previous run's prompt cache.
let seed = Math.floor(Math.random() * 2 ** 31);
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = (xs) => xs[Math.floor(rand() * xs.length)];
const services = ["api-gw", "checkout", "auth", "search", "billing", "worker-pool", "db-replica-1", "db-replica-3"];
const events = [
  "request served p50=41ms p99=310ms",
  "cache miss ratio 0.18 over 60s",
  "deploy finished, 12/12 pods healthy",
  "retrying upstream call after 503 (attempt 2)",
  "queue depth 1,204, consumers 8",
  "GC pause 84ms",
  "TLS cert expires in 41 days",
  "rate limit 429 returned to client tenant-77",
  "slow query 2.3s on orders_by_customer",
  "health check ok",
];
function day(n) {
  const lines = [];
  for (let i = 0; i < LINES; i++) {
    const h = String(Math.floor((i / LINES) * 24)).padStart(2, "0");
    const m = String(Math.floor(rand() * 60)).padStart(2, "0");
    lines.push(`2026-11-${String(n).padStart(2, "0")}T${h}:${m}Z ${pick(services)} ${pick(events)}`);
    if (n === 2 && i === 613) {
      lines.push(
        "2026-11-02T14:22Z incident POSTMORTEM: checkout outage (38 min) caused by connection pool " +
          "exhaustion on db-replica-3. Tracking ticket INC-4471. Fix owner: priya.k",
      );
    }
  }
  return lines.join("\n");
}

// ---- one turn, saying so when Twigg compacts before the model runs ----
async function send(text) {
  const stream = chat.stream(text, { model: MODEL });
  let compacting;
  stream.on("compacting", (d) => {
    compacting = Date.now();
    const waiting = d.in_progress_elsewhere ? `, ${d.in_progress_elsewhere} already under way` : "";
    const blocks = `${d.blocks} block${d.blocks === 1 ? "" : "s"}`;
    console.log(fmt.dim(`  compacting: summarising older history (${blocks}${waiting}) before the model runs...`));
  });
  stream.on("event", (e) => {
    if (compacting && e.event === "block_start") {
      console.log(fmt.dim(`  compacted in ${((Date.now() - compacting) / 1000).toFixed(1)}s`));
      compacting = undefined;
    }
  });
  return stream.final();
}

// What stood in for the older history on this turn, from the run's manifest. Every turn after a
// compaction carries the summary, not just the turn that made it.
async function contextLine(runId) {
  const m = (await twigg.runs.get(runId)).manifest;
  const cover = m?.plan?.cover ?? [];
  const summaries = cover.filter((node) => node.kind === "checkpoint");
  const omitted = cover.filter((node) => node.kind === "omission");
  if (summaries.length === 0 && omitted.length === 0) return fmt.dim("context: the whole history as written");
  const bits = [];
  if (summaries.length) {
    const from = summaries[0].covers_start_ordinal;
    const to = summaries.at(-1).covers_end_ordinal;
    const n = summaries.length;
    bits.push(`${n} summar${n === 1 ? "y" : "ies"} (~${m.budget?.summary_tokens ?? "?"} tokens) for parts ${from}–${to}`);
  }
  if (omitted.length) bits.push(`${omitted.length} span${omitted.length === 1 ? "" : "s"} left out`);
  return fmt.dim(`context: ${bits.join(", ")}, newer parts as written`);
}

// ---- the run ----
const chat = await twigg.chats.open({ namespace: ns("compaction"), title: "incident log" });
console.log(`chat ${chat.id} in ${ns("compaction")}`);

for (let n = 1; n <= DAYS; n++) {
  heading(`day ${n}`);
  const instruction = `Logs for day ${n} follow. Reply with one short line: the most important event of the day.`;
  sent(`${instruction}\n${fmt.dim(`(+ ${LINES} lines of logs, about 20,000 tokens)`)}`);
  const r = await send(`${instruction}\n\n${day(n)}`);
  received(clip(r.text, 200));
  console.log(turnLine(r, MODEL));
  console.log(await contextLine(r.runId));
}

heading("the question");
const question = "Which ticket tracks the checkout outage from day 2, what caused it, and who owns the fix?";
sent(question);
const answer = await send(question);
received(answer.text);
console.log(turnLine(answer, MODEL));
console.log(await contextLine(answer.runId));

heading("inspect the answer");
await inspectRun(answer.runId);

heading("history");
let parts = 0;
for await (const _ of chat.history({ after_ordinal: -1 })) parts++;
console.log(`/history returns ${parts} parts`);
