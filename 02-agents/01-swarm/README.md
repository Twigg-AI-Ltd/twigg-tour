# 2.1 A swarm with nothing stored locally

```bash
node 02-agents/01-swarm/swarm.mjs --crash-after 1   # dies after the first reviewer reports
node 02-agents/01-swarm/swarm.mjs --run <id>        # picks up where it died
node 02-agents/01-swarm/swarm.mjs --run <id>        # again: every turn recovered, $0 new spend
node 02-agents/01-swarm/swarm.mjs --report <id>
node 02-agents/01-swarm/swarm.mjs --cleanup <id>
```

An orchestrator agent reviews a small service in `sample/` by delegating to three reviewers
(security, performance, API design). It calls them through a `delegate` tool, all three in
parallel. Each agent is its own chat with its own tool loop.

**Normally you would build:** a table mapping run → agent → conversation, a message store per
agent, checkpointing so a crashed run can resume, per-agent token accounting, and a cleanup job.

**Here:** the run id is the only state, and it is in your terminal.

## How the structure does the work

| Concern | Where it lives |
|---|---|
| Finding an agent's chat | `external_id = tour-swarm-<run>-<role>`. The first message creates the chat, later ones land in it. No id is stored. |
| Grouping a run | `namespace = tour/swarm/<run>/<role>`. Listing, usage and deletion all take a namespace prefix. |
| Shared prompt and tools | Published once to `tour/swarm` by the CLI (`twigg.config.yaml`). Every agent in every run inherits it. |
| Role prompt | Sent as `system` on the request. It is the one thing that differs per agent. |
| Tools | Definitions are config, handlers are in this script (`handlers: { read_file, list_files }`). Twigg never executes a tool. |
| Resuming after a crash | Every turn is submitted with an idempotency key derived from the run, role and the orchestrator's call id. A restart recovers finished turns from Twigg instead of running them again. |
| Cost per agent / per run | `chats.list({ namespace, include: "usage" })`, available right away. `/api/v1/usage` gives the same per namespace over time. |
| Cleanup | `DELETE /api/v1/chats?namespace_prefix=tour/swarm/<run>`. One call. |

## Things to check

- **The resume is real.** After `--crash-after 1`, the reviewers that were still running were not
  stopped: a dropped connection cancels nothing on Twigg. The resumed run prints which turns ran and
  which were recovered. `--report` shows that resuming did not add their cost twice.
- **Run it a third time.** The orchestrator recovers every turn, the reviewers are not even called
  (their answers were already submitted), the final review comes back unchanged, and spend does
  not move.
- **Inspect a reviewer's turn** (`npm run inspect -- --chat <chat_id>`): the instructions and tools
  version ids come from `tour/swarm`, and the request system prompt is listed separately with its
  size.
- **One turn at a time per chat.** Two processes driving the same agent get `409 chat_busy` with
  `Retry-After` instead of interleaving. There is no lock to write.

## A design trade-off worth questioning

The path is `tour/swarm/<run>/<role>`, run first. That makes per-run usage and cleanup a single
prefix, at the cost of not being able to publish a role's prompt once for every run (config has no
wildcards), which is why the role prompt travels on the request. With `tour/swarm/<role>/<run>`
the trade-off flips: role prompts become config, and per-run cleanup becomes one call per role.
Choose the order by which one you query more often.
