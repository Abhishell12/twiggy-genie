import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import * as c from './core.js';

const dish = z.object({ dish_id: z.string(), name: z.string(), price: z.number(), veg: z.boolean(), spice: z.any(), allergens: z.array(z.string()), restaurant_id: z.string(), restaurant: z.string(), rating: z.number(), eta_min: z.number(), open: z.boolean() });
const item = z.object({ dish_id: z.string(), name: z.string(), price: z.number(), qty: z.number() });
const cart = { items: z.array(item), total: z.number(), over_budget: z.boolean() };
const order = { order_id: z.string(), total: z.number(), items: z.array(item), status: z.string() };
const str = z.string(), text = z.string().nullish(), num = z.number().nullish(), flag = z.boolean().nullish();

export function buildMcp(u) {
  const s = new McpServer({ name: 'twiggy', version: '1.0.0' });
  const tool = (name, description, inputSchema, outputSchema, fn) => s.registerTool(name, { description, inputSchema, outputSchema }, async args => {
    try { const out = await fn(args); return { content: [{ type: 'text', text: JSON.stringify(out) }], structuredContent: out }; }
    catch (e) { return { isError: true, content: [{ type: 'text', text: e.message }] }; }
  });
  tool('search_restaurants', 'Search open restaurants and dishes safe for this user', { query: text, cuisine: text, veg: flag, spicy: flag, max_price: num, min_rating: num, max_eta: num }, { results: z.array(dish) }, a => ({ results: c.search(u, a) }));
  tool('get_menu', 'Menu of one restaurant, filtered for this user', { restaurant_id: str }, { dishes: z.array(dish) }, a => ({ dishes: c.menu(u, a.restaurant_id) }));
  tool('add_to_cart', 'Set a dish quantity (0 removes). replace=true empties the cart first', { dish_id: str, qty: z.number().int().nullish(), replace: flag }, cart, a => c.addToCart(u, a.dish_id, a.qty ?? 1, a.replace ?? false));
  tool('view_cart', 'Current cart', {}, cart, () => c.viewCart(u));
  tool('preview_order', 'Preview the order and get a confirmation_id (5 minutes)', {}, { ...cart, confirmation_id: str, needs_extra_confirmation: z.boolean(), address: str }, () => c.preview(u));
  tool('place_order', 'Place the order after the user says yes', { confirmation_id: str, confirm_high_value: flag }, order, a => c.place(u, a.confirmation_id, a.confirm_high_value));
  tool('track_order', 'Order status', { order_id: str }, order, a => c.track(u, a.order_id));
  tool('cancel_order', 'Cancel an order before preparation', { order_id: str }, order, a => c.cancel(u, a.order_id));
  return s;
}
