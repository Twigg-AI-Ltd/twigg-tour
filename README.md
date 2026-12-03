# Twigg tour

A look at [Twigg](https://twigg.ai). What it does, and how to use it. 
Every step is a short script you can read and run, showing different
features and the utility of them.

## What Twigg is

Twigg is a hosted context store and context engine for LLM calls. You create a chat, then send
each turn's **new** input and the model to use. Twigg stores every part of the conversation
(prompts, replies, tool calls and results, files, summaries), builds the request for the model's
context window, summarises old history when it no longer fits, translates the call for the
provider, and records what each turn sent and cost. Your app keeps the agent loop and runs the
tools. Twigg is designed to simplify the process of building and hosting agents and chatbots,
by putting the repetitive parts behind the API.

## How to check it

Every model call Twigg makes has a **manifest**, written when the run completes. It shows which parts of
the history were sent as written, which were replaced by which summary, which versions of the
instructions, tools, budget and retention policy were in force, and what was translated or
dropped on the way to the provider. Every step below ends by pointing you at one:

```bash
npm run inspect -- <run_id>
```

## Setup

Node 22.13 or later, and an API key from https://twigg.ai/dashboard/api-keys.

```bash
npm install
export TWIGG_API_KEY=tw_...
npm run setup            # apply twigg.config.yaml to the tour/ namespace (shows a plan, then asks you to confirm)
```

To go straight to something you can play with, run `node 04-playground/app.mjs`: a multi-user
chat app built on nothing but namespaces. The numbered steps explain the pieces.

Everything the tour creates lives under the `tour/` namespace. `npm run cleanup` deletes all of
it: two calls, one for the chats and one for the configuration.

The default model is `gpt-6-luna`, the cheapest capable one in the
[catalogue](https://api.twigg.ai/v1/catalogue/models.md). Set `TOUR_MODEL` to use another. Every
step costs cents, except compaction (1.2), whose chat runs on `claude-sonnet-5-5` and costs about
$1; `COMPACTION_MODEL=gpt-6-luna` runs that chat for a few cents. The summaries themselves always run
on a fixed model (see [Limits](#limits)).

## The tour

### Part 1: Core

| Step | What it shows |
|---|---|
| [1.1 One turn](01-core/01-one-turn/) | Plain HTTP with `curl`, then the SDK. Send only what just happened. |
| [1.2 Compaction](01-core/02-compaction/) | A chat outgrows its budget and is summarised. The manifest shows exactly what stood in for what. |
| [1.3 Switching provider](01-core/03-switch-models/) | One conversation across OpenAI, Anthropic, Google and xAI. |

### Part 2: Agents and chat apps

| Step | What it shows |
|---|---|
| [2.1 Swarm](02-agents/01-swarm/) | An orchestrator and three reviewer agents. Kill it halfway, resume from the run id alone, see the cost per agent, delete it in one call. |

### Part 3: Configuration as code

| Step | What it shows |
|---|---|
| [3.1 `@twigg/cli`](03-config-as-code/) | Prompts and tools in the repo: plan, apply, resolve, history, rollback, and a CI workflow. |

### Part 4: Playground

| Step | What it shows |
|---|---|
| [4 Playground](04-playground/) | A multi-user chat app with no database: users, projects, per-user instructions, usage and deletion, all from namespaces. |

## The rules that save the most code

Below are a few tips for using Twigg that highlight the difference between Twigg and normal
LLM APIs

1. **Never send the transcript.**  Only send the prompt, or tool responses. Twigg keeps the 
   history server side and appends what you send for the next turn.
2. **Send files and images with the turn, then forget them.** Attachments are stored with the
   chat and come back from `/history`, so there is no file store to run.
3. **Structure chats with namespaces** you can build these from your own ids (`app/<org>/<user>`). Listing,
   configuration, usage and deletion all take a namespace prefix, so you rarely need to store the raw ids
   or structure chats outside of Twigg.
4. **Address chats by your own id** (`external_id`) when a conversation has a natural ID (a ticket,
   a phone number, a job id) you can use this instead of Twigg's internal IDs
5. **System prompts and tools belong in configuration**. These can be set per namespace on Twigg. You don't
   have to store these yourself. They can be uploaded and updated via the dashboard or CLI.
6. **A namespace is not a permission.** One API key reaches every chat in the organisation; your
   backend decides who may touch which namespace, this is still the developer's responsibility.

## Limits

Some current limitations, these will be removed when / if they are implemented:

- **Compaction runs on a fixed OpenAI model** (`gpt-5-6-luna`), whatever model the turn uses.
  If your data must stay with one provider, use `history_mode: drop_oldest`, which omits old
  history instead of summarising it and makes no extra calls. (**Custom compaction models are in progress**)
- **Summaries are lossy.** A fact that must survive word for word belongs in an anchored part
  (`anchor_parts` in a retention policy) or in the instructions, not in the hope that a summary
  keeps it.
- **Compaction is billed** as its own runs, and the turn after a compaction misses the
  provider's prompt cache once, because the start of the prompt changed. Often, letting
  Twigg leverage the provider's cache is cheaper than setting an artificially small context
  window to trigger compaction.
- **One API key currently reaches the whole organisation.** If you plan to use twigg for multiple
  projects, make a new account. (**Scoping api keys to namespaces feature is in progress**)
- **One turn at a time per chat.** A second submission while one runs gets `409 chat_busy` with
  `Retry-After`. This is intentional. If you want queued messages, it's something you implement yourself.
- **Usage reports lag a few minutes.** A turn's own cost is on its `done` event, but querying it from the
  dashboard or usage endpoint lags. 
- **Configuration has no wildcards.** It applies to a namespace and everything beneath it, so the
  order of path segments decides what can share configuration (see 2.1).
- **Twigg never runs a tool.** Your code does; Twigg stores the calls and results. This is intentional, 
   Twigg runs the context layer so you can focus on building the tools!

## Reference

- Docs: https://twigg.ai/docs (everything as plain text: https://twigg.ai/llms.txt)
- OpenAPI: https://api.twigg.ai/openapi.json
- SDKs: [`@twigg/sdk`](https://www.npmjs.com/package/@twigg/sdk), [`twigg` on PyPI](https://pypi.org/project/twigg/),
  [`@twigg/cli`](https://www.npmjs.com/package/@twigg/cli), and one-idea examples at
  https://github.com/Twigg-AI-Ltd/sdk/tree/main/examples
