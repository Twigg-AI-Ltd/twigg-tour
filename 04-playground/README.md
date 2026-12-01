# 4 Playground

```bash
node 04-playground/app.mjs
```

A multi-user chat app in the terminal, with no database. Chats live at
`tour/app/<user>/<project>`, and every screen is a query on that structure: a user's chats are a
namespace listing, the users are the namespaces in use, usage is grouped by namespace, and
deleting a user is one call on their prefix. Quit, start it again, `/as` the same user, and their
chats are still there.

Things to try:

```
/as alice                          then chat, /project billing, chat some more
/chats                             every chat alice has, across projects, newest first
/instruct user Answer in French.   publish instructions for alice only
/instruct project Be terse.        and for alice/billing on top of that
/resolve                           what a chat in alice/billing actually gets, parents first
/inspect                           the version id of every instruction layer the last turn used
/model claude-sonnet-5-5           switch provider mid-chat
/as bob                            bob sees none of it
/usage                             cost per project, straight from the chat records
/forget                            delete alice: chats and config, two calls
```

- The namespace is not a permission. The app trusts `/as`; a real backend maps the signed-in
  caller to their namespace and never takes it from the client.
- A namespace with a typo resolves silently to its parent's config, so namespaces are only built
  through `ns()` in [`lib/tour.mjs`](../lib/tour.mjs).
- In production, use hashes of your own ids rather than names: namespaces appear in URLs and logs.
