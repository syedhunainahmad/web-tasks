import { $, $$, uid, show, hide, formatDate } from './utils.js';
import {
  seedIfEmpty,
  adminLogin,
  getCatalog, addLens, removeLens,
  getShops, refreshQr, registerShop,
} from './storage.js';

seedIfEmpty();

function renderCatalog() {
  const list = $('#lensList');
  list.innerHTML = '';
  getCatalog().forEach(lens => {
    const div = document.createElement('div');
    div.className = 'row';
    div.innerHTML = `
      <span style="display:inline-flex;align-items:center;gap:8px">
        <span style="width:16px;height:16px;border-radius:50%;background:${lens.color};display:inline-block;border:1px solid #1c254f"></span>
        <strong>${lens.name}</strong>
      </span>
      <span class="muted" style="opacity:.8">${lens.textureUrl ? 'Texture' : 'Tint'}</span>
      <span style="flex:1"></span>
      <button class="btn" data-remove="${lens.id}">Remove</button>
    `;
    list.appendChild(div);
  });
  $$('#lensList [data-remove]').forEach(btn => {
    btn.addEventListener('click', () => {
      removeLens(btn.getAttribute('data-remove'));
      renderCatalog();
    });
  });
}

function renderShops() {
  const list = $('#shopList');
  list.innerHTML = '';
  const q = ($('#shopSearch').value || '').trim().toLowerCase();
  const shops = getShops().filter(s => !q || s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q));
  shops.forEach(s => {
    const div = document.createElement('div');
    div.className = 'card soft';
    div.innerHTML = `
      <div class="row">
        <div>
          <strong>${s.name}</strong>
          <div style="opacity:.8">${s.email}</div>
        </div>
        <span style="flex:1"></span>
        <div>
          <div id="qr_${s.id}" class="qr-box"></div>
          <div class="row small">
            <button class="btn" data-refresh="${s.id}">Refresh QR</button>
            <a class="btn" href="try.html?token=${encodeURIComponent(s.qrToken)}" target="_blank">Open Try-On</a>
          </div>
        </div>
      </div>
      <div class="row small" style="opacity:.8">
        <span>Plan: ${s.plan ?? '—'}</span>
        <span>Expires: ${s.planExpiresAt ? formatDate(s.planExpiresAt) : '—'}</span>
        <span>Metrics: ${s.metrics?.sessions ?? 0} sessions, ${s.metrics?.lensTries ?? 0} tries</span>
      </div>
    `;
    list.appendChild(div);
    const qrEl = $(`#qr_${s.id}`);
    qrEl.innerHTML = '';
    const url = new URL(window.location.href);
    url.pathname = url.pathname.replace(/admin\.html$/, 'try.html');
    url.search = `?token=${encodeURIComponent(s.qrToken)}`;
    const img = document.createElement('img');
    const size = 96;
    img.alt = 'QR code';
    img.width = size; img.height = size;
    img.src = `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(url.toString())}&margin=0`;
    qrEl.appendChild(img);
  });
  $$('#shopList [data-refresh]').forEach(btn => {
    btn.addEventListener('click', () => {
      refreshQr(btn.getAttribute('data-refresh'));
      renderShops();
    });
  });
}

function bindAuth() {
  const auth = $('#admin-auth');
  const panel = $('#admin-panel');
  const form = $('#adminLoginForm');
  const logout = $('#logoutAdminBtn');
  const seedBtn = $('#seedBtn');
  const newShopBtn = $('#newShopBtn');
  const search = $('#shopSearch');

  const isLogged = sessionStorage.getItem('vlt_admin_logged') === '1';
  if (isLogged) { hide(auth); show(panel); } else { show(auth); hide(panel); }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const email = $('#adminEmail').value.trim();
    const password = $('#adminPassword').value;
    if (adminLogin(email, password)) {
      sessionStorage.setItem('vlt_admin_logged', '1');
      hide(auth); show(panel);
      renderCatalog();
      renderShops();
    } else {
      alert('Invalid credentials. Default: admin@example.com / admin123');
    }
  });

  logout.addEventListener('click', () => {
    sessionStorage.removeItem('vlt_admin_logged');
    show(auth); hide(panel);
  });

  seedBtn.addEventListener('click', () => {
    // reseed catalog quickly
    localStorage.removeItem('vlt_catalog');
    seedIfEmpty();
    renderCatalog();
  });

  newShopBtn.addEventListener('click', async () => {
    const name = prompt('Shop name?'); if (!name) return;
    const email = prompt('Owner email?'); if (!email) return;
    const password = prompt('Temporary password? (visible)'); if (!password) return;
    try {
      registerShop({ name, email, password });
      renderShops();
      alert('Shop created. Share QR from list.');
    } catch (e) { alert(e.message || 'Failed to create shop'); }
  });

  search.addEventListener('input', renderShops);
}

function bindCatalogForm() {
  $('#addLensForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#lensName').value.trim();
    const color = $('#lensColor').value || '#4aa3ff';
    const textureUrl = $('#lensTextureUrl').value.trim();
    if (!name) return;
    addLens({ name, color, textureUrl });
    $('#addLensForm').reset();
    renderCatalog();
  });
}

document.addEventListener('DOMContentLoaded', () => {
  bindAuth();
  bindCatalogForm();
  if (sessionStorage.getItem('vlt_admin_logged') === '1') {
    renderCatalog();
    renderShops();
  }
});

