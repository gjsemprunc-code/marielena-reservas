// =====================================================================
//  Panel de administración (requiere iniciar sesión con Firebase Auth)
// =====================================================================

const auth = firebase.auth();
const $ = id => document.getElementById(id);

const vistas = { login: $('vistaLogin'), sinPermiso: $('vistaSinPermiso'), panel: $('vistaPanel') };
function mostrarVista(nombre) {
  Object.entries(vistas).forEach(([k, el]) => { el.style.display = k === nombre ? 'block' : 'none'; });
  $('usuarioNav').style.display = nombre === 'panel' ? 'list-item' : 'none';
}

// Rango de horas posible (para selects de horas)
const horariosAbiertos = Object.values(SALON.horarios).filter(Boolean);
const HORA_MIN = Math.min(...horariosAbiertos.map(h => h.apertura));
const HORA_MAX = Math.max(...horariosAbiertos.map(h => h.cierre)); // exclusivo

// ---------- Sesión ----------
$('entrarBtn').addEventListener('click', () => {
  $('loginError').textContent = '';
  auth.signInWithEmailAndPassword($('emailInput').value.trim(), $('claveInput').value)
    .catch(err => {
      console.error(err);
      $('loginError').textContent = 'Correo o contraseña incorrectos.';
    });
});
$('claveInput').addEventListener('keydown', e => { if (e.key === 'Enter') $('entrarBtn').click(); });

$('olvideBtn').addEventListener('click', e => {
  e.preventDefault();
  const email = $('emailInput').value.trim();
  if (!email) return ($('loginError').textContent = 'Escribe tu correo arriba y vuelve a pulsar el enlace.');
  auth.sendPasswordResetEmail(email)
    .then(() => { $('loginError').textContent = 'Te enviamos un correo para cambiar la contraseña.'; })
    .catch(() => { $('loginError').textContent = 'No se pudo enviar el correo. Revisa la dirección.'; });
});

$('salirBtn').addEventListener('click', () => auth.signOut());
$('salirBtn2').addEventListener('click', () => auth.signOut());

auth.onAuthStateChanged(user => {
  detenerEscucha();
  if (!user) return mostrarVista('login');
  db.ref('admins/' + user.uid).once('value').then(snap => {
    if (snap.val() === true) {
      mostrarVista('panel');
      iniciarPanel();
    } else {
      $('uidMostrado').textContent = user.uid;
      mostrarVista('sinPermiso');
    }
  }).catch(() => {
    $('uidMostrado').textContent = user.uid;
    mostrarVista('sinPermiso');
  });
});

// ---------- Utilidades ----------
function telefonoAWhatsApp(tel) {
  let t = (tel || '').replace(/\D/g, '');
  if (t.startsWith('0')) t = '58' + t.slice(1); // número venezolano local
  return t;
}

function sumarDias(fecha, n) {
  const f = new Date(fecha);
  f.setDate(f.getDate() + n);
  return f;
}

// ---------- Agenda en tiempo real ----------
let datos = { reservas: {}, ocupados: {}, bloqueos: {} };
let escuchas = [];
let panelIniciado = false;

function detenerEscucha() {
  escuchas.forEach(({ ref, cb }) => ref.off('value', cb));
  escuchas = [];
}

function escucharRango() {
  detenerEscucha();
  const desde = $('fechaAgenda').value;
  const dias = Number($('rangoAgenda').value);
  const hasta = fechaLocalKey(sumarDias(fechaDesdeKey(desde), dias - 1));
  ['reservas', 'ocupados', 'bloqueos'].forEach(nodo => {
    const ref = db.ref(nodo).orderByKey().startAt(desde).endAt(hasta);
    const cb = snap => { datos[nodo] = snap.val() || {}; dibujarAgenda(desde, dias); };
    ref.on('value', cb, err => console.error(err));
    escuchas.push({ ref, cb });
  });
}

