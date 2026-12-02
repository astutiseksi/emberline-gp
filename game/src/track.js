// Emberline GP — track.js
// One job: turn a track's control points into a drivable circuit and
// answer "where am I on it?" queries: nearest point, progress along
// the lap, lateral offset, tangent and curvature ahead.

import { clamp, angleDiff } from './utils.js';

// Sample a closed Catmull-Rom spline through the control points.
function sampleSpline(points, step) {
  const n = points.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const count = Math.max(4, Math.round(segLen / step));
    for (let j = 0; j < count; j++) {
      const t = j / count;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * (
        2 * p1[0] + (-p0[0] + p2[0]) * t +
        (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
        (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3
      );
      const y = 0.5 * (
        2 * p1[1] + (-p0[1] + p2[1]) * t +
        (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
        (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3
      );
      out.push([x, y]);
    }
  }
  return out;
}

export class Track {
  constructor(def) {
    this.def = def;
    this.width = def.width;
    this.pts = sampleSpline(def.points, 9);
    this.n = this.pts.length;
    // Cumulative distance along the loop and the tangent at each sample.
    this.dist = new Array(this.n + 1);
    this.dist[0] = 0;
    for (let i = 0; i < this.n; i++) {
      const a = this.pts[i];
      const b = this.pts[(i + 1) % this.n];
      this.dist[i + 1] = this.dist[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    this.length = this.dist[this.n];
    this.tangent = new Array(this.n);
    for (let i = 0; i < this.n; i++) {
      const a = this.pts[(i - 1 + this.n) % this.n];
      const b = this.pts[(i + 1) % this.n];
      this.tangent[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
    }
    // Curvature at each sample: how fast the tangent turns per unit of
    // distance. Corners are where this is large; the physics and the AI
    // both read it to decide a safe speed.
    this.curv = new Array(this.n);
    for (let i = 0; i < this.n; i++) {
      const ahead = this.tangent[(i + 6) % this.n];
      const behind = this.tangent[(i - 6 + this.n) % this.n];
      const ds = this.distAt(i + 6) - this.distAt(i - 6);
      this.curv[i] = Math.abs(angleDiff(behind, ahead)) / Math.max(1, ds);
    }
    // World bounds of the circuit, for the camera and the scenery.
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, y] of this.pts) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
    this.bounds = { minX: minX - 500, minY: minY - 500, maxX: maxX + 500, maxY: maxY + 500 };
  }

  // Distance along the loop at sample index i (wraps around the loop).
  distAt(i) {
    const k = ((i % this.n) + this.n) % this.n;
    const laps = Math.floor(i / this.n);
    return this.dist[k] + laps * this.length;
  }

  // Sample index nearest to distance s along the loop.
  indexAt(s) {
    const d = ((s % this.length) + this.length) % this.length;
    let lo = 0, hi = this.n;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.dist[mid] < d) lo = mid + 1;
      else hi = mid;
    }
    return lo % this.n;
  }

  pointAt(s) {
    const i = this.indexAt(s);
    const j = (i + 1) % this.n;
    const d0 = this.dist[i];
    const d1 = d0 + Math.hypot(this.pts[j][0] - this.pts[i][0], this.pts[j][1] - this.pts[i][1]);
    const t = d1 > d0 ? clamp(((((s % this.length) + this.length) % this.length) - d0) / (d1 - d0), 0, 1) : 0;
    return [
      this.pts[i][0] + (this.pts[j][0] - this.pts[i][0]) * t,
      this.pts[i][1] + (this.pts[j][1] - this.pts[i][1]) * t,
    ];
  }

  tangentAt(s) {
    return this.tangent[this.indexAt(s)];
  }

  curvatureAt(s) {
    return this.curv[this.indexAt(s)];
  }

  // Largest curvature in the stretch [s, s + ahead]: the corner the car
  // is about to meet. This is what makes braking early pay off.
  maxCurvatureAhead(s, ahead) {
    let m = 0;
    const steps = Math.max(2, Math.round(ahead / 60));
    for (let k = 0; k <= steps; k++) {
      m = Math.max(m, this.curvatureAt(s + (ahead * k) / steps));
    }
    return m;
  }

  // Nearest sample to (x, y), searching a window around a hint index so
  // a car that moves a little each frame costs almost nothing to locate.
  // Returns { s, lateral, index } where lateral is signed: positive is
  // to the left of the driving direction.
  locate(x, y, hintIndex = 0) {
    let best = -1;
    let bestD2 = Infinity;
    const window = 60;
    for (let k = -window; k <= window; k++) {
      const i = (((hintIndex + k) % this.n) + this.n) % this.n;
      const dx = x - this.pts[i][0];
      const dy = y - this.pts[i][1];
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
    // The window can lose a car that teleports (race start, reset), so
    // fall back to a full scan when the best hit is far away.
    if (bestD2 > this.width * this.width * 4) {
      for (let i = 0; i < this.n; i++) {
        const dx = x - this.pts[i][0];
        const dy = y - this.pts[i][1];
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) { bestD2 = d2; best = i; }
      }
    }
    const t = this.tangent[best];
    const dx = x - this.pts[best][0];
    const dy = y - this.pts[best][1];
    const lateral = -Math.sin(t) * dx + Math.cos(t) * dy;
    return { s: this.dist[best], lateral, index: best };
  }

  // Grid slot on the start straight, slot 0 at the front.
  gridSlot(slot, laneOffset) {
    const s = this.length - 90 - slot * 68;
    const [x, y] = this.pointAt(s);
    const t = this.tangentAt(s);
    const nx = -Math.sin(t);
    const ny = Math.cos(t);
    return { x: x + nx * laneOffset, y: y + ny * laneOffset, heading: t };
  }
}
