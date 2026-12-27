import fs from 'node:fs';
import crypto from 'node:crypto';
try { process.loadEnvFile(); } catch {}

const pick = (o, ...k) => { for (const x of k) if (o[x] !== undefined && o[x] !== '') return o[x]; };
const list = v => Array.isArray(v) ? v : String(v ?? '').split(/[,;|]/).filter(s => s.trim());
const truth = v => v === true || /^(true|yes|1|veg)$/i.test(String(v));
const SYN = { milk: 'dairy', lactose: 'dairy', groundnut: 'peanut', wheat: 'gluten', soya: 'soy', 'tree nut': 'nut', tree_nut: 'nut' };
const norm = a => { const k = String(a).toLowerCase().trim().replace(/s$/, ''); return SYN[k] ?? k; };
export const fail = m => { throw new Error(m); };

function load(name, sample) {
  const hit = fs.existsSync('data') && fs.readdirSync('data', { recursive: true }).find(x => x.endsWith('.json') && x.split(/[\\/]/).pop().toLowerCase().includes(name.replace(/e?s$/, '')));
  if (!hit) { console.warn(`WARNING: no ${name} JSON in data/, using tiny sample`); return sample; }
  const f = `data/${hit}`;
  const j = JSON.parse(fs.readFileSync(f));
  return Array.isArray(j) ? j : j[name] ?? Object.values(j)[0];
}
const sampleR = [['r1','Spice Route','North Indian',4.5],['r2','Dosa Corner','South Indian',4.3]]
  .map(([id, name, cuisine, rating]) => ({ id, name, cuisine, rating, city: 'Mumbai', is_open: true }));
const sampleD = [['d1','r1','Paneer Tikka',260,true,3,['dairy']],['d2','r1','Chana Masala',190,true,2,[]],['d3','r1','Chicken Curry',320,false,3,[]],['d4','r2','Masala Dosa',140,true,1,[]],['d5','r2','Peanut Chutney Idli',120,true,2,['peanut']]]
  .map(([id, restaurant_id, name, price, veg, spice_level, allergens]) => ({ id, restaurant_id, name, price, veg, spice_level, allergens, prep_time: 15 }));

// Descriptions are deliberately dropped: untrusted text never reaches the model.
export const restaurants = load('restaurants', sampleR).map(r => ({
  id: String(pick(r, 'id', 'restaurant_id')), name: String(r.name).slice(0, 80),
  cuisine: list(pick(r, 'cuisine', 'cuisines')).join(', '), city: String(r.city ?? ''),
  rating: Number(r.rating ?? 0), lat: Number(pick(r, 'lat', 'latitude') ?? r.location?.lat),
  lng: Number(pick(r, 'lng', 'lon', 'longitude') ?? r.location?.lng),
  open: pick(r, 'is_open', 'isOpen', 'open'), opens: pick(r, 'opens_at', 'open_time', 'opening_time'), closes: pick(r, 'closes_at', 'close_time', 'closing_time'),
}));
export const dishes = load('dishes', sampleD).map(d => {
  const type = String(pick(d, 'veg_type', 'diet', 'type') ?? '').toLowerCase();
  const veg = truth(pick(d, 'is_veg', 'isVeg', 'veg')) || ['veg', 'jain', 'vegetarian'].includes(type);
  return {
    id: String(pick(d, 'id', 'dish_id')), rid: String(pick(d, 'restaurant_id', 'restaurantId')),
    name: String(d.name).slice(0, 80), price: Number(pick(d, 'price', 'price_inr')), veg,
    jain: truth(pick(d, 'jain', 'is_jain', 'jain_friendly', 'isJainFriendly')),
    egg: type.startsWith('egg') || truth(pick(d, 'contains_egg', 'is_egg')),
    spice: pick(d, 'spice_level', 'spiceLevel', 'spice') ?? null,
    allergens: d.allergens === undefined ? null : list(d.allergens).map(norm).filter(a => a !== 'none'),
    prep: Number(pick(d, 'prep_time', 'prep_time_min', 'prepTime', 'prep_minutes') ?? 20),
  };
});

