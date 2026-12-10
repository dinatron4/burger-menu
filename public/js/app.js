const AVATARS = ['🐻','🦊','🐸','🦁','🐯','🐨','🐼','🦉','🐧','🦋','🌟','🎯','🚀','🎸','🌈'];

const state = {
  name: '',
  avatar: '',
  burgers: [],
  selectedBurger: null,
  orderId: null,
};

// ── Helpers ───────────────────────────────────────────────────────────────────
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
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

  overlay.classList.add('open');
}

function closeDetail() {
  document.getElementById('detail-overlay').classList.remove('open');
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

// ── API ───────────────────────────────────────────────────────────────────────
async function fetchBurgers() {
  const res = await fetch('/api/burgers');
  return res.json();
}

async function placeOrder(burgerId) {
  const res = await fetch('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: state.name, avatar: state.avatar, burgerId }),
  });

  if (res.status === 409) {
    alert('You already placed an order!');
    return null;
  }
  if (!res.ok) {
    alert('Something went wrong. Please try again.');
    return null;
  }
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
  document.getElementById('topbar-avatar').textContent = state.avatar;
  document.getElementById('topbar-name').textContent = state.name;

  if (!state.burgers.length) {
    state.burgers = await fetchBurgers();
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
  if (!burger) return;

  document.getElementById('btn-order-this').disabled = true;
  const order = await placeOrder(burger.id);
  document.getElementById('btn-order-this').disabled = false;

  if (!order) return;
  state.orderId = order.id;

  closeDetail();

  const pill = document.getElementById('confirm-pill');
  pill.textContent = `${burger.emoji}  ${burger.name}`;
  pill.style.background = burger.color;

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
buildAvatarGrid();
