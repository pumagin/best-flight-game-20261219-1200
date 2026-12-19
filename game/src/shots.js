// Deterministic screenshot scenes behind ?shot=cover|title|cockpit|landing.
// Each one puts the real world into a moment a player actually reaches —
// lined up on a ring, choosing a sortie, in the cockpit over the river, on
// final approach — then the normal renderer and HUD draw it untouched.

import { createWorld } from './world.js';

function airborne(state, { x, z, alt, heading, speed, throttle, bank = 0, pitch = 0, gearDown = false }) {
  const p = state.plane;
  p.x = x; p.z = z; p.alt = alt; p.heading = heading;
  p.speed = speed; p.throttle = throttle; p.bank = bank; p.pitch = pitch;
  p.onGround = false;
  p.gearDown = gearDown;
  p.vy = Math.sin(pitch) * speed;
}

export function stageShot(name) {
  if (name === 'title') {
    const state = createWorld(0);
    // Parked at the threshold at dawn, prop turning, ready to roll.
    state.plane.z = -660;
    state.plane.throttle = 0.32;
    state.plane.propAngle = 0.7;
    state.time = 4;
    return { state, screen: 'title', camera: 'chase', selected: 0 };
  }
  if (name === 'cockpit') {
    const state = createWorld(1);
    airborne(state, {
      x: 330, z: -500, alt: 238, heading: 2.42, speed: 57,
      throttle: 0.66, bank: -0.3, pitch: 0.02,
    });
    state.objectiveIndex = 1;
    state.objectives[0].done = true;
    state.ringsFlown = 1;
    state.score = 640;
    state.time = 96;
    state.plane.fuel = 71;
    state.message = 'Parcel pad ahead — SPACE to drop';
    state.messageTime = 9;
    return { state, screen: 'play', camera: 'cockpit', selected: 1 };
  }
  if (name === 'landing') {
    const state = createWorld(2);
    // Dusk final: gear and flaps down, runway lights ahead, speed bleeding off.
    airborne(state, {
      x: -18, z: -1240, alt: 104, heading: 0.02, speed: 39,
      throttle: 0.34, bank: 0.07, pitch: -0.08, gearDown: true,
    });
    state.plane.flaps = true;
    state.objectiveIndex = state.objectives.length - 1;
    state.objectives.forEach((o) => { if (o.type === 'ring') o.done = true; });
    state.ringsFlown = 8;
    state.score = 5210;
    state.time = 284;
    state.plane.fuel = 19;
    state.plane.hull = 78;
    state.message = 'Final approach — gear down, flaps down, 76 kt';
    state.messageTime = 9;
    return { state, screen: 'play', camera: 'chase', selected: 2 };
  }
  // cover: dawn, banked gently toward the first ring with the valley, river,
  // town and runway all in frame and every instrument lit.
  const state = createWorld(0);
  airborne(state, {
    x: -42, z: 740, alt: 198, heading: 0.06, speed: 61,
    throttle: 0.72, bank: 0.2, pitch: 0.04,
  });
  state.score = 150;
  state.ringsFlown = 0;
  state.time = 42;
  state.plane.fuel = 84;
  state.message = 'Ring ahead — ease her through the middle';
  state.messageTime = 9;
  return { state, screen: 'play', camera: 'chase', selected: 0 };
}
