// An orchestrator agent delegates a code review to three reviewer agents, each its own chat.
//
//   node 02-agents/01-swarm/swarm.mjs                       a new run
//   node 02-agents/01-swarm/swarm.mjs --crash-after 1       die after the first reviewer reports
//   node 02-agents/01-swarm/swarm.mjs --run <id>            resume (or replay) that run
//   node 02-agents/01-swarm/swarm.mjs --report <id>         cost per agent
//   node 02-agents/01-swarm/swarm.mjs --cleanup <id>        delete the run's chats
//
// Nothing is stored locally. Every agent's chat is found again from the run id alone:
//   namespace    tour/swarm/<run>/<role>     shared prompt + tools come from tour/swarm config
//   external id  tour-swarm-<run>-<role>     created by the first message, found by every later one
import { readFile, readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { tool } from "@twigg/sdk";
import { fmt, heading, money, ns, runId, twigg } from "../../lib/tour.mjs";

const HERE = new URL(".", import.meta.url).pathname;
const SAMPLE = join(HERE, "sample");
const ROLES = ["security", "performance", "api"];

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

// ---- the two tools every agent has. Their definitions are published to tour/swarm by the CLI;
// these are only the handlers. Twigg never runs a tool.
const handlers = {
  list_files: async () => {
    const names = await readdir(SAMPLE);
    const rows = await Promise.all(names.map(async (n) => `${n} (${(await stat(join(SAMPLE, n))).size} bytes)`));
    return rows.join("\n");
  },
  read_file: async ({ path }) => {
    if (path.includes("/") || path.includes("..")) throw new Error("paths are bare file names");
    const text = await readFile(join(SAMPLE, path), "utf8");
    return text
      .split("\n")
      .map((line, i) => `${String(i + 1).padStart(3)}  ${line}`)
      .join("\n");
  },
};

const rolePrompt = (role) => readFile(join(HERE, "../../prompts/roles", `${role}.md`), "utf8");

// One agent = one chat, addressed by an id derived from the run. A restarted process finds the
// same chat without having stored anything.
async function agent(run, role) {
  return twigg.chatByExternalId(`tour-swarm-${run}-${role}`, {
    chat: { namespace: ns("swarm", run, role), title: `${role} (run ${run})` },
    // The role prompt differs per agent, so it travels on the request. Everything shared lives in
    // tour/swarm configuration. A request `system` is not stored, so it goes with every turn.
    system: await rolePrompt(role),
  });
}

const keySafe = (s) => s.replace(/[^A-Za-z0-9._~-]/g, "-");

function describe(role, outcome) {
  const recovered = outcome.turns.filter((t) => t.recovered).length;
  const ran = outcome.turns.length - recovered;
  const how = recovered ? `${ran} ran, ${recovered} recovered from Twigg without re-running` : `${ran} turns`;
  return `${role.padEnd(12)} ${how}`;
}

async function review(run, crashAfter) {
  let finished = 0;

  const delegate = tool({
    name: "delegate",
    description: "Give one reviewer a task. Returns the reviewer's findings.",
    inputSchema: {
      type: "object",
      properties: {
        role: { type: "string", enum: ROLES },
        task: { type: "string" },
      },
      required: ["role", "task"],
      additionalProperties: false,
    },
    run: async ({ role, task }, { call }) => {
      console.log(fmt.dim(`  → ${role}: ${task.slice(0, 90)}`));
      const reviewer = await agent(run, role);
      // The key is derived from the orchestrator's call id, so a restart that reaches this same
      // call recovers the reviewer's finished turns instead of running (and paying for) them again.
      const outcome = await reviewer
        .runTools(task, { handlers, idempotencyKey: keySafe(`${run}-${role}-${call.id}`) })
        .final();
      console.log(`  ✓ ${describe(role, outcome)}`);
      if (++finished === crashAfter) {
        console.log(fmt.bold(`\n  --crash-after ${crashAfter}: exiting now. Resume with:`));
        console.log(`  node 02-agents/01-swarm/swarm.mjs --run ${run}\n`);
        process.exit(1);
      }
      return outcome.result.text;
    },
  });

  const lead = await agent(run, "orchestrator");
  const outcome = await lead
    .runTools("Review the orders service. Start by delegating.", {
      tools: [delegate],
      handlers,
      idempotencyKey: keySafe(`${run}-orchestrator`),
    })
    .final();
  console.log(`  ✓ ${describe("orchestrator", outcome)}`);
  return outcome.result.text;
}

async function report(run) {
  heading(`cost of run ${run}, per agent`);
  let total = 0;
  for await (const chat of twigg.chats.list({ namespace: ns("swarm", run), include: "usage" })) {
    const u = chat.usage ?? {};
    total += Number(u.cost ?? 0);
    const pending = u.unsettled_runs ? fmt.dim(` (${u.unsettled_runs} runs still settling)`) : "";
    console.log(`  ${chat.namespace.padEnd(40)} ${money(u.cost)}${pending}`);
  }
  console.log(`  ${"total".padEnd(40)} ${money(total)}`);
  console.log(
    fmt.dim(
      `\n  The same, organisation-wide and over time (lags a few minutes):\n` +
        `  GET /api/v1/usage?namespace=${ns("swarm", run)}&group_by=namespace&range=24h`,
    ),
  );
}

// ---- main ----
if (flag("--report")) {
  await report(flag("--report"));
} else if (flag("--cleanup")) {
  const { deleted } = await twigg.namespace(ns("swarm", flag("--cleanup"))).chats.deleteAll();
  console.log(`deleted ${deleted} chats under ${ns("swarm", flag("--cleanup"))}`);
} else {
  const run = flag("--run") ?? runId();
  const crashAfter = Number(flag("--crash-after") ?? 0);
  heading(`run ${run}${flag("--run") ? " (resumed)" : ""}`);
  const text = await review(run, crashAfter);
  heading("final review");
  console.log(text.trim());
  await report(run);
  console.log(fmt.dim(`\n  Run it again with --run ${run}: every turn is recovered, nothing is re-run.`));
}
