// The valley, the aeroplane and the rules. Pure simulation: no canvas, no DOM,
// so a screenshot scene (or a test) can step the same world the player flies.
//
// Coordinates: x east, z north, alt metres above the valley floor. Heading 0
// is north and grows clockwise, like a compass. The home runway runs north
// through the origin; the river bends down the east side, the town sits
// south-east, and forested hills shoulder in from the west and north.

import { MISSIONS, PLANE, SCORE } from './config.js';

export const EVENT = {
  RING: 1, DROP_SCORED: 2, DROP_MISSED: 4, PICKUP: 8, HIT: 16,
  TOUCHDOWN: 32, WIN: 64, CRASH: 128, STALL: 256, PARCEL_AWAY: 512,
};

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function riverX(z) {
  return 1150 + Math.sin(z / 950) * 520 + Math.sin(z / 340) * 90;
}

export function terrainHeight(x, z) {
  // Valley floor is 0. Hills rise to the west and far north; the river plain
  // and the runway bowl stay flat so a forced landing is at least possible.
  const west = Math.max(0, (-x - 1500) / 900);
  const north = Math.max(0, (z - 2700) / 900);
  const east = Math.max(0, (x - 2600) / 1100);
  const ridge = Math.max(west, north, east);
  return Math.min(420, ridge * ridge * 300 + Math.sin(x / 420) * Math.cos(z / 380) * 26 * Math.min(1, ridge));
}

function buildObjectives(mission, rand) {
  const objectives = [];
  // Rings fly a loose circuit: north up the valley, east over the river,
  // south past the town, then home. Altitudes breathe so throttle matters.
  const circuit = [
    [0, 190, 1250], [650, 260, 1950], [1450, 330, 1500], [1650, 240, 350],
    [1250, 180, -750], [450, 150, -1450], [-550, 230, -1150], [-950, 320, -100],
    [-800, 280, 950], [-250, 210, 1650],
  ];
  const dropPads = [
    [820, 0, -1050], [1500, 0, 650], [-700, 0, 1350],
  ];
  let ringIndex = 0;
  let dropIndex = 0;
  const total = mission.rings + mission.drops;
  for (let i = 0; i < total; i++) {
    const wantDrop = mission.drops > 0 && i % 2 === 1 && dropIndex < mission.drops;
    if (wantDrop) {
      const [x, , z] = dropPads[dropIndex++];
      objectives.push({ type: 'drop', x, y: 0, z, radius: 130, done: false });
    } else if (ringIndex < mission.rings) {
      const [x, y, z] = circuit[ringIndex % circuit.length];
      objectives.push({
        type: 'ring',
        x: x + (rand() - 0.5) * 120,
        y: y + (rand() - 0.5) * 50,
        z: z + (rand() - 0.5) * 120,
        radius: mission.ringRadius,
        done: false,
      });
      ringIndex++;
    }
  }
  while (dropIndex < mission.drops) {
    const [x, , z] = dropPads[dropIndex++];
    objectives.push({ type: 'drop', x, y: 0, z, radius: 130, done: false });
  }
  objectives.push({ type: 'land', x: 0, y: 0, z: 0, radius: 0, done: false });
  return objectives;
}

function buildScenery(mission, rand) {
  const trees = [];
  for (let i = 0; i < 520; i++) {
    const x = (rand() - 0.5) * 6400;
    const z = (rand() - 0.5) * 6400;
    if (Math.abs(x) < 190 && Math.abs(z) < 900) continue;      // keep the strip clear
    if (Math.abs(x - riverX(z)) < 130) continue;               // not in the river
    trees.push({ x, z, size: 13 + rand() * 17, tone: rand() });
  }
  const houses = [];
  for (let i = 0; i < 90; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = Math.sqrt(rand()) * 430;
    houses.push({
      x: 950 + Math.cos(angle) * dist,
      z: -1250 + Math.sin(angle) * dist * 0.72,
      w: 26 + rand() * 30, h: 15 + rand() * 26, tone: rand(),
    });
  }
  const clouds = [];
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: (rand() - 0.5) * 9000, z: (rand() - 0.5) * 9000,
      y: 430 + rand() * 320, size: 180 + rand() * 320, puffs: 3 + Math.floor(rand() * 4),
    });
  }
  const balloons = [];
  for (let i = 0; i < mission.balloons; i++) {
    balloons.push({
      x: (rand() - 0.5) * 3400, z: (rand() - 0.5) * 3400,
      y: 170 + rand() * 190, phase: rand() * Math.PI * 2, tone: rand(),
    });
  }
  const turbines = [
    { x: -1350, z: 500 }, { x: -1500, z: 950 }, { x: -1280, z: 1400 },
    { x: 2100, z: -500 }, { x: 2250, z: 80 },
  ].map((t) => ({ ...t, phase: rand() * Math.PI * 2 }));
  const pickups = [
    { kind: 'fuel', x: 1050, y: 230, z: 1050, taken: false },
    { kind: 'repair', x: -650, y: 260, z: -650, taken: false },
    { kind: 'fuel', x: -350, y: 190, z: 1900, taken: false },
    { kind: 'repair', x: 1500, y: 210, z: -250, taken: false },
  ];
  return { trees, houses, clouds, balloons, turbines, pickups };
}

