// Lanternmere scenery: layered parallax hills, pines, dock, angler and fish portraits.
// Everything is drawn with canvas paths — the game ships no image files at all.
export const W = 1280, H = 720, WATER_Y = 432;
export const DOCK_END = 308, ANGLER_X = 198;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function hexRgb(hex) { const n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
export function mix(a, b, t) {
  const A = hexRgb(a), B = hexRgb(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
}
export function rgba(hex, alpha) { const [r, g, b] = hexRgb(hex); return `rgba(${r},${g},${b},${alpha})`; }

// Keyframed day: dawn -> morning -> gold afternoon -> ember dusk -> lantern night.
const DAY_KEYS = [
  { t: 0.00, skyTop:'#5d7fb8', skyMid:'#e8a37c', skyLow:'#ffd9a0', sun:'#fff0c0', sunY:150, far:'#6d7fa8', near:'#44557c', tree:'#2c3a5c', wTop:'#7fa3b8', wDeep:'#33566e', dark:.25 },
  { t: 0.22, skyTop:'#6fb2dd', skyMid:'#bfe0ea', skyLow:'#fdf3d0', sun:'#fff8d8', sunY:84,  far:'#7fa38e', near:'#4d7a63', tree:'#2e5a44', wTop:'#7fc4c9', wDeep:'#2c6a7a', dark:0 },
  { t: 0.48, skyTop:'#5f9fd0', skyMid:'#c9dfc9', skyLow:'#ffe9b0', sun:'#fff3c0', sunY:110, far:'#72937e', near:'#456e57', tree:'#274e3c', wTop:'#74b8b4', wDeep:'#265e66', dark:.05 },
  { t: 0.70, skyTop:'#4a4a86', skyMid:'#c65f6e', skyLow:'#ffb26b', sun:'#ffd28a', sunY:300, far:'#5c557e', near:'#3c3a5e', tree:'#232244', wTop:'#8a7a9a', wDeep:'#2c3358', dark:.45 },
  { t: 0.86, skyTop:'#141d3d', skyMid:'#2c3860', skyLow:'#6a5570', sun:'#f4ecd2', sunY:120, far:'#27304e', near:'#1a2338', tree:'#101828', wTop:'#3c4d6e', wDeep:'#141f36', dark:.9 },
  { t: 1.00, skyTop:'#0e1630', skyMid:'#22304f', skyLow:'#4a4460', sun:'#f4ecd2', sunY:96,  far:'#202942', near:'#151e30', tree:'#0c1322', wTop:'#32435f', wDeep:'#101a2c', dark:1 },
];
export function paletteAt(t) {
  t = clamp(t, 0, 1);
  let i = 0; while (i < DAY_KEYS.length - 2 && t > DAY_KEYS[i + 1].t) i++;
  const a = DAY_KEYS[i], b = DAY_KEYS[i + 1], f = clamp((t - a.t) / (b.t - a.t), 0, 1);
  const out = { dark: a.dark + (b.dark - a.dark) * f, sunY: a.sunY + (b.sunY - a.sunY) * f };
  for (const k of ['skyTop','skyMid','skyLow','sun','far','near','tree','wTop','wDeep']) out[k] = mix(a[k], b[k], f);
  return out;
}

// Deterministic scatter so trees, stars and reeds never swim between frames.
// The seed is hashed and warmed up so neighbouring seeds scatter independently
// (a raw LCG seeded by index lines lilies and reeds up in diagonal rows).
function seeded(n) {
  let s = (Math.imul(n + 1, 2654435761) ^ Math.imul(n + 7, 40503)) >>> 0;
  const next = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; s ^= s >>> 13; return (s >>> 0) / 4294967296; };
  next(); next(); next();
  return next;
}
const STARS = Array.from({ length: 130 }, (_, i) => { const r = seeded(i + 7); return { x: r() * W, y: r() * 330, r: .6 + r() * 1.5, tw: r() * 6.28 }; });
const PINES_FAR = Array.from({ length: 46 }, (_, i) => { const r = seeded(i + 101); return { x: r() * W, s: .55 + r() * .8 }; });
const PINES_NEAR = Array.from({ length: 30 }, (_, i) => { const r = seeded(i + 401); return { x: 330 + r() * 950, s: .8 + r() * 1.15 }; });
const REEDS = Array.from({ length: 60 }, (_, i) => { const r = seeded(i + 801); return { x: 318 + r() * 940, h: 26 + r() * 46, lean: (r() - .5) * 10, ph: r() * 6.28 }; });
const LILIES = Array.from({ length: 14 }, (_, i) => { const r = seeded(i + 1201); return { x: 380 + r() * 830, y: WATER_Y + 26 + r() * 150, s: 14 + r() * 26, flower: r() > .62 }; });

function pine(ctx, x, baseY, s, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x - 2.2 * s, baseY - 14 * s, 4.4 * s, 14 * s);
  for (let i = 0; i < 3; i++) {
    const wdt = (30 - i * 7) * s, y = baseY - (10 + i * 20) * s;
    ctx.beginPath(); ctx.moveTo(x - wdt / 2, y); ctx.lineTo(x + wdt / 2, y); ctx.lineTo(x, y - 30 * s); ctx.closePath(); ctx.fill();
  }
}
function hillPath(ctx, baseY, amp, seed, color) {
  const r = seeded(seed); const pts = [];
  for (let x = -40; x <= W + 40; x += 90) pts.push([x, baseY - r() * amp]);
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(-40, WATER_Y + 4);
  pts.forEach(([x, y], i) => { if (!i) ctx.lineTo(x, y); else { const [px, py] = pts[i - 1]; ctx.quadraticCurveTo(px + 45, py, x, y); } });
  ctx.lineTo(W + 40, WATER_Y + 4); ctx.closePath(); ctx.fill();
}

