// Emberline GP — config.js
// One job: every tunable number of the game. Car stats, track shapes,
// race settings and display constants live here and nowhere else.

export const WORLD = { width: 4400, height: 3000 };

export const RACE = {
  laps: 3,
  cars: 6,
  // Display speed shown to the player: world units per second * this.
  kmhPerUnit: 0.5,
  // How far ahead the AI looks when it plans its braking point.
  aiLookaheadMin: 260,
  aiLookaheadMax: 620,
};

// Cars the player can pick. Each one plays differently on purpose:
// top speed, acceleration and grip trade against each other, and each
// body has its own silhouette so the field is readable at a glance.
export const CARS = [
  {
    id: 'komet',
    name: 'Komet',
    blurb: 'Balanced all-rounder',
    color: '#e5484d',
    dark: '#8f1d20',
    accent: '#ffd166',
    // World units per second at full throttle on tarmac.
    topSpeed: 640,
    accel: 430,
    brake: 900,
    // Max lateral acceleration the tyres hold before the car slides.
    grip: 1500,
    steer: 2.6,
    // Body silhouette: wedge nose, wide rear wing.
    shape: 'wedge',
    number: 7,
  },
  {
    id: 'badger',
    name: 'Badger',
    blurb: 'Grips hard, launches hard',
    color: '#2f9e44',
    dark: '#14532d',
    accent: '#d3f9d8',
    topSpeed: 565,
    accel: 540,
    brake: 980,
    grip: 1850,
    steer: 2.9,
    // Body silhouette: short boxy hatch with a roof pod.
    shape: 'hatch',
    number: 12,
  },
  {
    id: 'falcon',
    name: 'Falcon',
    blurb: 'Fastest straight, loosest tail',
    color: '#1971c2',
    dark: '#0b3d66',
    accent: '#a5d8ff',
    topSpeed: 720,
    accel: 380,
    brake: 820,
    grip: 1250,
    steer: 2.4,
    // Body silhouette: long nose GT with a low tail fin.
    shape: 'gt',
    number: 27,
  },
];

// Tracks. Each is a closed loop of control points; track.js samples a
// Catmull-Rom spline through them. Shapes are deliberately different:
// a flowing coastal loop, a hairpin-and-S-curves test, and a long
// straight into a chicane and a tightening corner.
export const TRACKS = [
  {
    id: 'sunset-bay',
    name: 'Sunset Bay',
    blurb: 'Flowing coastal loop — sweepers reward carrying speed',
    width: 250,
    sky: '#ffe8c2',
    grass: '#5aa843',
    grassDark: '#4c8f38',
    difficulty: 1,
    points: [
      [700, 620], [1800, 420], [3000, 500], [3600, 920],
      [3720, 1600], [3300, 2220], [2400, 2520], [1500, 2420],
      [820, 2020], [600, 1300],
    ],
  },
  {
    id: 'cinder-hairpin',
    name: 'Cinder Hairpin',
    blurb: 'Hairpin plus S-curves — brake early or run wide',
    width: 225,
    sky: '#ffd9c9',
    grass: '#6a9a3f',
    grassDark: '#577f34',
    difficulty: 2,
    points: [
      [620, 720], [1600, 500], [2600, 600], [3300, 820],
      [3620, 1320], [3400, 1820], [2880, 2140], [2280, 2420],
      [1500, 2320], [920, 1820], [700, 1220],
    ],
  },
  {
    id: 'ember-ridge',
    name: 'Ember Ridge',
    blurb: 'Long straight, chicane, tightening final corner',
    width: 235,
    sky: '#e3d3ff',
    grass: '#4f9e57',
    grassDark: '#418748',
    difficulty: 3,
    points: [
      [600, 820], [2000, 500], [3400, 600], [3820, 1220],
      [3500, 1920], [2980, 1580], [2580, 2120], [1800, 2420],
      [900, 2220], [540, 1500],
    ],
  },
];

// Countdown timing (seconds) and the colours of the start lights.
export const COUNTDOWN = { lights: 3, lightTime: 0.8, goTime: 0.6 };
