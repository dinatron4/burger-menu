let orders = [];
let burgers = [];

// ── Time helpers ──────────────────────────────────────────────────────────────
function timeAgo(isoString) {
  const diff = Math.floor((Date.now() - new Date(isoString)) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

// Update all "X ago" labels every 30 seconds
setInterval(() => {
  document.querySelectorAll('[data-created]').forEach(el => {
    el.textContent = timeAgo(el.dataset.created);
  });
}, 30_000);

// ── Render ────────────────────────────────────────────────────────────────────
function updateHeader() {
  const active = orders.filter(o => !o.done);
  document.getElementById('order-count-label').innerHTML =
    `<span class="live-dot"></span>Live — ${orders.length} order${orders.length !== 1 ? 's' : ''} (${active.length} pending)`;
}

function updateSummary() {
  const counts = {};
  orders.forEach(o => {
    if (!o.done) counts[o.burger.name] = (counts[o.burger.name] || 0) + 1;
  });

  const row = document.getElementById('summary-row');
  row.innerHTML = '';

  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const totalPill = document.createElement('span');
  totalPill.className = 'summary-pill summary-total';
  totalPill.textContent = `Total: ${total}`;
  row.appendChild(totalPill);

  Object.entries(counts).forEach(([name, count]) => {
    const burger = burgers.find(b => b.name === name);
    const pill = document.createElement('span');
    pill.className = 'summary-pill';
    pill.style.background = burger?.color ?? '#555';
    pill.textContent = `${burger?.emoji ?? ''} ${name}: ${count}`;
    row.appendChild(pill);
  });
}

function createOrderCard(order) {
  const card = document.createElement('div');
  card.className = `order-card${order.done ? ' done' : ''}`;
  card.id = `order-${order.id}`;
  card.dataset.orderId = order.id;

  card.innerHTML = `
    <div class="order-accent" style="background:${order.burger.color}"></div>
    <div class="order-body">
      <div class="order-top">
        <span class="order-avatar">${order.avatar}</span>
        <div>
          <div class="order-meta-name">${escHtml(order.name)}</div>
          <div class="order-meta-time" data-created="${order.createdAt}">${timeAgo(order.createdAt)}</div>
        </div>
      </div>
      <div class="order-burger-label">
        <span class="order-burger-dot" style="background:${order.burger.color}"></span>
        ${order.burger.emoji} ${escHtml(order.burger.name)}
      </div>
      <div class="order-actions">
        <button class="btn ${order.done ? 'btn-outline' : 'btn-success'} btn-done" data-id="${order.id}">
          ${order.done ? '↩ Undo' : '✓ Done'}
        </button>
        <button class="btn btn-danger btn-remove" data-id="${order.id}">Remove</button>
      </div>
    </div>`;

  card.querySelector('.btn-done').addEventListener('click', () => toggleDone(order.id));
  card.querySelector('.btn-remove').addEventListener('click', () => adminRemove(order.id));

  return card;
}

function renderOrders() {
  const grid = document.getElementById('orders-grid');
  const empty = document.getElementById('empty-state');

  // Add cards for new orders, update existing
  orders.forEach(order => {
    const existing = document.getElementById(`order-${order.id}`);
    if (!existing) {
      const card = createOrderCard(order);
      card.style.opacity = '0';
      card.style.transform = 'translateY(10px)';
      if (empty) empty.remove();
      grid.prepend(card);
      requestAnimationFrame(() => {
        card.style.transition = 'opacity .3s, transform .3s';
        card.style.opacity = order.done ? '0.45' : '1';
        card.style.transform = 'translateY(0)';
      });
    }
  });

  if (!orders.length && !document.getElementById('empty-state')) {
    const empty = document.createElement('div');
    empty.id = 'empty-state';
    empty.className = 'empty-state';
    empty.innerHTML = `<span class="empty-icon">🫙</span><p>No orders yet — waiting for guests</p>`;
    grid.appendChild(empty);
  }

  updateHeader();
  updateSummary();
}

function escHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ── Admin actions ─────────────────────────────────────────────────────────────
async function toggleDone(id) {
  await fetch(`/api/orders/${id}/done`, { method: 'PATCH' });
}

async function adminRemove(id) {
  if (!confirm('Remove this order from the board?')) return;
  await fetch(`/api/orders/${id}`, { method: 'DELETE' });
}

// ── SSE ───────────────────────────────────────────────────────────────────────
function connect() {
  const es = new EventSource('/api/orders/stream');

  es.onmessage = e => {
    const msg = JSON.parse(e.data);

    if (msg.type === 'init') {
      orders = msg.orders;
      burgers = msg.burgers;
      renderOrders();
      return;
    }

    if (msg.type === 'add') {
      orders.push(msg.order);
      renderOrders();
      return;
    }

    if (msg.type === 'remove') {
      const card = document.getElementById(`order-${msg.orderId}`);
      if (card) {
        card.classList.add('removing');
        setTimeout(() => card.remove(), 400);
      }
      orders = orders.filter(o => o.id !== msg.orderId);
      updateHeader();
      updateSummary();
      if (!orders.length) {
        const grid = document.getElementById('orders-grid');
        const empty = document.createElement('div');
        empty.id = 'empty-state';
        empty.className = 'empty-state';
        empty.innerHTML = `<span class="empty-icon">🫙</span><p>No orders yet — waiting for guests</p>`;
        grid.appendChild(empty);
      }
      return;
    }

    if (msg.type === 'update') {
      const idx = orders.findIndex(o => o.id === msg.order.id);
      if (idx !== -1) orders[idx] = msg.order;
      const card = document.getElementById(`order-${msg.order.id}`);
      if (card) {
        const newCard = createOrderCard(msg.order);
        card.replaceWith(newCard);
      }
      updateHeader();
      updateSummary();
    }
  };

  es.onerror = () => {
    es.close();
    setTimeout(connect, 3000); // reconnect
  };
}

connect();
