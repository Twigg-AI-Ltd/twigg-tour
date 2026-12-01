# 1.3 Switching provider mid-conversation

```bash
node 01-core/03-switch-models/switch.mjs
MODELS=claude-sonnet-5-5,gpt-6-sol node 01-core/03-switch-models/switch.mjs
```

**Normally you would build:** a message format of your own, an adapter per provider (roles, tool
call shapes, reasoning blocks, attachments, system prompt placement), and a per-provider price
table.

**Here:** change one field. Four turns of one design discussion run on OpenAI, Anthropic, Google
and xAI in turn. Each model gets the whole conversation so far, translated for its API, and is
asked to critique the previous model's answer, which only works if it really sees it.

## Things to check

- **Translation warnings.** When something in history cannot be carried across (an attachment type
  the new model does not take, a provider-specific block), the turn still runs and says what it
  changed. They print under each turn and are kept in the run's manifest. Expect
  `foreign_artifacts_stripped` here: one provider's reasoning blocks cannot be replayed to another,
  so they are left out of the request (and kept in `/history`).
- **Cost per turn** is in each provider's own prices, from the
  [catalogue](https://api.twigg.ai/v1/catalogue/models.md). The catalogue prices include Twigg's
  margin. With your own provider keys (set in the console) Twigg charges only the margin.
- **Use catalogue names**, never a provider's model string. `done.model_served` reports what the
  provider says it ran, for support conversations; do not send it back as `model`.
- **Comparing models fairly** belongs on separate chats imported from the same history, not on
  one chat: here each model sees the previous model's answers, which is the point of this step.
