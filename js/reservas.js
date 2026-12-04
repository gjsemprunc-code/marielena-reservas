// =====================================================================
//  Página pública de reservas
//  Estructura de datos en Firebase:
//    ocupados/AAAA-MM-DD/HH:00 = id de la reserva (o "bloqueado")  → público
//    bloqueos/AAAA-MM-DD       = true (día completo cerrado)        → público
//    reservas/AAAA-MM-DD/id    = { nombre, telefono, servicio, ... } → solo admin
// =====================================================================

const listaServicios = document.getElementById('listaServicios');
const servicioSelect = document.getElementById('servicioSelect');
const servicioAyuda = document.getElementById('servicioAyuda');
const diasGrid = document.getElementById('diasGrid');
const mesActualSpan = document.getElementById('mesActual');
const fechaSeleccionadaSpan = document.getElementById('fechaSeleccionada');
const horasGrid = document.getElementById('horasGrid');
const nombreInput = document.getElementById('nombreInput');
const telefonoInput = document.getElementById('telefonoInput');
const confirmarBtn = document.getElementById('confirmarBtn');
const mensajeConfirmacion = document.getElementById('mensajeConfirmacion');

const hoy = new Date();
hoy.setHours(0, 0, 0, 0);
const fechaLimite = new Date(hoy);
fechaLimite.setDate(fechaLimite.getDate() + SALON.diasMaximosAntelacion);

let mesVisible = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
let diaSeleccionado = null;
let horaSeleccionada = null; // número (ej. 10)
let bloqueosDelMes = {};
let consultaHorasId = 0;
let consultaMesId = 0;

// ---------- Servicios ----------
SALON.servicios.forEach(s => {
  const div = document.createElement('div');
  div.className = 'servicio-item';
  div.innerHTML = `
    <div class="servicio-info"><i class="fas ${s.icono || 'fa-gem'}"></i><span>${escaparHTML(s.nombre)}</span></div>
    <div class="servicio-meta">
      <span class="precio">${s.precio ? escaparHTML(s.precio) : 'Consultar precio'}</span>
      <span><i class="far fa-clock"></i> ${textoDuracion(s.duracion)}</span>
    </div>`;
  div.style.cursor = 'pointer';
  div.addEventListener('click', () => {
    servicioSelect.value = s.nombre;
    servicioSelect.dispatchEvent(new Event('change'));
    document.getElementById('reserva').scrollIntoView({ behavior: 'smooth' });
  });
  listaServicios.appendChild(div);
});

servicioSelect.innerHTML = '<option value="">-- Elige un servicio --</option>';
SALON.servicios.forEach(s => {
  const op = document.createElement('option');
  op.value = s.nombre;
  op.textContent = `${s.nombre} (${textoDuracion(s.duracion)})`;
  servicioSelect.appendChild(op);
});

servicioSelect.addEventListener('change', () => {
  const s = buscarServicio(servicioSelect.value);
  servicioAyuda.textContent = s ? `Duración aproximada: ${textoDuracion(s.duracion)}` : '';
  generarHoras();
});

// ---------- Calendario ----------
function horarioDelDia(fecha) {
  return SALON.horarios[fecha.getDay()] || null;
}

function cargarBloqueosDelMes() {
  const a = mesVisible.getFullYear();
  const m = String(mesVisible.getMonth() + 1).padStart(2, '0');
  const miConsulta = ++consultaMesId;
  db.ref('bloqueos').orderByKey().startAt(`${a}-${m}-01`).endAt(`${a}-${m}-31`).once('value')
    .then(snap => {
      if (miConsulta !== consultaMesId) return;
      bloqueosDelMes = snap.val() || {};
      dibujarCalendario();
    })
    .catch(err => console.error(err));
}

