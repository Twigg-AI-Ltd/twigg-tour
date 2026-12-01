# 1.1 One turn

```bash
bash 01-core/01-one-turn/curl.sh
node 01-core/01-one-turn/sdk.mjs
```

**Normally you would build:** a messages table, code that loads the conversation and sends all of
it back on every call, and a provider client.

**Here:** create a chat once, then send only what just happened. The second prompt goes up on its
own and the model still knows the number, because Twigg stores the first turn and puts it back.

`curl.sh` is there to show the whole thing is plain HTTP. The SDK adds stream parsing, the tool
loop and recovery from dropped connections, and nothing else you depend on.

## Things to check

- Each response carries `usage` and `cost`. A `cost` of `null` means settlement is pending, not
  free; `twigg.runs.waitForSettlement(runId)` returns the final figure.
- `idempotency_key` comes from the incoming message. Resend the same request with the same key and
  you get the original answer back marked `replayed: true`, without being charged again.
- `/history` returns the parts with their ordinals: prompt, reply, and later tool calls and
  results. Ordinals are how the next step's manifest refers to history.
- Run `npm run inspect -- <run_id>` on the second turn. With history this short, everything is
  sent as written and there are no summaries.
