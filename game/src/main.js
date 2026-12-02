// Emberline GP — main.js
// One job: boot the game, run the frame loop, and own the DOM: the
// menu, the HUD (lap, speed, position, time), the results table and
// the pause screen. The race, the physics and the drawing live in
// their own modules; this file wires them together.

import { CARS, TRACKS, RACE } from './config.js';
import { Race, PHASE } from './race.js';
import { Track } from './track.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { stageShot } from './shots.js';
import { formatTime } from './utils.js';

const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const input = new Input();
const sounds = new SoundBank();

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 20261203);

let race;
let selectedCar = 0;
let selectedTrack = 0;
let paused = false;
let wasFinished = false;
let shotStaged = null;

const $ = (id) => document.getElementById(id);

function resize() {
  canvas.width = 1280;
  canvas.height = 800;
}
resize();

function newRace(trackIndex, carIndex) {
  race = new Race(TRACKS[trackIndex], carIndex, seed + trackIndex * 101 + carIndex * 7);
  renderer.buildScenery(race.track, race.seed);
  renderer.particles = [];
  renderer.camera.x = race.player.x;
  renderer.camera.y = race.player.y;
  wasFinished = false;
  paused = false;
  showMenu(false);
  showResults(false);
}

// ---------- menu ----------

function trackPreview(trackDef, canvasEl) {
  const ctx = canvasEl.getContext('2d');
  const w = canvasEl.width, h = canvasEl.height;
  const pts = new Track(trackDef).pts;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of pts) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const s = Math.min((w - 24) / (maxX - minX), (h - 24) / (maxY - minY));
  const ox = (w - (maxX - minX) * s) / 2 - minX * s;
  const oy = (h - (maxY - minY) * s) / 2 - minY * s;
  ctx.clearRect(0, 0, w, h);
  ctx.beginPath();
  pts.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(x * s + ox, y * s + oy);
    else ctx.lineTo(x * s + ox, y * s + oy);
  });
  ctx.closePath();
  ctx.strokeStyle = '#f8f9fa';
  ctx.lineWidth = 10;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#e03131';
  ctx.lineWidth = 3;
  ctx.stroke();
}

function statBar(label, value) {
  const pct = Math.round(value * 100);
  return `<div class="stat"><span>${label}</span><div class="bar"><i style="width:${pct}%"></i></div></div>`;
}

function buildMenu() {
  const carList = $('car-list');
  carList.innerHTML = CARS.map((car, i) => `
    <button class="card car-card ${i === selectedCar ? 'selected' : ''}" data-car="${i}">
      <span class="swatch" style="background:${car.color}"></span>
      <b>#${car.number} ${car.name}</b>
      <small>${car.blurb}</small>
      ${statBar('Top speed', car.topSpeed / 720)}
      ${statBar('Accel', car.accel / 540)}
      ${statBar('Grip', car.grip / 1850)}
    </button>`).join('');
  const trackList = $('track-list');
  trackList.innerHTML = TRACKS.map((track, i) => `
    <button class="card track-card ${i === selectedTrack ? 'selected' : ''}" data-track="${i}">
      <canvas class="preview" width="220" height="140"></canvas>
      <b>${track.name}</b>
      <small>${track.blurb}</small>
      <small class="diff">${'★'.repeat(track.difficulty)}${'☆'.repeat(3 - track.difficulty)}</small>
    </button>`).join('');
  trackList.querySelectorAll('canvas.preview').forEach((cv, i) => trackPreview(TRACKS[i], cv));
  carList.querySelectorAll('[data-car]').forEach((el) => {
    el.addEventListener('click', () => {
      sounds.unlock();
      selectedCar = Number(el.dataset.car);
      buildMenu();
    });
  });
  trackList.querySelectorAll('[data-track]').forEach((el) => {
    el.addEventListener('click', () => {
      sounds.unlock();
      selectedTrack = Number(el.dataset.track);
      buildMenu();
    });
  });
}

function showMenu(show) {
  $('menu').classList.toggle('hidden', !show);
  $('hud').classList.toggle('hidden', show);
  if (show) {
    buildMenu();
    if (race) race.phase = PHASE.MENU;
  }
}

function showResults(show) {
  $('results').classList.toggle('hidden', !show);
  if (!show) return;
  const order = race.finalOrder || race.updatePositions();
  $('results-body').innerHTML = order.map((car) => {
    const tag = car.isPlayer ? 'YOU' : '';
    return `<tr class="${car.isPlayer ? 'you' : ''}">
      <td>${car.position}</td>
      <td><span class="swatch" style="background:${car.def.color}"></span> #${car.def.number} ${car.def.name} ${tag}</td>
      <td>${car.lastLap ? formatTime(car.lastLap) : '—'}</td>
      <td>${car.finishTime !== null && car.finishTime !== undefined ? formatTime(car.finishTime) : 'DNF'}</td>
    </tr>`;
  }).join('');
  $('best-lap').textContent = race.bestLap !== null ? formatTime(race.bestLap) : '—';
  const winnerTime = race.finalOrder && race.finalOrder[0] && race.finalOrder[0].finishTime;
  $('race-time').textContent = winnerTime !== null && winnerTime !== undefined
    ? formatTime(winnerTime)
    : formatTime(race.time);
}

