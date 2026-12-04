// =====================================================================
//  CONFIGURACIÓN DEL SALÓN — edita aquí servicios, precios y horarios
// =====================================================================

// Conexión con Firebase (estos datos son públicos por diseño;
// la seguridad la dan las reglas de database.rules.json)
const firebaseConfig = {
  apiKey: "AIzaSyBrtP-b09lPfvYAsMBkesAtm2crkdkadF4",
  authDomain: "marielenamolero2026.firebaseapp.com",
  databaseURL: "https://marielenamolero2026-default-rtdb.firebaseio.com",
  projectId: "marielenamolero2026",
  storageBucket: "marielenamolero2026.firebasestorage.app",
  messagingSenderId: "160040475312",
  appId: "1:160040475312:web:39ade5ee60906340c03975"
};
const SALON = {
  nombre: 'Marielena Molero, Nails Beauty',
  whatsapp: '584146138449',

  // Horario por día de la semana (0 = domingo, 6 = sábado).
  // apertura: hora de la primera cita · cierre: hora en que todo debe haber terminado.
  // null = día cerrado.
  horarios: {
    0: null,
    1: { apertura: 9, cierre: 18 },
    2: { apertura: 9, cierre: 18 },
    3: { apertura: 9, cierre: 18 },
    4: { apertura: 9, cierre: 18 },
    5: { apertura: 9, cierre: 18 },
    6: { apertura: 9, cierre: 18 }
  },

  // Cuántos días hacia adelante se puede reservar
  diasMaximosAntelacion: 60,

  // duracion: en horas (enteras) · precio: texto libre, o null para "Consultar"
  servicios: [
    { nombre: 'Esmaltado semipermanente',     duracion: 1, precio: null, icono: 'fa-paint-brush' },
    { nombre: 'Base Ruber',                   duracion: 1, precio: null, icono: 'fa-tint' },
    { nombre: 'Kapping en polygel',           duracion: 2, precio: null, icono: 'fa-gem' },
    { nombre: 'Kapping en acrílico',          duracion: 2, precio: null, icono: 'fa-gem' },
    { nombre: 'Sistema Acrílico en tips',     duracion: 2, precio: null, icono: 'fa-hand-sparkles' },
    { nombre: 'Sistema acrílico esculpido',   duracion: 3, precio: null, icono: 'fa-hand-sparkles' },
    { nombre: 'Sistema de polygel en tips',   duracion: 2, precio: null, icono: 'fa-star' },
    { nombre: 'Sistema de polygel esculpido', duracion: 3, precio: null, icono: 'fa-star' },
    { nombre: 'Técnica Híbrida',              duracion: 2, precio: null, icono: 'fa-magic' },
    { nombre: 'Pedicura semipermanente',      duracion: 1, precio: null, icono: 'fa-spa' }
  ]
};

// ===================== Utilidades compartidas =====================

firebase.initializeApp(firebaseConfig);
const db = firebase.database();

const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

// Fecha AAAA-MM-DD en hora local
function fechaLocalKey(fecha) {
  const a = fecha.getFullYear();
  const m = String(fecha.getMonth() + 1).padStart(2, '0');
  const d = String(fecha.getDate()).padStart(2, '0');
  return `${a}-${m}-${d}`;
}

function fechaDesdeKey(key) {
  const [a, m, d] = key.split('-').map(Number);
  return new Date(a, m - 1, d);
}

function horaKey(h) {
  return String(h).padStart(2, '0') + ':00';
}

function formatearFecha(fecha) {
  return fecha.toLocaleDateString('es-ES', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

function escaparHTML(texto) {
  return String(texto).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function buscarServicio(nombre) {
  return SALON.servicios.find(s => s.nombre === nombre);
}

function textoDuracion(horas) {
  return horas === 1 ? '1 hora' : `${horas} horas`;
}
