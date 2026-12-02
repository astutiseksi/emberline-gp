// Emberline GP — race.js
// One job: the race itself. Grid, countdown, lap counting, live
// positions, lap times, the finish and the results table. It owns no
// drawing and no physics; it tells the other modules what to do.

import { Track } from './track.js';
import { makeCar, updateCar, separateCars } from './physics.js';
import { makeAiDriver, updateAiDriver } from './ai.js';
import { CARS, RACE, COUNTDOWN } from './config.js';
import { makeRng, formatTime } from './utils.js';

export const PHASE = {
  MENU: 'menu',
  COUNTDOWN: 'countdown',
  RACING: 'racing',
  FINISHED: 'finished',
};

export class Race {
  constructor(trackDef, carIndex, seed = 20261203) {
    this.track = new Track(trackDef);
    this.carIndex = carIndex;
    this.seed = seed;
    this.rng = makeRng(seed);
    this.phase = PHASE.MENU;
    this.time = 0;
    this.countdown = 0;
    this.cars = [];
    this.drivers = [];
    this.player = null;
    this.results = [];
    this.bestLap = null;
    this.lastLapStart = 0;
    this.message = '';
    this.messageTime = 0;
    this.setupGrid();
  }

  setupGrid() {
    // The player starts at the back of the grid (slot 5) so the race
    // is a fight forward through a close field, not a lonely cruise.
    const order = [];
    const aiCars = CARS.filter((_, i) => i !== this.carIndex);
    // Five AI cars: the two other player cars plus three clones of them
    // in different colours, so every silhouette appears on the grid.
    const aiDefs = [
      aiCars[0], aiCars[1],
      { ...aiCars[0], id: 'komet-2', color: '#f08c00', dark: '#7a4a00', accent: '#ffe8cc', number: 44 },
      { ...aiCars[1], id: 'falcon-2', color: '#9775fa', dark: '#4c2e8f', accent: '#e5dbff', number: 63 },
      { ...aiCars[0], id: 'badger-2', color: '#1098ad', dark: '#0a5561', accent: '#c5f6fa', number: 91 },
    ];
    const playerDef = CARS[this.carIndex];
    const defs = [aiDefs[0], aiDefs[1], aiDefs[2], aiDefs[3], aiDefs[4], playerDef];
    // Shuffle the AI skill order a little with the seeded RNG.
    const skills = [0.96, 0.88, 0.82, 0.74, 0.66].sort(() => this.rng() - 0.5);
    const lanes = [-70, 70, -70, 70, -70, 0];
    for (let i = 0; i < RACE.cars; i++) {
      const slot = this.track.gridSlot(i, lanes[i]);
      const car = makeCar(defs[i], slot.x, slot.y, slot.heading);
      car.isPlayer = i === RACE.cars - 1;
      car.raceProgress = 0;
      // Lap 0: still behind the line. The first crossing starts lap 1;
      // only later crossings complete a lap.
      car.lap = 0;
      car.lapStart = 0;
      car.lastLap = null;
      car.finished = false;
      car.finishTime = null;
      this.cars.push(car);
      if (!car.isPlayer) {
        this.drivers.push(makeAiDriver(car, lanes[i] * 0.6, skills[this.drivers.length], this.rng));
      } else {
        this.player = car;
      }
    }
    this.updatePositions();
  }

  startCountdown() {
    this.phase = PHASE.COUNTDOWN;
    this.countdown = COUNTDOWN.lights * COUNTDOWN.lightTime + COUNTDOWN.goTime;
    this.countdownMax = this.countdown;
    this.time = 0;
    for (const car of this.cars) {
      car.speed = 0;
      car.throttle = 0;
      car.brake = 0;
    }
  }

  // Race progress of a car in world units: laps completed * length + s.
  progressOf(car) {
    return (car.lap - 1) * this.track.length + car.s;
  }

  updatePositions() {
    const sorted = [...this.cars].sort((a, b) => this.progressOf(b) - this.progressOf(a));
    sorted.forEach((car, i) => { car.position = i + 1; });
    return sorted;
  }

  update(dt, input) {
    if (this.phase === PHASE.COUNTDOWN) {
      this.countdown -= dt;
      this.time += dt;
      if (this.countdown <= 0) {
        this.phase = PHASE.RACING;
        this.time = 0;
        this.lastLapStart = 0;
        for (const car of this.cars) car.lapStart = 0;
      }
      return;
    }
    if (this.phase !== PHASE.RACING) return;
    this.time += dt;

    // Player inputs.
    const p = this.player;
    p.throttle = input.up ? 1 : 0;
    p.brake = input.down ? 1 : 0;
    if (input.handbrake) { p.brake = 1; p.throttle = 0; }
    p.steerInput = (input.left ? -1 : 0) + (input.right ? 1 : 0);

    // AI drivers, rubber-banded to the player's progress.
    const playerProgress = this.progressOf(p);
    for (const driver of this.drivers) {
      const gap = this.progressOf(driver.car) - playerProgress;
      updateAiDriver(driver, this.track, dt, gap, this.time);
    }

    for (const car of this.cars) updateCar(car, this.track, dt);
    separateCars(this.cars);

    // Lap counting: a car's s wraps from near the length back to 0.
    // Accept the wrap only when the car is actually near the line, so
    // a spin or a shortcut across the infield cannot fake a lap.
    for (const car of this.cars) {
      if (car.finished) continue;
      const prev = car.prevS ?? car.s;
      const wrapped = prev > this.track.length * 0.85 && car.s < this.track.length * 0.15;
      if (wrapped) {
        if (car.lap === 0) {
          // First crossing: the race lap starts here, nothing timed yet.
          car.lap = 1;
          car.lapStart = this.time;
        } else {
          const lapTime = this.time - car.lapStart;
          const done = car.lap;
          car.lastLap = lapTime;
          if (car.isPlayer) {
            if (this.bestLap === null || lapTime < this.bestLap) this.bestLap = lapTime;
            this.flash(`LAP ${done} — ${formatTime(lapTime)}`);
          }
          car.lap += 1;
          car.lapStart = this.time;
          if (car.lap > RACE.laps) {
            car.finished = true;
            car.finishTime = this.time;
            this.results.push(car);
            if (car.isPlayer) this.flash('FINISH!');
          }
        }
      }
      car.prevS = car.s;
    }

    this.updatePositions();
    if (this.messageTime > 0) this.messageTime -= dt;

    // The race ends when the player finishes, or when every car has.
    if (p.finished || this.results.length === this.cars.length) {
      this.phase = PHASE.FINISHED;
      // Any car still out there keeps its place by progress.
      const order = this.updatePositions();
      this.finalOrder = [...this.results];
      for (const car of order) {
        if (!this.finalOrder.includes(car)) this.finalOrder.push(car);
      }
    }
  }

  flash(text) {
    this.message = text;
    this.messageTime = 2.4;
  }

  // Countdown lights currently lit (0..3), or -1 once the lights go out.
  countdownLights() {
    if (this.phase !== PHASE.COUNTDOWN) return -1;
    const elapsed = this.countdownMax - this.countdown;
    if (elapsed >= COUNTDOWN.lights * COUNTDOWN.lightTime) return -1;
    return Math.floor(elapsed / COUNTDOWN.lightTime) + 1;
  }
}