const DB = 'data/db.json';
export const db = fs.existsSync(DB) ? JSON.parse(fs.readFileSync(DB)) : { users: {}, tokens: {}, carts: {}, confs: {}, orders: {} };
export const save = () => fs.writeFileSync(DB, JSON.stringify(db));
const uid = () => crypto.randomUUID();

export function createUser(p = {}, email, password) {
  if (email && Object.values(db.users).some(u => u.email === email)) fail('Email already registered');
  const id = uid(), salt = uid();
  db.users[id] = { id, email, salt, hash: password && crypto.scryptSync(password, salt, 32).toString('hex'), ...profile(p), past: [] };
  return session(id);
}
export function profile(p) {
  const diet = p.diet ?? 'nonveg';
  if (!['veg', 'jain', 'eggetarian', 'nonveg'].includes(diet)) fail('Invalid diet');
  return { diet, allergens: list(p.allergens).map(norm), city: String(p.city ?? ''), address: String(p.address ?? ''), budget: Number(p.budget) || 500 };
}
function session(id) { const token = crypto.randomBytes(24).toString('hex'); db.tokens[token] = id; save(); return token; }
export function login(email, password) {
  const u = Object.values(db.users).find(u => u.email === email);
  if (!u || crypto.scryptSync(String(password), u.salt, 32).toString('hex') !== u.hash) fail('Wrong email or password');
  return session(u.id);
}
export const userFor = req => db.users[db.tokens[(req.headers.authorization ?? '').replace(/^Bearer /, '')]];

export function isOpen(r) {
  if (r.open !== undefined && !truth(r.open)) return false;
  if (!r.opens || !r.closes) return true;
  const now = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata' }).slice(0, 5);
  const a = String(r.opens).padStart(5, '0'), b = String(r.closes).padStart(5, '0');
  return a <= b ? now >= a && now < b : now >= a || now < b;
}
// ETA = prep + travel (3 min/km) from the city centre, used as the delivery point.
function eta(r, prep) {
  const c = restaurants.filter(x => x.city === r.city && x.lat && x.lng);
  if (!r.lat || !c.length) return prep + 15;
  const lat = c.reduce((s, x) => s + x.lat, 0) / c.length, lng = c.reduce((s, x) => s + x.lng, 0) / c.length;
  return Math.round(prep + 3 * 111 * Math.hypot(r.lat - lat, (r.lng - lng) * Math.cos(lat * Math.PI / 180)));
}
export function violation(u, d) {
  if (u.allergens.length && !d.allergens) return 'allergen data missing';
  const hit = d.allergens?.find(a => u.allergens.some(x => a.includes(x) || x.includes(a)));
  if (hit) return `contains your allergen: ${hit}`;
  if (u.diet === 'veg' && !d.veg) return 'not vegetarian';
  if (u.diet === 'jain' && !(d.jain && d.veg)) return 'not Jain friendly';
  if (u.diet === 'eggetarian' && !d.veg && !d.egg) return 'not eggetarian';
}
const card = (d, r) => ({ dish_id: d.id, name: d.name, price: d.price, veg: d.veg, spice: d.spice, allergens: d.allergens ?? ['unknown'], restaurant_id: r.id, restaurant: r.name, rating: r.rating, eta_min: eta(r, d.prep), open: isOpen(r) });

