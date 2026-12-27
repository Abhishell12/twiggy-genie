import crypto from 'node:crypto';
import express from 'express';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import * as c from './core.js';
import { buildMcp } from './mcp.js';
import { runAgent } from './agent.js';

const app = express();
app.use(express.json(), express.static('public'));
const h = fn => async (req, res) => { try { res.json(await fn(req)); } catch (e) { res.status(400).json({ error: e.message }); } };
const auth = (req, res, next) => (req.user = c.userFor(req)) ? next() : res.status(401).json({ error: 'Unauthorized' });
const me = u => ({ email: u.email, diet: u.diet, allergens: u.allergens, city: u.city, address: u.address, budget: u.budget });

app.post('/api/eval/token', h(r => ({ token: c.createUser(r.body) })));
app.post('/api/signup', h(r => { const { email, password } = r.body; if (!email || !password || password.length < 6) c.fail('Email and a 6+ character password are required'); return { token: c.createUser(r.body, email, password) }; }));
app.post('/api/login', h(r => ({ token: c.login(r.body.email, r.body.password) })));
app.get('/api/cities', h(() => [...new Set(c.restaurants.map(r => r.city))]));
app.post('/api/logout', auth, h(r => { delete c.db.tokens[r.headers.authorization.slice(7)]; c.save(); return {}; }));
app.put('/api/profile', auth, h(r => { Object.assign(r.user, c.profile(r.body)); delete c.db.carts[r.user.id]; c.save(); return me(r.user); }));
app.get('/api/state', auth, h(r => ({ profile: me(r.user), cart: c.viewCart(r.user), orders: Object.values(c.db.orders).filter(o => o.user === r.user.id).reverse().map(o => c.track(r.user, o.id)) })));
app.get('/api/search', auth, h(r => c.search(r.user, { ...r.query, veg: r.query.veg === 'true', max_price: +r.query.max_price || 0, min_rating: +r.query.min_rating || 0, max_eta: +r.query.max_eta || 0, spicy: r.query.spicy === 'true' }, 60)));
app.get('/api/restaurants', auth, h(r => c.restaurants.filter(x => !r.user.city || x.city === r.user.city).map(x => { const d = c.dishes.filter(d => d.rid === x.id && !c.violation(r.user, d)); return { id: x.id, name: x.name, cuisine: x.cuisine, rating: x.rating, open: c.isOpen(x), count: d.length, from: Math.min(...d.map(d => d.price)), veg: d.every(d => d.veg), tags: d.map(d => d.name).join(' ') }; }).filter(x => x.count)));
app.get('/api/menu/:id', auth, h(r => c.menu(r.user, r.params.id)));
app.post('/api/cart', auth, h(r => c.addToCart(r.user, r.body.dish_id, r.body.qty, r.body.replace)));
app.post('/api/preview', auth, h(r => c.preview(r.user)));
app.post('/api/order', auth, h(r => c.place(r.user, r.body.confirmation_id, r.body.confirm_high_value)));
app.post('/api/cancel', auth, h(r => c.cancel(r.user, r.body.order_id)));
app.get('/api/track/stream', auth, (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream'); res.flushHeaders();
  const seen = {};
  const tick = () => { for (const o of Object.values(c.db.orders).filter(o => o.user === req.user.id)) { const t = c.track(req.user, o.id); if (seen[o.id] !== t.status) { if (seen[o.id] || t.status === 'PLACED') res.write(`data: ${JSON.stringify(t)}\n\n`); seen[o.id] = t.status; } } };
  tick(); const timer = setInterval(tick, 2000); res.on('close', () => clearInterval(timer));
});
// Group order: friends add to the host's cart. Host AND friend food rules are both enforced.
const groups = new Map();
const group = code => { const g = groups.get(code); if (!g || g.expires < Date.now()) c.fail('This group link has expired'); return c.db.users[g.host]; };
const rulesOf = q => ({ diet: q.diet || 'nonveg', allergens: c.profile(q).allergens });
app.post('/api/group', auth, h(r => { if (!c.viewCart(r.user).items.length) c.fail('Add one dish first to pick the restaurant'); const code = crypto.randomBytes(8).toString('hex'); groups.set(code, { host: r.user.id, expires: Date.now() + 3600000 }); return { code }; }));
app.get('/api/group/:code', h(r => { const u = group(r.params.code), first = c.viewCart(u).items[0]; if (!first) c.fail('The host cart is empty'); const rid = c.dishes.find(d => d.id === first.dish_id).rid, g = rulesOf(r.query); return c.menu(u, rid).filter(x => !c.violation(g, c.dishes.find(d => d.id === x.dish_id))); }));
app.post('/api/group/:code', h(r => { const u = group(r.params.code), d = c.dishes.find(d => d.id === r.body.dish_id) ?? c.fail('Dish not found'); const bad = c.violation(rulesOf(r.body), d); if (bad) c.fail(`Blocked: ${bad}`); return c.addToCart(u, d.id, (c.viewCart(u).items.find(i => i.dish_id === d.id)?.qty ?? 0) + 1); }));
app.post('/api/chat', auth, async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  const emit = e => res.write(`data: ${JSON.stringify(e)}\n\n`);
  try { emit({ type: 'reply', text: (await runAgent(req.user, String(req.body.message), emit)).reply }); }
  catch (e) { emit({ type: 'reply', text: e.message }); }
  res.end();
});
app.all('/mcp', auth, async (req, res) => {
  const server = buildMcp(req.user), transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on('close', () => { transport.close(); server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});
const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Twiggy Genie: http://localhost:${port}`));
