// Lanternmere — a serene dusk-lake fishing game.
// Cast with a charged arc, watch the bobber, strike on the bite, then keep the
// line's tension in the safe zone while the fish makes its runs. Sell nothing:
// every catch pays coins on the spot, and coins buy better tackle for tomorrow.
import { SPECIES, SHOP, RARITY_LABEL, gearName, nextCost } from './species.js';
import { W, H, WATER_Y, paletteAt, mix, rgba, drawSkyAndHills, drawWater,
         drawDockAndAngler, drawFish, drawFireflies, drawBirds, rodTip } from './scene.js';
import { audioReady, toggleMute, isMuted, sfx } from './audio.js';

const canvas = document.getElementById('lake');
const ctx = canvas.getContext('2d');
document.getElementById('fallback').remove();
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
let seed = (parseInt(params.get('seed') || '20261213', 10) >>> 0) || 1;
const rand = (a = 1, b) => { seed = (seed * 1664525 + 1013904223) >>> 0; const r = seed / 4294967296; return b === undefined ? r * a : a + r * (b - a); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

const DAY_LENGTH = 240;               // one in-game day, dawn to deep night
const S = {
  mode: 'title', panel: null, paused: false, time: 0,
  day: 1, dayT: 0.58, dayPending: false,
  coins: 40, catches: 0, earnedToday: 0, catchesToday: 0, bestToday: null,
  gear: { rod: 0, line: 0, lure: 0, lantern: 0 },
  weather: 'clear', wind: 0.25,
  aim: -0.72, power: 0, charging: false, holding: false,
  bobber: null, wait: null, fight: null, card: null,
  msg: '', msgT: 0, buttons: [], particles: [], ripples: [], floaters: [],
  log: new Map(), shake: 0, reelClickT: 0,
};
for (const sp of SPECIES) S.log.set(sp.id, { count: 0, bestCm: 0 });
const ambientFish = Array.from({ length: 8 }, (_, i) => ({
  sp: SPECIES[i % SPECIES.length], x: rand(380, 1240), y: WATER_Y + rand(46, 220),
  dir: i % 2 ? 1 : -1, speed: rand(9, 26), len: rand(34, 78), ph: rand(6.28),
}));
let jumper = null, jumpTimer = 5;

function say(text, seconds = 2.6) { S.msg = text; S.msgT = seconds; }
function ripple(x, y, big = false) { S.ripples.push({ x, y, r: big ? 10 : 5, max: big ? 74 : 42, a: .55 }); }
function splash(x, y, n = 16, power = 1) {
  for (let i = 0; i < n; i++) S.particles.push({
    x, y, vx: rand(-70, 70) * power, vy: rand(-190, -40) * power,
    life: rand(.35, .8), t: 0, r: rand(1.4, 3.4), kind: 'drop',
  });
  ripple(x, y, n > 20);
}
function sparkle(x, y, n = 22) {
  for (let i = 0; i < n; i++) S.particles.push({
    x: x + rand(-70, 70), y: y + rand(-46, 46), vx: rand(-24, 24), vy: rand(-52, -8),
    life: rand(.6, 1.4), t: 0, r: rand(1.6, 3.6), kind: 'spark',
  });
}
function floater(x, y, text, color = '#ffe9b0') { S.floaters.push({ x, y, text, color, t: 0 }); }

// ---------- species rolling ----------
function rollSpecies(distF) {
  const pal = paletteAt(S.dayT), night = pal.dark;
  let total = 0; const weights = SPECIES.map((sp) => {
    let w = sp.rarity;
    if (sp.rarity < 9) w *= (0.45 + distF * 1.35) * (1 + S.gear.lure * 0.55);
    if (['koi', 'eellord', 'carp', 'catfish'].includes(sp.id)) w *= 0.45 + night * 1.7 + S.gear.lantern * night * 0.5;
    if (S.weather === 'rain' && ['catfish', 'carp', 'pike'].includes(sp.id)) w *= 1.7;
    if (S.dayT < 0.18 && sp.id === 'minnow') w *= 1.8;
    total += w; return w;
  });
  let roll = rand(total);
  for (let i = 0; i < SPECIES.length; i++) { roll -= weights[i]; if (roll <= 0) return SPECIES[i]; }
  return SPECIES[0];
}
function rollCatch(sp) {
  const f = Math.pow(rand(), 1.6);                       // most fish modest, a few grand
  const cm = Math.round(lerp(sp.minCm, sp.maxCm, f));
  const kg = Math.max(0.05, Math.pow(cm / 100, 3) * rand(7.5, 11));
  const mid = (sp.minCm + sp.maxCm) / 2;
  const coins = Math.max(1, Math.round(sp.coins * Math.pow(cm / mid, 1.6)));
  return { sp, cm, kg, coins, trophy: f > 0.86 };
}

// ---------- casting, waiting, hooking ----------
function startCharge() { S.mode = 'charge'; S.charging = true; S.power = 0; }
function releaseCast() {
  S.charging = false;
  const tip = rodTip(S.aim, 0);
  const speed = (400 + 640 * S.power) * (1 + S.gear.rod * 0.13);
  S.bobber = { x: tip.x, y: tip.y, vx: Math.cos(S.aim) * speed, vy: Math.sin(S.aim) * speed, dip: 0 };
  S.mode = 'flying'; sfx.cast(S.power);
  say(S.power > 0.85 ? 'A mighty cast!' : S.power < 0.25 ? 'A gentle plop…' : '', 1.4);
}
function landBobber() {
  const b = S.bobber; b.y = WATER_Y + 3; b.vx = b.vy = 0;
  splash(b.x, WATER_Y + 2, 18); sfx.splash();
  const pal = paletteAt(S.dayT);
  const nightBonus = 1 + pal.dark * S.gear.lantern * 0.22;
  const waitSecs = rand(2.4, 6.8) / ((1 + S.gear.lure * 0.2) * nightBonus);
  S.wait = { t: 0, biteAt: waitSecs, nibbles: [waitSecs * rand(.3, .45), waitSecs * rand(.62, .8)], phase: 'waiting', biteWindow: 0 };
  S.mode = 'waiting';
}
function retrieve(reason) {
  if (reason) say(reason);
  S.bobber = null; S.wait = null; S.fight = null; S.mode = 'idle';
}
function hookFish() {
  const distF = clamp((S.bobber.x - 350) / 850, 0, 1);
  const sp = rollSpecies(distF), caught = rollCatch(sp);
  S.fight = {
    ...caught, dist: Math.max(120, S.bobber.x - 336), startDist: Math.max(120, S.bobber.x - 336),
    tension: 46, burst: 0, burstT: rand(.8, 1.8), bursting: false,
    overT: 0, slackT: 0, jumpT: -1, fishY: WATER_Y + 42 + sp.depth * 92,
  };
  S.wait = null; S.mode = 'fighting'; S.shake = 5;
  splash(S.bobber.x, WATER_Y + 2, 30, 1.3); sfx.hook();
  say('Hooked! Hold to reel — mind the tension!', 2.2);
}
function landFish() {
  const f = S.fight, entry = S.log.get(f.sp.id);
  const isNew = entry.count === 0;
  entry.count++; entry.bestCm = Math.max(entry.bestCm, f.cm);
  S.coins += f.coins; S.catches++; S.catchesToday++; S.earnedToday += f.coins;
  if (!S.bestToday || f.coins > S.bestToday.coins) S.bestToday = f;
  S.card = { ...f, isNew }; S.fight = null; S.bobber = null; S.mode = 'card';
  splash(340, WATER_Y, 34, 1.4); sparkle(340, WATER_Y - 90, 26);
  sfx.splash(true); sfx.catchJingle(f.sp.rarity < 3 ? 2 : f.sp.rarity < 9 ? 1 : 0);
  setTimeout(() => sfx.coin(), 420);
}
function loseFish(kind) {
  const f = S.fight;
  splash(336 + f.dist, WATER_Y + 2, 26, 1.2);
  if (kind === 'snap') { sfx.snap(); say('The line snapped! Ease off when it runs.', 3); }
  else { sfx.escape(); say('It slipped the hook — keep some tension on.', 3); }
  S.shake = 7; retrieve('');
  S.msgT = 3;
}

// ---------- per-frame updates ----------
function update(dt) {
  S.time += dt;
  if (S.msgT > 0) S.msgT -= dt;
  S.shake = Math.max(0, S.shake - dt * 16);
  for (const p of S.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.kind === 'drop' ? 620 : -14) * dt; }
  S.particles = S.particles.filter((p) => p.t < p.life);
  for (const r of S.ripples) { r.r += dt * 46; r.a -= dt * .5; }
  S.ripples = S.ripples.filter((r) => r.a > 0 && r.r < r.max);
  for (const f of S.floaters) { f.t += dt; f.y -= dt * 34; }
  S.floaters = S.floaters.filter((f) => f.t < 1.6);
  for (const fish of ambientFish) {
    fish.x += fish.dir * fish.speed * dt;
    if (fish.x > 1300) { fish.x = 1300; fish.dir = -1; }
    if (fish.x < 340) { fish.x = 340; fish.dir = 1; }
  }
  jumpTimer -= dt;
  if (!jumper && jumpTimer < 0) { jumper = { x: rand(480, 1150), t: 0, sp: SPECIES[Math.floor(rand(6))] }; jumpTimer = rand(4, 11); }
  if (jumper) { jumper.t += dt * 1.5; if (jumper.t >= 1) { splash(jumper.x + 46, WATER_Y + 2, 12); jumper = null; } }
  if (S.weather === 'rain' && rand() < dt * 9) ripple(rand(340, 1260), WATER_Y + rand(6, 190));

  if (S.paused || S.panel || S.mode === 'title' || S.mode === 'dayend') return;
  if (S.mode !== 'card') {
    S.dayT += dt / DAY_LENGTH;
    if (S.dayT >= 1) { S.dayT = 1; S.dayPending = true; }
    if (S.dayPending && (S.mode === 'idle')) endDay();
  }

  if (S.mode === 'charge') S.power = clamp(S.power + dt / 1.05, 0, 1);
  else if (S.mode === 'flying') {
    const b = S.bobber;
    b.vy += 880 * dt; b.vx += S.wind * 58 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.y >= WATER_Y + 3 && b.vy > 0) {
      if (b.x < 336) { splash(b.x, WATER_Y + 2, 10); retrieve('Too close to the dock — cast further out.'); }
      else { b.x = Math.min(b.x, 1246); landBobber(); }
    }
  } else if (S.mode === 'waiting') {
    const w = S.wait, b = S.bobber; w.t += dt;
    b.dip = Math.max(0, b.dip - dt * 3);
    if (w.phase === 'waiting') {
      if (w.nibbles.length && w.t >= w.nibbles[0]) {
        w.nibbles.shift(); b.dip = .55; ripple(b.x, WATER_Y + 4); sfx.nibble(); floater(b.x, WATER_Y - 44, '…', '#cfe0f4');
      }
      if (w.t >= w.biteAt) {
        w.phase = 'bite'; w.biteWindow = 1.05; b.dip = 1;
        ripple(b.x, WATER_Y + 4, true); splash(b.x, WATER_Y + 2, 12); sfx.bite();
      }
    } else {
      w.biteWindow -= dt; b.dip = 1;
      if (w.biteWindow <= 0) { splash(b.x, WATER_Y + 2, 14); retrieve('It stole the bait and vanished.'); }
    }
  } else if (S.mode === 'fighting') updateFight(dt);
}

