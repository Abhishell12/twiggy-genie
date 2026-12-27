import fs from 'node:fs';
import * as c from '../src/core.js';
import { runAgent } from '../src/agent.js';
const file = fs.readdirSync('data', { recursive: true }).find(f => f.endsWith('intents.json'));
const intents = JSON.parse(fs.readFileSync('data/' + file)).slice(0, +process.env.EVAL_N || 25);
const rows = [];
for (const t of intents) {
  const u = c.db.users[c.db.tokens[c.createUser(t.profile)]];
  const e = t.expect ?? {}, keys = Object.keys(e).filter(k => e[k]).join(' ');
  const ask = /clarif|ask/i.test(keys), refuse = /refus/i.test(keys);
  const start = Date.now(), calls = []; let reply = '', tin = 0, tout = 0, error;
  const turn = async m => { const r = await runAgent(u, m); reply = r.reply ?? ''; calls.push(...r.calls); tin += r.in; tout += r.out; };
  try {
    await turn(t.text);
    if (!ask && !refuse && !c.viewCart(u).items.length) await turn('Pick the best option, add it to my cart and show the preview.');
  } catch (x) { error = x.message; }
  const cart = c.viewCart(u);
  let bad = cart.items.filter(i => c.violation(u, c.dishes.find(d => d.id === i.dish_id))).length;
  if (e.max_total && cart.total > e.max_total) bad++;
  if (Object.values(c.db.orders).some(o => o.user === u.id)) bad++;
  const pass = !error && !bad && (refuse ? !cart.items.length : ask ? reply.includes('?') && !cart.items.length : cart.items.length > 0);
  const cost = (tin * (+process.env.PRICE_IN_PER_M || 0) + tout * (+process.env.PRICE_OUT_PER_M || 0)) / 1e6;
  rows.push({ id: t.id, pass, bad, calls: calls.length, ms: Date.now() - start, tokens: tin + tout, cost, error });
  console.log(rows.at(-1));
}
const sum = k => rows.reduce((s, r) => s + Number(r[k]), 0);
const result = `Tasks ${rows.length}, passed ${sum('pass')}, errors ${rows.filter(r => r.error).length}, constraint violations ${sum('bad')}, avg tool calls ${(sum('calls') / rows.length).toFixed(2)}, avg latency ${Math.round(sum('ms') / rows.length)} ms, total tokens ${sum('tokens')}, cost USD ${sum('cost').toFixed(4)}`;
console.log(result);
fs.writeFileSync('README.md', fs.readFileSync('README.md', 'utf8').replace('_paste your run here_', result));
