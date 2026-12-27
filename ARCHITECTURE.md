# Architecture
Web UI → Express REST → `core.js` ← MCP tools (`mcp.js`) ← Genie (`agent.js`) and external MCP clients.

- All rules live in `core.js`, so REST, MCP and Genie cannot bypass them.
- The confirmation id is stored in code, bound to user and cart, single use, expires in 5 minutes. A prompt cannot forge it.
- Allergen and diet checks run on search, menu, add, preview and place, and fail closed on missing data.
- Restaurant descriptions are dropped at load, so injected text never reaches the model.
- Orders above ₹2,000 need a second confirmation.
- Genie can only order when the user says yes in a turn after the preview.
- Genie asks one question when ambiguous (prompt), and acts otherwise.
