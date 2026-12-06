import * as T from './vendor/three.module.js';

// ---------- data ----------
const FL = window.FLOORS || {};
const N = 43247, SPACE = 33334, FH = 3, TW = 34;      // floors, space floor, metres per floor, tower width
const fy = f => (f - .5) * FH;                         // centre height of floor f
const FA = n => Math.round(n).toLocaleString('fa-IR');
const byFloor = {}; for (const [u, [f]] of Object.entries(FL)) byFloor[f] = u;
const EP = {4: 'قسمت ۴', 5: 'قسمت ۵', 9: 'قسمت ۹', 10: 'قسمت ۱۰'};
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sm = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const eio = x => { x = clamp(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const lerp = (a, b, t) => a + (b - a) * t;
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
await document.fonts.load('900 40px Vaz').catch(() => {});

// ---------- renderer ----------
const cv = document.getElementById('gl');
const r = new T.WebGLRenderer({canvas: cv, antialias: true, logarithmicDepthBuffer: true});
r.setPixelRatio(Math.min(devicePixelRatio, 2));
r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.outputColorSpace = T.SRGBColorSpace;
const s = new T.Scene();
const cam = new T.PerspectiveCamera(42, 1, .5, 3e7);
function resize() { const w = innerWidth, h = innerHeight; r.setSize(w, h, false); cam.aspect = w / h; cam.fov = w / h < .8 ? 48 : 38; cam.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
s.fog = new T.Fog('#dff0f6', 2000, 9000);
s.add(new T.HemisphereLight('#e4f3ff', '#7f9c5c', 1.9));
const sun = new T.DirectionalLight('#fff0d6', 2.4); sun.position.set(-.42, .78, .47); s.add(sun);
const MC = {}; const mat = (c, o = {}) => MC[c + JSON.stringify(o)] ||= new T.MeshStandardMaterial({color: c, roughness: .85, ...o});

// ---------- sky (follows camera, colour by altitude) ----------
const skyU = {top: {value: new T.Color()}, mid: {value: new T.Color()}, hor: {value: new T.Color()}};
const sky = new T.Mesh(new T.SphereGeometry(2e7, 32, 16), new T.ShaderMaterial({side: T.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'uniform vec3 top,mid,hor;varying vec3 vP;void main(){float h=vP.y;vec3 c=mix(hor,mid,smoothstep(-.02,.12,h));c=mix(c,top,smoothstep(.12,.8,h));if(h<-.02)c=hor*.85;gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}'}));
sky.renderOrder = -2; s.add(sky);
const starG = new T.BufferGeometry(); { const a = []; for (let i = 0; i < 2500; i++) { const u = rnd() * 2 - 1, th = rnd() * 6.283, q = Math.sqrt(1 - u * u); a.push(q * Math.cos(th) * 1.5e7, u * 1.5e7, q * Math.sin(th) * 1.5e7); } starG.setAttribute('position', new T.Float32BufferAttribute(a, 3)); }
const stars = new T.Points(starG, new T.PointsMaterial({color: '#fff', size: 2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false})); stars.renderOrder = -1; s.add(stars);
const SK = [ // altitude m, top, mid, horizon
  [0, '#3d97de', '#8fd1f2', '#e3f2f4'], [3000, '#2f7fd0', '#7cc0ec', '#d6ecf6'], [15000, '#173a7a', '#3f78c0', '#a9cff0'],
  [45000, '#060d26', '#13306b', '#5c93d6'], [100000, '#000004', '#040a1c', '#3a7bd5'], [140000, '#000', '#02040c', '#2f6cc4']];
const cA = new T.Color(), cB = new T.Color();
function skyAt(y) {
  let i = 0; while (i < SK.length - 2 && y > SK[i + 1][0]) i++;
  const t = sm((y - SK[i][0]) / (SK[i + 1][0] - SK[i][0]));
  ['top', 'mid', 'hor'].forEach((k, j) => skyU[k].value.copy(cA.set(SK[i][j + 1])).lerp(cB.set(SK[i + 1][j + 1]), t));
  stars.material.opacity = sm((y - 25000) / 50000);
  s.fog.color.copy(skyU.hor.value); s.fog.near = 1500 + y * .6; s.fog.far = 9000 + y * 4;
  sky.position.copy(cam.position); stars.position.copy(cam.position);
}

// ---------- earth + ground city ----------
const ER = 6371000;
const earth = new T.Mesh(new T.SphereGeometry(ER, 96, 64), new T.MeshStandardMaterial({color: '#4f8fc9', roughness: 1, fog: false}));
earth.position.y = -ER - 2; s.add(earth);
const atm = new T.Mesh(new T.SphereGeometry(ER * 1.012, 96, 64), new T.ShaderMaterial({side: T.BackSide, transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending,
  vertexShader: 'varying vec3 vN;varying vec3 vW;void main(){vN=normalize(normalMatrix*normal);vec4 w=modelViewMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*w;}',
  fragmentShader: 'varying vec3 vN;varying vec3 vW;void main(){float f=pow(1.-abs(dot(normalize(-vW),vN)),5.);gl_FragColor=vec4(vec3(.35,.65,1.)*f*1.3,f);}'}));
atm.position.copy(earth.position); s.add(atm);
const grass = new T.Mesh(new T.CircleGeometry(22000, 64), mat('#8bc463', {roughness: 1})); grass.rotation.x = -Math.PI / 2; s.add(grass);
const city = new T.Group(); s.add(city);
const box = new T.BoxGeometry(1, 1, 1); box.translate(0, .5, 0);
const PAL = ['#f6d98a', '#f4b98f', '#b8dda4', '#a9cdea', '#f2b3b8', '#cbb9e6', '#f7efe0'];
{ // pastel blocks + trees around the tower
  const n = 900, im = new T.InstancedMesh(box, mat('#fff', {roughness: .9}), n), d = new T.Object3D(), c = new T.Color();
  for (let i = 0; i < n; i++) { let x, z; do { x = (rnd() - .5) * 3200; z = (rnd() - .5) * 3200; } while (Math.hypot(x, z) < 260);
    const h = 12 + rnd() * rnd() * 70, w = 16 + rnd() * 18; d.position.set(Math.round(x / 40) * 40, 0, Math.round(z / 40) * 40); d.scale.set(w, h, w * (.7 + rnd() * .5)); d.updateMatrix(); im.setMatrixAt(i, d.matrix); im.setColorAt(i, c.set(PAL[i % PAL.length])); }
  city.add(im);
  const tn = 700, tr = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), new T.MeshStandardMaterial({color: '#5aa04a', flatShading: true, roughness: 1}), tn);
  for (let i = 0; i < tn; i++) { let x, z; do { x = (rnd() - .5) * 2600; z = (rnd() - .5) * 2600; } while (Math.hypot(x, z) < 220); const k = 5 + rnd() * 5; d.position.set(x, k * .9, z); d.scale.set(k, k * 1.2, k); d.updateMatrix(); tr.setMatrixAt(i, d.matrix); }
  city.add(tr);
  // ring of low-poly hills (as in the videos)
  const hills = new T.InstancedMesh(new T.ConeGeometry(1, 1, 5), new T.MeshStandardMaterial({color: '#a3b3a0', flatShading: true, roughness: 1}), 60);
  for (let i = 0; i < 60; i++) { const a = i / 60 * 6.283 + rnd() * .05, R = 5200 + rnd() * 1500, h = 500 + rnd() * 900; d.position.set(Math.cos(a) * R, h / 2, Math.sin(a) * R); d.scale.set(h * 1.4, h, h * 1.4); d.rotation.y = rnd() * 6; d.updateMatrix(); hills.setMatrixAt(i, d.matrix); }
  city.add(hills);
}
// Milad-like tower (435 m) as the first landmark
{ const g = new T.Group(); g.position.set(-520, 0, -380); city.add(g);
  const sh = new T.Mesh(new T.CylinderGeometry(7, 14, 315, 12), mat('#c9ced6')); sh.position.y = 157; g.add(sh);
  const pod = new T.Mesh(new T.SphereGeometry(30, 20, 12), mat('#8fa3bd')); pod.scale.y = .7; pod.position.y = 300; g.add(pod);
  const ant = new T.Mesh(new T.CylinderGeometry(1.5, 3, 120, 8), mat('#e8ecf1')); ant.position.y = 375; g.add(ant); }

// ---------- the tower ----------
function floorTex() { // 8 floors per tile, pastel bands + windows (the videos' look)
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const d = c.getContext('2d');
  for (let k = 0; k < 8; k++) { const y = k * 64; d.fillStyle = PAL[(k * 3) % 6]; d.fillRect(0, y, 256, 64); d.fillStyle = '#00000022'; d.fillRect(0, y + 58, 256, 6);
    for (let w = 0; w < 5; w++) { d.fillStyle = (k * 5 + w) % 7 === 3 ? '#ffe7a1' : '#2b3d63'; d.fillRect(14 + w * 49, y + 14, 34, 34); } }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = r.capabilities.getMaxAnisotropy(); t.repeat.set(1, N / 8); return t;
}
const tower = new T.Mesh(new T.BoxGeometry(TW, N * FH, TW), new T.MeshStandardMaterial({map: floorTex(), roughness: .8}));
tower.position.y = N * FH / 2; s.add(tower);
const crown = new T.Mesh(new T.CylinderGeometry(.6, 4, 60, 8), mat('#e8ecf1', {emissive: '#ff4d6d', emissiveIntensity: .2})); crown.position.y = N * FH + 30; s.add(crown);
// space line ring at 100 km
const ring = new T.Mesh(new T.TorusGeometry(95, 2.2, 8, 96), new T.MeshBasicMaterial({color: '#ff7ad9', fog: false})); ring.rotation.x = Math.PI / 2; ring.position.y = fy(SPACE); s.add(ring);

// ---------- text sprites ----------
function pill(lines, {bg = '#0f1d3d', fg = ['#ffd23f', '#ffffff'], sz = [92, 58], pad = 44} = {}) {
  const c = document.createElement('canvas'), d = c.getContext('2d');
  const font = i => `900 ${sz[i]}px Vaz`;
  let w = 0; lines.forEach((t, i) => { d.font = font(i); w = Math.max(w, d.measureText(t).width); });
  c.width = Math.ceil(w + pad * 2); c.height = Math.ceil(sz.slice(0, lines.length).reduce((a, b) => a + b * 1.25, 0) + pad * 1.1);
  d.fillStyle = bg; d.beginPath(); d.roundRect(0, 0, c.width, c.height, 46); d.fill();
  let y = pad * .55; lines.forEach((t, i) => { d.font = font(i); d.fillStyle = fg[i]; d.textAlign = 'center'; d.textBaseline = 'top'; d.direction = /^@?[a-z0-9_.]/i.test(t) && !/[؀-ۿ]/.test(t) ? 'ltr' : 'rtl'; d.fillText(t, c.width / 2, y); y += sz[i] * 1.25; });
  const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 8;
  const sp = new T.Sprite(new T.SpriteMaterial({map: tx, depthTest: false, fog: false, transparent: true})); sp.renderOrder = 5; sp.userData.ar = c.width / c.height; return sp;
}
const sized = (sp, h) => { sp.scale.set(h * sp.userData.ar, h, 1); return sp; };
const spaceLbl = sized(pill(['🚀 مرز فضا', '۱۰۰ کیلومتر'], {bg: '#ff7ad9', fg: ['#1a0016', '#2a0022']}), 22); spaceLbl.position.set(0, fy(SPACE) + 40, 0); s.add(spaceLbl);

// clouds band (~2–3 km) and a plane at 11 km
const clouds = new T.Group(); s.add(clouds);
{ const g = new T.IcosahedronGeometry(1, 1), m = new T.MeshStandardMaterial({color: '#fff', emissive: '#e8f1ff', emissiveIntensity: .55, roughness: 1, flatShading: true, transparent: true, opacity: .95});
  for (let i = 0; i < 90; i++) { const cl = new T.Group(); const a = rnd() * 6.283, R = 150 + rnd() * 2600; cl.position.set(Math.cos(a) * R, 2000 + rnd() * 900, Math.sin(a) * R);
    for (let k = 0; k < 5; k++) { const b = new T.Mesh(g, m); const q = 40 + rnd() * 50; b.scale.set(q * 1.6, q, q); b.position.set((rnd() - .5) * 160, (rnd() - .5) * 30, (rnd() - .5) * 90); cl.add(b); } clouds.add(cl); } }
const plane = new T.Group(); s.add(plane);
{ plane.add(new T.Mesh(new T.CylinderGeometry(4, 3, 60, 10).rotateZ(Math.PI / 2), mat('#f4f6fa')));
  const wing = new T.Mesh(new T.BoxGeometry(14, 1.2, 70), mat('#dfe5ee')); plane.add(wing);
  const tail = new T.Mesh(new T.BoxGeometry(10, 16, 1.2), mat('#ff5a5f')); tail.position.set(-26, 8, 0); plane.add(tail); }

// ---------- your floor ----------
const you = new T.Group(); s.add(you);
const slab = new T.Mesh(new T.BoxGeometry(TW + 1.4, FH * .96, TW + 1.4), new T.MeshStandardMaterial({color: '#ffd23f', emissive: '#ffb800', emissiveIntensity: 1.1, roughness: .5}));
you.add(slab);
const halo = new T.Sprite(new T.SpriteMaterial({map: (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const d = c.getContext('2d'); const g = d.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, '#ffd23fcc'); g.addColorStop(1, '#ffd23f00'); d.fillStyle = g; d.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); })(), blending: T.AdditiveBlending, depthWrite: false, fog: false, transparent: true}));
halo.scale.set(120, 40, 1); you.add(halo);
let plates = []; you.visible = false;
function setYou(f, user, found) {
  plates.forEach(p => s.remove(p)); plates = [];
  you.position.y = fy(f); you.visible = true; slab.material.color.set(found ? '#ffd23f' : '#ffffff'); slab.material.opacity = found ? 1 : .5; slab.material.transparent = !found;
  const main = sized(pill(found ? ['@' + user, 'طبقهٔ ' + FA(f)] : ['جای تو اینجاست!', '@' + user], {fg: found ? ['#ffffff', '#ffd23f'] : ['#ffd23f', '#ffffff'], sz: found ? [64, 96] : [80, 60]}), 7.5);
  main.userData.main = true; main.center.set(.5, 0); plates.push(main);
  for (let k = -4; k <= 4; k++) { const g = f + k; if (!k || !byFloor[g]) continue;
    const p = sized(pill(['@' + byFloor[g]], {bg: '#ffffffee', fg: ['#101828'], sz: [54], pad: 26}), 1.9);
    p.userData.k = k; p.material.opacity = 1 - Math.abs(k) * .17; plates.push(p); }
  plates.forEach(p => s.add(p));
}