export function drawSkyAndHills(ctx, pal, time, weather, wind) {
  const sky = ctx.createLinearGradient(0, 0, 0, WATER_Y);
  sky.addColorStop(0, pal.skyTop); sky.addColorStop(.62, pal.skyMid); sky.addColorStop(1, pal.skyLow);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, WATER_Y);
  if (pal.dark > .35) for (const s of STARS) {
    ctx.globalAlpha = (pal.dark - .3) * (.55 + .45 * Math.sin(time * 2 + s.tw));
    ctx.fillStyle = '#fff6da'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Sun by day, moon by night: one disc travelling the same arc.
  const sunX = 240 + 800 * clamp((pal.sunY - 80) / 230, 0, 1) * .4 + 420 * (1 - pal.dark);
  const glow = ctx.createRadialGradient(sunX, pal.sunY, 4, sunX, pal.sunY, 150);
  glow.addColorStop(0, rgba('#ffe9b0', .75 - pal.dark * .3)); glow.addColorStop(1, 'rgba(255,233,176,0)');
  ctx.fillStyle = glow; ctx.fillRect(sunX - 160, pal.sunY - 160, 320, 320);
  ctx.fillStyle = pal.sun; ctx.beginPath(); ctx.arc(sunX, pal.sunY, pal.dark > .7 ? 27 : 34, 0, 6.29); ctx.fill();
  if (pal.dark > .7) { ctx.fillStyle = pal.skyTop; ctx.beginPath(); ctx.arc(sunX + 13, pal.sunY - 7, 23, 0, 6.29); ctx.fill(); }
  // Drifting clouds, hurried along by the wind.
  ctx.fillStyle = rgba('#ffffff', .34 - pal.dark * .22);
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 263 + time * (7 + wind * 16)) % (W + 340)) - 170, cy = 56 + (i % 3) * 44, s = .8 + (i % 4) * .22;
    for (const [dx, dy, r] of [[0,0,34],[-34,8,24],[36,7,26],[4,-14,26]]) {
      ctx.beginPath(); ctx.ellipse(cx + dx * s, cy + dy * s, r * s * 1.5, r * s * .55, 0, 0, 6.29); ctx.fill();
    }
  }
  if (weather === 'rain') { ctx.fillStyle = 'rgba(40,50,80,.28)'; ctx.fillRect(0, 0, W, WATER_Y); }
  hillPath(ctx, WATER_Y - 96, 118, 31, pal.far);
  for (const p of PINES_FAR) pine(ctx, p.x, WATER_Y - 62 - (p.x % 37), p.s, pal.far);
  hillPath(ctx, WATER_Y - 34, 66, 77, pal.near);
  for (const p of PINES_NEAR) pine(ctx, p.x, WATER_Y - 4, p.s, pal.tree);
  // A tiny far-shore cabin with one lit window: somebody else also fishes late.
  ctx.fillStyle = pal.tree; ctx.fillRect(1052, WATER_Y - 58, 64, 40);
  ctx.beginPath(); ctx.moveTo(1044, WATER_Y - 58); ctx.lineTo(1084, WATER_Y - 84); ctx.lineTo(1124, WATER_Y - 58); ctx.closePath(); ctx.fill();
  ctx.fillStyle = rgba('#ffca7a', .35 + pal.dark * .65); ctx.fillRect(1076, WATER_Y - 44, 13, 15);
}