function dibujarAgenda(desde, dias) {
  const cont = $('agenda');
  cont.innerHTML = '';
  for (let i = 0; i < dias; i++) {
    const fecha = sumarDias(fechaDesdeKey(desde), i);
    const key = fechaLocalKey(fecha);
    const reservasDia = datos.reservas[key] || {};
    const ocupadosDia = datos.ocupados[key] || {};
    const bloqueado = datos.bloqueos[key];
    const horasBloqueadas = Object.keys(ocupadosDia).filter(h => ocupadosDia[h] === 'bloqueado').sort();
    const citas = Object.entries(reservasDia)
      .map(([id, r]) => ({ id, ...r }))
      .sort((a, b) => (a.hora || '').localeCompare(b.hora || ''));

    // En vistas de varios días, ocultar días sin nada
    if (dias > 1 && !citas.length && !bloqueado && !horasBloqueadas.length) continue;

    const titulo = document.createElement('h3');
    titulo.className = 'dia-titulo';
    titulo.textContent = formatearFecha(fecha);
    cont.appendChild(titulo);

    if (bloqueado) {
      cont.appendChild(filaBloqueo('Día completo bloqueado', () => db.ref('bloqueos/' + key).remove()));
    }
    horasBloqueadas.forEach(h => {
      cont.appendChild(filaBloqueo(`${h} bloqueada`, () => db.ref(`ocupados/${key}/${h}`).remove()));
    });

    if (!citas.length && !bloqueado && !horasBloqueadas.length) {
      const p = document.createElement('p');
      p.className = 'vacio-msg';
      p.textContent = 'Sin citas.';
      cont.appendChild(p);
    }

    citas.forEach(c => cont.appendChild(filaCita(key, fecha, c)));
  }
  if (!cont.children.length) cont.innerHTML = '<p class="vacio-msg" style="margin-top:1rem;">No hay citas ni bloqueos en estos días.</p>';
}

function filaBloqueo(texto, alQuitar) {
  const div = document.createElement('div');
  div.className = 'cita bloqueo';
  div.innerHTML = `<span><i class="fas fa-ban"></i> ${escaparHTML(texto)}</span>`;
  const btn = document.createElement('button');
  btn.className = 'btn-sec';
  btn.textContent = 'Desbloquear';
  btn.addEventListener('click', () => alQuitar().catch(err => alert('No se pudo desbloquear: ' + err.message)));
  div.appendChild(btn);
  return div;
}

function filaCita(fechaKey, fecha, c) {
  const inicio = parseInt(c.hora, 10);
  const fin = inicio + (c.duracion || 1);
  const div = document.createElement('div');
  div.className = 'cita';
  div.innerHTML = `
    <div class="cita-hora">${inicio}:00 – ${fin}:00</div>
    <div class="cita-datos">
      <strong>${escaparHTML(c.nombre || '')}</strong><br>
      ${escaparHTML(c.servicio || '')}<br>
      <small>${c.telefono ? '<i class="fas fa-phone"></i> ' + escaparHTML(c.telefono) : 'Sin teléfono'}</small>
    </div>
    <div class="cita-acciones"></div>`;
  const acciones = div.querySelector('.cita-acciones');

  if (c.telefono) {
    const recordatorio = `Hola ${c.nombre} 💅, te recordamos tu cita de *${c.servicio}* el ${formatearFecha(fecha)} a las ${inicio}:00 en ${SALON.nombre}. ¡Te esperamos!`;
    const wa = document.createElement('a');
    wa.className = 'btn-sec';
    wa.style.textDecoration = 'none';
    wa.target = '_blank';
    wa.rel = 'noopener';
    wa.href = `https://wa.me/${telefonoAWhatsApp(c.telefono)}?text=${encodeURIComponent(recordatorio)}`;
    wa.innerHTML = '<i class="fab fa-whatsapp"></i> Recordar';
    acciones.appendChild(wa);
  }

  const cancelar = document.createElement('button');
  cancelar.className = 'btn-sec btn-peligro';
  cancelar.innerHTML = '<i class="fas fa-times"></i> Cancelar';
  cancelar.addEventListener('click', () => {
    if (!confirm(`¿Cancelar la cita de ${c.nombre} a las ${inicio}:00?`)) return;
    const cambios = { [`reservas/${fechaKey}/${c.id}`]: null };
    const ocupadosDia = datos.ocupados[fechaKey] || {};
    Object.keys(ocupadosDia).forEach(h => { if (ocupadosDia[h] === c.id) cambios[`ocupados/${fechaKey}/${h}`] = null; });
    db.ref().update(cambios).catch(err => alert('No se pudo cancelar: ' + err.message));
  });
  acciones.appendChild(cancelar);
  return div;
}

