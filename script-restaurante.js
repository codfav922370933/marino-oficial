// ═══════════════════════════════════════════════════════════
// MARINO RESTAURANTE — script-restaurante.js
// Maneja el carrito de pedidos y el envío por WhatsApp.
// Cada pedido enviado se sube automáticamente a Firebase
// para que el admin lo vea en tiempo real en su panel.
// Se usa en: restaurante.html (cargado como type="module")
// ═══════════════════════════════════════════════════════════

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getFirestore, collection, addDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

// ── CONFIGURACIÓN FIREBASE ──────────────────────────────────
const firebaseConfig = {
  apiKey:            "AIzaSyDrZx8FNu2wPpc01nCx6XCf7brackxnYuM",
  authDomain:        "marino-chiclayo.firebaseapp.com",
  projectId:         "marino-chiclayo",
  storageBucket:     "marino-chiclayo.firebasestorage.app",
  messagingSenderId: "637873320955",
  appId:             "1:637873320955:web:e5ab4d1ce1e259443e515e"
};

const app = initializeApp(firebaseConfig);
const db  = getFirestore(app);

// ── CONSTANTES ──────────────────────────────────────────────
// Número de WhatsApp del restaurante (formato internacional sin +)
const PHONE = '51990854675';

// Carrito: almacena los productos que el cliente va eligiendo
// Estructura: { id: { name, price, qty } }
const order = {};

// ── CAMBIAR TABS (Mañana / Noche) ──────────────────────────
// Muestra el panel del tab seleccionado y oculta los demás
function switchTab(tab) {
  document.querySelectorAll('.menu-panel').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('panel-' + tab).classList.add('active');
  document.querySelector('[data-tab="' + tab + '"]').classList.add('active');
}

// ── MODIFICAR CANTIDAD DE UN PRODUCTO ──────────────────────
// delta: +1 para agregar, -1 para quitar
function changeQty(id, name, price, delta) {
  if (!order[id]) order[id] = { name, price, qty: 0 };
  order[id].qty = Math.max(0, order[id].qty + delta);
  document.getElementById('qty-' + id).textContent = order[id].qty;
  document.getElementById('row-' + id).classList.toggle('selected', order[id].qty > 0);
  if (order[id].qty === 0) delete order[id];
  updateUI();
}

// ── ACTUALIZAR INTERFAZ DEL CARRITO ────────────────────────
// Recalcula totales y actualiza la lista visual del pedido
function updateUI() {
  const items = Object.values(order);
  const total = items.reduce((s, i) => s + i.price * i.qty, 0);
  const count = items.reduce((s, i) => s + i.qty, 0);

  document.getElementById('order-badge').textContent = count;
  document.getElementById('order-toggle').style.display = count > 0 ? 'flex' : 'none';

  document.getElementById('order-list').innerHTML = items.length === 0
    ? '<div class="order-empty">Aún no has seleccionado nada.</div>'
    : items.map(i =>
        '<div class="order-row">' +
          '<span class="order-row-name">' + i.qty + 'x ' + i.name + '</span>' +
          '<span class="order-row-price">S/' + (i.price * i.qty).toFixed(2) + '</span>' +
        '</div>'
      ).join('');

  document.getElementById('order-total').textContent = 'S/' + total.toFixed(2);
  document.getElementById('wa-btn').disabled = items.length === 0;
}

// ── PANEL DE PEDIDO (abrir / cerrar) ───────────────────────
function toggleOrderPanel() { document.getElementById('order-panel').classList.toggle('open'); }
function closeOrderPanel()  { document.getElementById('order-panel').classList.remove('open'); }

// ── SUBIR PEDIDO A FIREBASE ─────────────────────────────────
// Guarda el pedido en la colección "pedidos_live" de Firestore.
// El admin lo verá aparecer al instante en el panel.
// Si no hay internet, falla silenciosamente y el pedido
// igual se envía por WhatsApp.
async function savePedidoFirebase(items, total, customer) {
  try {
    const now = new Date();
    await addDoc(collection(db, 'pedidos_live'), {
      customer:   customer.name,
      address:    customer.address,

      // Texto legible para mostrar en la tarjeta del admin
      items: items.map(i => i.qty + 'x ' + i.name).join('\n'),

      // Array con detalle completo para estadísticas de ventas
      itemsArray: items.map(i => ({ name: i.name, qty: i.qty, price: i.price })),

      total,
      service:   'restaurante',
      type:      'delivery',    // Viene del web → se asume delivery
      pago:      'pendiente',   // Se confirma al momento de entregar
      status:    'proceso',     // Estado inicial visible en el admin
      source:    'whatsapp',    // Para distinguirlo de pedidos manuales

      createdAt: Date.now(),
      date:      now.toISOString(),
      day:       now.toLocaleDateString('es-PE'),
      month:     now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0'),
      year:      String(now.getFullYear())
    });
  } catch(e) {
    console.warn('Firebase: no se pudo subir el pedido:', e.message);
  }
}

// ── ENVIAR PEDIDO POR WHATSAPP ──────────────────────────────
// Flujo completo:
//   1. Sube el pedido a Firebase → admin lo ve en tiempo real
//   2. Abre WhatsApp con el resumen pre-llenado
async function sendWhatsApp() {
  const items = Object.values(order);
  if (!items.length) return;

  const name    = document.getElementById('inp-name').value.trim()    || 'Cliente';
  const address = document.getElementById('inp-address').value.trim() || 'No indicada';
  const notes   = document.getElementById('inp-notes').value.trim()   || '';
  const total   = items.reduce((s, i) => s + i.price * i.qty, 0);

  // Feedback visual mientras se sube a Firebase
  const btn = document.getElementById('wa-btn');
  btn.disabled = true;
  btn.textContent = '⏳ Enviando...';

  // 1. Subir a Firebase (el admin lo verá al instante)
  await savePedidoFirebase(items, total, { name, address });

  // 2. Construir mensaje de WhatsApp
  let msg = '🍽️ *PEDIDO — MARINO RESTAURANTE*\n\n';
  msg += '👤 *Nombre:* ' + name + '\n';
  msg += '📍 *Dirección:* ' + address + '\n\n';
  msg += '📋 *Pedido:*\n';
  items.forEach(i => {
    msg += '  • ' + i.qty + 'x ' + i.name + ' — S/' + (i.price * i.qty).toFixed(2) + '\n';
  });
  msg += '\n💰 *Total:* S/' + total.toFixed(2) + '\n';
  if (notes) msg += '📝 *Notas:* ' + notes + '\n';
  msg += '\n_Pedido desde marinochiclayo.com_';

  // Restaurar botón y abrir WhatsApp
  btn.disabled = false;
  btn.textContent = '💬 Enviar pedido por WhatsApp';
  window.open('https://wa.me/' + PHONE + '?text=' + encodeURIComponent(msg), '_blank');
}

// ── SCROLL REVEAL ───────────────────────────────────────────
// Anima los elementos con clase .reveal cuando entran al viewport
(function initScrollReveal() {
  const obs = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('visible'); });
  }, { threshold: 0.06 });
  document.querySelectorAll('.reveal').forEach(el => obs.observe(el));
})();

// ── EXPONER FUNCIONES AL HTML ───────────────────────────────
// Como este script es type="module", las funciones no son
// globales por defecto. Hay que exponerlas en window para
// que los onclick del HTML puedan llamarlas.
window.switchTab        = switchTab;
window.changeQty        = changeQty;
window.toggleOrderPanel = toggleOrderPanel;
window.closeOrderPanel  = closeOrderPanel;
window.sendWhatsApp     = sendWhatsApp;
