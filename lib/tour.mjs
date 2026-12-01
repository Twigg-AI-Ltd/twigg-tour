// Shared bits for every step: one client, one namespace helper, and a few printers.
import { Twigg } from "@twigg/sdk";

// The cheapest capable model in the catalogue at the time of writing. Override with TOUR_MODEL.
// Names come from https://api.twigg.ai/v1/catalogue/models.md, never from a provider's docs.
export const MODEL = process.env.TOUR_MODEL ?? "gpt-6-luna";

export const twigg = new Twigg({ model: MODEL }); // reads TWIGG_API_KEY

// Every chat and every piece of configuration this tour makes lives under `tour/`, so
// `npm run cleanup` can remove all of it with two calls.
//
// A namespace with a typo is not an error: it silently resolves to the organisation defaults.
// So namespaces are only ever built here, and checked here.
const SEGMENT = /^[a-z0-9_-]{1,64}$/;
export function ns(...segments) {
  for (const s of segments) {
    if (!SEGMENT.test(s)) throw new Error(`bad namespace segment: ${JSON.stringify(s)}`);
  }
  return ["tour", ...segments].join("/");
}

// A short random id for one run of a script, so runs never collide.
export const runId = () => Math.random().toString(36).slice(2, 8);

// ---- printing ----

const dim = (s) => `\x1b[2m${s}\x1b[0m`;
const bold = (s) => `\x1b[1m${s}\x1b[0m`;
export const fmt = { dim, bold };

export function heading(text) {
  console.log(`\n${bold(`== ${text}`)}`);
}

export function money(cost) {
  return cost == null ? "pending" : `$${Number(cost).toFixed(6)}`;
}

// Providers split input three ways: uncached (`input_tokens`), read from the prompt cache, and
// written to it. With caching on, nearly all new content is a cache write, so `input_tokens` alone
// can be a handful of tokens on a 100k-token request.
export function inputLine(u) {
  const fresh = u.input_tokens ?? 0;
  const read = u.cache_read_tokens ?? 0;
  const write = u.cache_write_tokens ?? 0;
  const split = [`${fresh} uncached`];
  if (write) split.push(`${write} cache write`);
  if (read) split.push(`${read} cache read`);
  return `in ${fresh + read + write} (${split.join(", ")})`;
}

export function turnLine(result, model = MODEL) {
  const u = result.usage ?? {};
  const parts = [
    `model ${model}`,
    inputLine(u),
    `out ${u.output_tokens ?? "?"}`,
    `cost ${money(result.cost)}`,
    `run ${result.runId}`,
  ];
  // `compaction` reports this turn's own compaction step, not what its context contains: a summary
  // written earlier (by this turn's predecessors or in the background) is in the run manifest.
  const c = result.compaction;
  if (c && c.blocks_generated + c.blocks_reused > 0) {
    const n = (k) => `${k} summar${k === 1 ? "y" : "ies"}`;
    const bits = [];
    if (c.blocks_generated) bits.push(`${n(c.blocks_generated)} written for this turn`);
    if (c.blocks_reused) bits.push(`${n(c.blocks_reused)} already written in the background`);
    parts.push(`compaction: ${bits.join(", ")}`);
  }
  return dim(parts.join(" | "));
}

// One exchange: what went up, and what came back. Multi-line text stays indented under its label.
function labelled(label, text) {
  const pad = " ".repeat(label.length);
  console.log(
    (text ?? "")
      .trim()
      .split("\n")
      .map((line, i) => `${i === 0 ? label : pad}${line}`)
      .join("\n"),
  );
}
export const sent = (text) => labelled(`${bold("you")}   › `, text);
export const received = (text) => labelled(`${bold("model")} › `, text);

// What the model sent back, kept to a readable length.
export function clip(text, max = 400) {
  const t = (text ?? "").trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
}
