# 1.2 Compaction

```bash
node 01-core/02-compaction/compaction.mjs                              # claude-sonnet-5-5, ~$1
COMPACTION_MODEL=gpt-6-luna node 01-core/02-compaction/compaction.mjs  # a few cents
```

`COMPACTION_MODEL` picks the model the chat runs on. The summaries are written by Twigg's own
compaction model, whatever the chat uses.

When a conversation outgrows the context window you would usually count tokens per provider, trim
or summarise old messages, and stitch the summary back into the request. Twigg does this behind
the API. `tour/compaction` caps history at 200k tokens (`twigg.config.yaml`). Each turn sends
about 20k tokens of logs, so the oldest turns get summarised after a few days. Day 2 hides one
fact, and the last question asks for it.

- The script ends with the manifest of the final turn: which part ordinals were replaced by a
  summary and which were sent as written. It is recorded when the run completes, not worked out
  again afterwards.
- `/history` still returns every part. Summaries change what is sent, not what is stored.
- Compaction runs are listed with the chat's runs (`origin: compaction`) and billed separately.
  They run on a platform-chosen OpenAI model. On Sonnet they were about 5% of the total.
- The budget is scaled per model by `token_estimate_factor` (1.25 for Anthropic), so it shows as
  160k on Sonnet.
- The turn after a compaction misses the provider's cache once, because the start of the prompt
  changed.
- `history_mode: drop_oldest` omits old history instead of summarising it.
