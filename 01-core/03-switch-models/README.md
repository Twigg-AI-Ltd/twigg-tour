# 1.3 Switching provider

```bash
node 01-core/03-switch-models/switch.mjs
MODELS=claude-sonnet-5-5,gpt-6-sol node 01-core/03-switch-models/switch.mjs
```

Switching provider usually means an adapter per API: message roles, tool call shapes, reasoning
blocks, attachments and prices. With Twigg, `model` is a field on each turn. The code below runs
one conversation across OpenAI, Anthropic, Google and xAI, and each model critiques the previous
model's answer.

- Anything that cannot be carried across is reported as a translation warning. Here it is
  `foreign_artifacts_stripped`: reasoning blocks from another provider are left out of the request
  but kept in `/history`.
- Use catalogue names (https://api.twigg.ai/v1/catalogue/models.md), never a provider's model
  string.