export function createWorld(missionIndex) {
  const mission = MISSIONS[missionIndex];
  const rand = seededRandom(1234 + missionIndex * 777);
  const state = {
    missionIndex,
    mission,
    time: 0,
    score: 0,
    plane: {
      x: 0, z: -520, alt: 0, heading: 0, bank: 0, pitch: 0,
      speed: 0, vy: 0, throttle: 0, fuel: mission.fuel, hull: 100,
      onGround: true, gearDown: true, flaps: false, stalled: false,
      invulnerable: 0, propAngle: 0,
    },
    objectives: buildObjectives(mission, rand),
    objectiveIndex: 0,
    scenery: buildScenery(mission, rand),
    parcels: [],
    particles: [],
    message: 'Throttle up with W, lift off past 60 kt',
    messageTime: 6,
    outcome: null,        // null | 'win' | 'crash' | 'stranded'
    outcomeDetail: '',
    landingGrade: '',
    ringsFlown: 0,
    dropsScored: 0,
    shake: 0,
  };
  return state;
}

export function currentObjective(state) {
  return state.objectives[state.objectiveIndex] || null;
}

function burst(state, x, y, z, count, colour, spread = 26, life = 1.1) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.3 + Math.random() * 0.7) * spread;
    state.particles.push({
      x, y, z,
      vx: Math.cos(a) * v, vy: Math.random() * spread * 0.8, vz: Math.sin(a) * v,
      life: life * (0.6 + Math.random() * 0.7), maxLife: life, colour,
      size: 2.4 + Math.random() * 3.4,
    });
  }
}

function say(state, text, seconds = 3.2) {
  state.message = text;
  state.messageTime = seconds;
}

export function dropParcel(state) {
  const p = state.plane;
  const objective = currentObjective(state);
  if (!objective || objective.type !== 'drop' || p.onGround || state.outcome) return 0;
  const fx = Math.sin(p.heading);
  const fz = Math.cos(p.heading);
  state.parcels.push({
    x: p.x, y: p.alt - 3, z: p.z,
    vx: fx * p.speed, vy: p.vy, vz: fz * p.speed,
    objective,
  });
  say(state, 'Parcel away — watch the pad…', 2.4);
  return EVENT.PARCEL_AWAY;
}

function damage(state, amount, why) {
  const p = state.plane;
  if (p.invulnerable > 0 || state.outcome) return 0;
  p.hull = Math.max(0, p.hull - amount);
  p.invulnerable = 1.4;
  state.shake = Math.min(1, state.shake + 0.55);
  burst(state, p.x, p.alt, p.z, 22, '#ffb35c', 34, 0.9);
  say(state, why, 3);
  if (p.hull <= 0) {
    state.outcome = 'crash';
    state.outcomeDetail = 'The Emberwing came apart in the air.';
    burst(state, p.x, p.alt, p.z, 70, '#ff7a4d', 55, 1.8);
    return EVENT.HIT | EVENT.CRASH;
  }
  return EVENT.HIT;
}

