// Emberline GP — ai.js
// One job: drive the five opponent cars. Each follows a racing line
// with its own lane offset and skill, brakes for the corner ahead at
// a speed its tyres can hold, and rubber-bands gently toward the
// player so the field stays close for the whole race.

import { clamp, angleDiff } from './utils.js';
import { cornerSpeed, steeringSpeed } from './physics.js';
import { RACE } from './config.js';

export function makeAiDriver(car, laneOffset, skill, rng) {
  return {
    car,
    laneOffset,
    skill, // 0..1: higher is a faster, later-braking driver
    wobble: rng() * Math.PI * 2,
    // Rubber-band state, eased so the field never teleports.
    pace: 1,
  };
}

// Drive one AI car for a frame. `gapToPlayer` is signed: positive when
// this car is ahead of the player (in race progress), negative behind.
export function updateAiDriver(driver, track, dt, gapToPlayer, time) {
  const car = driver.car;
  const def = car.def;

  // Racing line: the centreline, offset into this driver's lane, with
  // a slow wander so the cars do not drive in a perfect single file.
  const lookahead = RACE.aiLookaheadMin + Math.abs(car.speed) * 0.55;
  const targetS = car.s + lookahead;
  const wander = Math.sin(time * 0.7 + driver.wobble) * 26;
  const target = track.pointAt(targetS);
  const tangent = track.tangentAt(targetS);
  const tx = target[0] - Math.sin(tangent) * (driver.laneOffset + wander);
  const ty = target[1] + Math.cos(tangent) * (driver.laneOffset + wander);
  const desired = Math.atan2(ty - car.y, tx - car.x);
  const steerErr = angleDiff(car.heading, desired);
  car.steerInput = clamp(steerErr * 2.4, -1, 1);

  // Corner speed: the fastest the tyres hold through the worst bend in
  // the stretch ahead. Brake early when the corner demands it.
  const ahead = Math.max(200, Math.abs(car.speed) * 1.1);
  const k = track.maxCurvatureAhead(car.s + 40, ahead);
  let safe = Math.min(cornerSpeed(def.grip, k), steeringSpeed(def, k));
  // Skill moves the braking point: the best drivers brake later and
  // carry a little more speed through the turn.
  safe *= 0.9 + driver.skill * 0.18;

  // Rubber-band: a car far ahead of the player eases off, one far
  // behind finds a little extra, so the field stays within a few
  // seconds of the player all race long. The effect is capped so it
  // never looks fake: at most a few percent either way.
  const targetPace = clamp(1 - gapToPlayer / 2600, 0.93, 1.05);
  driver.pace += (targetPace - driver.pace) * Math.min(1, dt * 0.5);
  safe *= driver.pace;

  const top = def.topSpeed * (0.92 + driver.skill * 0.08) * driver.pace;
  const want = Math.min(top, safe);
  if (car.speed < want) {
    car.throttle = 1;
    car.brake = 0;
  } else if (car.speed > want + 24) {
    car.throttle = 0;
    car.brake = 1;
  } else {
    car.throttle = 0.35;
    car.brake = 0;
  }
}