export function drawWater(ctx, pal, time, lanternLevel) {
  const water = ctx.createLinearGradient(0, WATER_Y, 0, H);
  water.addColorStop(0, pal.wTop); water.addColorStop(.35, pal.wDeep); water.addColorStop(1, mix('#0a1626', '#12303e', 1 - pal.dark));
  ctx.fillStyle = water; ctx.fillRect(0, WATER_Y, W, H - WATER_Y);
  // Sun / moon glitter path.
  ctx.save(); ctx.globalAlpha = .16 + (1 - pal.dark) * .12; ctx.fillStyle = '#ffe9b0';
  for (let i = 0; i < 46; i++) {
    const y = WATER_Y + 8 + i * 6.1, wdt = 26 + i * 2.6 + Math.sin(time * 2.2 + i * 1.7) * 14;
    ctx.fillRect(880 - wdt / 2 + Math.sin(i * 2.3 + time) * 16, y, wdt, 2.4);
  }
  ctx.restore();
  // Slow surface shimmer lines.
  ctx.strokeStyle = rgba('#ffffff', .13); ctx.lineWidth = 1.6;
  for (let i = 0; i < 26; i++) {
    const y = WATER_Y + 12 + i * 10.6, off = Math.sin(time * .8 + i * 1.9) * 26;
    ctx.beginPath();
    for (let x = 330; x < W; x += 64) ctx.lineTo(x + off, y + Math.sin(x * .02 + time * 1.6 + i) * 1.8);
    ctx.stroke();
  }
  for (const l of LILIES) {
    ctx.fillStyle = rgba('#2e6b4f', .85 - pal.dark * .3);
    ctx.beginPath(); ctx.ellipse(l.x, l.y + Math.sin(time + l.x) * 1.6, l.s, l.s * .34, 0, .35, 5.9); ctx.fill();
    if (l.flower) { ctx.fillStyle = '#f2a7bb'; ctx.beginPath(); ctx.arc(l.x + 4, l.y - 4, 5, 0, 6.29); ctx.fill(); }
  }
  // Reeds along the near bank.
  ctx.strokeStyle = mix('#2e5a44', '#101828', pal.dark); ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (const r of REEDS) {
    const sway = Math.sin(time * 1.3 + r.ph) * 4;
    ctx.beginPath(); ctx.moveTo(r.x, WATER_Y + 16);
    ctx.quadraticCurveTo(r.x + r.lean, WATER_Y + 16 - r.h * .6, r.x + r.lean + sway, WATER_Y + 16 - r.h); ctx.stroke();
  }
  if (lanternLevel > 0 && pal.dark > .25) {
    const halo = ctx.createRadialGradient(128, WATER_Y - 96, 6, 128, WATER_Y - 96, 150 + lanternLevel * 70);
    halo.addColorStop(0, rgba('#ffca7a', .34 * pal.dark)); halo.addColorStop(1, 'rgba(255,202,122,0)');
    ctx.fillStyle = halo; ctx.fillRect(0, WATER_Y - 330, 560, 420);
  }
}