function finishLanding(state, sinkRate, aligned) {
  const p = state.plane;
  const objective = currentObjective(state);
  const allDone = objective && objective.type === 'land';
  if (!allDone) {
    say(state, 'Touchdown! Objectives remain — throttle up and go again.', 4);
    return EVENT.TOUCHDOWN;
  }
  const smooth = sinkRate > -2.6 && aligned && p.speed < 46;
  const firm = sinkRate > -5.2;
  state.landingGrade = smooth ? 'Greased it on' : firm ? 'Firm arrival' : 'Heavy arrival';
  const timeBonus = Math.max(0, 900 - Math.floor(state.time) * 2);
  const fuelBonus = Math.round(p.fuel) * 6;
  const hullBonus = Math.round(p.hull) * 8;
  state.score += SCORE.landingBase + (smooth ? SCORE.smoothLandingBonus : 0) + timeBonus + fuelBonus + hullBonus;
  state.outcome = 'win';
  state.outcomeDetail =
    `${state.landingGrade}. Time bonus ${timeBonus} · fuel ${fuelBonus} · hull ${hullBonus}.`;
  burst(state, p.x, 14, p.z, 60, '#ffd166', 40, 1.6);
  burst(state, p.x, 20, p.z, 40, '#7be0a3', 34, 1.6);
  return EVENT.TOUCHDOWN | EVENT.WIN;
}

