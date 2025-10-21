import { $, $$ } from './utils.js';
import {
  seedIfEmpty,
  getCatalog,
  getShopByQrToken,
  planIsActive,
  recordSession, recordLensTry,
} from './storage.js';

seedIfEmpty();

let activeShop = null;
let overlayCtx = null;
let leftLens = { x: 260, y: 180, r: 50 };
let rightLens = { x: 380, y: 180, r: 50 };
let dragging = null; // 'L' | 'R'
let selectedLens = null;
let textureImage = null;
let videoStream = null;

function getToken() {
  const u = new URL(window.location.href);
  return u.searchParams.get('token');
}

function assertAccess() {
  const token = getToken();
  if (!token) return false;
  const shop = getShopByQrToken(token);
  if (!shop) return false;
  if (!planIsActive(shop)) return false;
  activeShop = shop;
  return true;
}

function configureCanvas() {
  const canvas = $('#overlay');
  const rect = canvas.parentElement.getBoundingClientRect();
  canvas.width = rect.width;
  canvas.height = rect.height;
  overlayCtx = canvas.getContext('2d');
  drawOverlay();
}

function colorToRgba(hex, alpha) {
  const h = hex.replace('#','');
  const bigint = parseInt(h, 16);
  const r = (h.length===3) ? ((bigint>>8)&0xF)*17 : (bigint>>16)&0xFF;
  const g = (h.length===3) ? ((bigint>>4)&0xF)*17 : (bigint>>8)&0xFF;
  const b = (h.length===3) ? (bigint&0xF)*17 : (bigint)&0xFF;
  return `rgba(${r},${g},${b},${alpha})`;
}

function drawLensCircle(cx, cy, r, style) {
  overlayCtx.beginPath();
  overlayCtx.arc(cx, cy, r, 0, Math.PI*2);
  overlayCtx.closePath();
  overlayCtx.fillStyle = style;
  overlayCtx.fill();
}

function drawTexture(cx, cy, r, opacity) {
  if (!textureImage) return;
  const size = r*2;
  overlayCtx.save();
  overlayCtx.beginPath();
  overlayCtx.arc(cx, cy, r, 0, Math.PI*2);
  overlayCtx.closePath();
  overlayCtx.clip();
  overlayCtx.globalAlpha = opacity;
  overlayCtx.drawImage(textureImage, cx - r, cy - r, size, size);
  overlayCtx.restore();
}

function drawOverlay() {
  if (!overlayCtx) return;
  const canvas = $('#overlay');
  overlayCtx.clearRect(0,0,canvas.width,canvas.height);
  const opacity = parseFloat($('#opacityRange').value || '0.6');
  if (selectedLens) {
    if (selectedLens.textureUrl) {
      drawTexture(leftLens.x, leftLens.y, leftLens.r, opacity);
      drawTexture(rightLens.x, rightLens.y, rightLens.r, opacity);
    } else {
      const rgba = colorToRgba(selectedLens.color || '#4aa3ff', opacity);
      drawLensCircle(leftLens.x, leftLens.y, leftLens.r, rgba);
      drawLensCircle(rightLens.x, rightLens.y, rightLens.r, rgba);
    }
  }
}

function bindControls() {
  $('#opacityRange').addEventListener('input', drawOverlay);

  $('#resetBtn').addEventListener('click', () => {
    leftLens = { x: 260, y: 180, r: 50 };
    rightLens = { x: 380, y: 180, r: 50 };
    drawOverlay();
  });

  const canvas = $('#overlay');
  canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left; const y = e.clientY - rect.top;
    const dl = Math.hypot(x-leftLens.x, y-leftLens.y);
    const dr = Math.hypot(x-rightLens.x, y-rightLens.y);
    dragging = dl < leftLens.r ? 'L' : dr < rightLens.r ? 'R' : null;
  });
  window.addEventListener('mouseup', () => dragging = null);
  window.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left; const y = e.clientY - rect.top;
    if (dragging === 'L') { leftLens.x = x; leftLens.y = y; }
    if (dragging === 'R') { rightLens.x = x; rightLens.y = y; }
    drawOverlay();
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const delta = Math.sign(e.deltaY) * -2; // invert: scroll up to enlarge
    if (dragging === 'L' || !dragging) leftLens.r = Math.max(10, leftLens.r + delta);
    if (dragging === 'R' || !dragging) rightLens.r = Math.max(10, rightLens.r + delta);
    drawOverlay();
  }, { passive:false });

  $('#useWebcamBtn').addEventListener('click', async () => {
    const video = $('#video');
    const photo = $('#photo');
    if (videoStream) {
      videoStream.getTracks().forEach(t => t.stop());
      videoStream = null;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      video.srcObject = stream; videoStream = stream;
      video.classList.remove('hidden');
      photo.classList.add('hidden');
    } catch (err) {
      alert('Unable to access webcam');
    }
  });

  $('#uploadImageInput').addEventListener('change', (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const photo = $('#photo');
      const video = $('#video');
      photo.src = reader.result;
      photo.onload = () => drawOverlay();
      photo.classList.remove('hidden');
      video.classList.add('hidden');
      if (videoStream) { videoStream.getTracks().forEach(t => t.stop()); videoStream = null; }
    };
    reader.readAsDataURL(file);
  });
}

function populateLenses() {
  const select = $('#lensSelect');
  select.innerHTML = '';
  const all = getCatalog();
  const shopLensIds = activeShop.lensIds || [];
  const allowed = all.filter(l => shopLensIds.includes(l.id));
  allowed.forEach(l => {
    const opt = document.createElement('option');
    opt.value = l.id; opt.textContent = l.name;
    select.appendChild(opt);
  });
  select.addEventListener('change', () => {
    const id = select.value;
    selectedLens = all.find(l => l.id === id) || null;
    textureImage = null;
    if (selectedLens?.textureUrl) {
      textureImage = new Image();
      textureImage.crossOrigin = 'anonymous';
      textureImage.onload = () => drawOverlay();
      textureImage.src = selectedLens.textureUrl;
    }
    drawOverlay();
    recordLensTry(activeShop.id);
  });

  if (allowed[0]) {
    select.value = allowed[0].id;
    selectedLens = allowed[0];
    if (selectedLens.textureUrl) {
      textureImage = new Image();
      textureImage.onload = () => drawOverlay();
      textureImage.src = selectedLens.textureUrl;
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (!assertAccess()) {
    alert('Access denied or plan inactive. Ask shop to activate plan.');
    return;
  }
  recordSession(activeShop.id);
  configureCanvas();
  bindControls();
  populateLenses();
  window.addEventListener('resize', configureCanvas);
});

