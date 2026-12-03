import {
  Scene, PerspectiveCamera, WebGLRenderer, Group, Mesh, MeshStandardMaterial, MeshBasicMaterial,
  CapsuleGeometry, SphereGeometry, CylinderGeometry, CircleGeometry, CanvasTexture,
  HemisphereLight, DirectionalLight, Raycaster, Vector2, Vector3, Color,
} from 'three';

/* =====================================================================
   Dados
   ===================================================================== */
const STORE_KEY = 'dormencia.v1';
const state = { episodes: [], range: 'all', heat: false, tab: 'body' };

const POSITIONS = [
  'Sentado', 'Pernas cruzadas', 'Em pé', 'Deitado de lado', 'Deitado de barriga pra cima',
  'Deitado de bruços', 'Dormindo', 'Dirigindo', 'Apoiado no cotovelo/braço', 'No celular/computador',
  'Agachado', 'Outra (anotar)',
];
const BEFORE = ['Menos de 5 min', '5–15 min', '15–30 min', '30–60 min', '1–2 h', 'Mais de 2 h'];
const SENSATIONS = ['Formigamento', 'Dormência', 'Queimação', 'Choque', 'Fraqueza', 'Frio'];

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
    if (Array.isArray(d.episodes)) state.episodes = d.episodes;
  } catch (_) { /* começa vazio */ }
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify({ episodes: state.episodes })); }
  catch (_) { toast('Não consegui salvar no aparelho. Exporte um backup!'); }
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const byId = id => state.episodes.find(e => e.id === id);

/* =====================================================================
   Formatação
   ===================================================================== */
const $ = s => document.querySelector(s);
const pad = n => String(n).padStart(2, '0');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function clock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
  return h ? `${h}:${pad(m)}:${pad(ss)}` : `${pad(m)}:${pad(ss)}`;
}
function human(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60), ss = s % 60;
  if (m < 60) return ss ? `${m} min ${ss} s` : `${m} min`;
  const h = Math.floor(m / 60), mm = m % 60;
  return mm ? `${h} h ${mm} min` : `${h} h`;
}
const fTime = ms => `${pad(new Date(ms).getHours())}:${pad(new Date(ms).getMinutes())}`;
const fDay = ms => { const d = new Date(ms); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };
const fFull = ms => `${fDay(ms)}/${new Date(ms).getFullYear()} ${fTime(ms)}`;
function dayTitle(ms) {
  const d = new Date(ms), t = new Date();
  const k = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((k(t) - k(d)) / 864e5);
  if (diff === 0) return 'Hoje';
  if (diff === 1) return 'Ontem';
  const wd = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][d.getDay()];
  return `${wd}, ${fDay(ms)}`;
}
const toInput = ms => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const fromInput = v => { const t = new Date(v).getTime(); return Number.isFinite(t) ? t : null; };

/* =====================================================================
   Corpo: definição das regiões (esquerda do corpo = +x)
   n = [substantivo da frente, substantivo de trás]   q = [qualificador frente, trás]
   g = gênero (para "esquerdo/esquerda")   sided = tem lado
   ===================================================================== */
