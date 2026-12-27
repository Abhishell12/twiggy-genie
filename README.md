# Twiggy Genie
Food ordering with a Commerce API, a remote MCP server and the Genie agent.

## Run
1. Install Node.js 20.12+.
2. Put `restaurants.json` and `dishes.json` (and the intents file as `intents.json`) from the dataset zip into `data/`. Without them a tiny sample is used.
3. Copy `.env.example` to `.env` and add a free Groq key.
4. `npm install`, then `npm start`, then open http://localhost:3000. `npm test` runs guardrail tests.

## Test token and MCP
    curl -X POST http://localhost:3000/api/eval/token -H "Content-Type: application/json" -d '{"diet":"veg","allergens":["peanut"],"city":"Mumbai","budget":500}'
Run `npx @modelcontextprotocol/inspector`, choose Streamable HTTP, URL `http://localhost:3000/mcp`, header `Authorization: Bearer <token>`.

## Evals
`npm run eval` (25 intents). Success is a heuristic (asked / refused / cart built); review it against the expected outcomes.

Results: Tasks 25, passed 21, errors 0, constraint violations 0, avg tool calls 2.24, avg latency 28078 ms, total tokens 229480, cost USD 0.0000

## Deploy
Any Node host (for example Render): build `npm install`, start `npm start`, set the `.env` variables. Commit the data JSON files.

## Limits
JSON-file storage (single instance), ETA measured from the city centre, replies and order updates stream over SSE, group links live in memory for 1 hour.

Note: pass/fail is a heuristic check (asked, refused or built a cart, with no constraint violation), not a full comparison with each expected outcome. Cost shows 0 because token prices were not configured.

Eval failure (task 6): the request named "Spice House 7", which has no exact match in the dataset. The cart stayed empty, which the heuristic counted as a fail. Change made after this run: Genie is now told to say the restaurant was not found and ask before using another. Scores above are from before this change.
