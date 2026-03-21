// ═══════════════════════════════════════════════════════════
// MARINO BARBER — script-barber.js
// Maneja la selección de sucursal, paquetes y servicios,
// y el envío de reservas por WhatsApp.
// Cada reserva enviada se sube automáticamente a Firebase
// para que el admin la vea en tiempo real en su panel.
// Se usa en: barber.html (cargado como type="module")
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
// Número de WhatsApp de la barbería (formato internacional sin +)
const PHONE = '51970736968';

// Estado de la selección del cliente
let selectedPromo    = null;  // Paquete elegido: { id, name, price }
let selectedSucursal = null;  // Sucursal elegida: { id, name }
const selectedServices = {};  // Servicios individuales: { id: { name, price, qty } }

// ── SELECCIONAR SUCURSAL ────────────────────────────────────
// id: 'sauces' o 'pradera' | name: nombre completo mostrado al cliente
function chooseSucursal(id, name) {
  selectedSucursal = { id, name };
  document.querySelectorAll('.sucursal-card').forEach(c => c.classList.remove('selected'));
  document.getElementById('suc-' + id).classList.add('selected');
  updateUI();
}

// ── SELECCIONAR / DESELECCIONAR PAQUETE ────────────────────
// Solo puede haber un paquete activo a la vez.
// Tocar el mismo paquete dos veces lo deselecciona.
function selectPromo(id, name, price) {
  if (selectedPromo && selectedPromo.id === id) {
    selectedPromo = null;
    document.getElementById('promo-' + id).classList.remove('selected');
  } else {
    if (selectedPromo) document.getElementById('promo-' + selectedPromo.id).classList.remove('selected');
    selectedPromo = { id, name, price };
    document.getElementById('promo-' + id).classList.add('selected');
  }
  updateUI();
}

// ── MODIFICAR CANTIDAD DE UN SERVICIO INDIVIDUAL ───────────
// delta: +1 para agregar, -1 para quitar
function changeQty(id, name, price, delta) {
  if (!selectedServices[id]) selectedServices[id] = { name, price, qty: 0 };
  selectedServices[id].qty = Math.max(0, selectedServices[id].qty + delta);
  document.getElementById('qty-' + id).textContent = selectedServices[id].qty;
  document.getElementById('row-' + id).classList.toggle('selected', selectedServices[id].qty > 0);
  if (selectedServices[id].qty === 0) delete selectedServices[id];
  updateUI();
}

// ── ACTUALIZAR INTERFAZ DEL CARRITO ────────────────────────
// Recalcula total, actualiza la lista y el estado del botón
function updateUI() {
  const svcItems = Object.values(selectedServices);
  let total = svcItems.reduce((s, i) => s + i.price * i.qty, 0);
  let count = svcItems.reduce((s, i) => s + i.qty, 0);
  if (selectedPromo) { total += selectedPromo.price; count++; }

  document.getElementById('order-badge').textContent = count;
  document.getElementById('order-toggle').style.display = count > 0 ? 'flex' : 'none';

  // Advertencia si hay servicios seleccionados pero no sucursal
  document.getElementById('suc-warning').style.display =
    (!selectedSucursal && count > 0) ? 'block' : 'none';

  // Construir HTML del resumen
  let html = '';
  if (selectedSucursal) {
    html += '<div class="order-row order-row-suc"><span class="order-row-name">📍 Sucursal: ' + selectedSucursal.name + '</span></div>';
  }
  if (selectedPromo) {
    html += '<div class="order-row"><span class="order-row-name">📦 Paquete ' + selectedPromo.name + '</span><span class="order-row-price">S/' + selectedPromo.price.toFixed(2) + '</span></div>';
  }
  svcItems.forEach(i => {
    html += '<div class="order-row"><span class="order-row-name">' + i.qty + 'x ' + i.name + '</span><span class="order-row-price">S/' + (i.price * i.qty).toFixed(2) + '</span></div>';
  });

  document.getElementById('order-list').innerHTML =
    html || '<div class="order-empty">Aún no has seleccionado nada.</div>';
  document.getElementById('order-total').textContent = 'S/' + total.toFixed(2);

  // Botón deshabilitado si no hay selección o falta la sucursal
  document.getElementById('wa-btn').disabled = count === 0 || !selectedSucursal;
}

// ── PANEL DE RESERVA (abrir / cerrar) ──────────────────────
function toggleOrderPanel() { document.getElementById('order-panel').classList.toggle('open'); }
function closeOrderPanel()  { document.getElementById('order-panel').classList.remove('open'); }