function updateFight(dt) {
  const f = S.fight, str = f.sp.strength;
  f.burstT -= dt;
  if (f.burstT <= 0) {
    f.bursting = !f.bursting;
    f.burstT = f.bursting ? rand(.65, 1.35) : rand(1.1, 2.5) / (0.7 + str * .4);
    if (f.bursting && rand() < .45) f.jumpT = 0;
  }
  f.burst = lerp(f.burst, f.bursting ? 1 : 0, dt * 5);
  if (f.jumpT >= 0) { f.jumpT += dt * 1.7; if (f.jumpT >= 1) { f.jumpT = -1; splash(336 + f.dist, WATER_Y + 2, 20, 1.2); sfx.splash(); } }

  const safeLow = 27 - S.gear.line * 4, safeHigh = 71 + S.gear.line * 5;
  if (S.holding) {
    f.tension += (13 + f.burst * 40 * str) * dt;
    const reelRate = (98 + S.gear.rod * 13) * (f.tension > safeHigh ? .42 : 1);
    f.dist -= reelRate * dt;
    S.reelClickT -= dt;
    if (S.reelClickT <= 0) { sfx.reel(); S.reelClickT = .07; }
    if (f.tension > 88 && rand() < dt * 3) sfx.strain();
  } else {
    f.tension -= 36 * dt;
  }
  f.dist += f.burst * 25 * str * dt * (S.holding ? .45 : 1);
  f.tension = clamp(f.tension, 0, 100);
  f.dist = clamp(f.dist, 0, f.startDist + 130);
  if (rand() < dt * (2 + f.burst * 7)) splash(336 + f.dist, WATER_Y + 3, 5, .7);

  f.overT = f.tension > 95 ? f.overT + dt : Math.max(0, f.overT - dt * 2);
  f.slackT = f.tension < 9 && f.dist > 46 ? f.slackT + dt : Math.max(0, f.slackT - dt * 2);
  if (f.overT > .55) return loseFish('snap');
  if (f.slackT > 1.7) return loseFish('escape');
  if (f.dist <= 6) landFish();
}