const PARTS = [
  { id: 'cabeca',  n: ['Cabeça', 'Cabeça'], g: 'f', geo: () => new SphereGeometry(0.105, 32, 24), pos: [0, 1.70, 0], sc: [0.88, 1.1, 0.95] },
  { id: 'pescoco', n: ['Pescoço', 'Nuca'], g: 'm', geo: () => new CylinderGeometry(0.047, 0.052, 0.11, 20), pos: [0, 1.555, 0] },
  { id: 'peito',   n: ['Peito', 'Parte de cima das costas'], g: 'm', geo: () => new CapsuleGeometry(0.15, 0.1, 8, 32), pos: [0, 1.385, 0], sc: [1.25, 1, 0.62] },
  { id: 'barriga', n: ['Barriga', 'Lombar'], g: 'f', geo: () => new CapsuleGeometry(0.135, 0.06, 8, 32), pos: [0, 1.08, 0], sc: [1.2, 1, 0.64] },
  { id: 'quadril', n: ['Quadril', 'Glúteo'], g: 'm', geo: () => new SphereGeometry(0.16, 32, 20), pos: [0, 0.865, 0], sc: [1.08, 0.85, 0.72] },
  { id: 'ombro',   n: ['Ombro', 'Ombro'], g: 'm', sided: true, geo: () => new SphereGeometry(0.062, 20, 16), pos: [0.228, 1.49, 0] },
  { id: 'braco',   n: ['Braço', 'Braço'], q: ['(frente)', '(atrás)'], g: 'm', sided: true, geo: () => new CapsuleGeometry(0.046, 0.2, 6, 18), pos: [0.272, 1.3, 0] },
  { id: 'cotovelo', n: ['Cotovelo', 'Cotovelo'], g: 'm', sided: true, geo: () => new SphereGeometry(0.043, 18, 14), pos: [0.277, 1.13, 0] },
  { id: 'antebraco', n: ['Antebraço', 'Antebraço'], q: ['(frente)', '(atrás)'], g: 'm', sided: true, geo: () => new CapsuleGeometry(0.037, 0.19, 6, 16), pos: [0.282, 0.97, 0] },
  { id: 'mao',     n: ['Palma da mão', 'Costas da mão'], g: 'f', sided: true, geo: () => new SphereGeometry(0.042, 18, 14), pos: [0.287, 0.765, 0], sc: [1, 1.2, 0.5] },
  { id: 'dedosmao', n: ['Dedos da mão', 'Dedos da mão'], g: 'm', sided: true, geo: () => new SphereGeometry(0.036, 18, 14), pos: [0.289, 0.675, 0], sc: [1.2, 1.35, 0.5] },
  { id: 'coxa',    n: ['Coxa', 'Coxa'], q: ['(frente)', '(atrás)'], g: 'f', sided: true, geo: () => new CapsuleGeometry(0.076, 0.33, 6, 20), pos: [0.09, 0.63, 0] },
  { id: 'joelho',  n: ['Joelho', 'Atrás do joelho'], g: 'm', sided: true, geo: () => new SphereGeometry(0.061, 20, 16), pos: [0.09, 0.375, 0] },
  { id: 'canela',  n: ['Canela', 'Panturrilha'], g: 'f', sided: true, geo: () => new CapsuleGeometry(0.052, 0.2, 6, 18), pos: [0.09, 0.215, 0] },
  { id: 'pe',      n: ['Peito do pé', 'Calcanhar'], g: 'm', sided: true, geo: () => new SphereGeometry(0.05, 20, 14), pos: [0.09, 0.035, 0.05], sc: [0.95, 0.55, 1.9] },
  { id: 'dedospe', n: ['Dedos do pé', 'Dedos do pé'], g: 'm', sided: true, geo: () => new SphereGeometry(0.03, 14, 10), pos: [0.09, 0.03, 0.17], sc: [1.4, 0.8, 1] },
];
const SIDE_WORD = { L: { m: 'esquerdo', f: 'esquerda' }, R: { m: 'direito', f: 'direita' } };

/** Descobre o nome da região tocada. */
function describeHit(part, side, mesh, p, nLocal) {
  const front = (p.z - mesh.position.z) >= 0;
  let noun = part.n[front ? 0 : 1];
  let qual = part.q ? part.q[front ? 0 : 1] : '';
  if (part.id === 'pe') {
    if (nLocal.y < -0.5) noun = 'Sola do pé';
    else if (nLocal.y > 0.5) noun = 'Peito do pé';
    else noun = front ? 'Pé' : 'Calcanhar';
  }
  const rname = part.sided ? `${noun} ${SIDE_WORD[side][part.g]}` : noun;
  return { rname, qual, label: qual ? `${rname} ${qual}` : rname };
}

/* =====================================================================
   Cena 3D
   ===================================================================== */
const cv = $('#cv');
let renderer, scene, camera, body, pinsGroup, glow;
const meshes = [];
const ray = new Raycaster();
const ndc = new Vector2();
const view = { yaw: 0, yawTarget: null, pitch: 0.08, dist: 3.9, ty: 0.92, dirty: true };
const BASE = new Color('#9db0c2');
const HOT = new Color('#ff5a36');

