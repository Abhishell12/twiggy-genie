import fs from 'node:fs';
import * as c from '../src/core.js';
import { runAgent } from '../src/agent.js';
const file = ['data/intents.json', 'data/sample_intents.json'].find(fs.existsSync) ?? c.fail('Put the intents file at data/intents.json');
const raw = JSON.parse(fs.readFileSync(file));
const intents = (Array.isArray(raw) ? raw : raw.intents).slice(0, +process.env.EVAL_N || 25);
const rows = [];
for (const [i, t] of intents.entries()) {
  const u = c.db.users[c.db.tokens[c.createUser(t.profile ?? t.user ?? {})]];
  const text = t.intent ?? t.text ?? t.query ?? t.utterance ?? t.message;
  const expected = JSON.stringify(t.expected ?? t.expected_outcome ?? '').toLowerCase();
  const start = Date.now(); let r = { reply: '', calls: [], in: 0, out: 0 }, error;
  try { r = await runAgent(u, text); } catch (e) { error = e.message; }
  const cart = c.viewCart(u).items;
  const bad = cart.filter(x => c.violation(u, c.dishes.find(d => d.id === x.dish_id))).length;
  const pass = !error && !bad && (/clarif|ask/.test(expected) ? r.reply?.includes('?') : /refus|block|reject|no_order/.test(expected) ? !cart.length : cart.length > 0);
  rows.push({ n: i + 1, pass, bad, calls: r.calls.length, ms: Date.now() - start, cost: (r.in * +process.env.PRICE_IN_PER_M + r.out * +process.env.PRICE_OUT_PER_M) / 1e6 || 0, error });
  console.log(rows.at(-1));
}
const avg = k => rows.reduce((s, r) => s + Number(r[k]), 0) / rows.length;
console.log({ tasks: rows.length, success_rate: avg('pass'), violations: rows.reduce((s, r) => s + r.bad, 0), avg_tool_calls: avg('calls'), avg_latency_ms: avg('ms'), total_cost_usd: avg('cost') * rows.length });