function endDay() {
  S.mode = 'dayend'; sfx.dayEnd();
}
function nextDay() {
  S.day++; S.dayT = 0; S.dayPending = false;
  S.catchesToday = 0; S.earnedToday = 0; S.bestToday = null;
  const roll = rand();
  S.weather = roll < .52 ? 'clear' : roll < .78 ? 'breeze' : 'rain';
  S.wind = S.weather === 'breeze' ? rand(.5, 1) * (rand() < .5 ? -1 : 1) : S.weather === 'rain' ? rand(-.4, .4) : rand(-.2, .2);
  S.mode = 'idle';
  say(`Day ${S.day} — ${S.weather === 'rain' ? 'soft rain on the mere' : S.weather === 'breeze' ? 'a breeze ruffles the water' : 'a still, clear dawn'}`, 3.4);
}
function restart() {
  S.day = 1; S.dayT = 0.58; S.coins = 40; S.catches = 0; S.catchesToday = 0; S.earnedToday = 0;
  S.bestToday = null; S.gear = { rod: 0, line: 0, lure: 0, lantern: 0 };
  for (const sp of SPECIES) S.log.set(sp.id, { count: 0, bestCm: 0 });
  S.panel = null; S.paused = false; retrieve(''); S.mode = 'idle';
  say('A fresh morning on Lanternmere.', 2.6);
}

