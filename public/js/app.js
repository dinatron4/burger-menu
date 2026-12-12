const AVATARS = ['🐻','🦊','🐸','🦁','🐯','🐨','🐼','🦉','🐧','🦋','🌟','🎯','🚀','🎸','🌈'];

const state = {
  name: '',
  avatar: '',
  burgers: [],
  selectedBurger: null,
  orderId: null,
  currentOrder: null,
  ordersOpen: true,
  allOrders: [],
  ingredientSelections: {}, // ingredient → 0 or 1
  mealChoice: 'burger',     // 'burger' | 'menu'
  rating: null,             // 0–5 or null
  tipAmount: 0,             // HUF
};

// ── Session persistence ───────────────────────────────────────────────────────
function saveSession() {
  localStorage.setItem('burger_name', state.name);
  localStorage.setItem('burger_avatar', state.avatar);
  if (state.orderId) {
    localStorage.setItem('burger_orderId', String(state.orderId));
  } else {
    localStorage.removeItem('burger_orderId');
  }
}

function clearOrder() {
  state.orderId = null;
  state.currentOrder = null;
  state.selectedBurger = null;
  localStorage.removeItem('burger_orderId');
  stopReadyBeep();
}

// ── Ready beep ────────────────────────────────────────────────────────────────
let _audioCtx = null;
let _beepInterval = null;

function _getAudioCtx() {
  if (!_audioCtx) _audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return _audioCtx;
}

function playReadyBeep() {
  try {
    const ctx = _getAudioCtx();
    const now = ctx.currentTime;
    [[880, 0], [1100, 0.14]].forEach(([freq, delay]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, now + delay);
      gain.gain.linearRampToValueAtTime(0.4, now + delay + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.25);
      osc.start(now + delay);
      osc.stop(now + delay + 0.28);
    });
  } catch (_) {}
}

function startReadyBeep() {
  stopReadyBeep();
  playReadyBeep();
  _beepInterval = setInterval(playReadyBeep, 3000);
}

function stopReadyBeep() {
  clearInterval(_beepInterval);
  _beepInterval = null;
}

// ── Dark mode ────────────────────────────────────────────────────────────────
function applyDarkMode(dark) {
  document.body.classList.toggle('dark', dark);
  document.getElementById('btn-darkmode').textContent = dark ? '☀️' : '🌙';
  localStorage.setItem('burger_dark', dark ? '1' : '0');
}

// ── Screen helpers ────────────────────────────────────────────────────────────
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

