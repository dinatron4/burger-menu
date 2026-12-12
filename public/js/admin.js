let orders = [];
let burgers = [];
let ordersOpen = true;
let totalTips = 0;

// ── Sound alert ───────────────────────────────────────────────────────────────
let audioCtx = null;
function getAudioCtx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx;
}

function playNewOrderSound() {
  try {
    const ctx = getAudioCtx();
    const now = ctx.currentTime;

    // Two-tone chime: high note then slightly higher
    [[880, 0], [1100, 0.18]].forEach(([freq, delay]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, now + delay);
      gain.gain.linearRampToValueAtTime(0.35, now + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.5);
      osc.start(now + delay);
      osc.stop(now + delay + 0.55);
    });
  } catch (_) { /* audio blocked — no-op */ }
}

function playTipSound() {
  try {
    const ctx = getAudioCtx();
    const now = ctx.currentTime;
    [[523, 0], [659, 0.09], [784, 0.18]].forEach(([freq, delay]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, now + delay);
      gain.gain.linearRampToValueAtTime(0.2, now + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.28);
      osc.start(now + delay);
      osc.stop(now + delay + 0.32);
    });
  } catch (_) {}
}

let toastTimer = null;
function showTipToast(msg) {
  const toast = document.getElementById('tip-toast');
  toast.textContent = msg;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 3500);
}

function updateTipsDisplay(flash = false) {
  const el = document.getElementById('tips-label');
  el.textContent = `💰 Tips: ${totalTips} HUF`;
  if (flash) {
    el.classList.add('flash');
    setTimeout(() => el.classList.remove('flash'), 1000);
  }
}

// ── Time helpers ──────────────────────────────────────────────────────────────
function timeAgo(isoString) {
  const diff = Math.floor((Date.now() - new Date(isoString)) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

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
  totalPill.textContent = `Pending: ${total}`;
  row.appendChild(totalPill);

  Object.entries(counts).forEach(([name, count]) => {
    const burger = burgers.find(b => b.name === name);
    const pill = document.createElement('span');
    pill.className = 'summary-pill';
    pill.style.background = burger?.color ?? '#555';
    pill.textContent = `${burger?.emoji ?? ''} ${name}: ${count}`;
    row.appendChild(pill);
  });

  const tipPill = document.createElement('span');
  tipPill.className = 'summary-pill tip-total';
  tipPill.textContent = `💰 ${totalTips} HUF`;
  row.appendChild(tipPill);
}

function updateToggleButton() {
  const btn = document.getElementById('btn-toggle-orders');
  const banner = document.getElementById('status-banner');
  if (ordersOpen) {
    btn.textContent = '🔒 Close Orders';
    btn.className = 'open';
    banner.className = 'status-banner open';
  } else {
    btn.textContent = '✅ Open Orders';
    btn.className = 'closed';
    banner.className = 'status-banner closed';
    banner.textContent = '🔒 Orders are CLOSED — tap "Open Orders" to resume';
  }
}

function escHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function createOrderCard(order) {
  const card = document.createElement('div');
  card.className = `order-card${order.done ? ' done' : ''}`;
  card.id = `order-${order.id}`;

  card.innerHTML = `
    <div class="order-accent" style="background:${order.burger.color}"></div>
    <div class="order-body">
      <div class="order-top">
        <span class="order-avatar">${order.avatar}</span>
        <div>
          <div class="order-meta-name">
            ${escHtml(order.name)}
            <span class="order-num">#${order.id}</span>
          </div>
          <div class="order-meta-time" data-created="${order.createdAt}">${timeAgo(order.createdAt)}</div>
        </div>
      </div>
      <div class="order-burger-label">
        <span class="order-burger-dot" style="background:${order.burger.color}"></span>
        ${order.burger.emoji} ${escHtml(order.burger.name)}
      </div>
      ${order.mealChoice === 'menu'
        ? `<div class="order-meal-menu">🍟🥤 Full menu</div>`
        : ''
      }
      ${order.removedIngredients?.length
        ? `<div class="order-removed">❌ No: ${order.removedIngredients.map(escHtml).join(', ')}</div>`
        : ''
      }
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
  const emptyEl = document.getElementById('empty-state');

  orders.forEach(order => {
    if (!document.getElementById(`order-${order.id}`)) {
      const card = createOrderCard(order);
      card.style.opacity = '0';
      card.style.transform = 'translateY(10px)';
      if (emptyEl) emptyEl.remove();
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

// ── Admin actions ─────────────────────────────────────────────────────────────
async function toggleDone(id) {
  await fetch(`/api/orders/${id}/done`, { method: 'PATCH' });
}

async function adminRemove(id) {
  if (!confirm('Remove this order from the board?')) return;
  await fetch(`/api/orders/${id}`, { method: 'DELETE' });
}

async function toggleOrders() {
  await fetch('/api/status', { method: 'PATCH' });
}

// ── SSE ───────────────────────────────────────────────────────────────────────
function connect() {
  const es = new EventSource('/api/orders/stream');

  es.onmessage = e => {
    const msg = JSON.parse(e.data);

    if (msg.type === 'init') {
      orders = msg.orders;
      burgers = msg.burgers;
      ordersOpen = msg.ordersOpen;
      totalTips = msg.totalTips ?? 0;
      updateToggleButton();
      updateTipsDisplay();
      renderOrders();
      return;
    }

    if (msg.type === 'status') {
      ordersOpen = msg.ordersOpen;
      updateToggleButton();
      return;
    }

    if (msg.type === 'add') {
      orders.push(msg.order);
      playNewOrderSound();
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
        setTimeout(() => {
          if (!orders.length && !document.getElementById('empty-state')) {
            const grid = document.getElementById('orders-grid');
            const empty = document.createElement('div');
            empty.id = 'empty-state';
            empty.className = 'empty-state';
            empty.innerHTML = `<span class="empty-icon">🫙</span><p>No orders yet — waiting for guests</p>`;
            grid.appendChild(empty);
          }
        }, 450);
      }
      return;
    }

    if (msg.type === 'update') {
      const idx = orders.findIndex(o => o.id === msg.order.id);
      if (idx !== -1) orders[idx] = msg.order;
      const card = document.getElementById(`order-${msg.order.id}`);
      if (card) card.replaceWith(createOrderCard(msg.order));
      updateHeader();
      updateSummary();
    }

    if (msg.type === 'tip') {
      totalTips = msg.total;
      updateTipsDisplay(true);
      updateSummary();
      if (msg.amount > 0) {
        playTipSound();
        showTipToast(`💰 ${msg.name} tipped ${msg.amount} HUF!`);
      }
    }
  };

  es.onerror = () => {
    es.close();
    setTimeout(connect, 3000);
  };
}

// ── Init ──────────────────────────────────────────────────────────────────────
document.getElementById('btn-toggle-orders').addEventListener('click', toggleOrders);

// Unlock audio context on first interaction (browser policy)
document.addEventListener('click', () => getAudioCtx(), { once: true });

connect();