export function drawDockAndAngler(ctx, pal, time, rodAngle, bend, lanternLevel, reeling) {
  // Dock planks and posts.
  ctx.fillStyle = mix('#7a5a3c', '#2c2118', pal.dark);
  ctx.fillRect(0, WATER_Y - 4, DOCK_END, 13);
  ctx.fillStyle = mix('#8f6c47', '#382a1e', pal.dark);
  for (let x = 4; x < DOCK_END; x += 34) ctx.fillRect(x, WATER_Y - 4, 29, 5);
  ctx.fillStyle = mix('#5d442c', '#211810', pal.dark);
  for (const x of [26, 150, 282]) ctx.fillRect(x, WATER_Y + 6, 13, 86);
  // Bucket, tackle box and a patient cat silhouette.
  ctx.fillStyle = mix('#4e6e7e', '#1d2c38', pal.dark);
  ctx.beginPath(); ctx.moveTo(96, WATER_Y - 30); ctx.lineTo(128, WATER_Y - 30); ctx.lineTo(123, WATER_Y - 4); ctx.lineTo(101, WATER_Y - 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = mix('#9a4a3a', '#3c1f18', pal.dark); ctx.fillRect(238, WATER_Y - 24, 46, 20);
  ctx.fillStyle = mix('#c9a86a', '#54432a', pal.dark); ctx.fillRect(254, WATER_Y - 30, 14, 7);
  const catY = WATER_Y - 4, tail = Math.sin(time * 1.8) * 7;
  ctx.fillStyle = mix('#33302e', '#0d0d12', pal.dark);
  ctx.beginPath(); ctx.ellipse(66, catY - 11, 17, 12, 0, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(80, catY - 24, 9, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.moveTo(74, catY - 31); ctx.lineTo(76, catY - 40); ctx.lineTo(80, catY - 32); ctx.moveTo(82, catY - 32); ctx.lineTo(87, catY - 40); ctx.lineTo(88, catY - 30); ctx.fill();
  ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(50, catY - 8); ctx.quadraticCurveTo(34, catY - 16, 36 + tail, catY - 34); ctx.stroke();
  // Lantern post.
  ctx.fillStyle = mix('#4a3826', '#1a130c', pal.dark); ctx.fillRect(122, WATER_Y - 112, 7, 108);
  ctx.fillRect(122, WATER_Y - 112, 26, 6);
  const lit = lanternLevel > 0;
  ctx.fillStyle = lit ? '#ffca7a' : mix('#6a7a84', '#2a343c', pal.dark);
  ctx.fillRect(140, WATER_Y - 104, 15, 20);
  ctx.strokeStyle = '#2c2118'; ctx.lineWidth = 2; ctx.strokeRect(140, WATER_Y - 104, 15, 20);
  if (lit) { ctx.fillStyle = rgba('#ffe9b0', .5 + Math.sin(time * 9) * .12); ctx.beginPath(); ctx.arc(147, WATER_Y - 94, 6, 0, 6.29); ctx.fill(); }
  // The angler: coat, scarf, wide hat, boots. Leans back as the line strains.
  const lean = bend * 7, ax = ANGLER_X - lean, feetY = WATER_Y - 4;
  ctx.strokeStyle = mix('#3a4a5e', '#141c28', pal.dark); ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ax, feetY - 52); ctx.lineTo(ax - 13, feetY - 2); ctx.moveTo(ax, feetY - 52); ctx.lineTo(ax + 15, feetY - 2); ctx.stroke();
  ctx.fillStyle = mix('#2c2118', '#0e0a06', pal.dark);
  ctx.fillRect(ax - 22, feetY - 6, 17, 6); ctx.fillRect(ax + 8, feetY - 6, 18, 6);
  ctx.fillStyle = mix('#b8563c', '#4c2418', pal.dark);
  ctx.beginPath(); ctx.moveTo(ax - 17, feetY - 46); ctx.quadraticCurveTo(ax - 20, feetY - 102, ax, feetY - 108);
  ctx.quadraticCurveTo(ax + 20, feetY - 102, ax + 17, feetY - 46); ctx.closePath(); ctx.fill();
  ctx.fillStyle = mix('#e8b88a', '#7a5a40', pal.dark);
  ctx.beginPath(); ctx.arc(ax + 2, feetY - 120, 13, 0, 6.29); ctx.fill();
  ctx.fillStyle = mix('#d9a441', '#6a4c1c', pal.dark);
  ctx.beginPath(); ctx.ellipse(ax + 2, feetY - 128, 25, 6, -.06, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.ellipse(ax + 2, feetY - 134, 14, 9, 0, 3.14, 6.29); ctx.fill();
  ctx.strokeStyle = mix('#e8d9a0', '#6a5c34', pal.dark); ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(ax - 8, feetY - 106); ctx.quadraticCurveTo(ax - 26, feetY - 88 + Math.sin(time * 2) * 3, ax - 30, feetY - 70); ctx.stroke();
  // Arms to the rod grip; the far hand cranks when reeling.
  const grip = { x: ax + 30, y: feetY - 88 };
  ctx.strokeStyle = mix('#a04a32', '#42200f', pal.dark); ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(ax + 12, feetY - 98); ctx.lineTo(grip.x, grip.y); ctx.stroke();
  const crank = reeling ? time * 14 : .8;
  ctx.beginPath(); ctx.moveTo(ax + 10, feetY - 92);
  ctx.lineTo(grip.x - 8 + Math.cos(crank) * 7, grip.y + 13 + Math.sin(crank) * 7); ctx.stroke();
  // Rod: a tapered curve from grip to tip, bending toward the fish.
  const tip = rodTip(rodAngle, bend, grip);
  ctx.strokeStyle = mix('#6a4a2c', '#241708', pal.dark); ctx.lineWidth = 4.5;
  ctx.beginPath(); ctx.moveTo(grip.x - 16, grip.y + 9);
  ctx.quadraticCurveTo(grip.x + Math.cos(rodAngle) * 120, grip.y + Math.sin(rodAngle) * 120 + bend * 26, tip.x, tip.y); ctx.stroke();
  ctx.fillStyle = '#c9a86a'; ctx.beginPath(); ctx.arc(grip.x - 6, grip.y + 12, 7, 0, 6.29); ctx.fill();
  return { grip, tip };
}
export function rodTip(angle, bend, grip = { x: ANGLER_X + 30, y: WATER_Y - 92 }) {
  const len = 228 - bend * 34;
  return { x: grip.x + Math.cos(angle) * len, y: grip.y + Math.sin(angle) * len + bend * 58 };
}

// One fish, drawn from its species colours and pattern. dir: 1 faces right.
export function drawFish(ctx, sp, x, y, len, dir = 1, opts = {}) {
  const { alpha = 1, silhouette = false, wiggle = 0, dark = 0, glow = false } = opts;
  const hgt = len * (sp.id === 'eellord' ? .16 : sp.id === 'catfish' || sp.id === 'sturgeon' ? .3 : .38);
  ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1); ctx.globalAlpha = alpha;
  if (glow || sp.pattern === 'glow') { ctx.shadowColor = '#9fe8d8'; ctx.shadowBlur = 18; }
  const wag = Math.sin(wiggle) * len * .09;
  const bodyCol = silhouette ? 'rgba(16,30,44,.72)' : mix(sp.body, '#101828', dark * .45);
  // Tail and fins first, body over them.
  ctx.fillStyle = silhouette ? bodyCol : mix(sp.fin, '#101828', dark * .4);
  ctx.beginPath(); ctx.moveTo(-len * .42, 0);
  ctx.lineTo(-len * .62, -hgt * .75 + wag); ctx.lineTo(-len * .56, wag * .4); ctx.lineTo(-len * .62, hgt * .75 + wag);
  ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-len * .05, -hgt * .42); ctx.quadraticCurveTo(len * .08, -hgt * .95, len * .2, -hgt * .4); ctx.closePath(); ctx.fill();
  const grad = ctx.createLinearGradient(0, -hgt / 2, 0, hgt / 2);
  grad.addColorStop(0, bodyCol); grad.addColorStop(1, silhouette ? bodyCol : mix(sp.belly, '#101828', dark * .35));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(len * .5, 0);
  ctx.quadraticCurveTo(len * .28, -hgt * .58, -len * .1, -hgt * .5);
  ctx.quadraticCurveTo(-len * .45, -hgt * .34, -len * .46, 0);
  ctx.quadraticCurveTo(-len * .45, hgt * .34, -len * .1, hgt * .5);
  ctx.quadraticCurveTo(len * .28, hgt * .58, len * .5, 0);
  ctx.fill();
  if (!silhouette) {
    ctx.save(); ctx.clip();
    ctx.fillStyle = rgba(sp.fin, .55); ctx.strokeStyle = rgba(sp.fin, .7);
    if (sp.pattern === 'bars') for (let i = 0; i < 5; i++) ctx.fillRect(-len * .32 + i * len * .15, -hgt / 2, len * .055, hgt);
    if (sp.pattern === 'stripe') ctx.fillRect(-len * .46, -hgt * .09, len * .92, hgt * .18);
    if (sp.pattern === 'spots' || sp.pattern === 'mottle') {
      const r = seeded(sp.id.length * 977);
      for (let i = 0; i < 26; i++) { ctx.beginPath(); ctx.arc(-len * .42 + r() * len * .82, -hgt * .4 + r() * hgt * .8, 1.6 + r() * 3.4, 0, 6.29); ctx.fill(); }
    }
    if (sp.pattern === 'scales' || sp.pattern === 'plates') {
      ctx.lineWidth = 1.6;
      for (let row = 0; row < 4; row++) for (let i = 0; i < 8; i++) {
        ctx.beginPath(); ctx.arc(-len * .38 + i * len * .11 + (row % 2) * 5, -hgt * .34 + row * hgt * .22, len * .055, .2, 2.9); ctx.stroke();
      }
    }
    if (sp.pattern === 'patch') {
      ctx.fillStyle = rgba('#d96a4a', .8);
      ctx.beginPath(); ctx.ellipse(len * .1, -hgt * .16, len * .11, hgt * .24, .4, 0, 6.29); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-len * .24, hgt * .1, len * .08, hgt * .18, -.3, 0, 6.29); ctx.fill();
    }
    ctx.restore();
    // Pectoral fin, gill curve, eye, whiskers for the catfish.
    ctx.fillStyle = rgba(sp.fin, .85);
    ctx.beginPath(); ctx.moveTo(len * .16, hgt * .14); ctx.quadraticCurveTo(len * .02, hgt * .62, -len * .08, hgt * .3); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = rgba('#22303c', .5); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(len * .3, 0, hgt * .42, -1.1, 1.1); ctx.stroke();
    ctx.fillStyle = '#16202a'; ctx.beginPath(); ctx.arc(len * .38, -hgt * .13, Math.max(2.2, len * .028), 0, 6.29); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(len * .39, -hgt * .17, Math.max(1, len * .011), 0, 6.29); ctx.fill();
    if (sp.id === 'catfish') {
      ctx.strokeStyle = rgba('#d8d5c4', .8); ctx.lineWidth = 2;
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(len * .48, s * hgt * .08); ctx.quadraticCurveTo(len * .66, s * hgt * .3, len * .6, s * hgt * .55); ctx.stroke(); }
    }
  }
  ctx.restore();
}