function initScene() {
  try {
    renderer = new WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch (e) {
    $('#nowebgl').style.display = 'flex';
    return false;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  scene = new Scene();
  camera = new PerspectiveCamera(32, 1, 0.1, 30);

  scene.add(new HemisphereLight(0xdfeaff, 0x2a3646, 1.5));
  const key = new DirectionalLight(0xffffff, 1.9);
  key.position.set(1.5, 2.5, 3.5);
  scene.add(key);
  const rim = new DirectionalLight(0x6fe9d6, 0.7);
  rim.position.set(-2, 1.5, -2.5);
  scene.add(rim);

  // sombra suave no chão
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const shadow = new Mesh(new CircleGeometry(0.42, 32), new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.002;
  scene.add(shadow);

  body = new Group();
  scene.add(body);

  PARTS.forEach(part => {
    const sides = part.sided ? ['L', 'R'] : [null];
    sides.forEach(side => {
      const mat = new MeshStandardMaterial({ color: BASE.clone(), roughness: 0.62, metalness: 0.02, emissive: new Color(0x000000) });
      const m = new Mesh(part.geo(), mat);
      const [x, y, z] = part.pos;
      m.position.set(side === 'R' ? -x : x, y, z);
      if (part.sc) m.scale.set(...part.sc);
      m.userData = { part, side, key: `${part.id}|${side || '-'}`, flash: 0 };
      body.add(m);
      meshes.push(m);
    });
  });

  // nariz: só enfeite, mostra onde é a frente
  const nose = new Mesh(new SphereGeometry(0.02, 12, 10), new MeshStandardMaterial({ color: 0xb4c4d3, roughness: 0.7 }));
  nose.position.set(0, 1.69, 0.098);
  nose.scale.set(1, 1.2, 1.3);
  body.add(nose);

  pinsGroup = new Group();
  body.add(pinsGroup);

  new ResizeObserver(resize).observe($('#stage'));
  resize();
  return true;
}

function resize() {
  if (!renderer) return;
  const r = $('#stage').getBoundingClientRect();
  if (!r.width || !r.height) return;
  renderer.setSize(r.width, r.height, false);
  camera.aspect = r.width / r.height;
  // em palcos estreitos/baixos, afasta a câmera pra o corpo caber
  const need = 1.0 / Math.tan((camera.fov * Math.PI) / 360) * 1.05;           // altura
  const needW = (0.62 / camera.aspect) / Math.tan((camera.fov * Math.PI) / 360); // largura (braços)
  view.minFit = Math.max(need, needW);
  if (!view.userZoomed) view.dist = view.minFit;
  camera.updateProjectionMatrix();
  view.dirty = true;
}

function placeCamera() {
  const d = view.dist, p = view.pitch;
  camera.position.set(0, view.ty + Math.sin(p) * d, Math.cos(p) * d);
  camera.lookAt(0, view.ty, 0);
}

/* pinos nos episódios ativos */
let pins = [];
function syncPins() {
  if (!pinsGroup) return;
  pins.forEach(p => { pinsGroup.remove(p.core); pinsGroup.remove(p.halo); p.core.geometry.dispose(); p.halo.geometry.dispose(); p.core.material.dispose(); p.halo.material.dispose(); });
  pins = [];
  state.episodes.filter(e => !e.end && e.pt).forEach(e => {
    const core = new Mesh(new SphereGeometry(0.02, 14, 12), new MeshBasicMaterial({ color: 0xffb020 }));
    const halo = new Mesh(new SphereGeometry(0.04, 14, 12), new MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0.35, depthWrite: false }));
    core.position.set(e.pt.x, e.pt.y, e.pt.z);
    halo.position.copy(core.position);
    pinsGroup.add(core, halo);
    pins.push({ core, halo });
  });
  view.dirty = true;
}

function heatCounts() {
  const counts = {};
  state.episodes.forEach(e => { counts[e.rk] = (counts[e.rk] || 0) + 1; });
  return counts;
}

let tPrev = 0;
function frame(t) {
  requestAnimationFrame(frame);
  if (!renderer || document.hidden || state.tab !== 'body') return;
  const dt = Math.min(0.05, (t - tPrev) / 1000 || 0.016);
  tPrev = t;

  if (view.yawTarget !== null) {
    view.yaw += (view.yawTarget - view.yaw) * Math.min(1, dt * 9);
    if (Math.abs(view.yawTarget - view.yaw) < 0.002) { view.yaw = view.yawTarget; view.yawTarget = null; }
    view.dirty = true;
  }
  const pulsing = pins.length > 0;
  let flashing = false;
  meshes.forEach(m => { if (m.userData.flash > 0) { flashing = true; m.userData.flash = Math.max(0, m.userData.flash - dt * 2.2); } });
  if (!view.dirty && !pulsing && !flashing) return;
  view.dirty = false;

  body.rotation.y = view.yaw;
  placeCamera();

  const activeKeys = new Set(state.episodes.filter(e => !e.end).map(e => e.rk));
  const counts = state.heat ? heatCounts() : null;
  const max = counts ? Math.max(1, ...Object.values(counts)) : 1;
  const s = Math.sin(t / 380);
  meshes.forEach(m => {
    const k = m.userData.key;
    if (counts) m.material.color.copy(BASE).lerp(HOT, Math.min(1, (counts[k] || 0) / max));
    else m.material.color.copy(BASE);
    let em = m.userData.flash * 0.55;
    if (activeKeys.has(k)) em += 0.22 + 0.14 * s;
    m.material.emissive.setRGB(em, em * 0.62, em * 0.08);
  });
  pins.forEach(p => {
    const k = 1 + 0.45 * (0.5 + 0.5 * s);
    p.halo.scale.setScalar(k);
    p.halo.material.opacity = 0.45 - 0.25 * (0.5 + 0.5 * s);
  });
  renderer.render(scene, camera);
}

/* =====================================================================
   Gestos: arrastar gira, pinça dá zoom, toque marca
   ===================================================================== */
const ptrs = new Map();
let gesture = null, pinch = null;
const dist2 = () => { const [a, b] = [...ptrs.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
const midY = () => { const [a, b] = [...ptrs.values()]; return (a.y + b.y) / 2; };

function bindGestures() {
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 1) gesture = { t: performance.now(), moved: 0 };
    else { if (gesture) gesture.moved = 99; pinch = { d: dist2(), y: midY() }; }
    view.yawTarget = null;
  });
  cv.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 1) {
      if (gesture) gesture.moved += Math.abs(dx) + Math.abs(dy);
      if (gesture && gesture.moved > 8) {
        view.yaw += dx * 0.011;
        view.pitch = Math.max(-0.45, Math.min(0.6, view.pitch + dy * 0.006));
        view.dirty = true;
      }
    } else if (ptrs.size === 2 && pinch) {
      const d = dist2(), y = midY();
      view.dist = Math.max(1.5, Math.min(view.minFit * 1.5, view.dist * (pinch.d / d)));
      view.ty = Math.max(0.35, Math.min(1.5, view.ty + (y - pinch.y) * 0.004));
      view.userZoomed = true;
      pinch = { d, y };
      view.dirty = true;
    }
  });
  const end = e => {
    if (!ptrs.has(e.pointerId)) return;
    const wasSingle = ptrs.size === 1;
    if (e.type === 'pointerup' && wasSingle && gesture && gesture.moved <= 8 && performance.now() - gesture.t < 700) onTap(e.clientX, e.clientY);
    ptrs.delete(e.pointerId);
    if (ptrs.size === 0) gesture = null;
    if (ptrs.size < 2) pinch = null;
  };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    view.dist = Math.max(1.5, Math.min(view.minFit * 1.5, view.dist * (1 + e.deltaY * 0.001)));
    view.userZoomed = true; view.dirty = true;
  }, { passive: false });
}

