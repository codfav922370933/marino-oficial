// ═══════════════════════════════════════════════════════════
// MARINO — firebase-config.js
// Configuración e inicialización de Firebase.
// Exporta: db (Firestore), storage, y las funciones
// necesarias para leer/escribir datos en tiempo real.
//
// Se usa en: admin.html (importado como módulo ES)
// Las páginas index.html, restaurante.html y barber.html
// usan Firebase directamente inline (solo lectura).
// ═══════════════════════════════════════════════════════════

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import {
  getFirestore,
  doc, getDoc, setDoc,
  collection, addDoc, onSnapshot,
  query, orderBy
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import {
  getStorage,
  ref, uploadBytes, getDownloadURL
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-storage.js";

// Credenciales del proyecto Firebase — no compartir públicamente
const firebaseConfig = {
  apiKey:            "AIzaSyDrZx8FNu2wPpc01nCx6XCf7brackxnYuM",
  authDomain:        "marino-chiclayo.firebaseapp.com",
  projectId:         "marino-chiclayo",
  storageBucket:     "marino-chiclayo.firebasestorage.app",
  messagingSenderId: "637873320955",
  appId:             "1:637873320955:web:e5ab4d1ce1e259443e515e",
  measurementId:     "G-3464YKY0BC"
};

// Inicializar la app de Firebase
const app     = initializeApp(firebaseConfig);
const db      = getFirestore(app);   // Base de datos Firestore (tiempo real)
const storage = getStorage(app);     // Almacenamiento de archivos (imágenes)

// Exportar todo lo necesario para usarlo en otros módulos
export {
  db, storage,
  doc, getDoc, setDoc,
  collection, addDoc, onSnapshot,
  query, orderBy,
  ref, uploadBytes, getDownloadURL
};
