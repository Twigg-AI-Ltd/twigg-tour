# 3.1 Configuration as code

```bash
npx twigg config plan    -c twigg.config.yaml --scope tour
npx twigg config apply   -c twigg.config.yaml --scope tour
npx twigg config resolve --scope tour/swarm/abc123/security
npx twigg config history --scope tour/swarm --surface instructions
npx twigg config rollback --scope tour/swarm --surface instructions
```

System prompts and tool schemas usually live as constants in code, and changing them means a
deploy. With Twigg they are configuration per namespace, inherited down the path. Every step in
this tour runs on [`twigg.config.yaml`](../twigg.config.yaml), applied by `npm run setup`.
Prompts are Markdown and tools are JSON in the repo.

- Every publish is a version. Each run's manifest records the version ids it used, so you can tell
  which prompt produced which answer.
- `resolve` shows what a namespace actually gets after inheritance. A namespace with a typo
  silently falls back to the organisation defaults, and `resolve` is how you catch it.
- Scopes left out of the file are never touched. There is no state file: Twigg's version history
  is the state.
- [`github/twigg-config.yml`](github/twigg-config.yml) plans on pull requests, applies on merge,
  and runs a nightly drift check (`plan --detailed-exitcode` exits 2 on drift).
