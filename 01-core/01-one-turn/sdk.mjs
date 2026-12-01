// The same two turns as curl.sh, through @twigg/sdk.
import { heading, ns, received, sent, turnLine, twigg } from "../../lib/tour.mjs";

const chat = await twigg.chats.open({ namespace: ns("core"), title: "sdk demo" });
console.log(`chat ${chat.id}`);

async function turn(prompt) {
  sent(prompt);
  const reply = await chat.send(prompt);
  received(reply.text);
  console.log(turnLine(reply));
  return reply;
}

heading("first turn");
await turn("My favourite number is 42. Reply with just: ok");

heading("second turn");
const second = await turn("What is my favourite number?");

console.log(`\nYou can inspect the second turn using: npm run inspect -- ${second.runId}`);