export function stepWorld(state, input, dt) {
  if (state.outcome && state.outcome !== 'win') {
    updateParticles(state, dt);
    return 0;
  }
  const p = state.plane;
  const mission = state.mission;
  let events = 0;
  state.time += dt;
  if (state.messageTime > 0) state.messageTime -= dt;
  if (p.invulnerable > 0) p.invulnerable -= dt;
  state.shake = Math.max(0, state.shake - dt * 1.8);

  // --- throttle, fuel -------------------------------------------------------
  p.throttle = Math.max(0, Math.min(1, p.throttle + input.throttleDelta * dt * 0.55));
  if (p.fuel > 0) {
    p.fuel = Math.max(0, p.fuel - dt * (0.25 + p.throttle * 1.05));
  }
  const thrust = p.fuel > 0 ? p.throttle : 0;
  p.propAngle += dt * (4 + thrust * 46);

  // --- attitude -------------------------------------------------------------
  const controlAuthority = p.onGround
    ? Math.min(1, p.speed / 30)
    : Math.min(1, 0.35 + p.speed / 55);
  const targetBank = input.bank * PLANE.maxBank * controlAuthority;
  p.bank += (targetBank - p.bank) * Math.min(1, dt * 4.2);
  const targetPitch = input.pitch * PLANE.maxPitch * controlAuthority;
  p.pitch += (targetPitch - p.pitch) * Math.min(1, dt * 3.4);

  const stallSpeed = PLANE.stallSpeed - (p.flaps ? PLANE.flapStallRelief : 0);
  p.stalled = !p.onGround && p.speed < stallSpeed;
  if (p.stalled) events |= EVENT.STALL;

  // --- speed ----------------------------------------------------------------
  let accel = thrust * PLANE.thrustAccel - PLANE.dragK * p.speed * p.speed;
  accel -= Math.sin(p.pitch) * 9.8;
  if (p.flaps) accel -= PLANE.flapDrag;
  if (p.gearDown && !p.onGround) accel -= PLANE.gearDrag * 0.35;
  if (input.brake) accel -= PLANE.brakeDrag;
  if (p.onGround) accel -= 1.6 + p.speed * 0.02;
  p.speed = Math.max(0, Math.min(96, p.speed + accel * dt));

  // --- heading and position ---------------------------------------------------
  if (p.onGround) {
    p.heading += input.bank * dt * 0.22 * Math.min(1, p.speed / 18);
  } else {
    const turnRate = (Math.tan(p.bank) * 9.8) / Math.max(26, p.speed);
    p.heading += turnRate * dt;
  }
  const gust = mission.wind.gust * Math.sin(state.time * 0.7) * Math.cos(state.time * 0.23);
  const windX = mission.wind.x + gust;
  const windZ = mission.wind.z + gust * 0.4;
  const fx = Math.sin(p.heading);
  const fz = Math.cos(p.heading);
  if (!p.onGround || p.speed > 0.5) {
    p.x += (fx * p.speed + (p.onGround ? 0 : windX)) * dt;
    p.z += (fz * p.speed + (p.onGround ? 0 : windZ)) * dt;
  }
  p.x = Math.max(-4200, Math.min(4200, p.x));
  p.z = Math.max(-4200, Math.min(4200, p.z));

  // --- vertical ---------------------------------------------------------------
  if (p.onGround) {
    p.alt = 0;
    p.vy = 0;
    if (p.speed > stallSpeed + 4 && p.pitch > 0.06) {
      p.onGround = false;
      p.alt = 1.2;
      p.vy = 2.4;
      say(state, 'Airborne! Gear up with G for speed.', 3);
    }
  } else {
    let vy = Math.sin(p.pitch) * p.speed;
    if (p.stalled) vy -= (stallSpeed - p.speed) * 0.55 + 2.5;
    if (p.fuel <= 0) vy -= 1.6;                       // dead-stick glide sink
    p.vy += (vy - p.vy) * Math.min(1, dt * 2.6);
    p.alt += p.vy * dt;
    if (p.alt > PLANE.ceiling) {
      p.alt = PLANE.ceiling;
      p.vy = Math.min(p.vy, 0);
    }
  }

  // --- ground contact -----------------------------------------------------------
  const ground = terrainHeight(p.x, p.z);
  if (!p.onGround && p.alt <= ground + 0.5 && p.vy <= 1) {
    const onRunway = Math.abs(p.x) <= PLANE.runwayHalfWidth && Math.abs(p.z) <= PLANE.runwayHalfLength;
    const headingDeg = ((p.heading * 180) / Math.PI % 360 + 360) % 360;
    const aligned = headingDeg < 24 || headingDeg > 336 || (headingDeg > 156 && headingDeg < 204);
    const sink = p.vy;
    p.alt = ground;
    if (onRunway && ground === 0) {
      if (!p.gearDown) {
        events |= damage(state, 34, 'Belly landing! The gear was up.');
        p.speed *= 0.45;
        p.onGround = true;
        p.vy = 0;
        if (!state.outcome && currentObjective(state)?.type === 'land') {
          state.outcome = 'stranded';
          state.outcomeDetail = 'Down in one piece, but the Emberwing will not fly again today.';
        }
      } else if (sink < -8.5 || Math.abs(p.bank) > 0.62 || p.speed > 78) {
        state.outcome = 'crash';
        state.outcomeDetail = sink < -8.5
          ? 'You drove her into the runway.'
          : 'Too fast and crooked — the gear folded.';
        burst(state, p.x, 8, p.z, 70, '#ff7a4d', 50, 1.8);
        events |= EVENT.CRASH;
      } else {
        p.onGround = true;
        p.vy = 0;
        p.bank = 0;
        p.pitch = 0;
        events |= finishLanding(state, sink, aligned);
      }
    } else if (sink > -3.4 && p.speed < 34 && Math.abs(p.bank) < 0.4) {
      p.onGround = true;
      p.vy = 0;
      p.speed *= 0.4;
      state.outcome = 'stranded';
      state.outcomeDetail = p.fuel <= 0
        ? 'A dead-stick landing in a field. The mail walks home.'
        : 'Down in a field, short of the runway.';
      events |= EVENT.TOUCHDOWN;
    } else {
      state.outcome = 'crash';
      state.outcomeDetail = ground > 30
        ? 'The hillside arrived first.'
        : 'A field is not a runway at that speed.';
      burst(state, p.x, ground + 8, p.z, 70, '#ff7a4d', 50, 1.8);
      events |= EVENT.CRASH;
    }
  }

  // --- objectives ---------------------------------------------------------------
  const objective = currentObjective(state);
  if (objective && objective.type === 'ring' && !p.onGround) {
    const dx = p.x - objective.x;
    const dy = p.alt - objective.y;
    const dz = p.z - objective.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist < objective.radius) {
      objective.done = true;
      state.objectiveIndex++;
      state.ringsFlown++;
      const centreBonus = Math.round(SCORE.ringCentreBonus * (1 - dist / objective.radius));
      state.score += SCORE.ring + centreBonus;
      burst(state, objective.x, objective.y, objective.z, 34, '#ffd166', 38, 1.2);
      const next = currentObjective(state);
      say(state, next?.type === 'land'
        ? 'Last ring! Bring her home to runway 36.'
        : `Ring clean! +${SCORE.ring + centreBonus}`, 3);
      events |= EVENT.RING;
    }
  }

  // --- parcels --------------------------------------------------------------------
  for (let i = state.parcels.length - 1; i >= 0; i--) {
    const parcel = state.parcels[i];
    parcel.vy -= 9.8 * dt * 0.55;              // little parachute, gentle fall
    parcel.vx *= (1 - dt * 0.55);
    parcel.vz *= (1 - dt * 0.55);
    parcel.x += (parcel.vx + windX * 0.6) * dt;
    parcel.z += (parcel.vz + windZ * 0.6) * dt;
    parcel.y += parcel.vy * dt;
    if (parcel.y <= terrainHeight(parcel.x, parcel.z) + 1) {
      const target = parcel.objective;
      const dx = parcel.x - target.x;
      const dz = parcel.z - target.z;
      const miss = Math.sqrt(dx * dx + dz * dz);
      if (target === currentObjective(state) && miss <= target.radius) {
        target.done = true;
        state.objectiveIndex++;
        state.dropsScored++;
        const gained = SCORE.dropBase + Math.round(400 * (1 - miss / target.radius));
        state.score += gained;
        burst(state, parcel.x, 16, parcel.z, 30, '#7be0a3', 30, 1.2);
        say(state, `Parcel delivered, ${Math.round(miss)} m from the pad centre. +${gained}`, 3.6);
        events |= EVENT.DROP_SCORED;
      } else {
        say(state, `Parcel down ${Math.round(miss)} m off the pad. Circle back and drop again.`, 3.6);
        events |= EVENT.DROP_MISSED;
      }
      state.parcels.splice(i, 1);
    }
  }

  // --- pickups ----------------------------------------------------------------------
  for (const pickup of state.scenery.pickups) {
    if (pickup.taken || p.onGround) continue;
    const dx = p.x - pickup.x;
    const dy = p.alt - pickup.y;
    const dz = p.z - pickup.z;
    if (dx * dx + dy * dy + dz * dz < 42 * 42) {
      pickup.taken = true;
      state.score += SCORE.pickup;
      if (pickup.kind === 'fuel') {
        p.fuel = Math.min(100, p.fuel + 34);
        say(state, 'Fuel orb caught: +34 fuel.', 3);
      } else {
        p.hull = Math.min(100, p.hull + 30);
        say(state, 'Repair kit caught: hull +30.', 3);
      }
      burst(state, pickup.x, pickup.y, pickup.z, 26, pickup.kind === 'fuel' ? '#ffd166' : '#7be0a3', 30, 1);
      events |= EVENT.PICKUP;
    }
  }

  // --- traffic and towers --------------------------------------------------------------
  if (!p.onGround) {
    for (const balloon of state.scenery.balloons) {
      const bx = balloon.x + Math.sin(state.time * 0.11 + balloon.phase) * 90;
      const by = balloon.y + Math.sin(state.time * 0.4 + balloon.phase) * 14;
      const dx = p.x - bx;
      const dy = p.alt - by;
      const dz = p.z - balloon.z;
      if (dx * dx + dy * dy + dz * dz < 40 * 40) {
        events |= damage(state, 22, 'You clipped a balloon envelope!');
        p.heading += 0.35;
        p.speed *= 0.82;
      }
    }
    for (const turbine of state.scenery.turbines) {
      const dx = p.x - turbine.x;
      const dz = p.z - turbine.z;
      if (dx * dx + dz * dz < 30 * 30 && p.alt < 150) {
        events |= damage(state, 26, 'Turbine blades are not a shortcut!');
        p.heading -= 0.3;
        p.speed *= 0.8;
      }
    }
  }

  // Exhaust puffs at high throttle, wingtip trails in a hard turn.
  if (!p.onGround && p.throttle > 0.72 && Math.random() < dt * 22) {
    state.particles.push({
      x: p.x - fx * 9, y: p.alt - 1, z: p.z - fz * 9,
      vx: -fx * 8, vy: -1, vz: -fz * 8,
      life: 0.8, maxLife: 0.8, colour: 'rgba(255,255,255,0.75)', size: 3.2,
    });
  }

  updateParticles(state, dt);
  return events;
}

function updateParticles(state, dt) {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const particle = state.particles[i];
    particle.life -= dt;
    if (particle.life <= 0) {
      state.particles.splice(i, 1);
      continue;
    }
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.z += particle.vz * dt;
    particle.vy -= 6 * dt;
  }
}

export function objectiveDistance(state) {
  const objective = currentObjective(state);
  if (!objective) return 0;
  const p = state.plane;
  const dx = objective.x - p.x;
  const dy = (objective.y || 0) - p.alt;
  const dz = objective.z - p.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

export function objectiveBearing(state) {
  const objective = currentObjective(state);
  if (!objective) return state.plane.heading;
  return Math.atan2(objective.x - state.plane.x, objective.z - state.plane.z);
}
