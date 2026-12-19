// Chase-view renderer: a hand-rolled perspective projection over canvas 2D.
// The world is drawn far-to-near — sky, ridge, field tiles, river, town,
// runway, rings, traffic — then the Emberwing herself, banked and lit, with
// her shadow sliding over the fields below.

import { riverX, terrainHeight, currentObjective } from './world.js';

const FIELD_COLOURS = ['#6f9a4a', '#7fae52', '#5d8a42', '#c9b458', '#a8a04e', '#8a6b45', '#4f7d4a', '#86a860'];
const BALLOON_COLOURS = [['#e4572e', '#f6c98b'], ['#2e86ab', '#dff3f7'], ['#c73e7d', '#ffd166'], ['#5a9367', '#f2e8cf']];

function hash2(x, z) {
  let h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

export function createView(width, height, state, cameraMode) {
  const p = state.plane;
  const focal = height * 1.05;
  const cx = width / 2;
  const horizon = height * (cameraMode === 'cockpit' ? 0.46 : 0.44) + p.pitch * height * 0.55;
  const fx = Math.sin(p.heading);
  const fz = Math.cos(p.heading);
  const rx = Math.cos(p.heading);
  const rz = -Math.sin(p.heading);
  const camAlt = p.alt + (cameraMode === 'cockpit' ? 2 : 7);
  const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 14 : 0;
  const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 10 : 0;

  function project(x, y, z) {
    const dx = x - p.x;
    const dz = z - p.z;
    const forward = dx * fx + dz * fz;
    const right = dx * rx + dz * rz;
    if (forward < 6) return null;
    let sx = cx + (right / forward) * focal;
    let sy = horizon - ((y - camAlt) / forward) * focal;
    // Roll the whole world around the view centre as the wing banks.
    const roll = -p.bank * 0.82;
    const ox = sx - cx;
    const oy = sy - horizon;
    sx = cx + ox * Math.cos(roll) - oy * Math.sin(roll) + shakeX;
    sy = horizon + ox * Math.sin(roll) + oy * Math.cos(roll) + shakeY;
    return { x: sx, y: sy, forward, scale: focal / forward };
  }

  return { project, cx, horizon, focal, width, height };
}

function polygon(ctx, points, fill, stroke = null, lineWidth = 1) {
  if (points.length < 3 || points.some((pt) => !pt)) return false;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }
  return true;
}

function drawSky(ctx, view, state) {
  const { width, height, horizon } = view;
  const sky = state.mission.sky;
  const gradient = ctx.createLinearGradient(0, 0, 0, horizon + height * 0.12);
  gradient.addColorStop(0, sky.top);
  gradient.addColorStop(0.55, sky.mid);
  gradient.addColorStop(1, sky.low);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  // Sun, placed by its azimuth relative to the nose.
  const p = state.plane;
  let rel = sky.sunAzimuth - p.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  if (Math.abs(rel) < 1.25) {
    const sunX = view.cx + Math.tan(rel) * view.focal * 0.8;
    const sunY = horizon - sky.sunHeight * height * 0.85;
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, height * 0.42);
    glow.addColorStop(0, sky.sun);
    glow.addColorStop(0.12, sky.haze);
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, horizon + 60);
    ctx.beginPath();
    ctx.arc(sunX, sunY, Math.max(16, height * 0.035), 0, Math.PI * 2);
    ctx.fillStyle = sky.sun;
    ctx.fill();
  }

  // Distant ridge silhouette, sliding with heading (parallax).
  ctx.beginPath();
  ctx.moveTo(-40, horizon + 4);
  for (let sx = -40; sx <= width + 40; sx += 26) {
    const bearing = p.heading + (sx - view.cx) / view.focal;
    const ridgeH =
      26 + Math.abs(Math.sin(bearing * 3.1 + 1.4)) * height * 0.11 +
      Math.abs(Math.sin(bearing * 7.7)) * height * 0.045;
    ctx.lineTo(sx, horizon - ridgeH + p.bank * (sx - view.cx) * 0.35);
  }
  ctx.lineTo(width + 40, horizon + 4);
  ctx.closePath();
  ctx.fillStyle = 'rgba(58,74,96,0.72)';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-40, horizon + 6);
  for (let sx = -40; sx <= width + 40; sx += 34) {
    const bearing = p.heading + (sx - view.cx) / view.focal;
    const ridgeH = 12 + Math.abs(Math.sin(bearing * 4.3 + 4.0)) * height * 0.055;
    ctx.lineTo(sx, horizon - ridgeH + p.bank * (sx - view.cx) * 0.35);
  }
  ctx.lineTo(width + 40, horizon + 6);
  ctx.closePath();
  ctx.fillStyle = 'rgba(74,96,84,0.85)';
  ctx.fill();
}