// ---------- drawing helpers ----------
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function text(str, x, y, size = 18, color = '#f4ecd8', align = 'left', weight = '') {
  ctx.font = `${weight} ${size}px Georgia, "Times New Roman", serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(10,18,34,.78)'; rr(x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,150,.45)'; ctx.lineWidth = 1.6; rr(x, y, w, h, 18); ctx.stroke();
}
function button(x, y, w, h, label, action, opts = {}) {
  const { fill = 'rgba(24,40,66,.88)', color = '#f4ecd8', size = 16, disabled = false } = opts;
  ctx.fillStyle = disabled ? 'rgba(30,36,48,.7)' : fill; rr(x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = disabled ? 'rgba(160,170,190,.3)' : 'rgba(255,214,150,.55)'; ctx.lineWidth = 1.3; rr(x, y, w, h, 10); ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, size, disabled ? '#8a94a6' : color, 'center', 'bold');
  if (!disabled) S.buttons.push({ x, y, w, h, action });
}
function coinIcon(x, y, r = 10) {
  ctx.fillStyle = '#e8b84a'; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#9a7420'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r - 2.5, 0, 6.29); ctx.stroke();
  text('◉', x, y + 1, r * 1.1, '#9a7420', 'center', 'bold');
}

// ---------- drawing the world ----------
function drawLineAndBobber(tip, pal) {
  const b = S.bobber;
  ctx.strokeStyle = 'rgba(244,236,216,.85)'; ctx.lineWidth = 1.7;
  if (S.mode === 'idle' || S.mode === 'title') {
    const sway = Math.sin(S.time * 1.4) * 5;
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo(tip.x + 26, tip.y + 74, tip.x + 12 + sway, WATER_Y - 6); ctx.stroke();
    drawBobber(tip.x + 12 + sway, WATER_Y - 8, 0);
    return;
  }
  if (!b) return;
  let endX = b.x, endY = b.y;
  if (S.mode === 'fighting') {
    const f = S.fight;
    endX = 336 + f.dist;
    endY = f.jumpT >= 0 ? WATER_Y - Math.sin(f.jumpT * Math.PI) * 96 : WATER_Y + 4;
  } else if (S.mode === 'waiting') endY = WATER_Y + 3 + b.dip * 13;
  const sag = S.mode === 'fighting' ? clamp(26 - S.fight.tension * .3, 2, 26) : 30;
  ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
  ctx.quadraticCurveTo((tip.x + endX) / 2, Math.max(tip.y, endY) + sag, endX, endY); ctx.stroke();
  if (S.mode === 'waiting' || S.mode === 'flying') drawBobber(endX, endY, b.dip || 0);
  if (S.mode === 'waiting' && S.wait.phase === 'bite') {
    const bob = Math.sin(S.time * 16) * 3;
    text('!', endX, WATER_Y - 58 + bob, 44, '#ffd76a', 'center', 'bold');
    ctx.strokeStyle = 'rgba(255,215,106,.8)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(endX, WATER_Y + 6, 30 + Math.sin(S.time * 10) * 6, 8, 0, 0, 6.29); ctx.stroke();
  }
}
function drawBobber(x, y, dip) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#f4ecd8'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#d94a3a'; ctx.beginPath(); ctx.arc(0, -1, 8, Math.PI, 6.29); ctx.fill();
  ctx.fillRect(-1.6, -17 + dip * 4, 3.2, 10);
  ctx.restore();
}

function drawWorld() {
  const pal = paletteAt(S.dayT);
  ctx.save();
  if (S.shake > 0) ctx.translate(rand(-S.shake, S.shake), rand(-S.shake, S.shake) * .6);
  drawSkyAndHills(ctx, pal, S.time, S.weather, S.wind);
  drawBirds(ctx, S.time, pal.dark);
  drawWater(ctx, pal, S.time, S.gear.lantern);
  // Underwater shadows cruising the mere.
  for (const fish of ambientFish)
    drawFish(ctx, fish.sp, fish.x, fish.y + Math.sin(S.time + fish.ph) * 6, fish.len, fish.dir,
      { silhouette: true, alpha: .5, wiggle: S.time * 5 + fish.ph });
  if (jumper) {
    const t = jumper.t, x = jumper.x + t * 92, y = WATER_Y - Math.sin(t * Math.PI) * 74;
    ctx.save(); ctx.translate(x, y); ctx.rotate((t - .5) * 1.5); ctx.translate(-x, -y);
    drawFish(ctx, jumper.sp, x, y, 62, 1, { wiggle: S.time * 14, dark: pal.dark });
    ctx.restore();
  }
  // The hooked fish: shadow below, leaping clear when it runs.
  if (S.mode === 'fighting') {
    const f = S.fight, fx = 336 + f.dist;
    if (f.jumpT >= 0) {
      const y = WATER_Y - Math.sin(f.jumpT * Math.PI) * 96;
      ctx.save(); ctx.translate(fx, y); ctx.rotate((f.jumpT - .5) * -1.7); ctx.translate(-fx, -y);
      drawFish(ctx, f.sp, fx, y, clamp(f.cm * 1.55, 66, 190), -1, { wiggle: S.time * 18, dark: pal.dark * .5, glow: f.sp.rarity < 3 });
      ctx.restore();
    } else {
      drawFish(ctx, f.sp, fx, f.fishY + Math.sin(S.time * 3) * 7, clamp(f.cm * 1.55, 66, 190), -1,
        { alpha: .88, wiggle: S.time * (6 + f.burst * 9), dark: pal.dark * .4, glow: f.sp.rarity < 3 });
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(fx, WATER_Y + 5, 44 + f.burst * 26, 8, 0, 0, 6.29); ctx.stroke();
    }
  }
  for (const r of S.ripples) {
    ctx.strokeStyle = `rgba(230,244,255,${Math.max(0, r.a)})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * .24, 0, 0, 6.29); ctx.stroke();
  }
  const bend = S.mode === 'fighting' ? S.fight.tension / 100 : S.mode === 'charge' ? S.power * .35 : .06;
  const rodAngle = S.mode === 'idle' || S.mode === 'charge' ? S.aim : -0.62;
  const { tip } = drawDockAndAngler(ctx, pal, S.time, rodAngle, bend, S.gear.lantern, S.holding && S.mode === 'fighting');
  drawLineAndBobber(tip, pal);
  if (S.mode === 'charge') drawAimGuide(tip);
  for (const p of S.particles) {
    ctx.globalAlpha = 1 - p.t / p.life;
    ctx.fillStyle = p.kind === 'spark' ? '#ffe98a' : '#dff2ff';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (S.weather === 'rain') {
    ctx.strokeStyle = 'rgba(200,224,255,.4)'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const x = (i * 149 + S.time * (260 + S.wind * 160)) % W, y = (i * 97 + S.time * 640) % H;
      ctx.moveTo(x, y); ctx.lineTo(x - 4 - S.wind * 7, y + 17);
    }
    ctx.stroke();
  }
  drawFireflies(ctx, S.time, pal.dark, 10 + S.gear.lantern * 9);
  for (const f of S.floaters) {
    ctx.globalAlpha = 1 - f.t / 1.6; text(f.text, f.x, f.y, 24, f.color, 'center', 'bold'); ctx.globalAlpha = 1;
  }
  ctx.restore();
  return pal;
}
function drawAimGuide(tip) {
  const speed = (400 + 640 * S.power) * (1 + S.gear.rod * 0.13);
  let x = tip.x, y = tip.y, vx = Math.cos(S.aim) * speed, vy = Math.sin(S.aim) * speed;
  ctx.fillStyle = 'rgba(255,233,176,.75)';
  for (let i = 0; i < 26; i++) {
    const dt = .075; vy += 880 * dt; vx += S.wind * 58 * dt; x += vx * dt; y += vy * dt;
    if (y > WATER_Y) break;
    if (i % 2 === 0) { ctx.beginPath(); ctx.arc(x, y, 3, 0, 6.29); ctx.fill(); }
  }
  // Power arc beside the angler.
  ctx.strokeStyle = 'rgba(20,32,54,.65)'; ctx.lineWidth = 11;
  ctx.beginPath(); ctx.arc(198, WATER_Y - 92, 74, -2.5, -0.65); ctx.stroke();
  ctx.strokeStyle = S.power > .85 ? '#ff9a5a' : '#ffd76a';
  ctx.beginPath(); ctx.arc(198, WATER_Y - 92, 74, -2.5, -2.5 + S.power * 1.85); ctx.stroke();
  text('POWER', 198, WATER_Y - 176, 14, '#ffe9b0', 'center', 'bold');
}

