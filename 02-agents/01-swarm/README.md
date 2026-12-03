# 2.1 Swarm

```bash
node 02-agents/01-swarm/swarm.mjs --crash-after 1   # exits after the first reviewer reports
node 02-agents/01-swarm/swarm.mjs --run <id>        # resumes
node 02-agents/01-swarm/swarm.mjs --report <id>     # cost per agent
node 02-agents/01-swarm/swarm.mjs --cleanup <id>    # deletes the run's chats
```

`--crash-after` simulates a crash, so the first command exits with status 1 on purpose. It prints
the run id to resume with.

A multi-agent run usually needs a table mapping run → agent → conversation, plus checkpoints to
resume after a crash. Here the run id is the only state. An orchestrator delegates a review of
`sample/` to three reviewer agents, each its own chat:

- **namespace** `tour/swarm/<run>/<role>`: listing, usage and deletion all take this prefix.
- **external id** `tour-swarm-<run>-<role>`: the first message creates the chat, and a restarted
  process finds it again from the run id.
- **config** at `tour/swarm`: the shared prompt and tool definitions every agent inherits. The
  role prompt differs per agent, so it is sent as `system` on the request.
- **idempotency keys** are derived from the run, role and the orchestrator's call id. A resumed
  run recovers finished turns instead of running them again, including turns that were still
  running when the process died.

Config can't be published with wildcards, which is why the role prompt travels on the request.
Ordering the path `<role>/<run>` instead would allow per-role config, but cleanup would then take
one call per role.