function drawGroundBase(ctx, view, state) {
  const { width, height, horizon } = view;
  const p = state.plane;
  const gradient = ctx.createLinearGradient(0, horizon, 0, height);
  gradient.addColorStop(0, state.mission.sky.haze);
  gradient.addColorStop(0.18, state.mission.sky.ground);
  gradient.addColorStop(1, '#3f6034');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  const tilt = p.bank * width * 0.42;
  ctx.moveTo(-60, horizon - tilt);
  ctx.lineTo(width + 60, horizon + tilt);
  ctx.lineTo(width + 60, height + 60);
  ctx.lineTo(-60, height + 60);
  ctx.closePath();
  ctx.fill();
}

function drawFields(ctx, view, state) {
  const p = state.plane;
  const tile = 300;
  const range = 13;
  const baseX = Math.floor(p.x / tile);
  const baseZ = Math.floor(p.z / tile);
  const tiles = [];
  for (let ix = -range; ix <= range; ix++) {
    for (let iz = -range; iz <= range; iz++) {
      const gx = baseX + ix;
      const gz = baseZ + iz;
      const cxw = (gx + 0.5) * tile;
      const czw = (gz + 0.5) * tile;
      const dx = cxw - p.x;
      const dz = czw - p.z;
      const dist2 = dx * dx + dz * dz;
      if (dist2 > 4300 * 4300) continue;
      tiles.push({ gx, gz, dist2 });
    }
  }
  tiles.sort((a, b) => b.dist2 - a.dist2);
  for (const t of tiles) {
    const x0 = t.gx * tile;
    const z0 = t.gz * tile;
    const corners = [
      view.project(x0, terrainHeight(x0, z0) * 0.55, z0),
      view.project(x0 + tile, terrainHeight(x0 + tile, z0) * 0.55, z0),
      view.project(x0 + tile, terrainHeight(x0 + tile, z0 + tile) * 0.55, z0 + tile),
      view.project(x0, terrainHeight(x0, z0 + tile) * 0.55, z0 + tile),
    ];
    if (corners.some((c) => !c)) continue;
    const cxw = x0 + tile / 2;
    const czw = z0 + tile / 2;
    let colour;
    const lakeDist = Math.hypot(cxw - 1750, czw + 1750);
    if (lakeDist < 620) colour = '#3f7fae';
    else if (Math.abs(cxw - riverX(czw)) < 210) colour = '#7ba05a';
    else if (terrainHeight(cxw, czw) > 90) colour = '#46684a';
    else colour = FIELD_COLOURS[Math.floor(hash2(t.gx, t.gz) * FIELD_COLOURS.length)];
    // Distance haze so the valley melts into the sky at the horizon.
    const haze = Math.min(0.72, Math.sqrt(t.dist2) / 5200);
    polygon(ctx, corners, colour);
    if (haze > 0.04) polygon(ctx, corners, `rgba(214,226,235,${haze * 0.55})`);
    if (t.dist2 < 1900 * 1900) {
      polygon(ctx, corners, null, 'rgba(40,60,35,0.35)', 1);
    }
  }
}

function drawRiverAndRoads(ctx, view, state) {
  // River ribbon down the east side of the valley.
  for (let z = -4200; z < 4200; z += 220) {
    const quad = [
      view.project(riverX(z) - 72, 1, z),
      view.project(riverX(z) + 72, 1, z),
      view.project(riverX(z + 220) + 72, 1, z + 220),
      view.project(riverX(z + 220) - 72, 1, z + 220),
    ];
    polygon(ctx, quad, '#4a90c2');
    const shine = [
      view.project(riverX(z) - 22, 2, z),
      view.project(riverX(z) + 8, 2, z),
      view.project(riverX(z + 220) + 8, 2, z + 220),
      view.project(riverX(z + 220) - 22, 2, z + 220),
    ];
    polygon(ctx, shine, 'rgba(200,232,250,0.55)');
  }
  // Road from the runway apron to the town, and one north to the turbines.
  const road = (points, widthM, colour) => {
    for (let i = 0; i < points.length - 1; i++) {
      const [x1, z1] = points[i];
      const [x2, z2] = points[i + 1];
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz) || 1;
      const nx = (-dz / len) * widthM;
      const nz = (dx / len) * widthM;
      polygon(ctx, [
        view.project(x1 - nx, 1.5, z1 - nz),
        view.project(x1 + nx, 1.5, z1 + nz),
        view.project(x2 + nx, 1.5, z2 + nz),
        view.project(x2 - nx, 1.5, z2 - nz),
      ], colour);
    }
  };
  road([[60, -300], [420, -700], [760, -1050], [950, -1250]], 11, '#8d8578');
  road([[60, 300], [-500, 500], [-1100, 620], [-1350, 700]], 10, '#8d8578');
  road([[60, -300], [500, -180], [1100, -420], [1750, -900]], 10, '#948b7c');
}

