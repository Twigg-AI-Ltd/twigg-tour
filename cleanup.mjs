// Remove everything the tour made: every chat under `tour/`, then its configuration.
// Two calls, because the namespace is the structure. Irreversible.
import { twigg } from "./lib/tour.mjs";

const tour = twigg.namespace("tour");
const { deleted } = await tour.chats.deleteAll();
const config = await tour.config.delete();
console.log(`deleted ${deleted} chats under tour/`);
console.log("deleted configuration versions:", config);
