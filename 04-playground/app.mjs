// A small multi-user chat app with no database. Type /help once it starts.
//
//   node 04-playground/app.mjs
//
// Every chat lives at tour/app/<user>/<project>. Everything the app shows (users, a user's chats,
// usage, the instructions a chat gets) is a query on that structure. Quit, start it again, and
// it is all still there.
import { createInterface } from "node:readline/promises";
import { inspectRun } from "../inspect.mjs";
import { MODEL, fmt, money, ns, twigg } from "../lib/tour.mjs";

const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
const lines = rl[Symbol.asyncIterator]();
async function ask(question) {
  process.stdout.write(question);
  const { value, done } = await lines.next();
  if (!done && !process.stdin.isTTY) console.log(value); // echo piped input so the transcript reads
  return done ? null : value;
}

let user = "alice";
let project = "general";
let chat = null; // the open chat, or null until the first message or /open
let model = MODEL;
let lastRun = null;
let listed = []; // the last /chats listing, so /open <n> can pick from it

// In a real app these come from your own ids (hashed if they identify a person) and the caller's
// right to use them is checked in your backend. A namespace is not a permission.
const userNs = (u = user) => ns("app", u);
const projectNs = () => ns("app", user, project);

const HELP = `
  /as <user>              switch user                       tour/app/<user>
  /project <name>         switch project                    tour/app/<user>/<project>
  /new                    start a new chat in this project
  /chats                  this user's chats, every project  GET /chats?namespace=tour/app/<user>
  /open <n>               continue a chat from /chats
  /history                the open chat, as stored          GET /chats/{id}/history
  /users                  everyone who has chats or config  GET /config/namespaces
  /instruct user <text>   instructions for this user        published at tour/app/<user>
  /instruct project <t>   instructions for this project     published at tour/app/<user>/<project>
  /instruct user off      withdraw (same for project)
  /resolve                what a chat here actually gets    GET /config/resolved
  /usage                  this user's cost, per project     GET /chats?include=usage
  /model <name>           model for the next turns
  /inspect                what the last turn sent           GET /runs/{id}
  /forget                 delete this user: chats + config  DELETE /chats?namespace_prefix=...
  /quit
  anything else is a message to the open chat (a new one is started if none is open)
`;

const prompt = () => `${fmt.bold(`${user}/${project}`)}${chat ? fmt.dim(` ${chat.data?.title ?? "chat"}`) : ""} › `;

async function send(text) {
  if (!chat) {
    // The title is set from the first message; the /chats listing returns it, so a sidebar needs
    // nothing but the list call.
    chat = await twigg.chats.open({ namespace: projectNs(), title: text.slice(0, 48) });
  }
  const result = await chat
    .stream(text, { model })
    .on("text", (delta) => process.stdout.write(delta))
    .final();
  lastRun = result.runId;
  console.log(fmt.dim(`\n  ${model} · ${money(result.cost)} · run ${result.runId}`));
}

async function listChats() {
  listed = [];
  for await (const c of twigg.chats.list({ namespace: userNs() })) listed.push(c);
  if (!listed.length) return console.log(fmt.dim(`  no chats under ${userNs()}`));
  listed.forEach((c, i) => {
    const where = c.namespace.slice(userNs().length + 1);
    console.log(`  ${String(i + 1).padStart(2)}  ${where.padEnd(14)} ${c.title ?? fmt.dim("(untitled)")}  ${fmt.dim(c.updated_at?.slice(0, 16) ?? "")}`);
  });
}

async function history() {
  if (!chat) return console.log(fmt.dim("  no chat open"));
  for await (const p of chat.history({ after_ordinal: -1 })) {
    const part = p.part ?? p;
    if (part.type === "prompt") console.log(`  ${fmt.bold("you")}   › ${part.text}`);
    else if (part.type === "message" || part.type === "text") console.log(`  ${fmt.bold("model")} › ${part.text}`);
    else if (part.type !== "reasoning") console.log(fmt.dim(`  [${part.type}]`));
  }
}

async function users() {
  const prefix = `${ns("app")}/`;
  const names = new Set(
    (await twigg.config.namespaces()).filter((n) => n.startsWith(prefix)).map((n) => n.slice(prefix.length).split("/")[0]),
  );
  console.log(names.size ? `  ${[...names].sort().join("  ")}` : fmt.dim("  nobody yet"));
}

