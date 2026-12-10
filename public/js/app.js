const AVATARS = ['🐻','🦊','🐸','🦁','🐯','🐨','🐼','🦉','🐧','🦋','🌟','🎯','🚀','🎸','🌈'];

const state = {
  name: '',
  avatar: '',
  burgers: [],
  selectedBurger: null,
  orderId: null,
  ordersOpen: true,
  allOrders: [],  // local mirror for queue calculation
};

// ── Helpers ───────────────────────────────────────────────────────────────────
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

function queuePosition() {
  // Count pending orders placed before this one
  return state.allOrders.filter(o => !o.done && o.id < state.orderId).length;
}

function updateQueueDisplay() {
  const el = document.getElementById('queue-position');
  if (!el || !state.orderId) return;
  const ahead = queuePosition();
  if (ahead === 0) {
    el.textContent = "You're next! 🎉";
    el.className = 'queue-position next';
  } else {
    el.textContent = `${ahead} order${ahead > 1 ? 's' : ''} ahead of you`;
    el.className = 'queue-position';
  }
}

function openDetail(burger) {
  state.selectedBurger = burger;
  const overlay = document.getElementById('detail-overlay');

  document.getElementById('detail-hero').style.cssText =
    `background: linear-gradient(135deg, ${burger.color}22, ${burger.color}55); font-size:5rem; display:flex; align-items:center; justify-content:center;`;
  document.getElementById('detail-hero').textContent = burger.emoji;
  document.getElementById('detail-name').textContent = burger.name;
  document.getElementById('detail-tagline').textContent = burger.tagline;

  const list = document.getElementById('detail-ingredients');
  list.innerHTML = '';
  burger.ingredients.forEach(ing => {
    const span = document.createElement('span');
    span.className = 'badge';
    span.textContent = ing;
    list.appendChild(span);
  });

  document.getElementById('btn-order-this').disabled = !state.ordersOpen;
  document.getElementById('btn-order-this').textContent = state.ordersOpen ? 'Order this!' : 'Orders are closed';

  overlay.classList.add('open');
}

function closeDetail() {
  document.getElementById('detail-overlay').classList.remove('open');
}

function applyOrdersStatus(open) {
  state.ordersOpen = open;
  const banner = document.getElementById('closed-banner');
  if (banner) banner.style.display = open ? 'none' : 'block';

  // Update order button text if detail sheet is open
  const orderBtn = document.getElementById('btn-order-this');
  if (orderBtn) {
    orderBtn.disabled = !open;
    orderBtn.textContent = open ? 'Order this!' : 'Orders are closed';
  }
}

// ── Build avatar grid ─────────────────────────────────────────────────────────
function buildAvatarGrid() {
  const grid = document.getElementById('avatar-grid');
  AVATARS.forEach(emoji => {
    const btn = document.createElement('button');
    btn.className = 'avatar-btn';
    btn.textContent = emoji;
    btn.type = 'button';
    btn.addEventListener('click', () => {
      document.querySelectorAll('.avatar-btn').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      state.avatar = emoji;
      validateStart();
    });
    grid.appendChild(btn);
  });
}

// ── Build burger grid ─────────────────────────────────────────────────────────
function buildBurgerGrid(burgers) {
  const grid = document.getElementById('burger-grid');
  grid.innerHTML = '';
  burgers.forEach(burger => {
    const card = document.createElement('div');
    card.className = 'burger-card card';
    card.innerHTML = `
      <div class="burger-card-img" style="background: linear-gradient(135deg, ${burger.color}33, ${burger.color}66)">
        ${burger.emoji}
      </div>
      <div class="burger-card-body">
        <div class="burger-card-name">${burger.name}</div>
        <div class="burger-card-tagline">${burger.tagline}</div>
      </div>`;
    card.addEventListener('click', () => openDetail(burger));
    grid.appendChild(card);
  });
}

// ── Validation ────────────────────────────────────────────────────────────────
function validateStart() {
  const name = document.getElementById('input-name').value.trim();
  document.getElementById('btn-start').disabled = !(name && state.avatar);
}