// ── SUBIR RESERVA A FIREBASE ────────────────────────────────
// Guarda la reserva en "pedidos_live" de Firestore.
// El admin la verá aparecer al instante en el panel.
// Si no hay internet, falla silenciosamente y la reserva
// igual se envía por WhatsApp.
async function saveReservaFirebase(svcItems, total, customer) {
  try {
    const now = new Date();

    // Determinar clave del servicio según la sucursal
    const service = selectedSucursal.id === 'sauces' ? 'barber_sauces' : 'barber_pradera';

    // Armar lista completa de servicios incluyendo el paquete si existe
    const allItems = [];
    if (selectedPromo) allItems.push({ name: 'Paquete ' + selectedPromo.name, qty: 1, price: selectedPromo.price });
    svcItems.forEach(i => allItems.push({ name: i.name, qty: i.qty, price: i.price }));

    await addDoc(collection(db, 'pedidos_live'), {
      customer:   customer.name,
      fecha:      customer.fecha,        // Fecha/hora de la cita
      sucursal:   selectedSucursal.name,

      // Texto legible para mostrar en la tarjeta del admin
      items: allItems.map(i => i.qty + 'x ' + i.name).join('\n'),

      // Array completo para estadísticas de ventas
      itemsArray: allItems,

      total,
      service,
      type:    'cita',        // Tipo reserva de barbería
      pago:    'pendiente',   // Se paga en el local
      status:  'proceso',     // Estado inicial visible en el admin
      source:  'whatsapp',    // Para distinguirlo de pedidos manuales

      createdAt: Date.now(),
      date:      now.toISOString(),
      day:       now.toLocaleDateString('es-PE'),
      month:     now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0'),
      year:      String(now.getFullYear())
    });
  } catch(e) {
    console.warn('Firebase: no se pudo subir la reserva:', e.message);
  }
}

// ── ENVIAR RESERVA POR WHATSAPP ─────────────────────────────
// Flujo completo:
//   1. Sube la reserva a Firebase → admin la ve en tiempo real
//   2. Abre WhatsApp con el resumen pre-llenado
async function sendWhatsApp() {
  const svcItems = Object.values(selectedServices);
  if (!selectedPromo && !svcItems.length) return;
  if (!selectedSucursal) { alert('Por favor selecciona una sucursal.'); return; }

  const name  = document.getElementById('inp-name').value.trim()  || 'Cliente';
  const fecha = document.getElementById('inp-fecha').value.trim() || 'A confirmar';
  const notes = document.getElementById('inp-notes').value.trim() || '';
  let total   = svcItems.reduce((s, i) => s + i.price * i.qty, 0);
  if (selectedPromo) total += selectedPromo.price;

  // Feedback visual mientras se sube a Firebase
  const btn = document.getElementById('wa-btn');
  btn.disabled = true;
  btn.textContent = '⏳ Enviando...';

  // 1. Subir a Firebase (el admin lo verá al instante)
  await saveReservaFirebase(svcItems, total, { name, fecha });

  // 2. Construir mensaje de WhatsApp
  let msg = '✂️ *RESERVA DE CITA — MARINO BARBER*\n\n';
  msg += '📍 *Sucursal:* ' + selectedSucursal.name + '\n';
  msg += '👤 *Nombre:* ' + name + '\n';
  msg += '📅 *Fecha/hora:* ' + fecha + '\n\n';
  msg += '💈 *Servicios:*\n';
  if (selectedPromo) msg += '  • Paquete ' + selectedPromo.name + ' — S/' + selectedPromo.price.toFixed(2) + '\n';
  svcItems.forEach(i => {
    msg += '  • ' + i.qty + 'x ' + i.name + ' — S/' + (i.price * i.qty).toFixed(2) + '\n';
  });
  msg += '\n💰 *Total referencial:* S/' + total.toFixed(2) + '\n';
  if (notes) msg += '📝 *Notas:* ' + notes + '\n';
  msg += '\n_Reserva desde marinochiclayo.com_';

  // Restaurar botón y abrir WhatsApp
  btn.disabled = false;
  btn.textContent = '💬 Reservar por WhatsApp';
  window.open('https://wa.me/' + PHONE + '?text=' + encodeURIComponent(msg), '_blank');
}

// ── SCROLL REVEAL ───────────────────────────────────────────
// Anima los elementos con clase .reveal cuando entran al viewport
(function initScrollReveal() {
  const obs = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('visible'); });
  }, { threshold: 0.08 });
  document.querySelectorAll('.reveal').forEach(el => obs.observe(el));
})();

// ── EXPONER FUNCIONES AL HTML ───────────────────────────────
// Como este script es type="module", las funciones no son
// globales por defecto. Hay que exponerlas en window para
// que los onclick del HTML puedan llamarlas.
window.chooseSucursal   = chooseSucursal;
window.selectPromo      = selectPromo;
window.changeQty        = changeQty;
window.toggleOrderPanel = toggleOrderPanel;
window.closeOrderPanel  = closeOrderPanel;
window.sendWhatsApp     = sendWhatsApp;