// ---------- HUD and overlays ----------
const PHASE_NAME = (t) => t < .14 ? 'Dawn' : t < .42 ? 'Morning' : t < .62 ? 'Afternoon' : t < .8 ? 'Dusk' : 'Night';
function drawHUD(pal) {
  panel(16, 14, 330, 58);
  text(`Lanternmere`, 34, 36, 24, '#ffe9b0', 'left', 'bold');
  text(`Day ${S.day} · ${PHASE_NAME(S.dayT)} · ${S.weather}${Math.abs(S.wind) > .35 ? (S.wind > 0 ? ' →' : ' ←') : ''}`, 34, 60, 15, '#cfe0f4');
  // Day arc with the travelling sun.
  ctx.strokeStyle = 'rgba(207,224,244,.4)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(300, 52, 30, Math.PI, 6.29); ctx.stroke();
  const a = Math.PI + S.dayT * Math.PI;
  ctx.fillStyle = S.dayT > .8 ? '#f4ecd8' : '#ffd76a';
  ctx.beginPath(); ctx.arc(300 + Math.cos(a) * 30, 52 + Math.sin(a) * 30, 6, 0, 6.29); ctx.fill();

  panel(452, 14, 376, 58);
  coinIcon(492, 43, 12); text(`${S.coins}`, 514, 44, 26, '#ffe9b0', 'left', 'bold');
  text('coins', 514 + String(S.coins).length * 16 + 8, 46, 15, '#cfe0f4');
  text(`🎣 ${S.catches} caught`, 646, 36, 18, '#f4ecd8', 'left', 'bold');
  text(`today ${S.catchesToday} · +${S.earnedToday}c`, 646, 59, 14, '#cfe0f4');

  const labels = [['Shop B', 'shop'], ['Log L', 'log'], ['Help H', 'help'], [isMuted() ? 'Muted M' : 'Sound M', 'mute'], [S.paused ? 'Resume P' : 'Pause P', 'pause']];
  labels.forEach(([label, act], i) => button(862 + i * 82, 16, 76, 42, label, act, { size: 14 }));

  // Equipped tackle, bottom-left.
  panel(16, H - 52, 470, 38);
  text(SHOP.map((item) => gearName(item, S.gear[item.id])).join('  ·  '), 30, H - 32, 14.5, '#e8dcc0');
  // Contextual hint, bottom-centre.
  const hint = S.paused ? 'Paused — P to resume'
    : S.mode === 'title' ? 'Click or press Enter to begin'
    : S.mode === 'idle' ? 'Move mouse to aim · hold click / Space to charge · release to cast'
    : S.mode === 'charge' ? 'Release to cast!'
    : S.mode === 'waiting' ? (S.wait.phase === 'bite' ? 'STRIKE! Click or Space — now!' : 'Wait for the bobber… click to reel in early')
    : S.mode === 'fighting' ? 'HOLD to reel · RELEASE when it runs · keep tension in the green'
    : S.mode === 'card' ? 'Click to keep fishing'
    : S.mode === 'dayend' ? 'The mere sleeps. Click for tomorrow'
    : '';
  if (hint && S.mode !== 'fighting') {
    panel(498, H - 52, 766, 38);
    text(hint, 881, H - 32, 16.5, S.wait?.phase === 'bite' ? '#ffd76a' : '#f4ecd8', 'center', 'bold');
  }
  if (S.msg && S.msgT > 0) {
    ctx.globalAlpha = clamp(S.msgT, 0, 1);
    panel(W / 2 - 320, 86, 640, 44);
    text(S.msg, W / 2, 109, 20, '#ffe9b0', 'center', 'bold');
    ctx.globalAlpha = 1;
  }
}

function drawTensionBar() {
  const f = S.fight, x = 340, y = H - 96, w = 600, h = 30;
  const safeLow = 27 - S.gear.line * 4, safeHigh = 71 + S.gear.line * 5;
  panel(x - 18, y - 52, w + 36, 108);
  text(f.bursting ? 'IT RUNS! Ease off…' : 'Reel it in — hold!', W / 2, y - 30, 19, f.bursting ? '#ff9a5a' : '#ffe9b0', 'center', 'bold');
  ctx.fillStyle = '#5e2c2c'; rr(x, y, w, h, 9); ctx.fill();
  ctx.fillStyle = '#8a6a2c'; ctx.fillRect(x + w * .09, y, w * (safeLow / 100 - .09), h);
  ctx.fillStyle = '#3f7a4e'; ctx.fillRect(x + w * safeLow / 100, y, w * (safeHigh - safeLow) / 100, h);
  ctx.fillStyle = '#a83a2c'; ctx.fillRect(x + w * .95, y, w * .05, h);
  const nx = x + w * f.tension / 100;
  ctx.fillStyle = '#fff6da'; ctx.beginPath();
  ctx.moveTo(nx, y - 9); ctx.lineTo(nx - 9, y - 24); ctx.lineTo(nx + 9, y - 24); ctx.closePath(); ctx.fill();
  ctx.fillRect(nx - 2.5, y - 4, 5, h + 8);
  text('SLACK', x + 34, y + h / 2 + 1, 13, '#f4c9b8', 'center', 'bold');
  text('SAFE', x + w * (safeLow + safeHigh) / 200, y + h / 2 + 1, 13, '#dff2da', 'center', 'bold');
  text('SNAP!', x + w - 34, y + h / 2 + 1, 13, '#ffd9c9', 'center', 'bold');
  // Distance-to-dock progress.
  const prog = clamp(1 - f.dist / f.startDist, 0, 1);
  ctx.fillStyle = 'rgba(207,224,244,.25)'; rr(x, y + h + 12, w, 10, 5); ctx.fill();
  ctx.fillStyle = '#7fc4c9'; rr(x, y + h + 12, Math.max(10, w * prog), 10, 5); ctx.fill();
  text(`🐟 ${Math.max(0, Math.round(f.dist / 9))} m out`, x + w, y - 30, 15, '#cfe0f4', 'right', 'bold');
}

