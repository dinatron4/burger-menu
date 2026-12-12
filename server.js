const express = require('express');
const path = require('path');
const os = require('os');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ── Burger catalogue ──────────────────────────────────────────────────────────
const BURGERS = [
  {
    id: 1,
    name: 'BBQ Bacon',
    tagline: 'Smoky, crispy, irresistible',
    ingredients: ['Beef patty', 'Cheddar', 'Crispy bacon', 'Caramelized onions', 'BBQ sauce'],
    color: '#C0392B',
    emoji: '🥓',
    image: '/images/bbq-bacon.png',
  },
  {
    id: 2,
    name: 'Mushroom Swiss',
    tagline: 'Earthy, creamy, satisfying',
    ingredients: ['Beef patty', 'Lettuce', 'Swiss cheese', 'Sautéed mushrooms', 'Garlic mayonnaise'],
    color: '#795548',
    emoji: '🍄',
    image: '/images/mushroom-swiss.png',
  },
  {
    id: 3,
    name: 'Italian',
    tagline: 'Fresh Mediterranean flavors',
    ingredients: ['Beef patty', 'Fresh mozzarella', 'Tomato', 'Arugula', 'Pesto'],
    color: '#27AE60',
    emoji: '🫒',
    image: '/images/italian.png',
  },
  {
    id: 4,
    name: 'Honey Mustard',
    tagline: 'Sweet, tangy, crunchy',
    ingredients: ['Beef patty', 'Cheddar', 'Crispy bacon', 'Lettuce', 'Crispy onions', 'Honey mustard sauce'],
    color: '#F39C12',
    emoji: '🍯',
    image: '/images/honey-mustard.png',
  },
];

// ── In-memory state ───────────────────────────────────────────────────────────
let orders = [];
let feedbacks = [];
let totalTips = 0;
let sseClients = [];
let nextId = 1;
let ordersOpen = true;

function broadcast(event) {
  const payload = `data: ${JSON.stringify(event)}\n\n`;
  sseClients.forEach(res => res.write(payload));
}

// ── Routes ────────────────────────────────────────────────────────────────────
app.get('/admin', (_req, res) =>
  res.sendFile(path.join(__dirname, 'public', 'admin.html'))
);

// Config — event name and ordering status
app.get('/api/config', (_req, res) => {
  res.json({
    eventName: process.env.EVENT_NAME || 'Board Game Night',
    ordersOpen,
  });
});

app.get('/api/burgers', (_req, res) => res.json(BURGERS));

app.get('/api/orders', (_req, res) => res.json(orders));

// Server-Sent Events stream
app.get('/api/orders/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  res.write(`data: ${JSON.stringify({ type: 'init', orders, burgers: BURGERS, ordersOpen, totalTips })}\n\n`);

  sseClients.push(res);
  req.on('close', () => {
    sseClients = sseClients.filter(c => c !== res);
  });
});

// Toggle orders open / closed — called by admin
app.patch('/api/status', (_req, res) => {
  ordersOpen = !ordersOpen;
  broadcast({ type: 'status', ordersOpen });
  res.json({ ordersOpen });
});

// Place an order
app.post('/api/orders', (req, res) => {
  if (!ordersOpen) return res.status(403).json({ error: 'Orders are currently closed' });

  const { name, avatar, burgerId, ingredients, removedIngredients, mealChoice } = req.body;
  if (!name || !avatar || !burgerId) {
    return res.status(400).json({ error: 'name, avatar and burgerId are required' });
  }

  const burger = BURGERS.find(b => b.id === Number(burgerId));
  if (!burger) return res.status(400).json({ error: 'Invalid burger' });

  const duplicate = orders.find(o => !o.done && o.name.trim().toLowerCase() === name.trim().toLowerCase());
  if (duplicate) return res.status(409).json({ error: 'You already placed an order' });

  const order = {
    id: nextId++,
    name: name.trim(),
    avatar,
    burger: { id: burger.id, name: burger.name, color: burger.color, emoji: burger.emoji },
    ingredients: ingredients || burger.ingredients,
    removedIngredients: removedIngredients || [],
    mealChoice: mealChoice === 'menu' ? 'menu' : 'burger',
    createdAt: new Date().toISOString(),
    done: false,
  };

  orders.push(order);
  broadcast({ type: 'add', order });
  res.status(201).json(order);
});

// Delete (cancel) an order — called by participant or admin
app.delete('/api/orders/:id', (req, res) => {
  const id = Number(req.params.id);
  const idx = orders.findIndex(o => o.id === id);
  if (idx === -1) return res.status(404).json({ error: 'Order not found' });

  const [removed] = orders.splice(idx, 1);
  broadcast({ type: 'remove', orderId: id });
  res.json(removed);
});

// Mark order as done — called by admin
app.patch('/api/orders/:id/done', (req, res) => {
  const id = Number(req.params.id);
  const order = orders.find(o => o.id === id);
  if (!order) return res.status(404).json({ error: 'Order not found' });

  order.done = !order.done;
  broadcast({ type: 'update', order });
  res.json(order);
});

// Store feedback
app.post('/api/feedback', (req, res) => {
  const { orderId, name, rating, tip } = req.body;
  feedbacks.push({ orderId, name, rating, tip, createdAt: new Date().toISOString() });
  if (tip > 0) {
    totalTips += tip;
    broadcast({ type: 'tip', amount: tip, total: totalTips, name });
  }
  res.json({ ok: true });
});

// Feedback stats for admin
app.get('/api/feedback/stats', (_req, res) => {
  const count = feedbacks.length;
  const rated = feedbacks.filter(f => f.rating !== null);
  const avgRating = rated.length
    ? (rated.reduce((a, f) => a + f.rating, 0) / rated.length).toFixed(1)
    : null;
  const totalTips = feedbacks.reduce((a, f) => a + (f.tip || 0), 0);
  res.json({ count, avgRating, totalTips });
});

// ── Start ─────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
  const ifaces = os.networkInterfaces();
  let localIp = 'localhost';
  Object.values(ifaces).forEach(list =>
    list.forEach(iface => {
      if (iface.family === 'IPv4' && !iface.internal) localIp = iface.address;
    })
  );
  console.log(`\n🍔  Burger Menu is running!\n`);
  console.log(`  📱  Participants : http://${localIp}:${PORT}`);
  console.log(`  👨‍🍳  Admin view  : http://${localIp}:${PORT}/admin`);
  console.log(`\n  Share the participant link (or its QR code) with your guests.\n`);
});