// ---------- camera choreography ----------
let mode = 'idle', t0 = performance.now(), ride = null, ang = .7;
const camLook = new T.Vector3();
function place(y, dist, a, lookY) { cam.position.set(Math.sin(a) * dist, y, Math.cos(a) * dist); camLook.set(0, lookY, 0); cam.lookAt(camLook); }
const LM = [[145, '🗼 از برج میلاد رد شدی'], [700, '☁️ رسیدی به ابرها'], [2950, '🏔 بالاتر از قلهٔ اورست!'], [3670, '✈️ از هواپیماها هم بالاتری'], [8333, '🌍 لایهٔ ازن'], [SPACE, '🚀 وارد فضا شدی!']];
const toastEl = document.getElementById('toast'); let toastT;
function toast(m) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), 1300); }
const hudA = document.getElementById('hudA'), hudB = document.getElementById('hudB'), hudT = document.getElementById('hudT');
function startRide(f) {
  const from = mode === 'idle' ? 1 : (ride ? ride.f1 : 1);
  const dur = 3.2 + 3.2 * Math.min(1, Math.log10(Math.abs(f - from) + 10) / 4.6);
  ride = {f0: from, f1: f, t: performance.now(), dur: dur * 1000, a0: ang, lm: LM.filter(l => l[0] > Math.min(from, f) && l[0] <= Math.max(from, f)).map(l => [...l, false])};
  if (f < from) ride.lm.reverse();
  mode = 'ride'; hudT.textContent = 'آسانسور · طبقه';
}
const AT = parseFloat(new URLSearchParams(location.search).get('at'));
function frame(now) {
  if (AT >= 0 && ride) now = ride.t + AT * 1000;
  const e = (now - t0) / 1000; let y;
  plane.position.set(Math.cos(e * .05) * 900, 11000, Math.sin(e * .05) * 900); plane.rotation.y = -e * .05;
  if (mode === 'idle') { ang = .7 + e * .05; y = 18; place(18, 150, ang, 320 + Math.sin(e * .3) * 40); }
  else if (mode === 'ride') {
    const p = clamp((now - ride.t) / ride.dur), q = eio(p);
    const L0 = Math.log(fy(ride.f0) + 30), L1 = Math.log(fy(ride.f1) + 30); y = Math.exp(lerp(L0, L1, q)) - 30;
    const f = clamp(Math.round(y / FH + .5), 1, N + 1); hudA.textContent = FA(f); hudB.textContent = (y < 1000 ? FA(y) + ' متر' : (y / 1000).toLocaleString('fa-IR', {maximumFractionDigits: 1}) + ' کیلومتر') + ' بالای زمین';
    ang = ride.a0 + q * 2.4; const dist = 105 + 260 * Math.sin(Math.PI * q) + 60 * (1 - q) * (ride.f0 === 1 ? 1 : 0);
    place(y + 6 * Math.sin(Math.PI * q), dist, ang, y);
    for (const l of ride.lm) if (!l[2] && (ride.f1 > ride.f0 ? y >= l[0] * FH : y <= l[0] * FH)) { l[2] = true; toast(l[1]); }
    if (p >= 1) { mode = 'arrived'; ride.t2 = ride.t + ride.dur; showSheet(); }
  } else { // arrived: slow orbit around your floor
    const k = (now - ride.t2) / 1000; y = fy(ride.f1); ang = ride.a0 + 2.4 + Math.sin(k * .25) * .35; place(y + 6 + Math.sin(k * .5) * 1.5, 105, ang, y + 4);
    slab.material.emissiveIntensity = .9 + .4 * Math.sin(k * 3); halo.material.opacity = .7 + .3 * Math.sin(k * 3);
  }
  // plates sit on the tower face that looks at the camera
  const fx = Math.sin(ang), fz = Math.cos(ang), rx = Math.cos(ang), rz = -Math.sin(ang);
  for (const p of plates) { if (p.userData.main) { const o = TW / 2 - p.scale.x / 2 - 1; p.position.set(fx * (TW / 2 + 3) + rx * o, you.position.y + 2.2, fz * (TW / 2 + 3) + rz * o); }
    else { const o = TW / 2 - p.scale.x / 2 - 1; p.position.set(fx * (TW / 2 + 2) - rx * o, you.position.y + p.userData.k * FH, fz * (TW / 2 + 2) - rz * o); } }
  spaceLbl.visible = Math.abs(cam.position.y - fy(SPACE)) > 250 || mode === 'ride';
  skyAt(cam.position.y);
  city.visible = cam.position.y < 40000; clouds.visible = cam.position.y < 60000;
  r.render(s, cam); requestAnimationFrame(frame);
}