function onTap(cx, cy) {
  const r = cv.getBoundingClientRect();
  ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  scene.updateMatrixWorld(true);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(meshes, false)[0];
  if (!hit) return;
  const m = hit.object, { part, side } = m.userData;
  const p = body.worldToLocal(hit.point.clone());
  const n = hit.face.normal.clone().transformDirection(m.matrixWorld).applyQuaternion(body.quaternion.clone().invert());
  const d = describeHit(part, side, m, p, n);
  const pt = p.clone().addScaledVector(n, 0.014);
  m.userData.flash = 1; view.dirty = true;
  startEpisode({ rk: m.userData.key, pid: part.id, side, ...d, pt: { x: +pt.x.toFixed(4), y: +pt.y.toFixed(4), z: +pt.z.toFixed(4) } });
}

function turnToPin(e) {
  if (!e.pt) return;
  const target = Math.atan2(-e.pt.x, e.pt.z);
  const cur = view.yaw;
  let delta = ((target - cur + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  view.yawTarget = cur + delta;
  view.dirty = true;
}
function flip() {
  const k = Math.round(view.yaw / Math.PI);
  view.yawTarget = (k + 1) * Math.PI;
  view.dirty = true;
}

/* =====================================================================
   Ações
   ===================================================================== */
function startEpisode(info) {
  const dup = state.episodes.find(e => !e.end && e.rk === info.rk);
  if (dup) {
    toast(`Já tem cronômetro em: ${dup.rname}`);
    flashCard(dup.id);
    return;
  }
  const ep = { id: uid(), start: Date.now(), end: null, relief: null, position: null, before: null, sens: [], notes: '', ...info };
  state.episodes.push(ep);
  save();
  if (navigator.vibrate) navigator.vibrate(25);
  renderAll();
  flashCard(ep.id);
  toast(`Cronômetro iniciado: ${ep.label}`, 'Desfazer', () => {
    state.episodes = state.episodes.filter(x => x.id !== ep.id);
    save(); renderAll();
  });
}

function finishEpisode(id) {
  const e = byId(id);
  if (!e || e.end) return;
  e.end = Date.now();
  save();
  if (navigator.vibrate) navigator.vibrate([20, 40, 20]);
  renderAll();
  toast(`Voltou ao normal · durou ${human(e.end - e.start)}`, 'Desfazer', () => { e.end = null; save(); renderAll(); });
}

function flashCard(id) {
  requestAnimationFrame(() => {
    const c = document.querySelector(`.card[data-id="${id}"]`);
    if (!c) return;
    c.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash');
  });
}

function toggleIn(arr, v) { const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); }

/* =====================================================================
   Tela "Corpo": cartões dos episódios em andamento
   ===================================================================== */
const chip = (label, on, attrs) => `<button class="chip${on ? ' on' : ''}" ${attrs}>${esc(label)}</button>`;

function cardHTML(e) {
  const now = Date.now();
  return `<article class="card" data-id="${e.id}">
    <div class="c-top" data-act="focus">
      <div><div class="c-name">${esc(e.label)}</div>
      <div class="c-sub">desde ${fTime(e.start)}${e.relief ? ` · aliviou às ${fTime(e.relief)}` : ''}</div></div>
      <div class="timer" data-timer="${e.id}">${clock(now - e.start)}</div>
    </div>
    <div class="row">
      <button class="btn${e.relief ? ' on' : ''}" data-act="relief">${e.relief ? '✓ Aliviou ' + fTime(e.relief) : 'Mudei de posição'}</button>
      <button class="btn ok" data-act="done">✓ Voltou ao normal</button>
    </div>
    <div class="lbl">Em que posição estava? ${e.position ? '' : '<em>— toque pra marcar</em>'}</div>
    <div class="chips scroll">${POSITIONS.map(p => chip(p, e.position === p, `data-act="pos" data-v="${esc(p)}"`)).join('')}</div>
    <div class="row">
      <button class="btn sm" data-act="back" data-v="5">Começou −5 min</button>
      <button class="btn sm" data-act="back" data-v="15">−15 min</button>
      <button class="btn" data-act="detail">Mais detalhes…</button>
    </div>
  </article>`;
}

function renderActive() {
  const act = state.episodes.filter(e => !e.end).sort((a, b) => a.start - b.start);
  const el = $('#active');
  if (!act.length) {
    el.innerHTML = `<div class="empty"><b>Nenhuma dormência agora.</b><br>Quando sentir, toque no ponto do corpo — o cronômetro começa na hora. Depois toque em <b>“Voltou ao normal”</b>.</div>`;
  } else {
    el.innerHTML = act.map(cardHTML).join('');
  }
  $('#hint').style.opacity = act.length ? 0 : 1;
  const b = $('#badge');
  b.textContent = act.length; b.classList.toggle('on', act.length > 0);
  const total = state.episodes.filter(e => e.end).length;
  $('#hdrInfo').textContent = act.length ? `${act.length} em andamento` : total ? `${total} registro${total > 1 ? 's' : ''}` : '';
}

$('#active').addEventListener('click', ev => {
  const btn = ev.target.closest('[data-act]');
  if (!btn) return;
  const card = btn.closest('.card');
  const e = card && byId(card.dataset.id);
  if (!e) return;
  const act = btn.dataset.act;
  if (act === 'pos') { e.position = e.position === btn.dataset.v ? null : btn.dataset.v; save(); renderActive(); }
  else if (act === 'back') { e.start -= Number(btn.dataset.v) * 60000; save(); renderActive(); toast(`Início ajustado para ${fTime(e.start)}`); }
  else if (act === 'relief') { e.relief = e.relief ? null : Date.now(); save(); renderActive(); }
  else if (act === 'done') finishEpisode(e.id);
  else if (act === 'detail') openSheet(e.id);
  else if (act === 'focus') turnToPin(e);
});

function tick() {
  const now = Date.now();
  document.querySelectorAll('[data-timer]').forEach(el => {
    const e = byId(el.dataset.timer);
    if (e) el.textContent = clock(now - e.start);
  });
  document.querySelectorAll('[data-live]').forEach(el => {
    const e = byId(el.dataset.live);
    if (e) el.textContent = human(now - e.start);
  });
}

/* =====================================================================
   Tela "Histórico"
   ===================================================================== */
function rangeEps() {
  const since = state.range === 'all' ? 0 : Date.now() - Number(state.range) * 864e5;
  return state.episodes.filter(e => e.start >= since).sort((a, b) => b.start - a.start);
}
function top(list, fn) {
  const c = {};
  list.forEach(e => { const k = fn(e); if (k) c[k] = (c[k] || 0) + 1; });
  const arr = Object.entries(c).sort((a, b) => b[1] - a[1]);
  return arr.length ? arr[0] : null;
}
const dur = e => (e.end ?? Date.now()) - e.start;

function renderHist() {
  const all = rangeEps();
  const done = all.filter(e => e.end);
  const avg = done.length ? done.reduce((s, e) => s + dur(e), 0) / done.length : 0;
  const longest = done.reduce((m, e) => Math.max(m, dur(e)), 0);
  const tReg = top(all, e => `${e.rk}§${e.rname}`);
  const tPos = top(all, e => e.position);

  let html = `<div class="chips seg">
    ${chip('7 dias', state.range === '7', 'data-r="7"')}${chip('30 dias', state.range === '30', 'data-r="30"')}${chip('Tudo', state.range === 'all', 'data-r="all"')}
  </div>`;

  if (!all.length) {
    html += `<div class="none">Nenhum registro neste período.<br>Marque a primeira dormência na aba <b>Corpo</b>.</div>`;
  } else {
    html += `<div class="stats">
      <div class="stat"><small>Episódios</small><b>${all.length}</b></div>
      <div class="stat"><small>Duração média</small><b>${done.length ? human(avg) : '—'}</b></div>
      <div class="stat"><small>Mais longo</small><b>${done.length ? human(longest) : '—'}</b></div>
      <div class="stat"><small>Região mais frequente</small><b>${tReg ? esc(tReg[0].split('§')[1]) + ` <span style="color:var(--ink2);font-weight:500">${tReg[1]}x</span>` : '—'}</b></div>
      <div class="stat wide"><small>Posição mais comum</small><b>${tPos ? esc(tPos[0]) + ` <span style="color:var(--ink2);font-weight:500">${tPos[1]}x</span>` : '— (marque a posição nos registros)'}</b></div>
    </div>`;
    let lastDay = '';
    all.forEach(e => {
      const d = dayTitle(e.start);
      if (d !== lastDay) { html += `<div class="day">${esc(d)}</div>`; lastDay = d; }
      const sub = [e.position, e.before ? `${e.before} na posição` : null, e.sens.length ? e.sens.join(', ').toLowerCase() : null].filter(Boolean).join(' · ');
      html += `<button class="ep${e.end ? '' : ' live'}" data-open="${e.id}">
        <i class="dot"></i>
        <div class="m"><b>${esc(e.label)}</b><span>${esc(sub || 'sem posição marcada')}</span></div>
        <div class="s"><b ${e.end ? '' : `data-live="${e.id}"`}>${e.end ? human(dur(e)) : human(dur(e))}</b><span>${e.end ? fTime(e.start) : 'em andamento'}</span></div>
      </button>`;
    });
  }

  html += `<div class="exp">
    <h3>Levar para a consulta</h3>
    <p>Gera um resumo com datas, regiões, posições e durações do período selecionado acima.</p>
    <div class="row"><button class="btn" data-x="copy">Copiar resumo</button><button class="btn" data-x="csv">Baixar planilha</button></div>
    <div class="row"><button class="btn" data-x="backup">Salvar backup</button><button class="btn" data-x="restore">Restaurar backup</button></div>
    <input type="file" id="fileIn" accept="application/json,.json" hidden>
  </div>
  <p class="tip">Seus dados ficam só neste aparelho (nada vai pra internet). Use “Salvar backup” de vez em quando — se limpar os dados do navegador, o histórico some.</p>`;
  $('#vHist').innerHTML = html;
}

$('#vHist').addEventListener('click', ev => {
  const r = ev.target.closest('[data-r]');
  if (r) { state.range = r.dataset.r; renderHist(); return; }
  const o = ev.target.closest('[data-open]');
  if (o) { openSheet(o.dataset.open); return; }
  const x = ev.target.closest('[data-x]');
  if (x) exportAction(x.dataset.x);
});
$('#vHist').addEventListener('change', ev => {
  if (ev.target.id !== 'fileIn' || !ev.target.files[0]) return;
  const f = ev.target.files[0];
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const d = JSON.parse(rd.result);
      if (!Array.isArray(d.episodes)) throw new Error();
      const have = new Set(state.episodes.map(e => e.id));
      let n = 0;
      d.episodes.forEach(e => { if (e && e.id && e.start && !have.has(e.id)) { state.episodes.push({ sens: [], notes: '', ...e }); n++; } });
      save(); renderAll();
      toast(`${n} registro${n === 1 ? '' : 's'} restaurado${n === 1 ? '' : 's'}`);
    } catch (_) { toast('Arquivo de backup inválido'); }
  };
  rd.readAsText(f);
});

