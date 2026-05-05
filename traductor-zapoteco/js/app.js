// ============================================
// TRADUCTOR ZAPOTECO - JavaScript principal
// ============================================

const API_URL = 'php/api.php';

// Estado global
const estado = {
  seccion:   'traductor',
  direccion: 'es-zap',
  categorias: [],
  catActual:  null,
};

// ── DOM Helpers ────────────────────────────
const $  = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];

// ── FETCH a la API ─────────────────────────
async function llamarAPI(params = {}) {
  const url = new URL(API_URL, window.location.href);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('Error HTTP ' + res.status);
    return await res.json();
  } catch (err) {
    console.error('Error API:', err);
    return { error: true, mensaje: 'No se pudo conectar al servidor. Verifica que XAMPP/WAMP esté activo.' };
  }
}

async function postAPI(accion, datos = {}) {
  try {
    const res = await fetch(`${API_URL}?accion=${accion}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(datos),
    });
    return await res.json();
  } catch (err) {
    return { error: true, mensaje: 'Error de conexión' };
  }
}

// ── NAVEGACIÓN POR TABS ────────────────────
function cambiarSeccion(nombre) {
  estado.seccion = nombre;
  $$('.tab-btn').forEach(b => b.classList.toggle('activo', b.dataset.sec === nombre));
  $$('.seccion').forEach(s => s.classList.toggle('activa', s.id === `sec-${nombre}`));

  if (nombre === 'categorias' && estado.categorias.length === 0) cargarCategorias();
  if (nombre === 'estadisticas') cargarEstadisticas();
}

// ── SECCIÓN: TRADUCTOR ─────────────────────
function initTraductor() {
  const input   = $('#input-buscar');
  const btnBusc = $('#btn-buscar');

  // Dirección
  $$('.dir-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      $$('.dir-btn').forEach(b => b.classList.remove('activo'));
      btn.classList.add('activo');
      estado.direccion = btn.dataset.dir;
      input.placeholder = estado.direccion === 'es-zap'
        ? 'Escribe en español...'
        : 'Escribe en zapoteco...';
    });
  });

  // Buscar
  btnBusc.addEventListener('click', buscar);
  input.addEventListener('keypress', e => e.key === 'Enter' && buscar());

  // Palabra aleatoria al cargar
  cargarPalabraAleatoria();
}

async function buscar() {
  const q = $('#input-buscar').value.trim();
  if (!q) return;

  const results  = $('#resultados');
  const loading  = $('#loading-buscar');

  results.innerHTML = '';
  loading.style.display = 'block';

  const data = await llamarAPI({ accion: 'traducir', q, dir: estado.direccion });
  loading.style.display = 'none';

  if (data.error) {
    results.innerHTML = `<div class="msg"><span class="msg-icon">⚠️</span>${data.mensaje}</div>`;
    return;
  }

  if (!data.encontrado) {
    results.innerHTML = `
      <div class="msg">
        <span class="msg-icon">🔍</span>
        <strong>Sin resultados para "${q}"</strong><br>
        <small>¿Conoces la traducción? ¡Compártela en "Sugerir"!</small>
      </div>`;
    return;
  }

  results.innerHTML = data.resultados.map(r => renderResultado(r)).join('');
}

function renderResultado(r) {
  const esOrigen = estado.direccion === 'es-zap';
  return `
    <div class="resultado-item">
      <div class="res-cat">${r.categoria_icono || '📚'} ${r.categoria_nombre || 'General'} &bull; <span class="badge">${r.tipo}</span></div>
      <div class="res-palabras">
        <span class="res-espanol">${r.espanol}</span>
        <span class="res-flecha">→</span>
        <span class="res-zapoteco">${r.zapoteco}</span>
      </div>
      ${r.pronunciacion ? `<div class="res-pronunciacion">🔊 /${r.pronunciacion}/</div>` : ''}
      ${r.ejemplo_espanol ? `
        <div class="res-ejemplo">
          <em>${r.ejemplo_espanol}</em><br>
          <strong>${r.ejemplo_zapoteco}</strong>
        </div>` : ''}
    </div>`;
}

async function cargarPalabraAleatoria() {
  const cont = $('#palabra-aleatoria');
  const data = await llamarAPI({ accion: 'aleatoria' });
  if (data.error || !data.palabra) return;
  const p = data.palabra;
  cont.innerHTML = `
    <div class="palabra-dia">
      <div class="etiqueta">✨ Palabra del día</div>
      <div class="es">${p.espanol}</div>
      <div class="zap">${p.zapoteco}</div>
      ${p.pronunciacion ? `<div class="pron">/${p.pronunciacion}/</div>` : ''}
      <button class="btn-nueva" onclick="cargarPalabraAleatoria()">🎲 Otra palabra</button>
    </div>`;
}

// ── SECCIÓN: CATEGORÍAS ────────────────────
async function cargarCategorias() {
  const grid  = $('#cat-grid');
  const data  = await llamarAPI({ accion: 'categorias' });
  if (data.error) {
    grid.innerHTML = `<p class="msg">⚠️ ${data.mensaje}</p>`;
    return;
  }
  estado.categorias = data.categorias;
  grid.innerHTML = data.categorias.map(c => `
    <div class="cat-card" onclick="verCategoria(${c.id}, '${escHtml(c.nombre)}', '${c.icono}')">
      <div class="icono">${c.icono}</div>
      <div class="nombre">${c.nombre}</div>
      <div class="total">${c.total_palabras} palabras</div>
    </div>`).join('');
}

async function verCategoria(id, nombre, icono) {
  const cont = $('#lista-cat');
  const tit  = $('#cat-titulo');
  tit.textContent = `${icono} ${nombre}`;
  cont.innerHTML  = '<div class="loading" style="display:block"><div class="spinner"></div></div>';

  // Mostrar panel lista
  $('#panel-categorias').style.display = 'none';
  $('#panel-lista').style.display      = 'block';

  const data = await llamarAPI({ accion: 'por_categoria', id });
  if (data.error || !data.palabras.length) {
    cont.innerHTML = '<div class="msg">😕 Sin palabras en esta categoría aún.</div>';
    return;
  }

  cont.innerHTML = data.palabras.map(p => `
    <div class="pal-item" onclick="usarPalabra('${escHtml(p.espanol)}')">
      <span class="pal-es">${p.espanol}</span>
      <span class="pal-sep">→</span>
      <span class="pal-zap">${p.zapoteco}</span>
      <span class="pal-pron">${p.pronunciacion ? '/' + p.pronunciacion + '/' : ''}</span>
    </div>`).join('');
}

function volverCategorias() {
  $('#panel-lista').style.display      = 'none';
  $('#panel-categorias').style.display = 'block';
}

function usarPalabra(palabra) {
  cambiarSeccion('traductor');
  $('#input-buscar').value = palabra;
  buscar();
}

function escHtml(str) {
  return String(str).replace(/['"<>&]/g, c =>
    ({ "'": '&#39;', '"': '&quot;', '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));
}

// ── SECCIÓN: SUGERIR ──────────────────────
function initSugerencia() {
  const form = $('#form-sugerencia');
  const msg  = $('#msg-sugerencia');

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const datos = {
      espanol:       $('#sug-espanol').value.trim(),
      zapoteco:      $('#sug-zapoteco').value.trim(),
      pronunciacion: $('#sug-pron').value.trim(),
      nombre:        $('#sug-nombre').value.trim(),
      email:         $('#sug-email').value.trim(),
    };

    if (!datos.espanol || !datos.zapoteco) {
      mostrarAlerta(msg, 'Por favor completa los campos obligatorios.', 'error');
      return;
    }

    const data = await postAPI('sugerir', datos);
    if (data.error) {
      mostrarAlerta(msg, data.mensaje, 'error');
    } else {
      mostrarAlerta(msg, data.mensaje, 'exito');
      form.reset();
    }
  });
}

function mostrarAlerta(el, texto, tipo) {
  el.className = `alerta ${tipo}`;
  el.textContent = texto;
  el.style.display = 'block';
  setTimeout(() => { el.style.display = 'none'; }, 5000);
}

// ── SECCIÓN: ESTADÍSTICAS ──────────────────
async function cargarEstadisticas() {
  const cont = $('#stats-cont');
  cont.innerHTML = '<div class="loading" style="display:block"><div class="spinner"></div></div>';

  const data = await llamarAPI({ accion: 'estadisticas' });
  if (data.error) {
    cont.innerHTML = `<p class="msg">⚠️ ${data.mensaje}</p>`;
    return;
  }
  const s = data.estadisticas;

  const populares = (s.terminos_populares || []).map(t =>
    `<div class="pal-item"><span class="pal-es">${t.termino_buscado}</span><span class="badge">${t.veces} búsquedas</span></div>`
  ).join('') || '<p class="msg">Aún no hay búsquedas.</p>';

  cont.innerHTML = `
    <div class="stat-grid">
      <div class="stat-card"><div class="stat-num">${s.total_palabras}</div><div class="stat-lbl">Palabras en el diccionario</div></div>
      <div class="stat-card"><div class="stat-num">${s.total_categorias}</div><div class="stat-lbl">Categorías temáticas</div></div>
      <div class="stat-card"><div class="stat-num">${s.total_busquedas}</div><div class="stat-lbl">Búsquedas realizadas</div></div>
      <div class="stat-card"><div class="stat-num">${s.sugerencias_pend}</div><div class="stat-lbl">Sugerencias pendientes</div></div>
    </div>
    <div class="card">
      <h3 style="font-family:'Playfair Display',serif;color:var(--tierra);margin-bottom:.75rem">🔥 Más buscadas</h3>
      <div class="lista-palabras">${populares}</div>
    </div>`;
}

// ── INICIALIZAR ─────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Tabs
  $$('.tab-btn').forEach(btn =>
    btn.addEventListener('click', () => cambiarSeccion(btn.dataset.sec))
  );

  initTraductor();
  initSugerencia();

  // Sección inicial activa
  cambiarSeccion('traductor');
});