// ---------- UI ----------
const sheet = document.getElementById('sheet'), title = document.getElementById('title'), bottom = document.getElementById('bottom');
let cur = null;
const esc = x => x.replace(/[<>&"']/g, '');
function go(raw, push = true) {
  const u = esc(raw.trim().replace(/^@/, '').replace(/\s/g, '').toLowerCase()); if (!u) return;
  const hit = FL[u]; cur = {u, hit};
  title.classList.add('hide'); bottom.classList.add('hide'); sheet.classList.add('hide');
  document.getElementById('q').blur();
  const f = hit ? hit[0] : N + 1; setYou(f, u, !!hit); startRide(f);
  if (push) history.replaceState(null, '', '?u=' + encodeURIComponent(u));
}
function showSheet() {
  const {u, hit} = cur; hudT.textContent = 'برج کامنت‌ها';
  if (!hit) {
    hudA.textContent = 'طبقهٔ ' + FA(N + 1); hudB.textContent = 'هنوز ساخته نشده';
    sheet.innerHTML = `<div class="h">@${u}</div><div class="msg">هنوز طبقه نداری 😢</div><div class="chips"><span class="chip y">طبقهٔ بعدی: ${FA(N + 1)}</span><span class="chip">قسمت بعد ساخته می‌شه</span></div>
      <div class="nb">زیر آخرین قسمت «برج» یه کامنت بذار؛ توی قسمت بعد یه طبقه به اسم تو اضافه می‌شه. (اگه قبلاً کامنت گذاشتی، آیدیت رو دقیق بنویس.)</div>
      <div class="btns"><a class="b1" href="https://www.instagram.com/commentexperience/" target="_blank" rel="noopener">برو کامنت بذار</a><button class="b2" id="again">یه آیدی دیگه</button></div>`;
  } else {
    const [f, ep] = hit, m = f * FH, km = m / 1000;
    hudA.textContent = 'طبقهٔ ' + FA(f); hudB.textContent = (m < 1000 ? FA(m) + ' متر' : km.toLocaleString('fa-IR', {maximumFractionDigits: 1}) + ' کیلومتر') + ' بالای زمین';
    const chips = [`<span class="chip y">${EP[ep] || 'قسمت ' + FA(ep)}</span>`];
    chips.push(f === SPACE ? '<span class="chip">🚀 خودِ طبقهٔ مرز فضا!</span>' : f > SPACE ? `<span class="chip">🚀 توی فضا · ${FA(f - SPACE)} طبقه بالای مرز</span>` : `<span class="chip">تا فضا ${FA(SPACE - f)} طبقه</span>`);
    const past = LM.filter(l => l[0] <= f && l[0] !== SPACE).length; if (past) chips.push(`<span class="chip">بالاتر از ${['برج میلاد', 'ابرها', 'اورست', 'هواپیماها', 'لایهٔ ازن'][past - 1]}</span>`);
    const nb = [f - 1, f + 1].filter(x => byFloor[x]).map(x => `<span>@${byFloor[x]}</span>`).join(' و ');
    sheet.innerHTML = `<div class="h">@${u}</div><div class="f">طبقهٔ ${FA(f)}</div><div class="chips">${chips.join('')}</div>
      ${nb ? `<div class="nb">همسایه‌هات: ${nb}</div>` : ''}
      <div class="btns"><button class="b1" id="share">اشتراک بذار 📤</button><button class="b2" id="again">یه آیدی دیگه</button></div>`;
  }
  sheet.classList.remove('hide');
  document.getElementById('again').onclick = () => { sheet.classList.add('hide'); bottom.classList.remove('hide'); const q = document.getElementById('q'); q.value = ''; q.focus(); };
  const sh = document.getElementById('share');
  if (sh) sh.onclick = async () => { const url = location.origin + location.pathname + '?u=' + encodeURIComponent(u), text = `طبقهٔ من توی برج کامنت‌ها: ${FA(hit[0])} 🏙`;
    try { if (navigator.share) await navigator.share({title: 'طبقهٔ من کجاست؟', text, url}); else { await navigator.clipboard.writeText(text + '\n' + url); sh.textContent = 'لینک کپی شد ✓'; } } catch (e) {} };
}
document.getElementById('f').onsubmit = ev => { ev.preventDefault(); go(document.getElementById('q').value); };
requestAnimationFrame(frame);
const ld = document.getElementById('load'); ld.style.opacity = 0; setTimeout(() => ld.remove(), 700);
const qp = new URLSearchParams(location.search).get('u'); if (qp) { document.getElementById('q').value = qp; setTimeout(() => go(qp, false), AT >= 0 ? 0 : 900); }
window.__go = go;
