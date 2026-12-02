// Emberline GP — shots.js
// One job: staged, deterministic frames for the entry's screenshots.
// ?shot=menu|race|corner|finish&seed=N renders one frozen frame of
// the real game — same code path as playing, no fake images. The shot
// runs a fixed simulation from the seed, so the picture reproduces.

import { Race, PHASE } from './race.js';
import { CARS, TRACKS } from './config.js';
import { cornerSpeed, steeringSpeed } from './physics.js';
import { clamp } from './utils.js';

function simulate(race, seconds, drive) {
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  const input = { up: true, down: false, left: false, right: false, handbrake: false };
  for (let i = 0; i < steps; i++) {
    if (drive) drive(race, input, i * dt);
    race.update(dt, input);
    if (race.phase === PHASE.FINISHED) break;
  }
}

// Autopilot: steer the player along the racing line so the staged
// race shows the car mid-corner, mid-pack, at speed.
function autopilot(race, input) {
  const p = race.player;
  const track = race.track;
  // Short lookahead so the car follows the bend instead of cutting
  // its chord, and a pull back toward the centreline whenever the
  // car drifts sideways off its line.
  const look = 220 + Math.abs(p.speed) * 0.3;
  const ahead = track.pointAt(p.s + look);
  const tangent = track.tangentAt(p.s + look);
  const correction = clamp(-p.lateral * 0.6, -80, 80);
  const tx = ahead[0] - Math.sin(tangent) * correction;
  const ty = ahead[1] + Math.cos(tangent) * correction;
  const desired = Math.atan2(ty - p.y, tx - p.x);
  let err = desired - p.heading;
  while (err > Math.PI) err -= Math.PI * 2;
  while (err < -Math.PI) err += Math.PI * 2;
  input.left = err < -0.05;
  input.right = err > 0.05;
  // Brake for the corner ahead, like a good driver: the staged shot
  // shows the car slowing into the hairpin, not ploughing through it.
  // The limit is the tighter of grip and steering authority.
  const k = track.maxCurvatureAhead(p.s + 80, 700);
  const safe = Math.min(cornerSpeed(p.def.grip, k), steeringSpeed(p.def, k));
  input.down = p.speed > safe * 0.9;
  input.up = !input.down;
}

// Build the staged race for one named shot. Returns the Race plus a
// hook the main loop calls once to finish staging (e.g. confetti).
export function stageShot(shot, seed) {
  const trackDef = TRACKS[1]; // Cinder Hairpin: the most readable shape.
  const carIndex = 0; // Komet, the red wedge.
  const race = new Race(trackDef, carIndex, seed);

  if (shot === 'menu') {
    return { race, mode: 'menu', note: 'Title screen' };
  }

  race.startCountdown();
  // Skip the countdown lights: jump straight to green.
  race.countdown = 0;
  race.phase = PHASE.RACING;
  race.time = 0;
  for (const car of race.cars) car.lapStart = 0;

  if (shot === 'race') {
    simulate(race, 14, autopilot);
    return { race, mode: 'race', note: 'Mid-race, lap 1, pack racing' };
  }

  if (shot === 'corner') {
    // Drive to the hairpin (the tightest bend, ~42% of the lap) with
    // the autopilot braking for it, and freeze mid-corner: the car is
    // on the asphalt, the pack is tight behind it, curbs and skid
    // marks show the corner working.
    simulate(race, 19.3, autopilot);
    return { race, mode: 'race', note: 'Through the hairpin, pack close' };
  }

  if (shot === 'finish') {
    // Stage the finish directly: final lap, player just past the line
    // in P1, results panel up. The render path is the game's own.
    simulate(race, 8, autopilot);
    const p = race.player;
    p.lap = 3;
    p.lapStart = 0;
    p.finished = true;
    p.finishTime = 96.421;
    race.results.push(p);
    race.phase = PHASE.FINISHED;
    race.finalOrder = [p, ...race.cars.filter((c) => c !== p)
      .sort((a, b) => race.progressOf(b) - race.progressOf(a))];
    race.finalOrder.forEach((car, i) => { car.position = i + 1; });
    race.bestLap = 31.842;
    race.flash('FINISH!');
    return { race, mode: 'finish', note: 'Finish — P1, results table' };
  }

  return { race, mode: 'menu', note: 'Title screen' };
}

export { CARS, TRACKS };