function dibujarCalendario() {
  const año = mesVisible.getFullYear();
  const mes = mesVisible.getMonth();
  mesActualSpan.textContent = `${MESES[mes]} ${año}`;
  const primerDia = new Date(año, mes, 1).getDay();
  const diasEnMes = new Date(año, mes + 1, 0).getDate();
  diasGrid.innerHTML = '';

  for (let i = 0; i < primerDia; i++) {
    const vacio = document.createElement('div');
    vacio.className = 'dia vacio';
    diasGrid.appendChild(vacio);
  }

  for (let d = 1; d <= diasEnMes; d++) {
    const fecha = new Date(año, mes, d);
    const key = fechaLocalKey(fecha);
    const diaDiv = document.createElement('div');
    diaDiv.className = 'dia';
    diaDiv.textContent = d;

    if (fecha < hoy || fecha > fechaLimite) {
      diaDiv.classList.add('pasado');
    } else if (!horarioDelDia(fecha)) {
      diaDiv.classList.add('domingo');
      diaDiv.title = 'Cerrado';
    } else if (bloqueosDelMes[key]) {
      diaDiv.classList.add('bloqueado');
      diaDiv.title = 'No disponible';
    } else {
      diaDiv.addEventListener('click', () => {
        diaSeleccionado = fecha;
        fechaSeleccionadaSpan.textContent = formatearFecha(fecha);
        mensajeConfirmacion.style.display = 'none';
        dibujarCalendario();
        generarHoras();
      });
    }

    if (diaSeleccionado && fechaLocalKey(diaSeleccionado) === key) diaDiv.classList.add('activo');
    diasGrid.appendChild(diaDiv);
  }

  // No permitir ir a meses anteriores al actual ni posteriores al límite
  document.getElementById('prevMes').disabled = mesVisible <= new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  document.getElementById('nextMes').disabled = mesVisible >= new Date(fechaLimite.getFullYear(), fechaLimite.getMonth(), 1);
}

document.getElementById('prevMes').addEventListener('click', () => {
  mesVisible = new Date(mesVisible.getFullYear(), mesVisible.getMonth() - 1, 1);
  dibujarCalendario();
  cargarBloqueosDelMes();
});
document.getElementById('nextMes').addEventListener('click', () => {
  mesVisible = new Date(mesVisible.getFullYear(), mesVisible.getMonth() + 1, 1);
  dibujarCalendario();
  cargarBloqueosDelMes();
});

// ---------- Horas ----------
function mostrarAvisoHoras(texto) {
  horasGrid.innerHTML = `<p class="horas-vacio">${texto}</p>`;
}

function generarHoras() {
  horaSeleccionada = null;
  const servicio = buscarServicio(servicioSelect.value);
  if (!servicio) return mostrarAvisoHoras('Elige primero un servicio.');
  if (!diaSeleccionado) return mostrarAvisoHoras('Elige una fecha en el calendario.');

  const horario = horarioDelDia(diaSeleccionado);
  const fechaKey = fechaLocalKey(diaSeleccionado);
  const miConsulta = ++consultaHorasId;
  mostrarAvisoHoras('Cargando horarios…');

  db.ref('ocupados/' + fechaKey).once('value').then(snap => {
    if (miConsulta !== consultaHorasId) return;
    const ocupados = snap.val() || {};
    const ahora = new Date();
    const esHoy = fechaKey === fechaLocalKey(ahora);
    horasGrid.innerHTML = '';
    let hayLibres = false;

    for (let h = horario.apertura; h + servicio.duracion <= horario.cierre; h++) {
      let libre = true;
      for (let i = 0; i < servicio.duracion; i++) {
        if (ocupados[horaKey(h + i)]) libre = false;
      }
      if (esHoy && h <= ahora.getHours()) libre = false;

      const btn = document.createElement('button');
      btn.className = 'hora-btn';
      btn.textContent = `${h}:00`;
      if (!libre) {
        btn.classList.add('ocupada');
      } else {
        hayLibres = true;
        btn.addEventListener('click', () => {
          horasGrid.querySelectorAll('.hora-btn').forEach(b => b.classList.remove('seleccionada'));
          btn.classList.add('seleccionada');
          horaSeleccionada = h;
          mensajeConfirmacion.style.display = 'none';
        });
      }
      horasGrid.appendChild(btn);
    }
    if (!hayLibres) mostrarAvisoHoras('No quedan horas disponibles para este servicio ese día. Prueba con otra fecha.');
  }).catch(err => {
    console.error(err);
    mostrarAvisoHoras('No se pudieron cargar los horarios. Revisa tu conexión e intenta de nuevo.');
  });
}

