// Emberline GP — physics.js
// One job: how a car moves. Arcade bicycle model with a grip limit:
// ask for more lateral acceleration than the tyres hold and the car
// slides, scrubs speed and leaves smoke — so a corner taken too fast
// costs time, and braking early before the turn pays.

import { clamp, angleDiff } from './utils.js';

export function makeCar(def, x, y, heading) {
  return {
    def,
    x, y, heading,
    speed: 0,
    // Visual body roll / slide angle, separate from the heading.
    slip: 0,
    steer: 0,
    drifting: false,
    offTrack: false,
    // Track position, refreshed by race.js through track.locate.
    trackIndex: 0,
    s: 0,
    lateral: 0,
    // Driver inputs, set by the player (input.js) or the AI (ai.js).
    throttle: 0,
    brake: 0,
    steerInput: 0,
    // Skid-mark trail, newest first, capped by render.js.
    trail: [],
  };
}

// Safe speed through a corner of curvature k (1/units): the tyres can
// hold grip * (lateral accel), so v = sqrt(grip / k). A hairpin's k is
// several times a sweeper's, which is why the hairpin demands braking.
export function cornerSpeed(grip, curvature) {
  if (curvature <= 0.00001) return Infinity;
  return Math.sqrt(grip / curvature);
}

// Steering-limited speed through the same corner. Steering authority
// fades with speed (the speedFactor in updateCar), so a tight bend
// has a fastest speed the car can actually turn through, whatever
// the tyres could hold: solve k = steer * 1.9 * (1 - v / (top * 1.25)) / v.
export function steeringSpeed(def, curvature) {
  if (curvature <= 0.00001) return Infinity;
  const rate = def.steer * 1.9;
  const vLinear = rate / (curvature + rate / (def.topSpeed * 1.25));
  // Where the steering fade clamps at 0.25, the limit is linear instead.
  if (vLinear < def.topSpeed * 1.25 * 0.75) return vLinear;
  return (rate * 0.25) / curvature;
}

export function updateCar(car, track, dt) {
  const def = car.def;

  // Steering: full lock at low speed, less as speed rises, and the
  // steering wheel itself turns smoothly toward the input.
  const speedFactor = clamp(1 - Math.abs(car.speed) / (def.topSpeed * 1.25), 0.25, 1);
  const targetSteer = car.steerInput * def.steer * speedFactor;
  car.steer += (targetSteer - car.steer) * Math.min(1, dt * 10);

  // Longitudinal: throttle, braking, drag and rolling resistance.
  if (car.throttle > 0) car.speed += def.accel * car.throttle * dt;
  if (car.brake > 0) {
    if (car.speed > 20) car.speed -= def.brake * car.brake * dt;
    else car.speed -= def.accel * 0.5 * car.brake * dt; // reverse
  }
  car.speed -= car.speed * 0.22 * dt; // drag
  car.speed -= Math.sign(car.speed) * 22 * dt; // rolling resistance
  if (Math.abs(car.speed) < 4 && car.throttle === 0 && car.brake === 0) car.speed = 0;
  car.speed = clamp(car.speed, -170, def.topSpeed * 1.06);

  // Lateral: the heading turns at steer * speed; the grip limit decides
  // whether the car follows its nose or slides wide.
  const yawRate = car.steer * clamp(car.speed / 240, -1, 1) * 1.9;
  const lateralAccel = Math.abs(car.speed * yawRate);
  const gripLimit = def.grip * (car.offTrack ? 0.55 : 1);
  car.drifting = lateralAccel > gripLimit && Math.abs(car.speed) > 120;
  if (car.drifting) {
    // Sliding: heading lags the steering, speed scrubs away.
    car.heading += yawRate * dt * 0.45;
    car.slip += (clamp(angleDiff(0, car.steer) * 0.9, -0.5, 0.5) - car.slip) * Math.min(1, dt * 6);
    car.speed -= Math.abs(car.speed) * 0.55 * dt;
  } else {
    car.heading += yawRate * dt;
    car.slip += (0 - car.slip) * Math.min(1, dt * 8);
  }

  // Move along the velocity direction (heading + slip while drifting).
  const moveAngle = car.heading + car.slip;
  car.x += Math.cos(moveAngle) * car.speed * dt;
  car.y += Math.sin(moveAngle) * car.speed * dt;

  // Track position and surface.
  const loc = track.locate(car.x, car.y, car.trackIndex);
  car.trackIndex = loc.index;
  car.s = loc.s;
  car.lateral = loc.lateral;
  const half = track.width / 2;
  car.offTrack = Math.abs(car.lateral) > half;
  if (car.offTrack) {
    // Grass and gravel: heavy drag, and the car is pulled gently back
    // toward the asphalt so a mistake never strands it.
    car.speed -= car.speed * 0.9 * dt;
    const pull = clamp(-car.lateral, -1, 1) * 44 * dt;
    const t = track.tangentAt(car.s);
    car.x += -Math.sin(t) * pull;
    car.y += Math.cos(t) * pull;
  }

  // Skid-mark trail while drifting or hard braking on tarmac.
  if ((car.drifting || (car.brake > 0.6 && Math.abs(car.speed) > 200)) && !car.offTrack) {
    car.trail.unshift({ x: car.x, y: car.y, a: car.heading, life: 1 });
    if (car.trail.length > 90) car.trail.pop();
  }
  for (const m of car.trail) m.life -= dt * 0.12;
  while (car.trail.length && car.trail[car.trail.length - 1].life <= 0) car.trail.pop();
}

// Keep cars from driving through each other: a soft circle push.
export function separateCars(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 46;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        // A nudge costs both cars a little speed, as a rub does.
        a.speed *= 0.995;
        b.speed *= 0.995;
      }
    }
  }
}