function queuePosition() {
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

function showConfirmScreen(order) {
  state.currentOrder = order;
  const pill = document.getElementById('confirm-pill');
  pill.textContent = `${order.burger.emoji}  ${order.burger.name}`;
  pill.style.background = order.burger.color;
  document.getElementById('confirm-order-number').textContent = `#${order.id}`;
  updateQueueDisplay();

  // Meal badge
  const mealBadge = document.getElementById('confirm-meal-badge');
  mealBadge.style.display = order.mealChoice === 'menu' ? 'inline-flex' : 'none';

  // Removed ingredients
  const removedSection = document.getElementById('confirm-removed-section');
  const removedItems = document.getElementById('confirm-removed-items');
  if (order.removedIngredients && order.removedIngredients.length > 0) {
    removedItems.innerHTML = order.removedIngredients
      .map(ing => `<span class="confirm-removed-tag">${ing}</span>`).join('');
    removedSection.style.display = 'flex';
  } else {
    removedSection.style.display = 'none';
  }

  showScreen('screen-confirm');
}

function showReadyScreen(order) {
  document.getElementById('ready-name').textContent = state.name;
  document.getElementById('ready-burger-pill').textContent =
    `${order.burger.emoji}  ${order.burger.name}`;
  showScreen('screen-ready');
  startReadyBeep();
}

function applyOrdersStatus(open) {
  state.ordersOpen = open;
  const banner = document.getElementById('closed-banner');
  if (banner) banner.style.display = open ? 'none' : 'block';
  const orderBtn = document.getElementById('btn-order-this');
  if (orderBtn) {
    if (state.orderId) {
      orderBtn.disabled = true;
      orderBtn.textContent = 'You have an active order';
    } else {
      orderBtn.disabled = !open;
      orderBtn.textContent = open ? 'Order this!' : 'Orders are closed';
    }
  }
}

function goToMenu() {
  document.getElementById('topbar-avatar').textContent = state.avatar;
  document.getElementById('topbar-name').textContent = state.name;

  // Show/hide the pending order banner
  const pendingBanner = document.getElementById('pending-banner');
  if (pendingBanner) {
    if (state.orderId) {
      document.getElementById('pending-order-num').textContent = `#${state.orderId}`;
      pendingBanner.style.display = 'flex';
    } else {
      pendingBanner.style.display = 'none';
    }
  }

  if (!state.ordersOpen) {
    showScreen('screen-closed');
  } else {
    showScreen('screen-menu');
  }
}

// ── Build UI ──────────────────────────────────────────────────────────────────
function updateAvatarPreview(emoji) {
  document.getElementById('avatar-preview-emoji').textContent = emoji;
  document.getElementById('avatar-preview-label').textContent = 'Tap to change';
}

function buildAvatarPickerScreen() {
  const grid = document.getElementById('avatar-grid-full');
  AVATARS.forEach(emoji => {
    const btn = document.createElement('button');
    btn.className = 'avatar-opt';
    btn.textContent = emoji;
    btn.type = 'button';
    btn.addEventListener('click', () => {
      document.querySelectorAll('.avatar-opt').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      state.avatar = emoji;
      updateAvatarPreview(emoji);
      validateStart();
      showScreen('screen-identity-form');
    });
    grid.appendChild(btn);
  });
}

function buildRatingButtons() {
  const container = document.getElementById('rating-buttons');
  for (let i = 0; i <= 5; i++) {
    const btn = document.createElement('button');
    btn.className = 'rating-btn';
    btn.textContent = i;
    btn.type = 'button';
    btn.addEventListener('click', () => {
      document.querySelectorAll('.rating-btn').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      state.rating = i;
    });
    container.appendChild(btn);
  }
}

function buildBurgerGrid(burgers) {
  const grid = document.getElementById('burger-grid');
  grid.innerHTML = '';
  burgers.forEach(burger => {
    const card = document.createElement('div');
    card.className = 'burger-card card';
    card.innerHTML = `
      <img class="burger-card-img" src="${burger.image}" alt="${burger.name}">
      <div class="burger-card-body">
        <div class="burger-card-name">${burger.name}</div>
        <div class="burger-card-tagline">${burger.tagline}</div>
      </div>`;
    card.addEventListener('click', () => openDetail(burger));
    grid.appendChild(card);
  });
}

function buildIngredientList(burger) {
  const list = document.getElementById('detail-ingredients');
  list.innerHTML = '';

  burger.ingredients.forEach(ing => {
    const qty = state.ingredientSelections[ing] ?? 1;

    const row = document.createElement('div');
    row.className = 'ingredient-row';

    const nameEl = document.createElement('span');
    nameEl.className = `ingredient-name${qty === 0 ? ' removed' : ''}`;
    nameEl.textContent = ing;

    const counter = document.createElement('div');
    counter.className = 'ing-counter';

    const minusBtn = document.createElement('button');
    minusBtn.className = 'counter-btn';
    minusBtn.textContent = '−';
    minusBtn.disabled = qty === 0;

    const valEl = document.createElement('span');
    valEl.className = 'counter-val';
    valEl.textContent = qty;

    const plusBtn = document.createElement('button');
    plusBtn.className = 'counter-btn';
    plusBtn.textContent = '+';
    plusBtn.disabled = qty === 1;

    function setQty(newQty) {
      state.ingredientSelections[ing] = newQty;
      valEl.textContent = newQty;
      nameEl.className = `ingredient-name${newQty === 0 ? ' removed' : ''}`;
      minusBtn.disabled = newQty === 0;
      plusBtn.disabled = newQty === 1;
    }

    minusBtn.addEventListener('click', () => setQty(Math.max(0, (state.ingredientSelections[ing] ?? 1) - 1)));
    plusBtn.addEventListener('click', () => setQty(Math.min(1, (state.ingredientSelections[ing] ?? 1) + 1)));

    counter.append(minusBtn, valEl, plusBtn);
    row.append(nameEl, counter);
    list.appendChild(row);
  });
}

function openDetail(burger) {
  state.selectedBurger = burger;

  // Reset all ingredients to 1 (included) for a fresh view
  state.ingredientSelections = {};
  burger.ingredients.forEach(ing => { state.ingredientSelections[ing] = 1; });

  document.getElementById('detail-img').src = burger.image;
  document.getElementById('detail-img').alt = burger.name;
  document.getElementById('detail-top-title').textContent = burger.name;
  document.getElementById('detail-name').textContent = burger.name;
  document.getElementById('detail-tagline').textContent = burger.tagline;

  buildIngredientList(burger);

  const orderBtn = document.getElementById('btn-order-this');
  if (state.orderId) {
    orderBtn.disabled = true;
    orderBtn.textContent = 'You have an active order';
  } else if (!state.ordersOpen) {
    orderBtn.disabled = true;
    orderBtn.textContent = 'Orders are closed';
  } else {
    orderBtn.disabled = false;
    orderBtn.textContent = 'Order this!';
  }

  showScreen('screen-detail');
}

function closeDetail() {
  showScreen('screen-menu');
}

function validateStart() {
  const name = document.getElementById('input-name').value.trim();
  document.getElementById('btn-start').disabled = !(name && state.avatar);
}

// ── API ───────────────────────────────────────────────────────────────────────
async function placeOrder(burgerId, mealChoice) {
  const selected = Object.entries(state.ingredientSelections)
    .filter(([, q]) => q === 1).map(([ing]) => ing);
  const removed = Object.entries(state.ingredientSelections)
    .filter(([, q]) => q === 0).map(([ing]) => ing);

  const res = await fetch('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: state.name, avatar: state.avatar, burgerId,
      ingredients: selected, removedIngredients: removed,
      mealChoice: mealChoice || 'burger',
    }),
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

// ── SSE ───────────────────────────────────────────────────────────────────────
function connectSSE() {
  const es = new EventSource('/api/orders/stream');

  es.onmessage = e => {
    const msg = JSON.parse(e.data);

    if (msg.type === 'init') {
      state.allOrders = msg.orders;
      applyOrdersStatus(msg.ordersOpen);
      updateQueueDisplay();
      return;
    }

    if (msg.type === 'status') {
      applyOrdersStatus(msg.ordersOpen);
      if (!msg.ordersOpen && !state.orderId) {
        const cur = document.querySelector('.screen.active');
        if (cur && (cur.id === 'screen-menu' || cur.id === 'screen-identity')) {
          showScreen('screen-closed');
        }
      }
      if (msg.ordersOpen) {
        const cur = document.querySelector('.screen.active');
        if (cur && cur.id === 'screen-closed') {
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
      if (msg.orderId === state.orderId) {
        clearOrder();
        saveSession();
        goToMenu();
      }
      updateQueueDisplay();
      return;
    }

    if (msg.type === 'update') {
      const idx = state.allOrders.findIndex(o => o.id === msg.order.id);
      if (idx !== -1) state.allOrders[idx] = msg.order;

      if (msg.order.id === state.orderId && msg.order.done) {
        showReadyScreen(msg.order);
      }
      updateQueueDisplay();
    }
  };

  es.onerror = () => {
    es.close();
    setTimeout(connectSSE, 3000);
  };
}

// ── Event wiring ──────────────────────────────────────────────────────────────
document.getElementById('btn-darkmode').addEventListener('click', () => {
  applyDarkMode(!document.body.classList.contains('dark'));
});

document.getElementById('btn-enter').addEventListener('click', () => {
  showScreen('screen-identity-form');
});

document.getElementById('btn-identity-form-back').addEventListener('click', () => {
  showScreen('screen-identity');
});

document.getElementById('btn-pick-avatar').addEventListener('click', () => {
  showScreen('screen-avatar-pick');
});

document.getElementById('btn-avatar-back').addEventListener('click', () => {
  showScreen('screen-identity-form');
});

document.getElementById('input-name').addEventListener('input', validateStart);

document.getElementById('btn-start').addEventListener('click', async () => {
  state.name = document.getElementById('input-name').value.trim();
  // state.avatar already set when user picked from avatar screen
  saveSession();

  if (!state.burgers.length) {
    state.burgers = await fetch('/api/burgers').then(r => r.json());
    buildBurgerGrid(state.burgers);
  }
  goToMenu();
});

document.getElementById('btn-order-this').addEventListener('click', () => {
  const burger = state.selectedBurger;
  if (!burger || !state.ordersOpen) return;
  document.getElementById('meal-burger-name').textContent = burger.name;
  showScreen('screen-meal');
});

document.getElementById('btn-meal-back').addEventListener('click', () => {
  showScreen('screen-detail');
});

async function chooseMealAndOrder(mealChoice) {
  const burger = state.selectedBurger;
  if (!burger || !state.ordersOpen) return;
  document.querySelectorAll('.meal-option').forEach(b => { b.disabled = true; });
  const order = await placeOrder(burger.id, mealChoice);
  document.querySelectorAll('.meal-option').forEach(b => { b.disabled = false; });
  if (!order) return;
  state.orderId = order.id;
  saveSession();
  showConfirmScreen(order);
}

document.getElementById('btn-meal-burger').addEventListener('click', () => chooseMealAndOrder('burger'));
document.getElementById('btn-meal-menu').addEventListener('click', () => chooseMealAndOrder('menu'));

document.getElementById('btn-detail-back').addEventListener('click', closeDetail);

document.getElementById('btn-logout').addEventListener('click', () => {
  if (state.orderId) {
    alert('You have an active order. Cancel it first before changing user.');
    return;
  }
  if (!confirm('Change user? Your name and avatar will be cleared.')) return;

  // Clear session
  localStorage.clear();
  state.name = '';
  state.avatar = '';
  state.orderId = null;
  state.currentOrder = null;
  state.selectedBurger = null;

  // Reset identity form
  document.getElementById('input-name').value = '';
  document.getElementById('avatar-preview-emoji').textContent = '👤';
  document.getElementById('avatar-preview-label').textContent = 'Choose your avatar';
  document.querySelectorAll('.avatar-opt').forEach(b => b.classList.remove('selected'));
  document.getElementById('btn-start').disabled = true;

  showScreen('screen-identity');
});

document.getElementById('btn-browse-menu').addEventListener('click', () => {
  goToMenu();
});

document.getElementById('btn-view-order').addEventListener('click', () => {
  if (state.currentOrder) showConfirmScreen(state.currentOrder);
});

document.getElementById('btn-cancel-order').addEventListener('click', async () => {
  if (!confirm('Are you sure you want to cancel your order?')) return;
  const ok = await cancelOrder(state.orderId);
  if (ok) {
    clearOrder();
    saveSession();
    goToMenu();
  } else {
    alert('Could not cancel. Please ask the host.');
  }
});

// Unmute video on first user interaction (browsers block autoplay with sound)
document.addEventListener('click', () => {
  const bgVideo = document.querySelector('.identity-bg-video');
  if (bgVideo) bgVideo.muted = false;
}, { once: true });

document.getElementById('btn-confirm-receipt').addEventListener('click', () => {
  stopReadyBeep();
  // Reset feedback state for fresh entry
  state.rating = null;
  state.tipAmount = 0;
  document.querySelectorAll('.rating-btn').forEach(b => b.classList.remove('selected'));
  document.querySelectorAll('.tip-btn').forEach(b => b.classList.remove('selected'));
  const zeroTip = document.querySelector('.tip-btn[data-amount="0"]');
  if (zeroTip) zeroTip.classList.add('selected');
  const customInput = document.getElementById('tip-custom-input');
  customInput.style.display = 'none';
  customInput.value = '';
  document.getElementById('feedback-name').textContent = state.name;
  showScreen('screen-feedback');
});

document.querySelectorAll('.tip-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tip-btn').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    const customInput = document.getElementById('tip-custom-input');
    if (btn.dataset.amount === 'other') {
      customInput.style.display = 'block';
      customInput.focus();
    } else {
      customInput.style.display = 'none';
      state.tipAmount = parseInt(btn.dataset.amount) || 0;
    }
  });
});