function drawRunway(ctx, view, state) {
  const p = state.plane;
  const objective = currentObjective(state);
  const isTarget = objective && objective.type === 'land';
  const strip = [
    view.project(-34, 1, -640), view.project(34, 1, -640),
    view.project(34, 1, 640), view.project(-34, 1, 640),
  ];
  polygon(ctx, strip, '#3c4148');
  polygon(ctx, [
    view.project(-44, 0.6, -680), view.project(44, 0.6, -680),
    view.project(44, 0.6, 680), view.project(-44, 0.6, 680),
  ], null, isTarget ? 'rgba(255,209,102,0.9)' : 'rgba(255,255,255,0.25)', 2);
  // Threshold piano keys and centreline dashes.
  for (const endZ of [-600, 600]) {
    for (let i = -2; i <= 2; i++) {
      const dir = endZ < 0 ? 1 : -1;
      polygon(ctx, [
        view.project(i * 12 - 3.4, 2, endZ),
        view.project(i * 12 + 3.4, 2, endZ),
        view.project(i * 12 + 3.4, 2, endZ + dir * 52),
        view.project(i * 12 - 3.4, 2, endZ + dir * 52),
      ], '#e8edf2');
    }
  }
  for (let z = -520; z <= 520; z += 90) {
    polygon(ctx, [
      view.project(-2.2, 2, z), view.project(2.2, 2, z),
      view.project(2.2, 2, z + 44), view.project(-2.2, 2, z + 44),
    ], '#f2f5f8');
  }
  // Edge lights, lit and twinkling; brighter when the runway is the objective.
  const blink = 0.65 + 0.35 * Math.sin(state.time * 4);
  for (let z = -640; z <= 640; z += 128) {
    for (const side of [-40, 40]) {
      const pt = view.project(side, 3, z);
      if (!pt) continue;
      const r = Math.max(1.4, pt.scale * 2.6);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r * (isTarget ? 2.1 : 1.4), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,209,102,${isTarget ? 0.4 * blink : 0.22})`;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe9a8';
      ctx.fill();
    }
  }
  // Apron, hangar and windsock beside the strip.
  polygon(ctx, [
    view.project(70, 1, -420), view.project(230, 1, -420),
    view.project(230, 1, -140), view.project(70, 1, -140),
  ], '#6b7078');
  drawBox(ctx, view, 150, -300, 90, 34, 70, '#b5533c', '#7d3a2a');
  drawBox(ctx, view, 185, -120, 40, 20, 34, '#d9c9a8', '#8a6b45');
  const sockBase = view.project(-70, 0, -420);
  const sockTop = view.project(-70, 26, -420);
  if (sockBase && sockTop) {
    ctx.strokeStyle = '#e8edf2';
    ctx.lineWidth = Math.max(1, sockTop.scale * 1.2);
    ctx.beginPath(); ctx.moveTo(sockBase.x, sockBase.y); ctx.lineTo(sockTop.x, sockTop.y); ctx.stroke();
    const wind = state.mission.wind;
    const sockEnd = view.project(-70 + wind.x * 2.4, 24, -420 + wind.z * 2.4);
    if (sockEnd) {
      ctx.strokeStyle = '#f2762e';
      ctx.lineWidth = Math.max(2, sockTop.scale * 3);
      ctx.beginPath(); ctx.moveTo(sockTop.x, sockTop.y); ctx.lineTo(sockEnd.x, sockEnd.y); ctx.stroke();
    }
  }
  void p;
}

function drawBox(ctx, view, x, z, w, h, d, wall, roof) {
  const ground = terrainHeight(x, z) * 0.55;
  const front = [
    view.project(x - w / 2, ground, z - d / 2),
    view.project(x + w / 2, ground, z - d / 2),
    view.project(x + w / 2, ground + h, z - d / 2),
    view.project(x - w / 2, ground + h, z - d / 2),
  ];
  const back = [
    view.project(x - w / 2, ground, z + d / 2),
    view.project(x + w / 2, ground, z + d / 2),
    view.project(x + w / 2, ground + h, z + d / 2),
    view.project(x - w / 2, ground + h, z + d / 2),
  ];
  if (front.some((c) => !c) || back.some((c) => !c)) return;
  polygon(ctx, [front[1], back[1], back[2], front[2]], shade(wall, 0.78));
  polygon(ctx, [front[0], front[1], front[2], front[3]], wall);
  polygon(ctx, [front[3], front[2], back[2], back[3]], roof);
  // Lit windows.
  ctx.fillStyle = 'rgba(255,224,150,0.92)';
  const cols = Math.max(1, Math.floor(w / 18));
  for (let i = 0; i < cols; i++) {
    const t = (i + 0.5) / cols;
    const wx = front[0].x + (front[1].x - front[0].x) * t;
    const wy = front[0].y + (front[3].y - front[0].y) * 0.55;
    const s = Math.max(1, front[0].scale * 3.4);
    ctx.fillRect(wx - s / 2, wy - s / 2, s, s * 1.25);
  }
}

function shade(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * factor));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * factor));
  const b = Math.min(255, Math.round((n & 255) * factor));
  return `rgb(${r},${g},${b})`;
}

function drawTownAndTrees(ctx, view, state) {
  const p = state.plane;
  const items = [];
  for (const house of state.scenery.houses) {
    const d2 = (house.x - p.x) ** 2 + (house.z - p.z) ** 2;
    if (d2 < 3400 * 3400) items.push({ kind: 'house', item: house, d2 });
  }
  for (const tree of state.scenery.trees) {
    const d2 = (tree.x - p.x) ** 2 + (tree.z - p.z) ** 2;
    if (d2 < 2600 * 2600) items.push({ kind: 'tree', item: tree, d2 });
  }
  items.sort((a, b) => b.d2 - a.d2);
  for (const { kind, item } of items) {
    if (kind === 'house') {
      const walls = ['#e6d7b8', '#d9b48f', '#c9d4d8', '#e8c4b0'];
      const roofs = ['#9c4a32', '#6b4a3a', '#546a7a', '#7d3a2a'];
      const idx = Math.floor(item.tone * 4) % 4;
      drawBox(ctx, view, item.x, item.z, item.w, item.h, item.w * 0.8, walls[idx], roofs[idx]);
    } else {
      const ground = terrainHeight(item.x, item.z) * 0.55;
      const base = view.project(item.x, ground, item.z);
      const top = view.project(item.x, ground + item.size, item.z);
      if (!base || !top) continue;
      const w = Math.max(1.2, item.size * 0.42 * base.scale);
      ctx.beginPath();
      ctx.moveTo(base.x - w, base.y);
      ctx.lineTo(top.x, top.y);
      ctx.lineTo(base.x + w, base.y);
      ctx.closePath();
      ctx.fillStyle = item.tone > 0.5 ? '#2f5d3a' : '#3c7048';
      ctx.fill();
    }
  }
}

function drawClouds(ctx, view, state) {
  const sorted = [...state.scenery.clouds].sort((a, b) => {
    const da = (a.x - state.plane.x) ** 2 + (a.z - state.plane.z) ** 2;
    const db = (b.x - state.plane.x) ** 2 + (b.z - state.plane.z) ** 2;
    return db - da;
  });
  for (const cloud of sorted) {
    const centre = view.project(cloud.x, cloud.y, cloud.z);
    if (!centre) continue;
    const w = cloud.size * centre.scale;
    if (w < 6) continue;
    for (let i = 0; i < cloud.puffs; i++) {
      const off = (i - (cloud.puffs - 1) / 2) * w * 0.34;
      const r = w * (0.24 + 0.1 * Math.sin(i * 2.3 + cloud.x));
      ctx.beginPath();
      ctx.ellipse(centre.x + off, centre.y + Math.sin(i * 1.7) * r * 0.24, r * 1.35, r * 0.52, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,252,248,0.82)';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.ellipse(centre.x, centre.y + w * 0.06, w * 0.52, w * 0.13, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(190,205,225,0.35)';
    ctx.fill();
  }
}

function drawObjectives(ctx, view, state) {
  const active = currentObjective(state);
  for (const objective of state.objectives) {
    if (objective.type === 'ring') {
      const centre = view.project(objective.x, objective.y, objective.z);
      if (!centre) continue;
      const r = objective.radius * centre.scale;
      if (r < 3) continue;
      const isActive = objective === active;
      const pulse = isActive ? 1 + Math.sin(state.time * 5) * 0.045 : 1;
      if (isActive) {
        // Light column so the next ring reads from across the valley.
        const foot = view.project(objective.x, 0, objective.z);
        if (foot) {
          ctx.strokeStyle = 'rgba(255,209,102,0.35)';
          ctx.lineWidth = Math.max(2, r * 0.1);
          ctx.beginPath(); ctx.moveTo(foot.x, foot.y); ctx.lineTo(centre.x, centre.y); ctx.stroke();
        }
      }
      ctx.beginPath();
      ctx.arc(centre.x, centre.y, r * pulse, 0, Math.PI * 2);
      ctx.strokeStyle = objective.done
        ? 'rgba(123,224,163,0.4)'
        : isActive ? '#ffd166' : 'rgba(255,209,102,0.45)';
      ctx.lineWidth = Math.max(2, r * 0.09);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(centre.x, centre.y, r * pulse * 0.88, 0, Math.PI * 2);
      ctx.strokeStyle = objective.done ? 'rgba(123,224,163,0.25)' : 'rgba(255,243,196,0.8)';
      ctx.lineWidth = Math.max(1, r * 0.03);
      ctx.stroke();
      // Chevrons on the rim, turning slowly.
      if (isActive && r > 26) {
        ctx.fillStyle = '#fff3c4';
        for (let i = 0; i < 4; i++) {
          const a = state.time * 0.9 + (i * Math.PI) / 2;
          const px = centre.x + Math.cos(a) * r * pulse;
          const py = centre.y + Math.sin(a) * r * pulse;
          ctx.beginPath();
          ctx.arc(px, py, Math.max(2.4, r * 0.055), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (objective.type === 'drop') {
      const centre = view.project(objective.x, 1, objective.z);
      if (!centre) continue;
      const r = objective.radius * centre.scale;
      const isActive = objective === active;
      ctx.beginPath();
      ctx.ellipse(centre.x, centre.y, Math.max(3, r), Math.max(1.6, r * 0.34), 0, 0, Math.PI * 2);
      ctx.strokeStyle = objective.done ? 'rgba(123,224,163,0.5)' : isActive ? '#7be0a3' : 'rgba(123,224,163,0.4)';
      ctx.lineWidth = Math.max(2, r * 0.07);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(centre.x, centre.y, Math.max(2, r * 0.45), Math.max(1, r * 0.16), 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(240,255,244,0.85)';
      ctx.lineWidth = Math.max(1.4, r * 0.04);
      ctx.stroke();
      if (isActive) {
        const top = view.project(objective.x, 260, objective.z);
        if (top) {
          ctx.strokeStyle = 'rgba(123,224,163,0.4)';
          ctx.lineWidth = Math.max(2, r * 0.08);
          ctx.beginPath(); ctx.moveTo(centre.x, centre.y); ctx.lineTo(top.x, top.y); ctx.stroke();
        }
      }
    }
  }

  for (const pickup of state.scenery.pickups) {
    if (pickup.taken) continue;
    const pt = view.project(pickup.x, pickup.y + Math.sin(state.time * 2.4 + pickup.x) * 7, pickup.z);
    if (!pt) continue;
    const r = Math.max(4, 15 * pt.scale);
    const colour = pickup.kind === 'fuel' ? '#ffd166' : '#7be0a3';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r * 1.7, 0, Math.PI * 2);
    ctx.fillStyle = pickup.kind === 'fuel' ? 'rgba(255,209,102,0.28)' : 'rgba(123,224,163,0.28)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
    ctx.fillStyle = '#17301f';
    ctx.font = `700 ${Math.max(9, r * 1.15)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pickup.kind === 'fuel' ? 'F' : '+', pt.x, pt.y + 1);
  }
}

