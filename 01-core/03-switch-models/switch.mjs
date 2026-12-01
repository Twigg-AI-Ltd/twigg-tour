// One conversation, four providers. `model` is a field on each turn, not a property of the chat.
// Override the line-up with MODELS=a,b,c (catalogue names from
// https://api.twigg.ai/v1/catalogue/models.md).
import { clip, heading, ns, received, sent, turnLine, twigg } from "../../lib/tour.mjs";

const MODELS = (process.env.MODELS ?? "gpt-6-luna,claude-haiku-5-5,gemini-3.1-flash-lite,grok-4-3").split(",");

const turns = [
  "We're designing a rate limiter for a multi-tenant API. Propose one algorithm in three sentences.",
  "What is the weakest point of the design you were just given? Be specific.",
  "Fix that weakness. Keep what was good about the original.",
  "Summarise where this conversation ended up in two sentences, and say which earlier answer you disagree with most.",
];

const chat = await twigg.chats.open({ namespace: ns("core"), title: "four providers" });
console.log(`chat ${chat.id}`);

const results = [];
for (const [i, prompt] of turns.entries()) {
  const model = MODELS[i % MODELS.length];
  heading(`turn ${i + 1} on ${model}`);
  sent(prompt);
  const r = await chat.send(prompt, { model });
  received(clip(r.text, 600));
  console.log(turnLine(r, model));
  for (const w of r.warnings) console.log(`  warning (${w.source}) ${w.code}: ${w.message}`);
  results.push({ model, r });
}

heading("each run, as Twigg recorded it");
for await (const run of chat.runs()) {
  console.log(`  ${run.id}  ${run.origin.padEnd(10)} ${run.model.padEnd(24)} ${run.latency_ms ?? "?"} ms`);
}
console.log(`\nInspect any of them: npm run inspect -- ${results.at(-1).r.runId}`);
