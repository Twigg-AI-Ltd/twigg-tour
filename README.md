# Twigg tour

A hands-on look at [Twigg](https://twigg.ai): what it does, how it works, and how to check that it
does what it says. Every step is a short script you can read in a minute and run against your own
account.

## What Twigg is, in one paragraph

Twigg is a hosted context store and context engine for LLM calls. You create a chat, then send
each turn's **new** input and the model to use. Twigg stores every part of the conversation
(prompts, replies, tool calls and results, files, summaries), builds the request for the model's
context window, summarises old history when it no longer fits, translates the call for the
provider, and records what each turn sent and cost. Your app keeps the agent loop and runs the
tools. Twigg never executes a tool.

## How to check it

Every model call Twigg makes has a **manifest**, written when the run completes: which parts of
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
npm run setup            # apply twigg.config.yaml to the tour/ namespace (shows a plan, asks first)
```

To go straight to something you can play with, run `node 04-playground/app.mjs`: a multi-user
chat app built on nothing but namespaces. The numbered steps explain the pieces.

Everything the tour creates lives under the `tour/` namespace. `npm run cleanup` deletes all of
it: two calls, one for the chats and one for the configuration.

The default model is `gpt-6-luna`, the cheapest capable one in the
[catalogue](https://api.twigg.ai/v1/catalogue/models.md). Set `TOUR_MODEL` to use another. Every
step costs cents, except compaction (1.2), which runs on `claude-sonnet-5-5` and costs about $1;
`COMPACTION_MODEL=gpt-6-luna` brings it to a few cents.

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

1. **Never send the transcript.** One prompt, or the tool results answering the last turn.
2. **Structure chats with namespaces** built from your own ids (`app/<org>/<user>`). Listing,
   configuration, usage and deletion all take a namespace prefix, so you rarely need to store a
   chat id.
3. **Address chats by your own id** (`external_id`) when a conversation already has one: a ticket,
   a phone number, a job id. The first message creates the chat.
4. **System prompts and tools belong in configuration**, not in every request.
5. **One idempotency key per incoming message**, reused on retry. A retry then never runs or bills
   a turn twice.
6. **A namespace is not a permission.** One API key reaches every chat in the organisation; your
   backend decides who may touch which namespace, and the key never goes to a browser.

## Reference

- Docs: https://twigg.ai/docs (everything as plain text: https://twigg.ai/llms.txt)
- OpenAPI: https://api.twigg.ai/openapi.json
- SDKs: [`@twigg/sdk`](https://www.npmjs.com/package/@twigg/sdk), [`twigg` on PyPI](https://pypi.org/project/twigg/),
  [`@twigg/cli`](https://www.npmjs.com/package/@twigg/cli), and one-idea examples at
  https://github.com/Twigg-AI-Ltd/sdk/tree/main/examples