function drawTraffic(ctx, view, state) {
  for (const balloon of state.scenery.balloons) {
    const bx = balloon.x + Math.sin(state.time * 0.11 + balloon.phase) * 90;
    const by = balloon.y + Math.sin(state.time * 0.4 + balloon.phase) * 14;
    const pt = view.project(bx, by, balloon.z);
    if (!pt) continue;
    const r = Math.max(3, 27 * pt.scale);
    const [main, stripe] = BALLOON_COLOURS[Math.floor(balloon.tone * 4) % 4];
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y, r * 0.82, r, 0, 0, Math.PI * 2);
    ctx.fillStyle = main;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y, r * 0.34, r, 0, 0, Math.PI * 2);
    ctx.fillStyle = stripe;
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,32,24,0.7)';
    ctx.lineWidth = Math.max(1, r * 0.045);
    ctx.beginPath();
    ctx.moveTo(pt.x - r * 0.4, pt.y + r * 0.82);
    ctx.lineTo(pt.x - r * 0.22, pt.y + r * 1.42);
    ctx.moveTo(pt.x + r * 0.4, pt.y + r * 0.82);
    ctx.lineTo(pt.x + r * 0.22, pt.y + r * 1.42);
    ctx.stroke();
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(pt.x - r * 0.26, pt.y + r * 1.42, r * 0.52, r * 0.34);
  }
  for (const turbine of state.scenery.turbines) {
    const base = view.project(turbine.x, terrainHeight(turbine.x, turbine.z) * 0.55, turbine.z);
    const hub = view.project(turbine.x, 118, turbine.z);
    if (!base || !hub) continue;
    ctx.strokeStyle = '#eef3f6';
    ctx.lineWidth = Math.max(1.4, hub.scale * 4.2);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(hub.x, hub.y); ctx.stroke();
    const blade = Math.max(4, 44 * hub.scale);
    ctx.lineWidth = Math.max(1.2, hub.scale * 3);
    for (let i = 0; i < 3; i++) {
      const a = state.time * 1.5 + turbine.phase + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.moveTo(hub.x, hub.y);
      ctx.lineTo(hub.x + Math.cos(a) * blade, hub.y + Math.sin(a) * blade);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(hub.x, hub.y, Math.max(2, hub.scale * 4), 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
}

function drawParcelsAndParticles(ctx, view, state) {
  for (const parcel of state.parcels) {
    const pt = view.project(parcel.x, parcel.y, parcel.z);
    if (!pt) continue;
    const s = Math.max(3, 7 * pt.scale);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y - s * 1.7, s * 1.5, Math.PI, 0);
    ctx.fillStyle = '#f2762e';
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,40,20,0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pt.x - s * 1.5, pt.y - s * 1.7); ctx.lineTo(pt.x, pt.y);
    ctx.moveTo(pt.x + s * 1.5, pt.y - s * 1.7); ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    ctx.fillStyle = '#a9743f';
    ctx.fillRect(pt.x - s * 0.7, pt.y - s * 0.2, s * 1.4, s * 1.1);
  }
  for (const particle of state.particles) {
    const pt = view.project(particle.x, particle.y, particle.z);
    if (!pt) continue;
    const alpha = Math.max(0, particle.life / particle.maxLife);
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, Math.max(1.2, particle.size * pt.scale * 1.6), 0, Math.PI * 2);
    ctx.fillStyle = particle.colour;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawPlaneShadow(ctx, view, state) {
  const p = state.plane;
  if (p.alt > 420) return;
  const pt = view.project(p.x + 14, terrainHeight(p.x, p.z) * 0.55 + 1, p.z + 10);
  if (!pt) return;
  const fade = Math.max(0, 1 - p.alt / 420);
  const w = Math.max(4, 15 * pt.scale * (1 + p.alt / 260));
  ctx.beginPath();
  ctx.ellipse(pt.x, pt.y, w, w * 0.3, -p.bank * 0.5, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(20,34,22,${0.34 * fade})`;
  ctx.fill();
}

// The Emberwing from behind and slightly above: cream fuselage, ember-orange
// wings, glass canopy, spinning prop blur, blinking nav lights. Bank and
// pitch move her on screen; the world rolls the other way.
export function drawAircraft(ctx, view, state, cameraMode) {
  const { width, height } = view;
  const p = state.plane;
  if (cameraMode === 'cockpit') {
    drawCockpitFrame(ctx, view, state);
    return;
  }
  const cx = width / 2 + p.bank * width * 0.035;
  const cy = height * 0.66 - p.pitch * height * 0.1 + Math.sin(state.time * 2.1) * 2;
  const s = Math.min(width, height) / 430;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(p.bank * 0.72);
  ctx.scale(s, s);

  // Tailplane and fin.
  ctx.fillStyle = '#c74e24';
  ctx.beginPath();
  ctx.moveTo(-58, 26); ctx.lineTo(-14, 18); ctx.lineTo(-10, 30); ctx.lineTo(-50, 38);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(58, 26); ctx.lineTo(14, 18); ctx.lineTo(10, 30); ctx.lineTo(50, 38);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-4, 22); ctx.lineTo(0, -34); ctx.lineTo(9, -30); ctx.lineTo(8, 24);
  ctx.closePath();
  ctx.fillStyle = '#e4572e';
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(0, -34); ctx.lineTo(9, -30); ctx.lineTo(8.6, -18); ctx.lineTo(1, -20);
  ctx.closePath(); ctx.fill();

  // Wings with dihedral that flattens as she rolls.
  const dihedral = 16 - Math.abs(p.bank) * 9;
  const wing = (side) => {
    ctx.beginPath();
    ctx.moveTo(side * 10, 6);
    ctx.lineTo(side * 164, -dihedral);
    ctx.lineTo(side * 174, -dihedral + 19);
    ctx.lineTo(side * 150, 18);
    ctx.lineTo(side * 16, 24);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, -dihedral, 0, 26);
    grad.addColorStop(0, '#f2762e');
    grad.addColorStop(1, '#c74e24');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,36,16,0.55)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Cream tip and aileron line.
    ctx.beginPath();
    ctx.moveTo(side * 136, -dihedral + 3);
    ctx.lineTo(side * 164, -dihedral);
    ctx.lineTo(side * 174, -dihedral + 19);
    ctx.lineTo(side * 144, 17);
    ctx.closePath();
    ctx.fillStyle = '#f7ead2';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(side * 30, 17);
    ctx.lineTo(side * 146, 9 - dihedral * 0.4);
    ctx.strokeStyle = 'rgba(90,36,16,0.5)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    if (p.flaps) {
      ctx.beginPath();
      ctx.moveTo(side * 18, 24);
      ctx.lineTo(side * 74, 20);
      ctx.lineTo(side * 74, 31);
      ctx.lineTo(side * 18, 33);
      ctx.closePath();
      ctx.fillStyle = '#a83f1d';
      ctx.fill();
    }
  };
  wing(-1);
  wing(1);

  // Fuselage, tapering away from the camera toward the prop.
  const bodyGrad = ctx.createLinearGradient(-24, 0, 24, 0);
  bodyGrad.addColorStop(0, '#d9c39c');
  bodyGrad.addColorStop(0.42, '#f7ead2');
  bodyGrad.addColorStop(0.72, '#fff7e6');
  bodyGrad.addColorStop(1, '#cbb086');
  ctx.beginPath();
  ctx.moveTo(-13, 34);
  ctx.bezierCurveTo(-22, 8, -20, -38, -11, -74);
  ctx.bezierCurveTo(-5, -92, 5, -92, 11, -74);
  ctx.bezierCurveTo(20, -38, 22, 8, 13, 34);
  ctx.bezierCurveTo(6, 42, -6, 42, -13, 34);
  ctx.closePath();
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(96,70,40,0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Ember cheatline.
  ctx.beginPath();
  ctx.moveTo(-17, 12);
  ctx.bezierCurveTo(-15, -30, -11, -58, -6, -78);
  ctx.lineTo(6, -78);
  ctx.bezierCurveTo(11, -58, 15, -30, 17, 12);
  ctx.bezierCurveTo(8, 4, -8, 4, -17, 12);
  ctx.closePath();
  ctx.fillStyle = 'rgba(228,87,46,0.88)';
  ctx.fill();

  // Canopy glass with a sky reflection and the pilot's helmet.
  ctx.beginPath();
  ctx.ellipse(0, -34, 13.5, 27, 0, 0, Math.PI * 2);
  const glass = ctx.createLinearGradient(-13, -58, 13, -10);
  glass.addColorStop(0, '#bfe6f5');
  glass.addColorStop(0.45, '#4a7fa5');
  glass.addColorStop(1, '#274b66');
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,48,66,0.8)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -26, 7.5, 0, Math.PI * 2);
  ctx.fillStyle = '#f2c14e';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-5, -46, 4.5, 12, 0.35, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fill();

  // Propeller blur at the nose.
  const propR = 44 + p.throttle * 10;
  ctx.beginPath();
  ctx.ellipse(0, -88, propR, propR * 0.96, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(240,244,248,${0.1 + p.throttle * 0.13})`;
  ctx.fill();
  ctx.strokeStyle = `rgba(240,244,248,${0.28 + p.throttle * 0.3})`;
  ctx.lineWidth = 3;
  for (let i = 0; i < 2; i++) {
    const a = p.propAngle + i * Math.PI;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * -propR * 0.92, -88 + Math.sin(a) * -propR * 0.88);
    ctx.lineTo(Math.cos(a) * propR * 0.92, -88 + Math.sin(a) * propR * 0.88);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, -88, 7, 0, Math.PI * 2);
  ctx.fillStyle = '#8a3b1e';
  ctx.fill();

  // Gear legs when down.
  if (p.gearDown) {
    ctx.strokeStyle = '#4a4238';
    ctx.lineWidth = 4;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 13, 26);
      ctx.lineTo(side * 24, 52);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(side * 25, 57, 7, 10, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#26221e';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(side * 25, 57, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#c9c2b4';
      ctx.fill();
    }
  }

  // Navigation lights: red port, green starboard, white strobe on the tail.
  const strobe = (state.time % 1.1) < 0.07;
  const navLight = (x, y, colour, r) => {
    ctx.beginPath();
    ctx.arc(x, y, r * 2.6, 0, Math.PI * 2);
    ctx.fillStyle = colour.replace('1)', '0.25)');
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
  };
  navLight(-174, -dihedral + 6, 'rgba(255,70,60,1)', 3.4);
  navLight(174, -dihedral + 6, 'rgba(80,255,150,1)', 3.4);
  if (strobe) navLight(0, 36, 'rgba(255,255,255,1)', 3);

  ctx.restore();
}