async function instruct(scope, text) {
  const namespace = scope === "user" ? userNs() : scope === "project" ? projectNs() : null;
  if (!namespace || !text) return console.log(fmt.dim("  /instruct user|project <text>, or off"));
  if (text === "off") {
    await twigg.config.instructions.withdraw({ namespace });
    return console.log(fmt.dim(`  withdrawn at ${namespace}`));
  }
  const version = await twigg.config.instructions.publish({ namespace, mode: "append", body: text });
  console.log(fmt.dim(`  published at ${namespace} (version ${version.id}). Applies from the next turn, to every chat beneath it.`));
}

async function resolve() {
  const r = await twigg.config.resolve({ namespace: projectNs() });
  console.log(fmt.dim(`  instructions a chat in ${projectNs()} gets (~${r.estimated_tokens} tokens), parents first:`));
  const text = (r.instructions ?? "(none)").replace(/\n{3,}/g, "\n\n");
  console.log(text.split("\n").map((l) => `    ${l}`).join("\n"));
  if (r.tools?.length) console.log(fmt.dim(`  tools: ${r.tools.map((t) => t.name).join(", ")}`));
}

async function usage() {
  const per = new Map();
  for await (const c of twigg.chats.list({ namespace: userNs(), include: "usage" })) {
    const key = c.namespace;
    per.set(key, (per.get(key) ?? 0) + Number(c.usage?.cost ?? 0));
  }
  if (!per.size) return console.log(fmt.dim(`  nothing under ${userNs()}`));
  let total = 0;
  for (const [key, cost] of per) {
    total += cost;
    console.log(`  ${key.padEnd(36)} ${money(cost)}`);
  }
  console.log(`  ${"total".padEnd(36)} ${money(total)}`);
}

async function forget() {
  const answer = await ask(`  delete every chat and all config under ${userNs()}? (y/N) `);
  if (answer?.trim().toLowerCase() !== "y") return;
  const { deleted } = await twigg.namespace(userNs()).chats.deleteAll();
  await twigg.config.delete(userNs());
  console.log(fmt.dim(`  deleted ${deleted} chats and the config under ${userNs()}`));
  chat = null;
}

const commands = {
  as: ([u]) => {
    ns("app", u); // validates the segment: lowercase a-z 0-9 _ -
    user = u;
    project = "general";
    chat = null;
    lastRun = null;
  },
  project: ([p]) => {
    ns("app", user, p);
    project = p;
    chat = null;
  },
  new: () => {
    chat = null;
    console.log(fmt.dim("  the next message starts a new chat"));
  },
  chats: listChats,
  open: ([n]) => {
    const c = listed[Number(n) - 1];
    if (!c) return console.log(fmt.dim("  run /chats first, then /open <n>"));
    chat = twigg.chat(c);
    lastRun = null;
    project = c.namespace.split("/").at(-1);
  },
  history,
  users,
  instruct: ([scope, ...rest]) => instruct(scope, rest.join(" ")),
  resolve,
  usage,
  model: ([m]) => {
    if (m) model = m;
    console.log(fmt.dim(`  model: ${model}`));
  },
  inspect: async () => {
    // After a restart there is no local record of the last turn: ask the chat for its runs.
    if (!lastRun && chat) {
      for await (const run of chat.runs()) {
        if (run.origin === "customer") {
          lastRun = run.id;
          break;
        }
      }
    }
    return lastRun ? inspectRun(lastRun) : console.log(fmt.dim("  no turn yet"));
  },
  forget,
  help: () => console.log(HELP),
};

console.log(fmt.dim("Twigg playground. /help for commands. Nothing is stored locally."));
for (;;) {
  const raw = await ask(prompt());
  if (raw === null) break;
  const line = raw.trim();
  if (!line) continue;
  if (line === "/quit" || line === "/exit") break;
  try {
    if (line.startsWith("/")) {
      const [name, ...rest] = line.slice(1).split(/\s+/);
      const command = commands[name];
      if (command) await command(rest);
      else console.log(fmt.dim("  unknown command, /help"));
    } else {
      await send(line);
    }
  } catch (error) {
    console.log(`  ${error.code ?? "error"}: ${error.message}`);
  }
}
rl.close();