const spicy = s => Number(s) >= 2 || /med|hot|spicy|high/i.test(String(s));
export function search(u, f = {}, limit = 8) {
  const q = (f.query ?? '').toLowerCase(), byId = new Map(restaurants.map(r => [r.id, r]));
  return dishes.flatMap(d => {
    const r = byId.get(d.rid);
    if (!r || violation(u, d) || (u.city && r.city.toLowerCase() !== u.city.toLowerCase())) return [];
    const c = card(d, r);
    const ok = c.open && (!f.spicy || spicy(d.spice)) && (!q || `${d.name} ${r.name} ${r.cuisine}`.toLowerCase().includes(q)) && (!f.cuisine || r.cuisine.toLowerCase().includes(f.cuisine.toLowerCase())) && (!f.veg || d.veg) && (!f.max_price || d.price <= f.max_price) && (!f.min_rating || r.rating >= f.min_rating) && (!f.max_eta || c.eta_min <= f.max_eta);
    return ok ? [c] : [];
  }).sort((a, b) => b.rating - a.rating || a.price - b.price).slice(0, limit);
}
export function menu(u, rid) {
  const r = restaurants.find(r => r.id === rid) ?? fail('Restaurant not found');
  return dishes.filter(d => d.rid === rid && !violation(u, d)).map(d => card(d, r));
}
export function viewCart(u) {
  const items = Object.entries(db.carts[u.id] ?? {}).map(([id, qty]) => { const d = dishes.find(d => d.id === id); return { dish_id: id, name: d.name, price: d.price, qty }; });
  const total = items.reduce((s, i) => s + i.price * i.qty, 0);
  return { items, total, over_budget: total > u.budget };
}
function check(u, id) {
  const d = dishes.find(d => d.id === id) ?? fail('Dish not found');
  const bad = violation(u, d); if (bad) fail(`Blocked: ${d.name} ${bad}`);
  const r = restaurants.find(r => r.id === d.rid);
  if (!r || !isOpen(r)) fail('Restaurant is closed');
  return d;
}
export function addToCart(u, id, qty = 1, replace = false) {
  if (!Number.isInteger(qty) || qty < 0 || qty > 20) fail('Quantity must be 0-20');
  let cart = db.carts[u.id] ?? {};
  if (qty === 0) delete cart[id];
  else {
    const d = check(u, id);
    if (replace) cart = {};
    if (Object.keys(cart).some(k => dishes.find(x => x.id === k).rid !== d.rid)) fail('Cart has another restaurant. Ask the user, then pass replace=true');
    cart[id] = qty;
  }
  db.carts[u.id] = cart; save(); return viewCart(u);
}
export function preview(u) {
  const c = viewCart(u); if (!c.items.length) fail('Cart is empty');
  c.items.forEach(i => check(u, i.dish_id));
  const id = uid();
  db.confs[id] = { user: u.id, cart: JSON.stringify(c.items), expires: Date.now() + 300000 };
  save(); return { ...c, confirmation_id: id, needs_extra_confirmation: c.total > 2000, address: u.address };
}
export function place(u, id, confirmHigh) {
  const k = db.confs[id], c = viewCart(u);
  if (!k || k.user !== u.id || k.expires < Date.now() || k.cart !== JSON.stringify(c.items)) fail('Invalid or expired confirmation_id. Call preview_order again');
  c.items.forEach(i => check(u, i.dish_id));
  if (c.total > 2000 && !(k.warned && confirmHigh)) { k.warned = true; save(); fail('Order is above ₹2,000. Ask the user to confirm again, then retry with confirm_high_value=true'); }
  delete db.confs[id]; delete db.carts[u.id];
  const o = { id: uid(), user: u.id, items: c.items, total: c.total, created: Date.now() };
  db.orders[o.id] = o; u.past.push(...c.items.map(i => `${i.name} from ${restaurants.find(r => r.id === dishes.find(d => d.id === i.dish_id).rid).name}`)); save();
  return track(u, o.id);
}
const STEPS = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'];
export function track(u, id) {
  const o = db.orders[id]; if (!o || o.user !== u.id) fail('Order not found');
  return { order_id: o.id, total: o.total, items: o.items, status: o.cancelled ? 'CANCELLED' : STEPS[Math.min(4, Math.floor((Date.now() - o.created) / 20000))] };
}
export function cancel(u, id) {
  if (!['PLACED', 'ACCEPTED'].includes(track(u, id).status)) fail('Too late to cancel');
  db.orders[id].cancelled = true; save(); return track(u, id);
}
