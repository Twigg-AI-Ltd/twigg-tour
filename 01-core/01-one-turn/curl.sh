#!/usr/bin/env bash
# One turn with nothing but curl, to show there is no client-side magic.
set -euo pipefail
API=https://api.twigg.ai/api/v1
MODEL=${TOUR_MODEL:-gpt-6-luna}
auth=(-H "Authorization: Bearer $TWIGG_API_KEY" -H "Content-Type: application/json")
pp() { node -e 'console.log(JSON.stringify(JSON.parse(require("fs").readFileSync(0, "utf8")), null, 2))'; }

turn() { # turn <idempotency key> <prompt>
  curl -sf "${auth[@]}" "$API/chats/$chat_id/responses" -d "{
    \"model\": \"$MODEL\",
    \"stream\": false,
    \"idempotency_key\": \"$1\",
    \"input\": [{\"type\": \"prompt\", \"text\": \"$2\"}]
  }"
}

echo "== create a chat"
chat=$(curl -sf "${auth[@]}" "$API/chats" -d '{"namespace":"tour/core","title":"curl demo"}')
echo "$chat" | pp
chat_id=$(node -pe 'JSON.parse(process.argv[1]).id' "$chat")

echo
echo "== first turn: only the new input goes up"
turn "curl-1-$chat_id" "My favourite number is 42. Say ok." | pp

echo
echo "== second turn: still only the new input. Twigg supplies the first turn."
turn "curl-2-$chat_id" "What is my favourite number?" | pp

echo
echo "== the same request again, same idempotency key: the stored answer, replayed: true, no new charge"
turn "curl-2-$chat_id" "What is my favourite number?" | pp

echo
echo "== the stored conversation"
curl -sf "${auth[@]}" "$API/chats/$chat_id/history?after_ordinal=-1" | pp