function drawTitle(pal) {
  ctx.fillStyle = 'rgba(8,14,28,.34)'; ctx.fillRect(0, 0, W, H);
  text('L A N T E R N M E R E', W / 2, 150, 74, '#ffe9b0', 'center', 'bold');
  text('a quiet lake, a patient line, and whatever rises at dusk', W / 2, 202, 23, '#e8dcc0', 'center');
  panel(W / 2 - 330, 238, 660, 158);
  const lines = [
    'Aim with the mouse, hold to charge, release to cast.',
    'Strike the instant the bobber plunges — then keep the',
    'tension in the green while your fish makes its runs.',
    'Ten species haunt the mere. Spend coins on tackle,',
    'and see what the lantern brings in after dark.',
  ];
  lines.forEach((line, i) => text(line, W / 2, 268 + i * 27, 19, '#f4ecd8', 'center'));
  button(W / 2 - 130, 424, 260, 56, '🎣  Start fishing', 'start', { size: 22, fill: 'rgba(122,74,32,.92)' });
  text('B shop · L log · H help · M mute · P pause', W / 2, 512, 16, '#cfe0f4', 'center');
}

function drawCatchCard() {
  const c = S.card, x = W / 2 - 300, y = 128, w = 600, h = 420;
  ctx.fillStyle = 'rgba(8,14,28,.42)'; ctx.fillRect(0, 0, W, H);
  panel(x, y, w, h);
  text(c.isNew ? '✦ NEW SPECIES ✦' : c.trophy ? '★ TROPHY CATCH ★' : 'CAUGHT!', W / 2, y + 42, 24, '#ffd76a', 'center', 'bold');
  const grad = ctx.createRadialGradient(W / 2, y + 158, 10, W / 2, y + 158, 210);
  grad.addColorStop(0, 'rgba(127,196,201,.4)'); grad.addColorStop(1, 'rgba(127,196,201,0)');
  ctx.fillStyle = grad; ctx.fillRect(x, y + 60, w, 210);
  drawFish(ctx, c.sp, W / 2, y + 158, clamp(c.cm * 2.5, 170, 400), 1, { wiggle: S.time * 6, glow: c.sp.rarity < 3 });
  text(c.sp.name, W / 2, y + 252, 38, '#ffe9b0', 'center', 'bold');
  text(`${c.sp.latin} · ${RARITY_LABEL(c.sp.rarity)}`, W / 2, y + 284, 17, '#cfe0f4', 'center');
  text(`${c.cm} cm    ${c.kg.toFixed(2)} kg`, W / 2, y + 318, 24, '#f4ecd8', 'center', 'bold');
  coinIcon(W / 2 - 52, y + 356, 12);
  text(`+${c.coins} coins`, W / 2 - 32, y + 357, 24, '#ffd76a', 'left', 'bold');
  text(`“${c.sp.note}”`, W / 2, y + 392, 16.5, '#c9bfa4', 'center');
  text(`Catch #${S.catches} · click to cast again`, W / 2, y + h + 30, 16, '#e8dcc0', 'center');
}

function drawShop() {
  const x = 150, y = 96, w = 980, h = 528;
  ctx.fillStyle = 'rgba(8,14,28,.55)'; ctx.fillRect(0, 0, W, H);
  panel(x, y, w, h);
  text('🛒  The Tackle Shop', x + 36, y + 44, 32, '#ffe9b0', 'left', 'bold');
  coinIcon(x + w - 150, y + 44, 12);
  text(`${S.coins} coins`, x + w - 128, y + 45, 22, '#ffd76a', 'left', 'bold');
  SHOP.forEach((item, i) => {
    const level = S.gear[item.id], cost = nextCost(item, level);
    const ry = y + 92 + i * 92;
    ctx.fillStyle = 'rgba(255,244,214,.06)'; rr(x + 28, ry, w - 330, 80, 12); ctx.fill();
    text(`${i + 1}`, x + 58, ry + 40, 22, '#ffd76a', 'center', 'bold');
    text(gearName(item, level), x + 92, ry + 27, 21, '#f4ecd8', 'left', 'bold');
    text(cost === null ? 'Finest tackle on the mere.' : `Next: ${item.tiers[level + 1]} — ${item.blurb[level + 1]}`, x + 92, ry + 55, 15.5, '#cfe0f4');
    for (let p = 0; p < 4; p++) {
      ctx.fillStyle = p <= level ? '#ffd76a' : 'rgba(207,224,244,.25)';
      ctx.beginPath(); ctx.arc(x + 470 + p * 24, ry + 28, 7, 0, 6.29); ctx.fill();
    }
    if (cost === null) button(x + 452, ry + 44, 160, 30, 'MAX', '', { disabled: true, size: 15 });
    else button(x + 452, ry + 44, 160, 30, `Buy · ${cost}c`, `buy:${item.id}`,
      { size: 16, disabled: S.coins < cost, fill: 'rgba(122,74,32,.92)' });
  });
  // Today's tally beside the shelves: what the day was worth.
  const tx = x + w - 268;
  ctx.fillStyle = 'rgba(255,244,214,.06)'; rr(tx, y + 92, 240, 356, 12); ctx.fill();
  text(`Day ${S.day} so far`, tx + 120, y + 122, 20, '#ffe9b0', 'center', 'bold');
  text(`🎣 ${S.catchesToday} fish`, tx + 120, y + 160, 19, '#f4ecd8', 'center');
  text(`+${S.earnedToday} coins`, tx + 120, y + 192, 19, '#ffd76a', 'center', 'bold');
  if (S.bestToday) {
    text('Best today', tx + 120, y + 238, 15, '#cfe0f4', 'center');
    drawFish(ctx, S.bestToday.sp, tx + 120, y + 282, 150, 1, { wiggle: S.time * 5 });
    text(`${S.bestToday.sp.name} · ${S.bestToday.cm} cm`, tx + 120, y + 322, 16, '#f4ecd8', 'center', 'bold');
  }
  text(`All-time: ${S.catches} fish`, tx + 120, y + 404, 15.5, '#cfe0f4', 'center');
  button(W / 2 - 110, y + h - 58, 220, 42, 'Back to the water (B)', 'close', { size: 16 });
}