// ---------- Bloqueos ----------
function dibujarChipsBloqueo() {
  const cont = $('horasBloqueo');
  cont.innerHTML = '';
  for (let h = HORA_MIN; h < HORA_MAX; h++) {
    const b = document.createElement('button');
    b.className = 'hora-btn';
    b.textContent = `${h}:00`;
    b.dataset.hora = horaKey(h);
    b.addEventListener('click', () => b.classList.toggle('seleccionada'));
    cont.appendChild(b);
  }
}

$('bloquearDiaBtn').addEventListener('click', () => {
  const f = $('fechaBloqueo').value;
  $('bloqueoError').textContent = '';
  if (!f) return ($('bloqueoError').textContent = 'Elige una fecha.');
  const citas = Object.keys((datos.reservas[f]) || {}).length;
  const aviso = citas ? `\n\nOjo: ya hay citas ese día en la agenda visible. Bloquear el día no las cancela.` : '';
  if (!confirm(`¿Bloquear el ${formatearFecha(fechaDesdeKey(f))}? Nadie podrá reservar ese día.${aviso}`)) return;
  db.ref('bloqueos/' + f).set(true)
    .then(() => { $('fechaAgenda').value = f; escucharRango(); })
    .catch(err => { $('bloqueoError').textContent = 'No se pudo bloquear: ' + err.message; });
});

$('bloquearHorasBtn').addEventListener('click', () => {
  const f = $('fechaBloqueo').value;
  $('bloqueoError').textContent = '';
  if (!f) return ($('bloqueoError').textContent = 'Elige una fecha.');
  const horas = [...document.querySelectorAll('#horasBloqueo .seleccionada')].map(b => b.dataset.hora);
  if (!horas.length) return ($('bloqueoError').textContent = 'Selecciona al menos una hora.');
  db.ref('ocupados/' + f).once('value').then(snap => {
    const actuales = snap.val() || {};
    const ocupadas = horas.filter(h => actuales[h]);
    const libres = horas.filter(h => !actuales[h]);
    if (!libres.length) throw new Error('Esas horas ya están ocupadas o bloqueadas.');
    const cambios = {};
    libres.forEach(h => { cambios[`ocupados/${f}/${h}`] = 'bloqueado'; });
    return db.ref().update(cambios).then(() => {
      if (ocupadas.length) $('bloqueoError').textContent = `No se bloquearon ${ocupadas.join(', ')} porque ya estaban ocupadas.`;
      document.querySelectorAll('#horasBloqueo .seleccionada').forEach(b => b.classList.remove('seleccionada'));
      $('fechaAgenda').value = f;
      escucharRango();
    });
  }).catch(err => { $('bloqueoError').textContent = err.message; });
});

// ---------- Cita manual ----------
function llenarFormularioManual() {
  $('nuevaHora').innerHTML = '';
  for (let h = HORA_MIN; h < HORA_MAX; h++) {
    const op = document.createElement('option');
    op.value = h;
    op.textContent = `${h}:00`;
    $('nuevaHora').appendChild(op);
  }
  $('nuevoServicio').innerHTML = '';
  SALON.servicios.forEach(s => {
    const op = document.createElement('option');
    op.value = s.nombre;
    op.textContent = `${s.nombre} (${textoDuracion(s.duracion)})`;
    $('nuevoServicio').appendChild(op);
  });
}