/* ---------- exportação ---------- */
function summaryText() {
  const all = rangeEps().slice().reverse();
  const done = all.filter(e => e.end);
  const per = state.range === 'all' ? 'todo o período registrado' : `últimos ${state.range} dias`;
  const L = [];
  L.push(`DIÁRIO DE DORMÊNCIA — ${per}`);
  L.push(`Gerado em ${fFull(Date.now())}`);
  L.push('');
  L.push(`Episódios: ${all.length} (${done.length} encerrados)`);
  if (done.length) {
    const avg = done.reduce((s, e) => s + dur(e), 0) / done.length;
    L.push(`Duração média: ${human(avg)} · mais longo: ${human(Math.max(...done.map(dur)))} · mais curto: ${human(Math.min(...done.map(dur)))}`);
  }
  const reg = {};
  all.forEach(e => { (reg[e.rname] = reg[e.rname] || []).push(e); });
  const regLines = Object.entries(reg).sort((a, b) => b[1].length - a[1].length).map(([k, v]) => {
    const d = v.filter(e => e.end);
    return `  • ${k}: ${v.length}x${d.length ? `, média ${human(d.reduce((s, e) => s + dur(e), 0) / d.length)}` : ''}`;
  });
  if (regLines.length) { L.push(''); L.push('Por região:'); L.push(...regLines); }
  const pos = {};
  all.forEach(e => { if (e.position) pos[e.position] = (pos[e.position] || 0) + 1; });
  const posLines = Object.entries(pos).sort((a, b) => b[1] - a[1]).map(([k, v]) => `  • ${k}: ${v}x`);
  if (posLines.length) { L.push(''); L.push('Posição em que estava:'); L.push(...posLines); }
  L.push(''); L.push('Registros:');
  all.forEach(e => {
    const parts = [`${fFull(e.start)}`, e.label];
    if (e.position) parts.push(`posição: ${e.position}`);
    if (e.before) parts.push(`${e.before} na posição antes`);
    parts.push(e.end ? `ficou dormente ${human(dur(e))}` : 'ainda em andamento');
    if (e.relief) {
      parts.push(`aliviou/mudou de posição após ${human(e.relief - e.start)}`);
      if (e.end) parts.push(`voltou ao normal ${human(Math.max(0, e.end - e.relief))} depois`);
    }
    if (e.sens.length) parts.push(e.sens.join(', ').toLowerCase());
    if (e.notes) parts.push(`obs: ${e.notes}`);
    L.push('  - ' + parts.join(' | '));
  });
  return L.join('\n');
}