function drawLog() {
  const x = 120, y = 84, w = 1040, h = 552;
  ctx.fillStyle = 'rgba(8,14,28,.55)'; ctx.fillRect(0, 0, W, H);
  panel(x, y, w, h);
  const found = SPECIES.filter((sp) => S.log.get(sp.id).count > 0).length;
  text('📖  Catch Log', x + 36, y + 42, 32, '#ffe9b0', 'left', 'bold');
  text(`${found} / ${SPECIES.length} species · ${S.catches} fish all-time`, x + w - 36, y + 42, 18, '#cfe0f4', 'right');
  SPECIES.forEach((sp, i) => {
    const col = i % 5, row = Math.floor(i / 5);
    const cx = x + 28 + col * 200, cy = y + 78 + row * 196, entry = S.log.get(sp.id);
    ctx.fillStyle = 'rgba(255,244,214,.06)'; rr(cx, cy, 188, 182, 12); ctx.fill();
    if (entry.count > 0) {
      drawFish(ctx, sp, cx + 94, cy + 56, 132, 1, { wiggle: S.time * 4 + i });
      text(sp.name, cx + 94, cy + 108, 17, '#ffe9b0', 'center', 'bold');
      text(`${RARITY_LABEL(sp.rarity)} · ×${entry.count}`, cx + 94, cy + 132, 14.5, '#cfe0f4', 'center');
      text(`best ${entry.bestCm} cm`, cx + 94, cy + 154, 14.5, '#ffd76a', 'center');
    } else {
      drawFish(ctx, sp, cx + 94, cy + 56, 132, 1, { silhouette: true, alpha: .8, wiggle: S.time * 3 + i });
      text('? ? ?', cx + 94, cy + 108, 17, '#8a94a6', 'center', 'bold');
      text(RARITY_LABEL(sp.rarity), cx + 94, cy + 132, 14.5, '#8a94a6', 'center');
      text(sp.hint, cx + 94, cy + 154, 13.5, '#a8b2c4', 'center');
    }
  });
  button(W / 2 - 110, y + h - 56, 220, 42, 'Back to the water (L)', 'close', { size: 16 });
}

function drawHelp() {
  const x = W / 2 - 360, y = 110, w = 720, h = 500;
  ctx.fillStyle = 'rgba(8,14,28,.55)'; ctx.fillRect(0, 0, W, H);
  panel(x, y, w, h);
  text('How to fish Lanternmere', W / 2, y + 46, 30, '#ffe9b0', 'center', 'bold');
  const rows = [
    ['Aim', 'Move the mouse — the dotted arc previews your cast.'],
    ['Cast', 'Hold click or Space to charge power, release to throw.'],
    ['Wait', 'Nibbles tease (…). A plunge and “!” means strike NOW.'],
    ['Strike', 'Click or Space inside the bite window to hook it.'],
    ['Reel', 'Hold to reel. Release when it runs or the line snaps;'],
    ['', 'leave it slack too long and it shakes free.'],
    ['Coins', 'Every catch pays at once. B opens the tackle shop.'],
    ['Days', 'Dawn to night in four minutes. Rare fish love dusk,'],
    ['', 'rain, far casts and a good lantern.'],
    ['Keys', 'B shop · L log · H help · M mute · P pause · R restart'],
  ];
  rows.forEach(([k, v], i) => {
    text(k, x + 150, y + 102 + i * 36, 18, '#ffd76a', 'right', 'bold');
    text(v, x + 172, y + 102 + i * 36, 18, '#f4ecd8');
  });
  button(W / 2 - 110, y + h - 58, 220, 42, 'Back to the water (H)', 'close', { size: 16 });
}

function drawDayEnd() {
  const x = W / 2 - 320, y = 130, w = 640, h = 430;
  ctx.fillStyle = 'rgba(8,14,28,.5)'; ctx.fillRect(0, 0, W, H);
  panel(x, y, w, h);
  text(`🌙  Day ${S.day} is done`, W / 2, y + 52, 34, '#ffe9b0', 'center', 'bold');
  text(`You caught ${S.catchesToday} fish and earned ${S.earnedToday} coins.`, W / 2, y + 100, 20, '#f4ecd8', 'center');
  if (S.bestToday) {
    text('The day’s finest:', W / 2, y + 142, 16, '#cfe0f4', 'center');
    drawFish(ctx, S.bestToday.sp, W / 2, y + 196, 230, 1, { wiggle: S.time * 5 });
    text(`${S.bestToday.sp.name} · ${S.bestToday.cm} cm · +${S.bestToday.coins}c`, W / 2, y + 252, 20, '#ffd76a', 'center', 'bold');
  } else text('The mere kept its secrets today. Tomorrow, then.', W / 2, y + 180, 18, '#cfe0f4', 'center');
  coinIcon(W / 2 - 66, y + 302, 12);
  text(`${S.coins} coins in the purse`, W / 2 - 44, y + 303, 20, '#ffe9b0', 'left', 'bold');
  button(W / 2 - 140, y + h - 72, 280, 50, `☀  Begin day ${S.day + 1}`, 'nextday', { size: 20, fill: 'rgba(122,74,32,.92)' });
}

