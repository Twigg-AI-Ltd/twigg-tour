# 3.1 Configuration as code with `@twigg/cli`

Everything earlier in the tour ran on configuration you never sent in a request: the `tour`
instructions, the small history budget on `tour/compaction`, and the swarm's shared prompt and
tools on `tour/swarm`. It all comes from one file, [`twigg.config.yaml`](../twigg.config.yaml),
applied by `npm run setup`.

**Normally you would build:** system prompts as string constants in code, tool schemas duplicated
between services, a deploy to change a prompt, and no record of which prompt a past answer used.

**Here:** prompts are Markdown files, tools are JSON files, both reviewed in pull requests and
published with a plan and apply step. Every publish is a version; every run records which versions
it used.

## Walkthrough

```bash
npx twigg config validate -c twigg.config.yaml                 # offline schema check
npx twigg config plan     -c twigg.config.yaml --scope tour    # nothing to do if setup ran
```

Change something: edit `prompts/swarm.md` (say, ask for findings as a table), then:

```bash
npx twigg config plan  -c twigg.config.yaml --scope tour       # shows the diff for tour/swarm
npx twigg config apply -c twigg.config.yaml --scope tour       # asks, then publishes a new version
npx twigg config history --scope tour/swarm --surface instructions
```

What will a chat in a given namespace actually get, after inheritance?

```bash
npx twigg config resolve --scope tour/swarm/abc123/security
```

It shows the `tour` instructions with `tour/swarm` appended, and the two saved tools. A namespace
with a typo resolves silently to the organisation defaults, so `resolve` is the check for it. In
code, build namespaces through one helper (`ns()` in [`lib/tour.mjs`](../lib/tour.mjs)).

Run the swarm again, then go back:

```bash
node 02-agents/01-swarm/swarm.mjs
npx twigg config rollback --scope tour/swarm --surface instructions
```

Inspect a reviewer's turn from before and after the change (`npm run inspect -- <run_id>`): the
instructions version id in each manifest says exactly which prompt produced which answer.

## Things to check

- **There is no state file.** Twigg's version history is the state. `apply` re-reads the active
  version before each change and stops if someone edited it in the console since the plan.
- **Unmanaged means untouched.** This file leaves out `global` and every namespace outside `tour`,
  so applying it cannot change anything else in the organisation. `null` on a surface withdraws
  that scope's override.
- **Inheritance.** `instructions` and `tools` combine down the path (`append` or `replace`);
  `budgets` and `retention` do not merge, the nearest one wins.
- **CI.** [`github/twigg-config.yml`](github/twigg-config.yml) plans on pull requests, applies on
  merge, and runs a nightly drift check with `plan --detailed-exitcode` (exit 2 means live differs
  from the repo).
- **`twigg config pull`** writes what is live today as a file, which is how an existing setup made
  in the console moves into a repo.
- **`twigg.config.ts`** with `defineConfig` lets the config import the same SDK `tool()` objects
  the agent runs, so a tool's schema exists once.
