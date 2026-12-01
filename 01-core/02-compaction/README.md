# 1.2 Compaction, and checking what was sent

```bash
node 01-core/02-compaction/compaction.mjs     # 11 turns on claude-sonnet-5-5, about $1
COMPACTION_MODEL=gpt-6-luna node 01-core/02-compaction/compaction.mjs   # a few cents
```

**Normally you would build:** a token counter per provider, a rule for when the conversation is
too long, a summarisation step, somewhere to keep the summaries, and the logic that stitches the
summary and the recent messages back into a request.

**Here:** nothing. The `tour/compaction` namespace caps history at 200,000 tokens (in
`twigg.config.yaml`) instead of the model's full window, which is about 930k on `gpt-6-luna`.
That is a realistic production setting, and the usual lever for cost: it bounds what any one turn
can send.

## What happens

Each turn pastes one day of synthetic logs, about 20,000 tokens. Day 2 contains one specific line:
a postmortem with a ticket number and an owner. Once the history passes 80% of its budget, Twigg
summarises the oldest stretch of the chat in the background. Later turns are built from that
summary plus the recent turns as written. The last question asks about day 2.

The script then prints the run's **manifest** (`npm run inspect -- <run_id>`), which is the
record of how that request was put together:

- the budget and how it was spent: configuration, summaries, and recent history sent as written
- which part ordinals went as written and which were replaced by a summary block (with its id)
- the immutable version ids of the instructions, tools, budget and retention policy in force

The manifest is written when the run completes. It is not worked out again when you look at it,
because a later run could legitimately choose differently: more summaries exist by then, or a
policy has changed.

## Things to check

- **The answer.** Day 2's ticket, cause and owner are one line in about 20,000 tokens of noise, and
  the owner's name never appears in the model's one-line replies, so if it is in the answer it came
  through the summary. A summary loses detail by design: run it with `DAYS=14` and compare. When a fact must survive word for word,
  `anchor_parts` in a retention policy keeps the first N parts verbatim forever.
- **`/history` is untouched.** Summaries change what is sent to the model, never what is stored.
  A chat UI renders from `/history` and shows everything.
- **Compaction runs are on the bill.** They appear in the chat's runs with `origin: compaction`
  and their own cost. They run on a platform-chosen OpenAI model whichever model the turn uses.
  In our run on Sonnet, compaction came to about $0.06 out of $1.18, roughly 5%.
- **The budget depends on the model.** The manifest shows a budget of 160,000 on Sonnet, not
  200,000: Twigg's token estimate is scaled by a per-model `token_estimate_factor` (1.25 for
  Anthropic, whose tokenizer counts more tokens for the same text), so the ceiling holds in the
  provider's own tokens. Compaction therefore starts after day 5.
- **One full-price turn after each compaction.** Replacing old history with a summary changes the
  start of the prompt, so the provider's cache misses once: on Sonnet those turns cost about $0.16
  against about $0.10 either side. The turn after is back to cache reads.
- **Token counts.** `input_tokens` excludes cache reads. On a long chat most of the input is a
  cache read, so the turn line shows both.
- **Summaries are reused.** A block made once covers the same range on later turns; the turn
  line says `compaction: 0 new, 1 reused`.
- **Other knobs:** `history_mode: drop_oldest` omits old history instead of summarising it (no
  compaction calls). Those turns show `omission` rows in the manifest instead of summaries.