// ---------- actions & input ----------
function doAction(action) {
  audioReady(); sfx.ui();
  if (action === 'start') { S.mode = 'idle'; say('Cast where the shadows cruise…', 2.8); }
  else if (action === 'shop') S.panel = S.panel === 'shop' ? null : 'shop';
  else if (action === 'log') S.panel = S.panel === 'log' ? null : 'log';
  else if (action === 'help') S.panel = S.panel === 'help' ? null : 'help';
  else if (action === 'close') S.panel = null;
  else if (action === 'mute') say(toggleMute() ? 'Sound off.' : 'Sound on.', 1.4);
  else if (action === 'pause') S.paused = !S.paused;
  else if (action === 'nextday') nextDay();
  else if (action.startsWith('buy:')) {
    const item = SHOP.find((i) => i.id === action.slice(4));
    const cost = nextCost(item, S.gear[item.id]);
    if (cost !== null && S.coins >= cost) {
      S.coins -= cost; S.gear[item.id]++; sfx.buy();
      say(`${gearName(item, S.gear[item.id])} — yours!`, 2.4);
      sparkle(640, 300, 18);
    } else sfx.deny();
  }
}
function primaryDown() {
  audioReady();
  if (S.paused || S.panel) return;
  if (S.mode === 'title') doAction('start');
  else if (S.mode === 'idle') startCharge();
  else if (S.mode === 'waiting') {
    if (S.wait.phase === 'bite') hookFish();
    else retrieve('Reeled in. The shadows scatter…');
  } else if (S.mode === 'fighting') S.holding = true;
  else if (S.mode === 'card') { S.card = null; S.mode = 'idle'; if (S.dayPending) endDay(); }
  else if (S.mode === 'dayend') nextDay();
}
function primaryUp() {
  S.holding = false;
  if (S.mode === 'charge' && S.charging) releaseCast();
}
function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return { x: (event.clientX - rect.left) * W / rect.width, y: (event.clientY - rect.top) * H / rect.height };
}
canvas.addEventListener('pointermove', (event) => {
  const p = canvasPos(event);
  S.aim = clamp(Math.atan2(p.y - (WATER_Y - 92), p.x - 228), -1.28, -0.14);
});
canvas.addEventListener('pointerdown', (event) => {
  const p = canvasPos(event);
  const hit = [...S.buttons].reverse().find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  if (hit) { doAction(hit.action); return; }
  primaryDown();
});
window.addEventListener('pointerup', primaryUp);
window.addEventListener('keydown', (event) => {
  if (event.repeat) return;
  const key = event.key.toLowerCase();
  if (key === ' ' || key === 'enter') { event.preventDefault(); primaryDown(); }
  else if (key === 'b') doAction('shop');
  else if (key === 'l' || key === 'tab') { event.preventDefault(); doAction('log'); }
  else if (key === 'h') doAction('help');
  else if (key === 'm') doAction('mute');
  else if (key === 'p' || key === 'escape') { if (S.panel) S.panel = null; else S.paused = !S.paused; }
  else if (key === 'r') restart();
  else if (['1', '2', '3', '4'].includes(key) && S.panel === 'shop') doAction(`buy:${SHOP[Number(key) - 1].id}`);
  else if (key === 'arrowleft' || key === 'a') S.aim = clamp(S.aim - .06, -1.28, -0.14);
  else if (key === 'arrowright' || key === 'd') S.aim = clamp(S.aim + .06, -1.28, -0.14);
});
window.addEventListener('keyup', (event) => {
  if (event.key === ' ') primaryUp();
});

// ---------- screenshot staging: real states of the real game ----------
function stageShot(name) {
  S.coins = 214; S.catches = 9; S.catchesToday = 5; S.earnedToday = 132;
  S.gear = { rod: 1, line: 1, lure: 1, lantern: 1 };
  const preset = [['minnow', 3, 12], ['perch', 2, 29], ['roach', 1, 24], ['trout', 1, 41], ['carp', 1, 63], ['koi', 1, 52]];
  for (const [id, count, best] of preset) S.log.set(id, { count, bestCm: best });
  const koi = SPECIES.find((s) => s.id === 'koi');
  S.bestToday = { sp: koi, cm: 52, kg: 1.9, coins: 96, trophy: false };
  if (name === 'cover' || name === 'fight') {
    const sp = SPECIES.find((s) => s.id === (name === 'cover' ? 'carp' : 'pike'));
    S.dayT = name === 'cover' ? 0.72 : 0.5;
    S.mode = 'fighting'; S.holding = true;
    S.bobber = { x: 830, y: WATER_Y, dip: 1 };
    S.fight = { sp, cm: name === 'cover' ? 68 : 84, kg: 3.4, coins: 58, trophy: true,
      dist: name === 'cover' ? 470 : 560, startDist: 640, tension: name === 'cover' ? 63 : 86,
      burst: 1, burstT: 1, bursting: true, overT: 0, slackT: 0,
      jumpT: name === 'cover' ? 0.42 : -1, fishY: WATER_Y + 84 };
    say(name === 'cover' ? 'A Lantern Carp breaks the dusk!' : 'It runs! Ease off the line…', 99);
  } else if (name === 'catch') {
    S.dayT = 0.82; S.mode = 'card';
    S.card = { sp: koi, cm: 58, kg: 2.31, coins: 118, trophy: true, isNew: true };
  } else if (name === 'shop') {
    S.dayT = 0.66; S.mode = 'idle'; S.panel = 'shop';
  } else if (name === 'log') {
    S.dayT = 0.7; S.mode = 'idle'; S.panel = 'log';
  }
  S.time = 12.4;
}
if (SHOT) stageShot(SHOT);

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!SHOT) update(dt); else { S.time += dt * .35; S.msgT = 99; }
  S.buttons = [];
  const pal = drawWorld();
  drawHUD(pal);
  if (S.mode === 'fighting') drawTensionBar();
  if (S.mode === 'title') drawTitle(pal);
  if (S.mode === 'card' && S.card) drawCatchCard();
  if (S.mode === 'dayend') drawDayEnd();
  if (S.panel === 'shop') drawShop();
  if (S.panel === 'log') drawLog();
  if (S.panel === 'help') drawHelp();
  if (S.paused) {
    ctx.fillStyle = 'rgba(8,14,28,.55)'; ctx.fillRect(0, 0, W, H);
    text('⏸  Paused', W / 2, H / 2 - 20, 44, '#ffe9b0', 'center', 'bold');
    text('The fish wait with you. P to resume.', W / 2, H / 2 + 26, 19, '#f4ecd8', 'center');
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__lanternmere = S;   // handy for play-testing in the console
