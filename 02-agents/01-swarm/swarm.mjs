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

// ---- live log: one line per thing an agent does, prefixed with elapsed time and the agent ----
const t0 = Date.now();
const COLOUR = { orchestrator: 35, security: 31, performance: 33, api: 36 };
function log(role, message) {
  const t = `+${((Date.now() - t0) / 1000).toFixed(1)}s`.padStart(7);
  console.log(`${fmt.dim(t)}  \x1b[${COLOUR[role]}m${role.padEnd(12)}\x1b[0m ${message}`);
}
const firstLine = (text, max = 90) => {
  const line = (text ?? "").trim().split("\n")[0];
  return line.length > max ? `${line.slice(0, max)}…` : line;
};

// ---- the two tools every agent has. Their definitions are published to tour/swarm by the CLI;
// these are only the handlers. Twigg never runs a tool.
function handlersFor(role) {
  return {
    list_files: async () => {
      log(role, "list_files");
      const names = await readdir(SAMPLE);
      const rows = await Promise.all(names.map(async (n) => `${n} (${(await stat(join(SAMPLE, n))).size} bytes)`));
      return rows.join("\n");
    },
    read_file: async ({ path }) => {
      log(role, `read_file ${path}`);
      if (path.includes("/") || path.includes("..")) throw new Error("paths are bare file names");
      const text = await readFile(join(SAMPLE, path), "utf8");
      return text
        .split("\n")
        .map((line, i) => `${String(i + 1).padStart(3)}  ${line}`)
        .join("\n");
    },
  };
}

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

// Run one agent's tool loop, logging each model turn as it finishes.
async function work(role, chat, prompt, options) {
  const runner = chat.runTools(prompt, { ...options, handlers: handlersFor(role) });
  for await (const event of runner) {
    if (event.type !== "turn") continue;
    const n = event.iteration + 1;
    // Stream events fire before the runner acts on the turn, so this prints ahead of its tool calls.
    event.stream.on("event", (e) => {
      if (e.event === "recovered") log(role, fmt.dim(`turn ${n} recovered from Twigg, not re-run`));
      if (e.event !== "done") return;
      const u = e.data.usage ?? {};
      const tokens = (u.input_tokens ?? 0) + (u.cache_read_tokens ?? 0) + (u.cache_write_tokens ?? 0);
      log(role, fmt.dim(`turn ${n} done: ${tokens} tokens in, ${u.output_tokens ?? 0} out, ${money(e.data.cost)}`));
    });
  }
  return runner.final();
}

const keySafe = (s) => s.replace(/[^A-Za-z0-9._~-]/g, "-");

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
      log("orchestrator", `delegate → ${role}: ${firstLine(task, 70)}`);
      const reviewer = await agent(run, role);
      // The key is derived from the orchestrator's call id, so a restart that reaches this same
      // call recovers the reviewer's finished turns instead of running (and paying for) them again.
      const outcome = await work(role, reviewer, task, {
        idempotencyKey: keySafe(`${run}-${role}-${call.id}`),
      });
      log(role, `reported back: ${firstLine(outcome.result.text)}`);
      if (++finished === crashAfter) {
        console.log(fmt.bold(`\n  --crash-after ${crashAfter}: exiting now. Resume with:`));
        console.log(`  node 02-agents/01-swarm/swarm.mjs --run ${run}\n`);
        process.exit(1);
      }
      return outcome.result.text;
    },
  });

  const lead = await agent(run, "orchestrator");
  log("orchestrator", "starting the review");
  const outcome = await work("orchestrator", lead, "Review the orders service. Start by delegating.", {
    tools: [delegate],
    idempotencyKey: keySafe(`${run}-orchestrator`),
  });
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
}
