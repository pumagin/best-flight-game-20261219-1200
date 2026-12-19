// Emberwing Courier: mission table and the numbers the flight model is tuned with.
// Three sorties over the same valley at three times of day. Each one asks for a
// different kind of flying: clean turns through rings, low parcel drops in a
// crosswind, then a tight dusk circuit on short fuel before the landing.

export const PLANE = {
  stallSpeed: 25,          // m/s, flaps down lowers it
  flapStallRelief: 6,
  maxBank: 0.95,           // radians of roll the stick can ask for
  maxPitch: 0.42,          // radians of climb / descent attitude
  thrustAccel: 17,         // m/s^2 at full throttle, before drag
  dragK: 0.0021,           // quadratic drag; top speed lands near 88 m/s
  flapDrag: 2.6,
  gearDrag: 1.1,
  brakeDrag: 5.5,
  ceiling: 950,            // metres; the valley airspace soft-caps here
  runwayHalfWidth: 34,
  runwayHalfLength: 640,
};

export const MISSIONS = [
  {
    id: 'dawn-rings',
    name: 'Sortie 1 · Dawn Ring Run',
    brief: 'Thread 6 golden rings over the waking valley, then land back on runway 36.',
    rings: 6,
    drops: 0,
    ringRadius: 46,
    fuel: 100,
    wind: { x: 1.5, z: 0, gust: 0 },
    balloons: 3,
    sky: {
      top: '#2b4a7d', mid: '#7fa8c9', low: '#f6c98b', sun: '#ffd9a0',
      sunAzimuth: 0.9, sunHeight: 0.16, ground: '#5d7d43', haze: 'rgba(246,201,139,0.35)',
    },
  },
  {
    id: 'river-parcel',
    name: 'Sortie 2 · River Parcel Post',
    brief: 'Drop 3 mail parcels on the lit pads (SPACE), thread 4 rings, mind the crosswind.',
    rings: 4,
    drops: 3,
    ringRadius: 42,
    fuel: 92,
    wind: { x: -6, z: 1, gust: 2.2 },
    balloons: 5,
    sky: {
      top: '#1f6fb4', mid: '#6fc3e7', low: '#dff3f7', sun: '#fff3c4',
      sunAzimuth: 2.4, sunHeight: 0.55, ground: '#69924c', haze: 'rgba(223,243,247,0.30)',
    },
  },
  {
    id: 'dusk-circuit',
    name: 'Sortie 3 · Dusk Storm Circuit',
    brief: '8 tight rings in gusting dusk air on short fuel. Grab a fuel orb or glide home.',
    rings: 8,
    drops: 0,
    ringRadius: 34,
    fuel: 62,
    wind: { x: 5, z: -3, gust: 5.5 },
    balloons: 7,
    sky: {
      top: '#241f4e', mid: '#6b4a7d', low: '#f08a4b', sun: '#ffb37a',
      sunAzimuth: -1.1, sunHeight: 0.07, ground: '#4c6540', haze: 'rgba(240,138,75,0.32)',
    },
  },
];

export const SCORE = {
  ring: 500,
  ringCentreBonus: 250,
  dropBase: 700,
  pickup: 150,
  landingBase: 1000,
  smoothLandingBonus: 600,
};

export function headingLabel(heading) {
  const deg = ((heading * 180) / Math.PI % 360 + 360) % 360;
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return { deg: Math.round(deg), point: points[Math.round(deg / 45) % 8] };
}

export function knots(speed) {
  return Math.round(speed * 1.944);
}

export function feet(metres) {
  return Math.round(metres * 3.281);
}