$('start-btn').addEventListener('click', () => {
  sounds.unlock();
  newRace(selectedTrack, selectedCar);
  race.startCountdown();
  sounds.countdownBeeps();
});
$('again-btn').addEventListener('click', () => {
  sounds.unlock();
  newRace(selectedTrack, selectedCar);
  race.startCountdown();
  sounds.countdownBeeps();
});
$('change-btn').addEventListener('click', () => {
  showResults(false);
  newRace(selectedTrack, selectedCar);
  showMenu(true);
});
$('mute-btn').addEventListener('click', () => {
  sounds.unlock();
  $('mute-btn').textContent = sounds.toggleMute() ? '🔇 Sound off' : '🔊 Sound on';
});

// ---------- HUD ----------

function updateHud() {
  const p = race.player;
  const kmh = Math.round(Math.abs(p.speed) * RACE.kmhPerUnit);
  $('speed').textContent = String(kmh);
  $('lap').textContent = `${Math.min(Math.max(1, p.lap), RACE.laps)}/${RACE.laps}`;
  $('position').textContent = `P${p.position || 6}/6`;
  $('race-clock').textContent = formatTime(race.time);
  $('best').textContent = race.bestLap !== null ? formatTime(race.bestLap) : '--:--.---';
  $('track-name').textContent = race.track.def.name;
  $('car-name').textContent = p.def.name;
  const msg = $('message');
  if (race.messageTime > 0 && race.message) {
    msg.textContent = race.message;
    msg.classList.remove('hidden');
  } else {
    msg.classList.add('hidden');
  }
  const pauseEl = $('paused');
  pauseEl.classList.toggle('hidden', !paused);
}

// ---------- frame loop ----------

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (shotStaged) {
    // Frozen staged frame: draw only, so the screenshot is stable.
    renderer.updateParticles(1 / 60);
    for (const car of shotStaged.race.cars) {
      if (car.drifting) renderer.spawnSmoke(car.x, car.y);
    }
    renderer.draw(shotStaged.race, 0, 0);
    requestAnimationFrame(frame);
    return;
  }

  if (input.wasPressed('p') || input.wasPressed('P')) {
    if (race.phase === PHASE.RACING) paused = !paused;
  }
  if (input.wasPressed('m') || input.wasPressed('M')) {
    sounds.toggleMute();
  }
  if (input.wasPressed('r') || input.wasPressed('R')) {
    if (race.phase === PHASE.RACING || race.phase === PHASE.FINISHED) {
      newRace(selectedTrack, selectedCar);
      race.startCountdown();
      sounds.countdownBeeps();
    }
  }
  if (input.wasPressed('Enter')) {
    if (race.phase === PHASE.MENU) $('start-btn').click();
    else if (race.phase === PHASE.FINISHED) $('again-btn').click();
  }

  if (!paused && race.phase !== PHASE.MENU) {
    race.update(dt, input);
  }
  if (race.phase === PHASE.FINISHED && !wasFinished) {
    wasFinished = true;
    sounds.finishJingle();
    renderer.spawnConfetti(race.player.x, race.player.y);
    showResults(true);
  }
  // Smoke and dust trail the cars that are sliding or off the road.
  for (const car of race.cars) {
    if (car.drifting) renderer.spawnSmoke(car.x - Math.cos(car.heading) * 22, car.y - Math.sin(car.heading) * 22);
    if (car.offTrack && Math.abs(car.speed) > 120) renderer.spawnDust(car.x, car.y);
  }
  renderer.updateParticles(dt);
  renderer.draw(race, dt, now / 1000);
  sounds.update(
    race.player.speed,
    race.player.def.topSpeed,
    race.player.throttle,
    race.player.drifting,
    race.phase === PHASE.RACING && !paused,
  );
  updateHud();
  input.endFrame();
  requestAnimationFrame(frame);
}

// ---------- boot ----------

if (shotName) {
  shotStaged = stageShot(shotName, seed);
  race = shotStaged.race;
  renderer.buildScenery(race.track, race.seed);
  renderer.camera.x = race.player.x;
  renderer.camera.y = race.player.y;
  renderer.camera.zoom = 0.62;
  if (shotStaged.mode === 'menu') {
    showMenu(true);
  } else {
    showMenu(false);
    if (shotStaged.mode === 'finish') showResults(true);
  }
  updateHud();
} else {
  newRace(selectedTrack, selectedCar);
  showMenu(true);
}
requestAnimationFrame(frame);
