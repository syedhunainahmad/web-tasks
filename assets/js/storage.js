/* localStorage-backed data model for B2B platform */
import { uid, daysFromNow } from './utils.js';

const KEYS = {
  admin: 'vlt_admin',
  shops: 'vlt_shops',
  catalog: 'vlt_catalog',
  sessions: 'vlt_sessions',
};

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) { return fallback; }
}

function write(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function seedIfEmpty() {
  // Seed admin
  if (!read(KEYS.admin)) {
    write(KEYS.admin, { email: 'admin@example.com', password: 'admin123' });
  }
  // Seed catalog
  if (!read(KEYS.catalog)) {
    write(KEYS.catalog, [
      { id: uid('lens'), name: 'Aqua Blue', color: '#4aa3ff', textureUrl: '' },
      { id: uid('lens'), name: 'Emerald Green', color: '#27d17c', textureUrl: '' },
      { id: uid('lens'), name: 'Amber Brown', color: '#b26b2b', textureUrl: '' },
    ]);
  }
  if (!read(KEYS.shops)) write(KEYS.shops, []);
  if (!read(KEYS.sessions)) write(KEYS.sessions, []);
}

// Admin
function adminLogin(email, password) {
  const a = read(KEYS.admin);
  return !!a && a.email === email && a.password === password;
}

function setAdminCredentials(email, password) {
  write(KEYS.admin, { email, password });
}

// Catalog
function getCatalog() { return read(KEYS.catalog, []); }
function addLens(lens) {
  const list = getCatalog();
  const item = { id: uid('lens'), ...lens };
  write(KEYS.catalog, [item, ...list]);
  return item;
}
function removeLens(id) {
  write(KEYS.catalog, getCatalog().filter(l => l.id !== id));
}

// Shops
function getShops() { return read(KEYS.shops, []); }
function getShopByEmail(email) { return getShops().find(s => s.email === email); }
function getShopById(id) { return getShops().find(s => s.id === id); }

function registerShop({ name, email, password }) {
  const exists = getShopByEmail(email);
  if (exists) throw new Error('Email already registered');
  const id = uid('shop');
  const shop = {
    id, name, email, password,
    plan: null,
    planExpiresAt: null,
    qrToken: uid('qr'),
    lensIds: [],
    metrics: { sessions: 0, lensTries: 0 },
  };
  write(KEYS.shops, [shop, ...getShops()]);
  return shop;
}

function shopLogin(email, password) {
  const s = getShopByEmail(email);
  return s && s.password === password ? s : null;
}

function setShopPlan(shopId, plan) {
  const shops = getShops();
  const idx = shops.findIndex(s => s.id === shopId);
  if (idx === -1) throw new Error('Shop not found');
  const months = plan === 'basic' ? 1 : plan === 'pro' ? 6 : 12;
  const days = Math.round(months * 30.4);
  shops[idx] = {
    ...shops[idx],
    plan, planExpiresAt: daysFromNow(days),
  };
  write(KEYS.shops, shops);
  return shops[idx];
}

function refreshQr(shopId) {
  const shops = getShops();
  const idx = shops.findIndex(s => s.id === shopId);
  if (idx === -1) throw new Error('Shop not found');
  shops[idx] = { ...shops[idx], qrToken: uid('qr') };
  write(KEYS.shops, shops);
  return shops[idx];
}

function updateShopLensIds(shopId, lensIds) {
  const shops = getShops();
  const idx = shops.findIndex(s => s.id === shopId);
  if (idx === -1) throw new Error('Shop not found');
  shops[idx] = { ...shops[idx], lensIds };
  write(KEYS.shops, shops);
  return shops[idx];
}

function planIsActive(shop) {
  if (!shop.plan || !shop.planExpiresAt) return false;
  return new Date(shop.planExpiresAt) > new Date();
}

// Metrics
function recordSession(shopId) {
  const shops = getShops();
  const idx = shops.findIndex(s => s.id === shopId);
  if (idx !== -1) {
    const metrics = shops[idx].metrics || { sessions: 0, lensTries: 0 };
    shops[idx] = { ...shops[idx], metrics: { ...metrics, sessions: metrics.sessions + 1 } };
    write(KEYS.shops, shops);
  }
}

function recordLensTry(shopId) {
  const shops = getShops();
  const idx = shops.findIndex(s => s.id === shopId);
  if (idx !== -1) {
    const metrics = shops[idx].metrics || { sessions: 0, lensTries: 0 };
    shops[idx] = { ...shops[idx], metrics: { ...metrics, lensTries: metrics.lensTries + 1 } };
    write(KEYS.shops, shops);
  }
}

function getShopByQrToken(token) {
  return getShops().find(s => s.qrToken === token);
}

export {
  KEYS,
  seedIfEmpty,
  adminLogin, setAdminCredentials,
  getCatalog, addLens, removeLens,
  getShops, getShopById, getShopByEmail,
  registerShop, shopLogin,
  setShopPlan, refreshQr, updateShopLensIds, planIsActive,
  recordSession, recordLensTry, getShopByQrToken,
};