function csvText() {
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const sec = ms => (ms == null ? '' : Math.round(ms / 1000));
  const head = ['Início', 'Fim', 'Duração (s)', 'Região', 'Posição', 'Tempo na posição antes', 'Aliviou/mudou de posição em', 'Até aliviar (s)', 'Aliviar até normal (s)', 'Sensações', 'Notas'];
  const rows = rangeEps().slice().reverse().map(e => [
    fFull(e.start), e.end ? fFull(e.end) : '', e.end ? sec(dur(e)) : '', e.label, e.position || '', e.before || '',
    e.relief ? fFull(e.relief) : '', e.relief ? sec(e.relief - e.start) : '', e.relief && e.end ? sec(e.end - e.relief) : '',
    e.sens.join(', '), e.notes || '',
  ].map(q).join(';'));
  return '﻿' + [head.map(q).join(';'), ...rows].join('\r\n');
}

function download(name, text, type) {
  const blob = new Blob([text], { type });
  const file = new File([blob], name, { type });
  if (navigator.canShare && navigator.canShare({ files: [file] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
    navigator.share({ files: [file], title: name }).catch(() => {});
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

async function exportAction(kind) {
  const stamp = new Date().toISOString().slice(0, 10);
  if (kind === 'copy') {
    const txt = summaryText();
    try { await navigator.clipboard.writeText(txt); toast('Resumo copiado! Cole no WhatsApp ou e-mail'); }
    catch (_) { openText('Resumo para a consulta', txt); }
  } else if (kind === 'csv') download(`dormencia-${stamp}.csv`, csvText(), 'text/csv;charset=utf-8');
  else if (kind === 'backup') download(`dormencia-backup-${stamp}.json`, JSON.stringify({ app: 'dormencia', v: 1, episodes: state.episodes }, null, 1), 'application/json');
  else if (kind === 'restore') $('#fileIn').click();
}

/* =====================================================================
   Folha de detalhes (editar qualquer registro)
   ===================================================================== */
let sheetId = null;
const sheet = $('#sheet'), pn = $('#sheetPn');

function openSheet(id) { sheetId = id; renderSheet(); sheet.classList.add('on'); }
function closeSheet() { sheet.classList.remove('on'); sheetId = null; renderAll(); }
function openText(title, txt) {
  sheetId = null;
  pn.innerHTML = `<div class="gr"></div><h2>${esc(title)}</h2><p class="sub">Selecione e copie o texto abaixo.</p>
    <textarea class="pre" readonly>${esc(txt)}</textarea><div class="row"><button class="btn" data-s="close">Fechar</button></div>`;
  sheet.classList.add('on');
  const ta = pn.querySelector('textarea'); ta.focus(); ta.select();
}

function renderSheet() {
  const e = byId(sheetId);
  if (!e) { closeSheet(); return; }
  pn.innerHTML = `<div class="gr"></div>
    <h2>${esc(e.label)}</h2>
    <p class="sub">${e.end ? `Durou ${human(dur(e))}` : 'Em andamento'}${e.relief ? ` · aliviou após ${human(e.relief - e.start)}` : ''}</p>
    <div class="fld two">
      <div><label>Começou</label><input type="datetime-local" data-f="start" value="${toInput(e.start)}"></div>
      <div><label>Voltou ao normal</label>${e.end ? `<input type="datetime-local" data-f="end" value="${toInput(e.end)}">` : `<button class="btn ok" style="width:100%;font-size:14px;padding:12px" data-s="finish">Encerrar agora</button>`}</div>
    </div>
    <div class="fld"><label>Mudei de posição / aliviou em</label>
      <div class="inl"><input type="datetime-local" data-f="relief" value="${e.relief ? toInput(e.relief) : ''}"><button class="btn sm" data-s="reliefNow">Agora</button><button class="btn sm" data-s="reliefClear">Limpar</button></div></div>
    <div class="fld"><label>Posição</label><div class="chips">${POSITIONS.map(p => chip(p, e.position === p, `data-s="pos" data-v="${esc(p)}"`)).join('')}</div></div>
    <div class="fld"><label>Há quanto tempo estava nessa posição?</label><div class="chips">${BEFORE.map(p => chip(p, e.before === p, `data-s="before" data-v="${esc(p)}"`)).join('')}</div></div>
    <div class="fld"><label>O que sentiu</label><div class="chips">${SENSATIONS.map(p => chip(p, e.sens.includes(p), `data-s="sens" data-v="${esc(p)}"`)).join('')}</div></div>
    <div class="fld"><label>Observações</label><textarea data-f="notes" placeholder="Ex.: dormi de lado, braço embaixo do travesseiro…">${esc(e.notes)}</textarea></div>
    <div class="row"><button class="btn bad" data-s="del">Excluir</button><button class="btn" data-s="close">Fechar</button></div>`;
}

sheet.addEventListener('click', ev => {
  if (ev.target.classList.contains('bd')) { closeSheet(); return; }
  const b = ev.target.closest('[data-s]');
  if (!b) return;
  const s = b.dataset.s;
  if (s === 'close') { closeSheet(); return; }
  const e = byId(sheetId);
  if (!e) return;
  if (s === 'pos') e.position = e.position === b.dataset.v ? null : b.dataset.v;
  else if (s === 'before') e.before = e.before === b.dataset.v ? null : b.dataset.v;
  else if (s === 'sens') toggleIn(e.sens, b.dataset.v);
  else if (s === 'finish') e.end = Date.now();
  else if (s === 'reliefNow') e.relief = Date.now();
  else if (s === 'reliefClear') e.relief = null;
  else if (s === 'del') {
    if (!confirm('Excluir este registro?')) return;
    state.episodes = state.episodes.filter(x => x.id !== e.id);
    save(); closeSheet(); return;
  }
  save(); renderSheet();
});
sheet.addEventListener('change', ev => {
  const f = ev.target.dataset.f;
  const e = byId(sheetId);
  if (!f || !e) return;
  if (f === 'notes') { e.notes = ev.target.value.trim(); save(); return; }
  const t = fromInput(ev.target.value);
  if (f === 'relief' && !ev.target.value) e.relief = null;
  else if (t == null) { renderSheet(); return; }
  else {
    const next = { start: e.start, end: e.end, relief: e.relief, [f]: t };
    if (next.end && next.end < next.start) { toast('O fim não pode ser antes do início'); renderSheet(); return; }
    e[f] = t;
  }
  save(); renderSheet();
});

/* =====================================================================
   Avisos, abas, inicialização
   ===================================================================== */
let toastTimer = null;
function toast(text, actionLabel, fn) {
  $('#toastTx').textContent = text;
  const bt = $('#toastBt');
  bt.style.display = actionLabel ? '' : 'none';
  bt.textContent = actionLabel || '';
  bt.onclick = () => { $('#toast').classList.remove('on'); fn && fn(); };
  $('#toast').classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('on'), actionLabel ? 6500 : 3200);
}

function setTab(t) {
  state.tab = t;
  $('#vBody').classList.toggle('on', t === 'body');
  $('#vHist').classList.toggle('on', t === 'hist');
  $('#tabBody').classList.toggle('on', t === 'body');
  $('#tabHist').classList.toggle('on', t === 'hist');
  if (t === 'hist') renderHist(); else { resize(); view.dirty = true; }
}

function renderAll() {
  renderActive();
  syncPins();
  if (state.tab === 'hist') renderHist();
  if (sheet.classList.contains('on') && sheetId) renderSheet();
  view.dirty = true;
}

function boot() {
  load();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  const ok = initScene();
  if (ok) { bindGestures(); requestAnimationFrame(frame); }
  $('#tabBody').onclick = () => setTab('body');
  $('#tabHist').onclick = () => setTab('hist');
  $('#btnFlip').onclick = flip;
  $('#btnHeat').onclick = () => {
    state.heat = !state.heat;
    $('#btnHeat').classList.toggle('on', state.heat);
    $('#legend').classList.toggle('on', state.heat);
    view.dirty = true;
    if (state.heat && !state.episodes.length) toast('Ainda sem registros pra mostrar a frequência');
  };
  renderAll();
  setInterval(tick, 500);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); view.dirty = true; } });
}
boot();
