# 1.1 One turn

```bash
node 01-core/01-one-turn/sdk.mjs
bash 01-core/01-one-turn/curl.sh     # the same over plain HTTP
```

To keep chat memory you would usually set up a messages table. Common SDKs can manage the
history for you, but it still has to be backed by your own storage. Twigg has none of that on your
side: it stores the chat behind the API. The code below sends only the new prompt, never the whole
transcript. This is the core feature of Twigg.

- `curl.sh` sends the same request twice with one `idempotency_key`. The second comes back with
  the original `run_id` and `replayed: true`, and is not charged again.
- `npm run inspect -- <run_id>` shows what the model was given for a turn.