function drawCockpitFrame(ctx, view, state) {
  const { width, height } = view;
  const p = state.plane;
  // Nose and prop arc low in the frame.
  ctx.beginPath();
  ctx.ellipse(width / 2, height * 1.02, width * 0.21, height * 0.24, 0, Math.PI, 0);
  const nose = ctx.createLinearGradient(0, height * 0.78, 0, height);
  nose.addColorStop(0, '#f2762e');
  nose.addColorStop(1, '#a83f1d');
  ctx.fillStyle = nose;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(width / 2, height * 0.83, width * 0.17, height * 0.3, 0, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(245,248,250,${0.16 + p.throttle * 0.2})`;
  ctx.lineWidth = 5;
  ctx.stroke();
  // Canopy pillars.
  ctx.fillStyle = 'rgba(38,34,30,0.92)';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(width / 2 + side * width * 0.5, height);
    ctx.lineTo(width / 2 + side * width * 0.31, height * 0.34);
    ctx.lineTo(width / 2 + side * width * 0.36, height * 0.34);
    ctx.lineTo(width / 2 + side * width * 0.5, height * 0.72);
    ctx.closePath();
    ctx.fill();
  }
  // Glareshield.
  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.lineTo(0, height * 0.9);
  ctx.quadraticCurveTo(width / 2, height * 0.82, width, height * 0.9);
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fillStyle = '#2b2723';
  ctx.fill();
  ctx.fillStyle = 'rgba(255,209,102,0.85)';
  ctx.font = `600 ${Math.max(11, height * 0.018)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('EMBERWING · C to return to chase view', width / 2, height * 0.965);
}

export function renderScene(ctx, width, height, state, cameraMode) {
  const view = createView(width, height, state, cameraMode);
  drawSky(ctx, view, state);
  drawGroundBase(ctx, view, state);
  drawFields(ctx, view, state);
  drawRiverAndRoads(ctx, view, state);
  drawTownAndTrees(ctx, view, state);
  drawRunway(ctx, view, state);
  drawObjectives(ctx, view, state);
  drawTraffic(ctx, view, state);
  drawPlaneShadow(ctx, view, state);
  drawParcelsAndParticles(ctx, view, state);
  drawClouds(ctx, view, state);
  drawAircraft(ctx, view, state, cameraMode);

  // Speed streaks and a soft vignette for pace.
  const p = state.plane;
  if (p.speed > 62 && !p.onGround) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + state.time * 0.7;
      const r0 = Math.min(width, height) * 0.42;
      const r1 = r0 + (p.speed - 62) * 2.4;
      ctx.beginPath();
      ctx.moveTo(width / 2 + Math.cos(a) * r0, height / 2 + Math.sin(a) * r0 * 0.7);
      ctx.lineTo(width / 2 + Math.cos(a) * r1, height / 2 + Math.sin(a) * r1 * 0.7);
      ctx.stroke();
    }
  }
  const vignette = ctx.createRadialGradient(
    width / 2, height / 2, Math.min(width, height) * 0.52,
    width / 2, height / 2, Math.max(width, height) * 0.78,
  );
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(10,14,24,0.34)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
  return view;
}
