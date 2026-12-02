// Ghostline GP — every tuning number, colour and car/track definition in one place.
// The world is a fixed 2560x1600 night city; the renderer shows a 1280x720 window of it
// through a camera that follows the player, so no rule below depends on the screen size.

export const FIELD = { width: 2560, height: 1600 };
export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A race is this many laps of the circuit. */
export const LAPS = 3;

/** How many rivals race beside the player (player + rivals = 4 cars). */
export const RIVALS = 3;

/** Pixels per second shown as 1 km/h on the speed readout. */
export const KMH_PER_PX = 0.42;

/** Road half-width in pixels: the asphalt is this wide either side of the centreline. */
export const ROAD_HALF = 58;

/** Countdown lights, in seconds, before the green light. */
export const COUNTDOWN = { red: 0.7, amber: 0.7, green: 0.4 };

/** The three cars you can pick. Same engine, three different answers to the same corners. */
export const CARS = [
  {
    id: 'vortex',
    name: 'VORTEX',
    tag: 'Balanced coupe',
    body: '#ff4d6d',
    trim: '#ffd166',
    topSpeed: 430,
    accel: 300,
    grip: 1.0,
    drift: 1.0,
    shape: 'coupe',
    blurb: 'Grips everywhere. Drifts on command.',
  },
  {
    id: 'comet',
    name: 'COMET',
    tag: 'Drift wedge',
    body: '#4cc9f0',
    trim: '#f72585',
    topSpeed: 470,
    accel: 260,
    grip: 0.82,
    drift: 1.35,
    shape: 'wedge',
    blurb: 'Loose tail, huge top speed.',
  },
  {
    id: 'brick',
    name: 'BRICK',
    tag: 'Heavy hauler',
    body: '#ffd166',
    trim: '#22223b',
    topSpeed: 400,
    accel: 340,
    grip: 1.18,
    drift: 0.75,
    shape: 'box',
    blurb: 'Brakes late, never slides.',
  },
];

/** Rival drivers: names and the car each one drives. */
export const RIVALS_DEFS = [
  { name: 'NOVA', car: 1, skill: 0.97 },
  { name: 'JUNO', car: 0, skill: 0.93 },
  { name: 'KIP', car: 2, skill: 0.89 },
];

/**
 * The two circuits. Each is a closed loop of control points the track builder turns into a
 * smooth centreline; the shape is the memory hook, so each one has a corner you can name.
 * Track A: a lightning-bolt loop — a long straight, a hairpin, then S-curves home.
 * Track B: a harbour sprint — fast sweepers and one tight chicane that punishes late braking.
 */
export const TRACKS = [
  {
    id: 'neon-loop',
    name: 'NEON LOOP',
    tag: 'Hairpin · S-curves · long straight',
    points: [
      [380, 1180], [700, 1300], [1080, 1280], [1500, 1240], [1900, 1150],
      [2160, 980], [2220, 760], [2060, 560], [1800, 470], [1560, 540],
      [1380, 700], [1180, 620], [980, 460], [700, 380], [470, 460],
      [330, 700], [300, 950],
    ],
  },
  {
    id: 'harbour-sprint',
    name: 'HARBOUR SPRINT',
    tag: 'Fast sweepers · one nasty chicane',
    points: [
      [420, 900], [760, 1120], [1200, 1180], [1700, 1120], [2080, 940],
      [2240, 700], [2100, 480], [1760, 380], [1440, 420], [1240, 560],
      [1060, 760], [880, 560], [640, 420], [420, 520],
    ],
  },
];

/** Drift charges the boost meter; a full meter is one boost. */
export const BOOST = {
  chargePerSecondDrifting: 0.55,
  drainPerSecond: 0.12,
  boostSeconds: 2.2,
  boostAccel: 260,
  boostTopSpeed: 130,
};

/** Off the asphalt the car drags and throws dust, but never stops dead. */
export const OFFTRACK = { drag: 0.55, maxSpeed: 170 };

export const PALETTE = {
  backdrop: '#070a18',
  ground: '#0b0f22',
  block: '#11162e',
  blockEdge: '#1d2447',
  asphalt: '#232838',
  asphaltEdge: '#3a415c',
  curbA: '#ff4d6d',
  curbB: '#f8f9fa',
  line: '#ffd166',
  startLine: '#f8f9fa',
  text: '#f1f3f8',
  muted: '#9aa3bd',
  panel: 'rgba(10, 13, 30, 0.82)',
  panelEdge: '#2c3352',
  boost: '#38f2c8',
  boostEmpty: '#2c3352',
  ghost: 'rgba(255, 255, 255, 0.4)',
  skid: 'rgba(8, 8, 14, 0.55)',
  smoke: 'rgba(200, 205, 225, 0.28)',
  spark: '#ffd166',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best lap and last result are kept between visits (this browser only). */
export const BEST_KEY = 'ghostline-gp.best';
export const RESULTS_KEY = 'ghostline-gp.results';
