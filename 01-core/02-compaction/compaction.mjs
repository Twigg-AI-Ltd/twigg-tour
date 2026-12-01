// Grow a chat past its history budget and watch Twigg compact it.
//
// tour/compaction caps history at 200,000 tokens (see twigg.config.yaml). Each turn pastes one
// day of synthetic incident logs, about 20,000 tokens. Around day 8 the history passes 80% of the
// budget:
// Twigg summarises the oldest part of the chat and keeps the recent turns as written. Day 2 hides
// one specific fact; the last question asks for it once day 2 has been summarised.
import { inspectRun } from "../../inspect.mjs";
import { clip, fmt, heading, money, ns, turnLine, twigg } from "../../lib/tour.mjs";

const DAYS = Number(process.env.DAYS ?? 10);
// A model you would actually run a long conversation on. Compaction runs on its own platform-chosen
// model whatever this is, so on a cheap model it looks like a large share of the bill.
const MODEL = process.env.COMPACTION_MODEL ?? "claude-sonnet-5-5";
const LINES = 1000; // per day

// ---- synthetic logs: deterministic, so every run sends the same text ----
let seed = 7;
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

// ---- the run ----
const chat = await twigg.chats.open({ namespace: ns("compaction"), title: "incident log" });
console.log(`chat ${chat.id} in ${ns("compaction")}`);

for (let n = 1; n <= DAYS; n++) {
  heading(`day ${n}`);
  const r = await chat.send(
    `Logs for day ${n} follow. Reply with one short line: the most important event of the day.\n\n${day(n)}`,
    { model: MODEL },
  );
  console.log(clip(r.text, 200));
  console.log(turnLine(r, MODEL));
}

heading("the question, after day 2 has scrolled out of the verbatim history");
const answer = await chat.send(
  "Which ticket tracks the checkout outage from day 2, what caused it, and who owns the fix?",
  { model: MODEL },
);
console.log(answer.text.trim());
console.log(turnLine(answer, MODEL));

heading("what the model was given for that answer");
await inspectRun(answer.runId);

heading("nothing was thrown away");
let parts = 0;
for await (const _ of chat.history({ after_ordinal: -1 })) parts++;
console.log(`/history still returns all ${parts} parts. Summaries change what is sent, never what is stored.`);

heading("compaction is its own run, and billed as one");
for await (const run of chat.runs()) {
  if (run.origin === "compaction") {
    console.log(`  ${run.id}  ${run.model}  ${run.status}  cost ${money(run.cost)}`);
  }
}
console.log(fmt.dim("  (customer turns are in the same list with origin \"customer\")"));
