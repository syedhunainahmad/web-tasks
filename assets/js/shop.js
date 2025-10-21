import { $, $$, show, hide, formatDate } from './utils.js';
import {
  seedIfEmpty,
  getCatalog,
  registerShop, shopLogin,
  setShopPlan, refreshQr, updateShopLensIds, planIsActive,
  getShopById,
} from './storage.js';

seedIfEmpty();

let currentShop = null;

function loginStateFromSession() {
  const id = sessionStorage.getItem('vlt_shop_id');
  currentShop = id ? getShopById(id) : null;
}

function updateUiAuth() {
  const auth = $('#shop-auth');
  const panel = $('#shop-panel');
  if (currentShop) { hide(auth); show(panel); renderPanel(); }
  else { show(auth); hide(panel); }
}

function renderPanel() {
  // Subscription
  const s = currentShop;
  $('#subscriptionInfo').innerHTML = s.plan ? `
    <div>Plan: <strong>${s.plan}</strong></div>
    <div>Expires: <strong>${formatDate(s.planExpiresAt)}</strong></div>
  ` : '<div>No active plan</div>';

  // QR Code
  const qrEl = $('#shopQr');
  qrEl.innerHTML = '';
  const url = new URL(window.location.href);
  url.pathname = url.pathname.replace(/shop\.html$/, 'try.html');
  url.search = `?token=${encodeURIComponent(s.qrToken)}`;
  const img = document.createElement('img');
  const size = 128;
  img.alt = 'QR code';
  img.width = size; img.height = size;
  img.src = `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(url.toString())}&margin=0`;
  qrEl.appendChild(img);

  // Lenses selection from catalog
  const catalog = getCatalog();
  const container = $('#availableLenses');
  container.innerHTML = '';
  catalog.forEach(l => {
    const row = document.createElement('div');
    row.className = 'row';
    const checked = s.lensIds.includes(l.id) ? 'checked' : '';
    row.innerHTML = `
      <label style="flex:1;display:flex;align-items:center;gap:8px">
        <input type="checkbox" data-lens-id="${l.id}" ${checked ? 'checked' : ''}>
        <span style="width:14px;height:14px;border-radius:50%;display:inline-block;background:${l.color};border:1px solid #1c254f"></span>
        ${l.name}
      </label>
    `;
    container.appendChild(row);
  });

  $$('#availableLenses [data-lens-id]').forEach(cb => {
    cb.addEventListener('change', () => {
      const ids = $$('#availableLenses [data-lens-id]')
        .filter(x => x.checked).map(x => x.getAttribute('data-lens-id'));
      currentShop = updateShopLensIds(s.id, ids);
    });
  });

  // Metrics
  const m = s.metrics || { sessions: 0, lensTries: 0 };
  $('#metricsBox').innerHTML = `
    <div>Sessions: <strong>${m.sessions}</strong></div>
    <div>Lens tries: <strong>${m.lensTries}</strong></div>
  `;
}

function bindAuth() {
  // Tabs already active by default
  $('#shopLoginForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const email = $('#shopLoginEmail').value.trim();
    const password = $('#shopLoginPassword').value;
    const s = shopLogin(email, password);
    if (!s) return alert('Invalid credentials');
    sessionStorage.setItem('vlt_shop_id', s.id);
    loginStateFromSession();
    updateUiAuth();
  });

  $('#shopRegisterForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#shopName').value.trim();
    const email = $('#shopEmail').value.trim();
    const password = $('#shopPassword').value;
    try {
      const s = registerShop({ name, email, password });
      sessionStorage.setItem('vlt_shop_id', s.id);
      loginStateFromSession();
      updateUiAuth();
    } catch (err) {
      alert(err.message || 'Failed');
    }
  });

  $('#logoutShopBtn').addEventListener('click', () => {
    sessionStorage.removeItem('vlt_shop_id');
    currentShop = null;
    updateUiAuth();
  });
}

function bindPanelActions() {
  // Plan buttons
  $$('#shop-panel [data-plan]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!currentShop) return;
      currentShop = setShopPlan(currentShop.id, btn.getAttribute('data-plan'));
      updateUiAuth();
    });
  });

  $('#refreshQrBtn').addEventListener('click', () => {
    if (!currentShop) return;
    currentShop = refreshQr(currentShop.id);
    renderPanel();
  });

  $('#openTryBtn').addEventListener('click', () => {
    if (!currentShop) return;
    const url = new URL(window.location.href);
    url.pathname = url.pathname.replace(/shop\.html$/, 'try.html');
    url.search = `?token=${encodeURIComponent(currentShop.qrToken)}`;
    window.open(url.toString(), '_blank');
  });
}

document.addEventListener('DOMContentLoaded', () => {
  loginStateFromSession();
  updateUiAuth();
  bindAuth();
  bindPanelActions();
});