// ---------- Confirmar ----------
function limpiarTelefono(texto) {
  const t = texto.trim().replace(/[\s\-().]/g, '');
  return /^\+?[0-9]{7,15}$/.test(t) ? t : null;
}

confirmarBtn.addEventListener('click', () => {
  const servicio = buscarServicio(servicioSelect.value);
  if (!servicio) return alert('Elige un servicio.');
  if (!diaSeleccionado) return alert('Selecciona una fecha en el calendario.');
  if (horaSeleccionada === null) return alert('Selecciona una hora disponible.');
  const nombre = nombreInput.value.trim().slice(0, 60);
  if (!nombre) return alert('Escribe tu nombre.');
  const telefono = limpiarTelefono(telefonoInput.value);
  if (!telefono) return alert('Escribe un número de teléfono válido (solo números, por ejemplo 04141234567).');

  const fechaKey = fechaLocalKey(diaSeleccionado);
  const hora = horaSeleccionada;
  const fechaFormateada = formatearFecha(diaSeleccionado);
  const id = db.ref('reservas').push().key;

  // Guardado atómico: la reserva y todas sus horas se guardan juntas,
  // y las reglas de Firebase rechazan todo si alguna hora ya estaba ocupada.
  const cambios = {};
  cambios[`reservas/${fechaKey}/${id}`] = {
    nombre,
    telefono,
    servicio: servicio.nombre,
    hora: horaKey(hora),
    duracion: servicio.duracion,
    timestamp: firebase.database.ServerValue.TIMESTAMP
  };
  for (let i = 0; i < servicio.duracion; i++) {
    cambios[`ocupados/${fechaKey}/${horaKey(hora + i)}`] = id;
  }

  confirmarBtn.disabled = true;
  db.ref().update(cambios).then(() => {
    mensajeConfirmacion.style.display = 'block';
    mensajeConfirmacion.innerHTML = `✅ ¡Reserva registrada!<br>${escaparHTML(nombre)}, tu cita para <strong>${escaparHTML(servicio.nombre)}</strong> es el <strong>${fechaFormateada}</strong> a las <strong>${hora}:00</strong>.`;

    const texto = `💅 *Reserva - ${SALON.nombre}*\n\n👤 *Nombre:* ${nombre}\n📱 *Teléfono:* ${telefono}\n💎 *Servicio:* ${servicio.nombre}\n📅 *Fecha:* ${fechaFormateada}\n⏰ *Hora:* ${hora}:00\n\n✅ ¡Gracias por tu reserva!`;
    const url = `https://wa.me/${SALON.whatsapp}?text=${encodeURIComponent(texto)}`;

    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.target = '_blank';
    enlace.rel = 'noopener';
    enlace.className = 'btn-reserva';
    enlace.style.marginTop = '0.8rem';
    enlace.innerHTML = '<i class="fab fa-whatsapp"></i> Enviar por WhatsApp';
    mensajeConfirmacion.appendChild(document.createElement('br'));
    mensajeConfirmacion.appendChild(enlace);
    window.open(url, '_blank');

    generarHoras();
    nombreInput.value = '';
    telefonoInput.value = '';
  }).catch(err => {
    console.error(err);
    if (err && err.code === 'PERMISSION_DENIED') {
      alert('⏰ Ese horario acaba de ser reservado o ya no está disponible. Elige otra hora.');
      generarHoras();
    } else {
      alert('Error al guardar la reserva. Revisa tu conexión e intenta de nuevo.');
    }
  }).finally(() => {
    confirmarBtn.disabled = false;
  });
});

// ---------- Inicio ----------
document.getElementById('anioActual').textContent = new Date().getFullYear();
dibujarCalendario();
cargarBloqueosDelMes();
generarHoras();
