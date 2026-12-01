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

export function turnLine(result, model = MODEL) {
  const u = result.usage ?? {};
  const parts = [
    `model ${model}`,
    // input_tokens excludes cache reads; a long chat on a caching model is mostly cache reads.
    `in ${u.input_tokens ?? "?"}${u.cache_read_tokens ? ` + ${u.cache_read_tokens} cached` : ""}`,
    `out ${u.output_tokens ?? "?"}`,
    `cost ${money(result.cost)}`,
    `run ${result.runId}`,
  ];
  if (result.compaction && result.compaction.blocks_generated + result.compaction.blocks_reused > 0) {
    parts.push(
      `compaction: ${result.compaction.blocks_generated} new, ${result.compaction.blocks_reused} reused`,
    );
  }
  return dim(parts.join(" | "));
}

// What the model sent back, kept to a readable length.
export function clip(text, max = 400) {
  const t = (text ?? "").trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
}