// ── SSE ───────────────────────────────────────────────────────────────────────
function connectSSE() {
  const es = new EventSource('/api/orders/stream');

  es.onmessage = e => {
    const msg = JSON.parse(e.data);

    if (msg.type === 'init') {
      state.allOrders = msg.orders;
      state.ordersOpen = msg.ordersOpen;
      applyOrdersStatus(msg.ordersOpen);
      updateQueueDisplay();
      return;
    }

    if (msg.type === 'status') {
      applyOrdersStatus(msg.ordersOpen);
      // If browsing menu and orders just closed, show closed screen (only if no order placed)
      if (!msg.ordersOpen && !state.orderId) {
        const current = document.querySelector('.screen.active');
        if (current && (current.id === 'screen-menu' || current.id === 'screen-identity')) {
          showScreen('screen-closed');
        }
      }
      // If orders reopen, go back to identity (or menu if already past it)
      if (msg.ordersOpen) {
        const current = document.querySelector('.screen.active');
        if (current && current.id === 'screen-closed') {
          showScreen(state.name ? 'screen-menu' : 'screen-identity');
        }
      }
      return;
    }

    if (msg.type === 'add') {
      state.allOrders.push(msg.order);
      updateQueueDisplay();
      return;
    }

    if (msg.type === 'remove') {
      state.allOrders = state.allOrders.filter(o => o.id !== msg.orderId);
      // If the participant's own order was removed by admin
      if (msg.orderId === state.orderId) {
        state.orderId = null;
        showScreen('screen-menu');
      }
      updateQueueDisplay();
      return;
    }

    if (msg.type === 'update') {
      const idx = state.allOrders.findIndex(o => o.id === msg.order.id);
      if (idx !== -1) state.allOrders[idx] = msg.order;

      // Check if THIS participant's burger is ready
      if (msg.order.id === state.orderId && msg.order.done) {
        document.getElementById('ready-name').textContent = state.name;
        document.getElementById('ready-burger-pill').textContent =
          `${msg.order.burger.emoji}  ${msg.order.burger.name}`;
        showScreen('screen-ready');
      }

      updateQueueDisplay();
    }
  };

  es.onerror = () => {
    es.close();
    setTimeout(connectSSE, 3000);
  };
}

// ── API ───────────────────────────────────────────────────────────────────────
async function placeOrder(burgerId) {
  const res = await fetch('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: state.name, avatar: state.avatar, burgerId }),
  });

  if (res.status === 403) { alert('Orders are currently closed.'); return null; }
  if (res.status === 409) { alert('You already placed an order!'); return null; }
  if (!res.ok) { alert('Something went wrong. Please try again.'); return null; }
  return res.json();
}

async function cancelOrder(orderId) {
  const res = await fetch(`/api/orders/${orderId}`, { method: 'DELETE' });
  return res.ok;
}

// ── Event wiring ──────────────────────────────────────────────────────────────
document.getElementById('input-name').addEventListener('input', validateStart);

document.getElementById('btn-start').addEventListener('click', async () => {
  state.name = document.getElementById('input-name').value.trim();

  // If orders are closed, go to closed screen
  if (!state.ordersOpen) {
    showScreen('screen-closed');
    return;
  }

  document.getElementById('topbar-avatar').textContent = state.avatar;
  document.getElementById('topbar-name').textContent = state.name;

  if (!state.burgers.length) {
    state.burgers = await fetch('/api/burgers').then(r => r.json());
    buildBurgerGrid(state.burgers);
  }
  showScreen('screen-menu');
});

document.getElementById('btn-detail-back').addEventListener('click', closeDetail);
document.getElementById('detail-overlay').addEventListener('click', e => {
  if (e.target === e.currentTarget) closeDetail();
});

document.getElementById('btn-order-this').addEventListener('click', async () => {
  const burger = state.selectedBurger;
  if (!burger || !state.ordersOpen) return;

  document.getElementById('btn-order-this').disabled = true;
  const order = await placeOrder(burger.id);
  document.getElementById('btn-order-this').disabled = false;

  if (!order) return;
  state.orderId = order.id;

  closeDetail();

  const pill = document.getElementById('confirm-pill');
  pill.textContent = `${burger.emoji}  ${burger.name}`;
  pill.style.background = burger.color;

  document.getElementById('confirm-order-number').textContent = `#${order.id}`;
  updateQueueDisplay();
  showScreen('screen-confirm');
});

document.getElementById('btn-cancel-order').addEventListener('click', async () => {
  if (!confirm('Are you sure you want to cancel your order?')) return;
  const ok = await cancelOrder(state.orderId);
  if (ok) {
    state.orderId = null;
    state.selectedBurger = null;
    showScreen('screen-menu');
  } else {
    alert('Could not cancel. Please ask the host.');
  }
});

// ── Init ──────────────────────────────────────────────────────────────────────
async function init() {
  buildAvatarGrid();

  // Apply event name
  const config = await fetch('/api/config').then(r => r.json());
  document.getElementById('app-title').textContent = config.eventName;
  document.title = config.eventName;
  state.ordersOpen = config.ordersOpen;

  // Connect SSE for real-time updates
  connectSSE();

  // If orders already closed on load, reflect it immediately
  if (!config.ordersOpen) {
    applyOrdersStatus(false);
  }
}

init();
