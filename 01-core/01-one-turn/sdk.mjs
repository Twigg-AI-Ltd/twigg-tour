// The same two turns as curl.sh, through @twigg/sdk.
import { clip, heading, ns, turnLine, twigg } from "../../lib/tour.mjs";

const chat = await twigg.chats.open({ namespace: ns("core"), title: "sdk demo" });
console.log(`chat ${chat.id}`);

heading("first turn");
const first = await chat.send("My favourite number is 42. Say ok.");
console.log(clip(first.text));
console.log(turnLine(first));

heading("second turn (only the new prompt is sent)");
const second = await chat.send("What is my favourite number?");
console.log(clip(second.text));
console.log(turnLine(second));

heading("what the model was given for the second turn");
console.log(`npm run inspect -- ${second.runId}`);