$('agregarBtn').addEventListener('click', () => {
  $('agregarError').textContent = '';
  const f = $('nuevaFecha').value;
  const hora = Number($('nuevaHora').value);
  const servicio = buscarServicio($('nuevoServicio').value);
  const nombre = $('nuevoNombre').value.trim().slice(0, 60);
  const telTexto = $('nuevoTelefono').value.trim().replace(/[\s\-().]/g, '');
  if (!f) return ($('agregarError').textContent = 'Elige una fecha.');
  if (!nombre) return ($('agregarError').textContent = 'Escribe el nombre.');
  if (telTexto && !/^\+?[0-9]{7,15}$/.test(telTexto)) return ($('agregarError').textContent = 'El teléfono no es válido.');

  db.ref('ocupados/' + f).once('value').then(snap => {
    const actuales = snap.val() || {};
    const horas = [];
    for (let i = 0; i < servicio.duracion; i++) horas.push(horaKey(hora + i));
    const choque = horas.filter(h => actuales[h]);
    if (choque.length) throw new Error(`Ya hay algo a las ${choque.join(', ')} ese día.`);
    if (hora + servicio.duracion > HORA_MAX && !confirm('La cita termina después del horario normal. ¿Agregarla igual?')) return;

    const id = db.ref('reservas').push().key;
    const cambios = {
      [`reservas/${f}/${id}`]: {
        nombre, telefono: telTexto, servicio: servicio.nombre, hora: horaKey(hora),
        duracion: servicio.duracion, timestamp: firebase.database.ServerValue.TIMESTAMP
      }
    };
    horas.forEach(h => { cambios[`ocupados/${f}/${h}`] = id; });
    return db.ref().update(cambios).then(() => {
      $('nuevoNombre').value = '';
      $('nuevoTelefono').value = '';
      $('fechaAgenda').value = f;
      escucharRango();
    });
  }).catch(err => { $('agregarError').textContent = err.message; });
});

// ---------- Migración de reservas del formato anterior ----------
// Antes: reservas/AAAA-MM-DD/HH:00 = { nombre, servicio, timestamp }
function migrarReservasAntiguas() {
  return db.ref('reservas').once('value').then(snap => {
    const todas = snap.val() || {};
    const cambios = {};
    Object.entries(todas).forEach(([fecha, delDia]) => {
      Object.entries(delDia || {}).forEach(([clave, r]) => {
        if (!/^\d{2}:00$/.test(clave)) return; // ya está en el formato nuevo
        const id = db.ref('reservas').push().key;
        cambios[`reservas/${fecha}/${clave}`] = null;
        cambios[`reservas/${fecha}/${id}`] = {
          nombre: String(r.nombre || 'Sin nombre').slice(0, 60),
          telefono: '',
          servicio: String(r.servicio || 'Sin servicio').slice(0, 60),
          hora: clave,
          duracion: 1, // el sistema anterior reservaba bloques de 1 hora
          timestamp: typeof r.timestamp === 'number' ? r.timestamp : Date.now() - 1000
        };
        cambios[`ocupados/${fecha}/${clave}`] = id;
      });
    });
    if (Object.keys(cambios).length) {
      console.log('Migrando reservas antiguas:', cambios);
      return db.ref().update(cambios);
    }
  }).catch(err => console.error('Error migrando reservas antiguas', err));
}

// ---------- Inicio del panel ----------
function iniciarPanel() {
  if (!panelIniciado) {
    panelIniciado = true;
    const hoyKey = fechaLocalKey(new Date());
    $('fechaAgenda').value = hoyKey;
    $('fechaBloqueo').value = hoyKey;
    $('nuevaFecha').value = hoyKey;
    $('fechaAgenda').addEventListener('change', escucharRango);
    $('rangoAgenda').addEventListener('change', escucharRango);
    $('hoyBtn').addEventListener('click', () => { $('fechaAgenda').value = fechaLocalKey(new Date()); escucharRango(); });
    dibujarChipsBloqueo();
    llenarFormularioManual();
  }
  migrarReservasAntiguas().then(escucharRango);
}
