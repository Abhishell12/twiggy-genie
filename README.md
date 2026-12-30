# 🍔 Twiggy Genie — AI-Powered Food Ordering

An AI-powered food ordering platform that enables users to discover restaurants, manage carts and place orders through natural-language conversations.

Built with **Node.js, Groq AI and Model Context Protocol (MCP)**, Twiggy Genie supports its own AI assistant and external MCP-compatible clients.

## 🛠️ Tech Stack
- Node.js, Express.js, TypeScript
- Groq API (AI Tool Calling)
- Model Context Protocol (MCP)
- JSON-based storage
- Server-Sent Events (SSE)

## ✨ Features
- AI-powered restaurant discovery and food ordering.
- Dietary and allergen-aware recommendations.
- Restaurant, menu and delivery ETA filters.
- Cart management and order tracking.
- Eight authenticated MCP tools.
- Order preview and confirmation before checkout.
- Backend guardrails against unsafe orders and prompt injection.
- Automated evaluation of sample user intents.

## 🔌 MCP Tools
`search_restaurants` · `get_menu` · `add_to_cart` · `view_cart` · `preview_order` · `place_order` · `track_order` · `cancel_order`

**Endpoint:** `/mcp` | **Authentication:** Bearer Token

## 🚀 Getting Started

**Prerequisite:** Node.js 20.12+

1. Add `restaurants.json`, `dishes.json` and `intents.json` to `data/`.
2. Copy `.env.example` to `.env` and configure your Groq API key.
3. Run:

```bash
npm install
npm start
```

Open http://localhost:3000.

Run tests and evaluations:

```bash
npm test
npm run eval
```

## 📊 Evaluation Results

| Metric | Result |
|---|---:|
| Intents evaluated | 25 |
| Passed | 21 |
| Errors | 0 |
| Constraint violations | 0 |
| Average tool calls | 2.24 |
| Average latency | 28.08 sec |

*Evaluation uses heuristic success checks, not complete expected-outcome matching. API cost is reported as $0 because token pricing was not configured.*

## ⚠️ Limitations
- JSON-file storage (single-instance).
- ETA calculated from city centre.
- SSE-based streaming.
- Group-order links expire after one hour.

## 👨‍💻 Author

**Abhishek Sharma** · [GitHub](https://github.com/YOUR_USERNAME) · [LinkedIn](YOUR_LINKEDIN_URL)