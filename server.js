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
    name: 'Classic Smash',
    tagline: 'The original crowd-pleaser',
    ingredients: ['Beef patty', 'American cheese', 'Lettuce', 'Tomato', 'Pickles', 'Ketchup', 'Mustard'],
    color: '#FF6B35',
    emoji: '🍔',
  },
  {
    id: 2,
    name: 'BBQ Bacon',
    tagline: 'Smoky, crispy, irresistible',
    ingredients: ['Beef patty', 'Crispy bacon', 'Cheddar cheese', 'Onion rings', 'BBQ sauce', 'Coleslaw'],
    color: '#C0392B',
    emoji: '🥓',
  },
  {
    id: 3,
    name: 'Spicy Inferno',
    tagline: 'Not for the faint-hearted',
    ingredients: ['Beef patty', 'Jalapeños', 'Pepper jack cheese', 'Sriracha mayo', 'Pickled red onion', 'Lettuce'],
    color: '#E74C3C',
    emoji: '🌶️',
  },
  {
    id: 4,
    name: 'Mushroom Swiss',
    tagline: 'Earthy, creamy, satisfying',
    ingredients: ['Beef patty', 'Sautéed mushrooms', 'Swiss cheese', 'Garlic aioli', 'Arugula', 'Caramelised onion'],
    color: '#795548',
    emoji: '🍄',
  },
  {
    id: 5,
    name: 'Garden Delight',
    tagline: 'Plant-based goodness',
    ingredients: ['Veggie patty', 'Avocado', 'Sundried tomato', 'Hummus', 'Spinach', 'Cucumber'],
    color: '#27AE60',
    emoji: '🥑',
  },
];

// ── In-memory state ───────────────────────────────────────────────────────────
let orders = [];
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
    eventName: process.env.EVENT_NAME || 'Burger Menu',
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

  res.write(`data: ${JSON.stringify({ type: 'init', orders, burgers: BURGERS, ordersOpen })}\n\n`);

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

  const { name, avatar, burgerId } = req.body;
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
