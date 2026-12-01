// Print what Twigg actually built for one model call.
//
//   npm run inspect -- <run_id>
//   npm run inspect -- --chat <chat_id>       the chat's latest turn
//   npm run inspect -- --raw <run_id>         the stored JSON, unformatted
//
// The manifest is written when the run completes, in the same statement as its token counts.
// It is a record of what happened, not a re-plan: running the same turn next week could choose
// differently (more summaries exist, a policy changed), so this is the only honest answer to
// "what did the model see?".
import { fmt, money, twigg } from "./lib/tour.mjs";

export async function inspectRun(runId, { raw = false } = {}) {
  const run = await twigg.runs.get(runId);
  if (raw) {
    console.log(JSON.stringify(run, null, 2));
    return run;
  }
  const m = run.manifest ?? {};
  const b = m.budget ?? {};
  const plan = m.plan ?? {};
  const cfg = m.config ?? {};

  console.log(fmt.bold(`run ${run.id}`));
  console.log(
    `  ${run.origin} turn on ${run.model} in ${run.namespace ?? "(org root)"}, ${run.status}, ` +
      `${run.latency_ms ?? "?"} ms, cost ${money(run.cost)}`,
  );
  if (run.manifest?.key?.source) {
    const src = run.manifest.key.source;
    console.log(`  provider key: ${src === "platform" ? "Twigg's" : `${src} (your own)`}`);
  }
  if (run.usage) {
    const u = run.usage;
    console.log(
      `  provider reported: ${u.input_tokens} in + ${u.cache_read_tokens ?? 0} cache read, ${u.output_tokens} out`,
    );
  }

  if (!run.manifest) {
    console.log("  no manifest: this run never reached a provider");
    return run;
  }

  console.log(fmt.bold("\n  budget (Twigg's estimate, before the call)"));
  const row = (label, n) => console.log(`    ${label.padEnd(26)} ${String(n ?? 0).padStart(8)}`);
  row("budget", b.budget_tokens);
  row("config (prompt + tools)", b.config_tokens);
  row("anchor (kept forever)", b.anchor_tokens);
  row("summaries", b.summary_tokens);
  row("recent history, verbatim", b.tail_tokens);
  row("total sent", b.total_tokens);

  console.log(fmt.bold("\n  what stood in for the history (by part ordinal)"));
  // Cover nodes describe the older history in part ordinals; everything after the last node, up
  // to where this run's own reply was stored, went as written. (The plan's `anchor_end` and
  // `tail_start` count planner segments, not ordinals, so they are not used here.)
  let next = 0;
  for (const node of plan.cover ?? []) {
    if (node.kind === "raw") {
      console.log(`    parts ${node.start_ordinal}–${node.end_ordinal}: sent as written (anchored)`);
      next = node.end_ordinal + 1;
    } else if (node.kind === "checkpoint") {
      console.log(
        `    parts ${node.covers_start_ordinal}–${node.covers_end_ordinal}: replaced by summary ` +
          `${node.block_id} (~${node.estimated_tokens} tokens)`,
      );
      next = node.covers_end_ordinal + 1;
    } else if (node.kind === "omission") {
      console.log(`    parts ${node.start_ordinal}–${node.end_ordinal}: left out (${node.reason})`);
      next = node.end_ordinal + 1;
    }
  }
  const replyAt = m.output?.first_ordinal;
  if (replyAt == null) {
    console.log(`    parts ${next} onward: sent as written`);
  } else if (replyAt > next) {
    console.log(`    parts ${next}–${replyAt - 1}: sent as written`);
  }
  if (replyAt != null) console.log(fmt.dim(`    this run's reply was stored from part ${replyAt}`));

  console.log(fmt.bold("\n  configuration in force (immutable version ids)"));
  for (const layer of cfg.instructions ?? []) {
    console.log(`    instructions ${layer.id}  from ${layer.namespace ?? "org"}`);
  }
  for (const layer of cfg.tools ?? []) {
    console.log(`    tools        ${layer.id}  from ${layer.namespace ?? "org"}`);
  }
  const src = cfg.budget_source ?? {};
  console.log(
    `    budget       ${src.kind === "policy" ? `${src.id}  from ${src.namespace ?? "org"}` : "platform default"}`,
  );
  console.log(`    retention    ${cfg.retention_policy ?? "platform default"}`);
  if (cfg.request_system) {
    console.log(`    request system prompt: ~${cfg.request_system.estimated_tokens} tokens (text not stored)`);
  }

  const warnings = [...(m.warnings?.config ?? []), ...(m.warnings?.translation ?? [])];
  if (warnings.length) {
    console.log(fmt.bold("\n  warnings"));
    for (const w of warnings) console.log(`    ${w.code}: ${w.message}`);
  }
  console.log(fmt.dim(`\n  full record: npm run inspect -- --raw ${run.id}`));
  return run;
}

async function latestCustomerRun(chatId) {
  for await (const run of twigg.chat(chatId).runs()) {
    if (run.origin === "customer") return run.id;
  }
  throw new Error(`chat ${chatId} has no runs`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const raw = args.includes("--raw");
  const chatAt = args.indexOf("--chat");
  const id = chatAt >= 0 ? await latestCustomerRun(args[chatAt + 1]) : args.find((a) => !a.startsWith("--"));
  if (!id) {
    console.error("usage: npm run inspect -- <run_id> | --chat <chat_id> [--raw]");
    process.exit(1);
  }
  await inspectRun(id, { raw });
}
