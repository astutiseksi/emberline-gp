// Emberline GP — render.js
// One job: draw everything. The world (grass, asphalt, curbs, the
// checkered line, trees and stands), the cars with their own
// silhouettes, skid marks, smoke, speed lines, the minimap and the
// countdown lights. The HUD text lives in the DOM (main.js); the
// canvas holds the picture.

import { clamp, makeRng } from './utils.js';
import { RACE } from './config.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.camera = { x: 0, y: 0, zoom: 0.62 };
    this.scenery = null;
    this.shake = 0;
  }

  buildScenery(track, seed) {
    const rng = makeRng(seed * 7 + 13);
    const trees = [];
    const stands = [];
    const b = track.bounds;
    for (let i = 0; i < 260; i++) {
      const x = b.minX + rng() * (b.maxX - b.minX);
      const y = b.minY + rng() * (b.maxY - b.minY);
      const loc = track.locate(x, y, 0);
      if (Math.abs(loc.lateral) < track.width / 2 + 90) continue;
      trees.push({ x, y, r: 16 + rng() * 22, shade: rng() });
    }
    // Grandstands: a few blocks parked beside the start straight.
    for (let k = 0; k < 4; k++) {
      const s = track.length - 320 - k * 130;
      const [x, y] = track.pointAt(s);
      const t = track.tangentAt(s);
      const side = k % 2 === 0 ? 1 : -1;
      stands.push({
        x: x - Math.sin(t) * side * (track.width / 2 + 150),
        y: y + Math.cos(t) * side * (track.width / 2 + 150),
        angle: t,
      });
    }
    this.scenery = { trees, stands };
  }

  spawnSmoke(x, y) {
    if (this.particles.length > 320) return;
    this.particles.push({ kind: 'smoke', x, y, vx: 0, vy: 0, r: 10, life: 0.7, max: 0.7 });
  }

  spawnDust(x, y) {
    if (this.particles.length > 320) return;
    this.particles.push({ kind: 'dust', x, y, vx: 0, vy: 0, r: 8, life: 0.5, max: 0.5 });
  }

  spawnConfetti(x, y) {
    const colors = ['#e5484d', '#ffd166', '#1971c2', '#2f9e44', '#f783ac'];
    for (let i = 0; i < 90; i++) {
      this.particles.push({
        kind: 'confetti', x: x + (Math.random() - 0.5) * 500, y: y + (Math.random() - 0.5) * 300,
        vx: (Math.random() - 0.5) * 60, vy: 40 + Math.random() * 90,
        r: 4 + Math.random() * 4, life: 2.4, max: 2.4,
        color: colors[i % colors.length],
      });
    }
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'smoke') p.r += 26 * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  draw(race, dt, time) {
    const ctx = this.ctx;
    const { width: W, height: H } = this.canvas;
    const track = race.track;
    const player = race.player;
    const def = track.def;

    // Camera follows the player, zooms out a touch with speed, and
    // shakes when the car is off the tarmac or scraping.
    const speedRatio = player ? clamp(Math.abs(player.speed) / player.def.topSpeed, 0, 1) : 0;
    const targetZoom = 0.62 - speedRatio * 0.1;
    this.camera.zoom += (targetZoom - this.camera.zoom) * Math.min(1, dt * 2);
    const focus = player || { x: 2200, y: 1500 };
    this.camera.x += (focus.x - this.camera.x) * Math.min(1, dt * 6);
    this.camera.y += (focus.y - this.camera.y) * Math.min(1, dt * 6);
    this.shake = player && player.offTrack && Math.abs(player.speed) > 60 ? 5 : 0;
    const shX = (Math.random() - 0.5) * this.shake;
    const shY = (Math.random() - 0.5) * this.shake;

    ctx.save();
    ctx.fillStyle = def.grass;
    ctx.fillRect(0, 0, W, H);
    ctx.translate(W / 2 + shX, H / 2 + shY);
    ctx.scale(this.camera.zoom, this.camera.zoom);
    ctx.translate(-this.camera.x, -this.camera.y);

    this.drawGrass(ctx, track, def);
    this.drawTrack(ctx, track);
    this.drawStartLine(ctx, track);
    this.drawSkids(ctx, race.cars);
    this.drawScenery(ctx);
    for (const car of [...race.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0))) {
      this.drawCar(ctx, car);
    }
    this.drawParticles(ctx);
    ctx.restore();

    // Speed you can see: streaks at the screen edges when flat out.
    if (speedRatio > 0.72 && race.phase === 'racing') this.drawSpeedLines(ctx, speedRatio);

    if (race.phase !== 'menu') this.drawMinimap(ctx, race);
    if (race.phase === 'countdown') this.drawCountdown(ctx, race);
  }

  drawGrass(ctx, track, def) {
    // Mown stripes across the whole infield, then darker patches.
    ctx.fillStyle = def.grassDark;
    const b = track.bounds;
    for (let y = b.minY; y < b.maxY; y += 260) {
      ctx.fillRect(b.minX, y, b.maxX - b.minX, 130);
    }
  }

  drawTrack(ctx, track) {
    const pts = track.pts;
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
    };
    // Asphalt.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    path();
    ctx.strokeStyle = '#3d3d3d';
    ctx.lineWidth = track.width;
    ctx.stroke();
    // Inner asphalt tone.
    path();
    ctx.strokeStyle = '#464646';
    ctx.lineWidth = track.width - 14;
    ctx.stroke();
    // Edge lines.
    path();
    ctx.strokeStyle = '#f8f9fa';
    ctx.lineWidth = 5;
    ctx.setLineDash([]);
    ctx.stroke();
    // Centre dashes.
    path();
    ctx.strokeStyle = 'rgba(248,249,250,0.55)';
    ctx.lineWidth = 4;
    ctx.setLineDash([46, 54]);
    ctx.stroke();
    ctx.setLineDash([]);
    // Red-white curbs on the corners: short painted segments where
    // the curvature is high, on the outside of the bend.
    for (let i = 0; i < track.n; i += 2) {
      if (track.curv[i] < 0.0016) continue;
      const a = pts[i];
      const b = pts[(i + 2) % track.n];
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.strokeStyle = (Math.floor(i / 2) % 2 === 0) ? '#e03131' : '#f8f9fa';
      ctx.lineWidth = 12;
      ctx.stroke();
    }
  }

  drawStartLine(ctx, track) {
    const [x, y] = track.pointAt(0);
    const t = track.tangentAt(0);
    const w = track.width;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(t);
    // Checkered finish line across the asphalt.
    const cols = 8;
    const rows = 2;
    const cw = w / cols;
    const ch = 26;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f8f9fa' : '#111111';
        ctx.fillRect(-w / 2 + c * cw, -ch + r * ch, cw, ch);
      }
    }
    ctx.restore();
  }

  drawSkids(ctx, cars) {
    for (const car of cars) {
      for (const m of car.trail) {
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.rotate(m.a);
        ctx.globalAlpha = Math.max(0, m.life) * 0.5;
        ctx.fillStyle = '#1a1a1a';
        ctx.fillRect(-14, -13, 28, 5);
        ctx.fillRect(-14, 8, 28, 5);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  drawScenery(ctx) {
    if (!this.scenery) return;
    for (const s of this.scenery.stands) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.fillStyle = '#868e96';
      ctx.fillRect(-90, -40, 180, 80);
      ctx.fillStyle = '#495057';
      for (let r = 0; r < 3; r++) ctx.fillRect(-84, -34 + r * 26, 168, 18);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(-90, -46, 180, 8);
      ctx.restore();
    }
    for (const t of this.scenery.trees) {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.ellipse(t.x + 6, t.y + 8, t.r, t.r * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = t.shade > 0.5 ? '#2b8a3e' : '#37b24d';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5c940d';
      ctx.beginPath();
      ctx.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawCar(ctx, car) {
    const def = car.def;
    ctx.save();
    ctx.translate(car.x, car.y);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(3, 5, 30, 17, car.heading, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.heading + car.slip);
    // Body, by silhouette.
    ctx.fillStyle = def.dark;
    ctx.strokeStyle = def.dark;
    if (def.shape === 'wedge') {
      ctx.beginPath();
      ctx.moveTo(30, 0); ctx.lineTo(12, -13); ctx.lineTo(-24, -14);
      ctx.lineTo(-28, -8); ctx.lineTo(-28, 8); ctx.lineTo(-24, 14);
      ctx.lineTo(12, 13); ctx.closePath();
      ctx.fill();
      // Rear wing.
      ctx.fillRect(-30, -16, 7, 32);
    } else if (def.shape === 'hatch') {
      ctx.beginPath();
      ctx.roundRect(-26, -14, 52, 28, 9);
      ctx.fill();
      // Roof pod.
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.roundRect(-8, -11, 22, 22, 6);
      ctx.fill();
    } else {
      // GT: long nose, low tail fin.
      ctx.beginPath();
      ctx.moveTo(32, 0); ctx.lineTo(20, -11); ctx.lineTo(-20, -13);
      ctx.lineTo(-28, -6); ctx.lineTo(-28, 6); ctx.lineTo(-20, 13);
      ctx.lineTo(20, 11); ctx.closePath();
      ctx.fill();
      ctx.fillRect(-30, -15, 5, 30);
    }
    // Main body colour over the dark outline.
    ctx.fillStyle = def.color;
    if (def.shape === 'wedge') {
      ctx.beginPath();
      ctx.moveTo(28, 0); ctx.lineTo(11, -11); ctx.lineTo(-22, -12);
      ctx.lineTo(-25, -7); ctx.lineTo(-25, 7); ctx.lineTo(-22, 12);
      ctx.lineTo(11, 11); ctx.closePath();
      ctx.fill();
    } else if (def.shape === 'hatch') {
      ctx.beginPath();
      ctx.roundRect(-24, -12, 48, 24, 8);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(30, 0); ctx.lineTo(19, -9); ctx.lineTo(-19, -11);
      ctx.lineTo(-25, -5); ctx.lineTo(-25, 5); ctx.lineTo(-19, 11);
      ctx.lineTo(19, 9); ctx.closePath();
      ctx.fill();
    }
    // Windshield and cabin.
    ctx.fillStyle = '#101820';
    ctx.beginPath();
    ctx.roundRect(2, -8, 12, 16, 3);
    ctx.fill();
    // Number roundel on the roof.
    ctx.fillStyle = '#f8f9fa';
    ctx.beginPath();
    ctx.arc(-10, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111111';
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(def.number), -10, 0.5);
    // Brake lights glow when braking.
    if (car.brake > 0) {
      ctx.fillStyle = '#ff0000';
      ctx.globalAlpha = 0.9;
      ctx.fillRect(-29, -11, 4, 6);
      ctx.fillRect(-29, 5, 4, 6);
      ctx.globalAlpha = 1;
    }
    // Player marker: a small arrow above the player's car.
    if (car.isPlayer) {
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.moveTo(0, -34); ctx.lineTo(-7, -24); ctx.lineTo(7, -24);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  drawParticles(ctx) {
    for (const p of this.particles) {
      const a = clamp(p.life / p.max, 0, 1);
      if (p.kind === 'smoke') {
        ctx.globalAlpha = a * 0.45;
        ctx.fillStyle = '#dee2e6';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'dust') {
        ctx.globalAlpha = a * 0.5;
        ctx.fillStyle = '#b08968';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r * 0.6);
      }
    }
    ctx.globalAlpha = 1;
  }

  drawSpeedLines(ctx, ratio) {
    const { width: W, height: H } = this.canvas;
    ctx.save();
    ctx.strokeStyle = `rgba(255,255,255,${0.25 + ratio * 0.3})`;
    ctx.lineWidth = 2;
    const n = Math.floor(6 + ratio * 14);
    for (let i = 0; i < n; i++) {
      const angle = (i / n) * Math.PI * 2 + 0.35;
      const r0 = Math.min(W, H) * 0.42;
      const r1 = r0 + 60 + ratio * 90;
      const cx = W / 2, cy = H / 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * r0, cy + Math.sin(angle) * r0);
      ctx.lineTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawMinimap(ctx, race) {
    const track = race.track;
    const size = 168;
    const x0 = this.canvas.width - size - 16;
    const y0 = this.canvas.height - size - 16;
    const b = track.bounds;
    const scale = Math.min(size / (b.maxX - b.minX), size / (b.maxY - b.minY));
    const ox = x0 + (size - (b.maxX - b.minX) * scale) / 2;
    const oy = y0 + (size - (b.maxY - b.minY) * scale) / 2;
    const px = (x) => ox + (x - b.minX) * scale;
    const py = (y) => oy + (y - b.minY) * scale;
    ctx.save();
    ctx.globalAlpha = 0.88;
    ctx.fillStyle = '#212529';
    ctx.beginPath();
    ctx.roundRect(x0 - 6, y0 - 6, size + 12, size + 12, 10);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    for (let i = 0; i < track.pts.length; i++) {
      const [x, y] = track.pts[i];
      if (i === 0) ctx.moveTo(px(x), py(y));
      else ctx.lineTo(px(x), py(y));
    }
    ctx.closePath();
    ctx.strokeStyle = '#868e96';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = '#f8f9fa';
    ctx.lineWidth = 3;
    ctx.stroke();
    for (const car of race.cars) {
      ctx.fillStyle = car.isPlayer ? '#ffd166' : car.def.color;
      ctx.beginPath();
      ctx.arc(px(car.x), py(car.y), car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawCountdown(ctx, race) {
    const lights = race.countdownLights();
    const { width: W } = this.canvas;
    const cy = 120;
    const cx = W / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(17,17,17,0.85)';
    ctx.beginPath();
    ctx.roundRect(cx - 150, cy - 44, 300, 88, 16);
    ctx.fill();
    for (let i = 0; i < 3; i++) {
      const x = cx - 84 + i * 84;
      const lit = lights === -1 ? true : i < lights;
      const go = lights === -1;
      ctx.beginPath();
      ctx.arc(x, cy, 28, 0, Math.PI * 2);
      ctx.fillStyle = lit ? (go ? '#2f9e44' : '#e03131') : '#343a40';
      ctx.fill();
      ctx.strokeStyle = '#f8f9fa';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.fillStyle = '#f8f9fa';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(lights === -1 ? 'GO!' : 'GET READY', cx, cy + 68);
    ctx.restore();
  }
}