document.getElementById('tip-custom-input').addEventListener('input', e => {
  state.tipAmount = parseInt(e.target.value) || 0;
});

document.getElementById('btn-submit-feedback').addEventListener('click', () => {
  if (state.rating !== null || state.tipAmount > 0) {
    fetch('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId: state.orderId,
        name: state.name,
        rating: state.rating,
        tip: state.tipAmount,
      }),
    }).catch(() => {});
  }
  clearOrder();
  saveSession();
  goToMenu();
});

// ── Init ──────────────────────────────────────────────────────────────────────
async function init() {
  // Restore dark mode preference immediately so there's no flash
  if (localStorage.getItem('burger_dark') === '1') applyDarkMode(true);

  // Freeze background video on its last frame
const bgVideo = document.querySelector('.identity-bg-video');
if (bgVideo) {
  bgVideo.addEventListener('ended', () => {
    bgVideo.pause();
    // Seek back one frame so the final image stays visible instead of going black
    bgVideo.currentTime = bgVideo.duration - 0.001;
  });
}

buildAvatarPickerScreen();
buildRatingButtons();
  connectSSE();

  const config = await fetch('/api/config').then(r => r.json());
  document.getElementById('app-title').textContent = config.eventName;
  document.title = config.eventName;
  state.ordersOpen = config.ordersOpen;

  // Restore session from localStorage
  const savedName   = localStorage.getItem('burger_name');
  const savedAvatar = localStorage.getItem('burger_avatar');
  const savedOrderId = localStorage.getItem('burger_orderId');

  if (!savedName || !savedAvatar) return; // first visit — stay on identity screen

  // Restore identity fields
  state.name   = savedName;
  state.avatar = savedAvatar;
  document.getElementById('input-name').value = savedName;
  updateAvatarPreview(savedAvatar);
  document.querySelectorAll('.avatar-opt').forEach(btn => {
    btn.classList.toggle('selected', btn.textContent === savedAvatar);
  });
  validateStart();

  // Load burgers so the menu is ready
  state.burgers = await fetch('/api/burgers').then(r => r.json());
  buildBurgerGrid(state.burgers);
  document.getElementById('topbar-avatar').textContent = savedAvatar;
  document.getElementById('topbar-name').textContent   = savedName;

  if (savedOrderId) {
    const orderId  = Number(savedOrderId);
    const allOrders = await fetch('/api/orders').then(r => r.json());
    state.allOrders = allOrders;
    const myOrder   = allOrders.find(o => o.id === orderId);

    if (myOrder) {
      state.orderId = orderId;
      if (myOrder.done) {
        showReadyScreen(myOrder);
      } else {
        showConfirmScreen(myOrder);
      }
      return;
    }
    // Order no longer exists (admin removed it)
    localStorage.removeItem('burger_orderId');
  }

  // No active order — go straight to menu (or closed screen)
  goToMenu();
}

init();