export function drawFireflies(ctx, time, dark, count) {
  if (dark < .3 || count <= 0) return;
  for (let i = 0; i < count; i++) {
    const r = seeded(i + 3001), bx = 90 + r() * 1080, by = WATER_Y - 30 - r() * 190, ph = r() * 6.28;
    const x = bx + Math.sin(time * .5 + ph) * 34, y = by + Math.cos(time * .37 + ph * 2) * 18;
    const pulse = Math.max(0, Math.sin(time * 1.7 + ph * 3));
    ctx.fillStyle = rgba('#ffe98a', pulse * dark * .9);
    ctx.beginPath(); ctx.arc(x, y, 2.1, 0, 6.29); ctx.fill();
    ctx.fillStyle = rgba('#ffe98a', pulse * dark * .16);
    ctx.beginPath(); ctx.arc(x, y, 8, 0, 6.29); ctx.fill();
  }
}
export function drawBirds(ctx, time, dark) {
  ctx.strokeStyle = rgba('#22304a', .75 - dark * .4); ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const x = ((i * 317 + time * 22) % (W + 160)) - 80, y = 92 + (i % 3) * 34 + Math.sin(time + i) * 6;
    const flap = Math.sin(time * 7 + i * 2) * 6;
    ctx.beginPath(); ctx.moveTo(x - 13, y - flap); ctx.quadraticCurveTo(x - 4, y + 3, x, y);
    ctx.quadraticCurveTo(x + 4, y + 3, x + 13, y - flap); ctx.stroke();
  }
}
