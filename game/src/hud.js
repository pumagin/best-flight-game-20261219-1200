// Instruments and screens. The HUD is built to be read at a glance in a
// screenshot: altitude, speed and heading in big lit numerals, a compass
// tape, an artificial horizon, throttle/fuel/hull bars, a valley minimap
// with the next objective, and warnings that say what to do about them.

import { MISSIONS, headingLabel, knots, feet } from './config.js';
import { currentObjective, objectiveDistance, objectiveBearing, riverX } from './world.js';

const INK = '#f4f7fa';
const DIM = 'rgba(226,236,245,0.78)';
const AMBER = '#ffd166';
const GREEN = '#7be0a3';
const RED = '#ff6b5e';
const PANEL = 'rgba(13,22,34,0.66)';
const PANEL_EDGE = 'rgba(160,200,230,0.35)';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function label(ctx, text, x, y, size, colour = DIM, align = 'left', weight = 600) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

function bar(ctx, x, y, w, h, fraction, colour, warnBelow = 0) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fill();
  const f = Math.max(0, Math.min(1, fraction));
  if (f > 0) {
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(h, w * f), h, h / 2);
    ctx.fillStyle = warnBelow && f < warnBelow ? RED : colour;
    ctx.fill();
  }
}

function drawCompass(ctx, width, state) {
  const p = state.plane;
  const w = Math.min(430, width * 0.44);
  const x = width / 2 - w / 2;
  const y = 14;
  panel(ctx, x, y, w, 44, 10);
  const { deg, point } = headingLabel(p.heading);
  const pxPerDeg = w / 110;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 4, w - 8, 36, 8);
  ctx.clip();
  for (let h = Math.ceil((deg - 60) / 5) * 5; h <= deg + 60; h += 5) {
    const headingAt = ((h % 360) + 360) % 360;
    const tx = width / 2 + (h - deg) * pxPerDeg;
    const major = headingAt % 30 === 0;
    ctx.strokeStyle = major ? INK : DIM;
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(tx, y + 30);
    ctx.lineTo(tx, y + (major ? 20 : 25));
    ctx.stroke();
    if (major) {
      const names = { 0: 'N', 30: '03', 60: '06', 90: 'E', 120: '12', 150: '15', 180: 'S', 210: '21', 240: '24', 270: 'W', 300: '30', 330: '33' };
      label(ctx, names[headingAt] || '', tx, y + 17, 12, headingAt % 90 === 0 ? AMBER : INK, 'center', 700);
    }
  }
  ctx.restore();
  // Lubber line and digital heading.
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 6, y + 40);
  ctx.lineTo(width / 2 + 6, y + 40);
  ctx.lineTo(width / 2, y + 31);
  ctx.closePath();
  ctx.fill();
  label(ctx, `HDG ${String(deg).padStart(3, '0')}° ${point}`, width / 2, y + 66, 17, INK, 'center', 800);
}

function drawObjectiveBanner(ctx, width, state) {
  const objective = currentObjective(state);
  if (!objective) return;
  const dist = objectiveDistance(state);
  const distText = dist >= 1000 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`;
  const names = {
    ring: `Fly through the golden ring · ${distText}`,
    drop: `Drop the parcel on the green pad (SPACE) · ${distText}`,
    land: `Land on runway 36 · ${distText}`,
  };
  const done = state.objectiveIndex;
  const total = state.objectives.length;
  const w = Math.min(560, width * 0.58);
  const x = width / 2 - w / 2;
  const y = 88;
  panel(ctx, x, y, w, 52, 12);
  // Bearing arrow relative to the nose.
  let rel = objectiveBearing(state) - state.plane.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  ctx.save();
  ctx.translate(x + 30, y + 26);
  ctx.rotate(rel);
  ctx.fillStyle = objective.type === 'drop' ? GREEN : AMBER;
  ctx.beginPath();
  ctx.moveTo(0, -13); ctx.lineTo(8, 8); ctx.lineTo(0, 3); ctx.lineTo(-8, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  label(ctx, names[objective.type], x + 52, y + 24, 17, INK, 'left', 700);
  label(ctx, `Objective ${Math.min(done + 1, total)} of ${total} · ${state.mission.name}`, x + 52, y + 43, 12.5, DIM);
}

function drawGauges(ctx, width, height, state) {
  const p = state.plane;
  // Airspeed, left.
  panel(ctx, 16, height * 0.3, 118, 132, 14);
  label(ctx, 'AIRSPEED', 75, height * 0.3 + 24, 11, DIM, 'center', 700);
  label(ctx, String(knots(p.speed)), 75, height * 0.3 + 72, 44, knots(p.speed) < 52 && !p.onGround ? RED : INK, 'center', 800);
  label(ctx, 'knots', 75, height * 0.3 + 94, 13, DIM, 'center');
  bar(ctx, 30, height * 0.3 + 106, 90, 9, p.speed / 96, '#6fc3e7');
  // Stall band marker.
  ctx.fillStyle = RED;
  ctx.fillRect(30 + 90 * (25 / 96) - 1.5, height * 0.3 + 103, 3, 15);

  // Altitude, right.
  const ax = width - 134;
  panel(ctx, ax, height * 0.3, 118, 132, 14);
  label(ctx, 'ALTITUDE', ax + 59, height * 0.3 + 24, 11, DIM, 'center', 700);
  label(ctx, String(feet(p.alt)), ax + 59, height * 0.3 + 72, 40, INK, 'center', 800);
  label(ctx, 'feet', ax + 59, height * 0.3 + 94, 13, DIM, 'center');
  const vs = Math.round(p.vy * 196.85);
  label(ctx, `${vs >= 0 ? '▲' : '▼'} ${Math.abs(vs)} fpm`, ax + 59, height * 0.3 + 118, 13,
    Math.abs(vs) > 1400 ? AMBER : GREEN, 'center', 700);

  // Artificial horizon, bottom left.
  const hx = 78;
  const hy = height - 82;
  const hr = 56;
  ctx.beginPath();
  ctx.arc(hx, hy, hr + 5, 0, Math.PI * 2);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.arc(hx, hy, hr, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(hx, hy);
  ctx.rotate(-p.bank);
  const pitchPx = p.pitch * 90;
  ctx.fillStyle = '#3d7ab8';
  ctx.fillRect(-hr * 1.4, -hr * 1.4 + pitchPx, hr * 2.8, hr * 1.4);
  ctx.fillStyle = '#7a5a38';
  ctx.fillRect(-hr * 1.4, pitchPx, hr * 2.8, hr * 1.4);
  ctx.fillStyle = INK;
  ctx.fillRect(-hr * 1.4, pitchPx - 1, hr * 2.8, 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 2;
  for (const step of [-20, -10, 10, 20]) {
    const yy = pitchPx - step * 1.15;
    ctx.beginPath();
    ctx.moveTo(-16, yy); ctx.lineTo(16, yy);
    ctx.stroke();
  }
  ctx.restore();
  // Fixed aircraft symbol.
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(hx - 30, hy); ctx.lineTo(hx - 10, hy); ctx.lineTo(hx - 10, hy + 6);
  ctx.moveTo(hx + 30, hy); ctx.lineTo(hx + 10, hy); ctx.lineTo(hx + 10, hy + 6);
  ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.beginPath(); ctx.arc(hx, hy, 3.4, 0, Math.PI * 2); ctx.fill();
  label(ctx, 'ATTITUDE', hx, hy + hr + 22, 10.5, DIM, 'center', 700);
}

function drawSystems(ctx, width, height, state) {
  const p = state.plane;
  const w = 224;
  const x = width - w - 16;
  const y = height - 168;
  panel(ctx, x, y, w, 152, 14);
  label(ctx, 'THROTTLE', x + 16, y + 24, 11, DIM, 'left', 700);
  label(ctx, `${Math.round(p.throttle * 100)}%`, x + w - 16, y + 24, 13, INK, 'right', 800);
  bar(ctx, x + 16, y + 32, w - 32, 11, p.throttle, AMBER);
  label(ctx, 'FUEL', x + 16, y + 64, 11, DIM, 'left', 700);
  label(ctx, `${Math.round(p.fuel)}`, x + w - 16, y + 64, 13, p.fuel < 18 ? RED : INK, 'right', 800);
  bar(ctx, x + 16, y + 72, w - 32, 11, p.fuel / 100, GREEN, 0.18);
  label(ctx, 'HULL', x + 16, y + 104, 11, DIM, 'left', 700);
  label(ctx, `${Math.round(p.hull)}`, x + w - 16, y + 104, 13, p.hull < 35 ? RED : INK, 'right', 800);
  bar(ctx, x + 16, y + 112, w - 32, 11, p.hull / 100, '#6fc3e7', 0.35);
  const gearText = p.gearDown ? 'GEAR ▼ DOWN' : 'GEAR ▲ UP';
  const flapText = p.flaps ? 'FLAPS ▼' : 'FLAPS —';
  label(ctx, gearText, x + 16, y + 142, 12.5, p.gearDown ? GREEN : AMBER, 'left', 800);
  label(ctx, flapText, x + w - 16, y + 142, 12.5, p.flaps ? AMBER : DIM, 'right', 800);
}

function drawMinimap(ctx, width, height, state) {
  const size = Math.min(138, height * 0.2);
  const x = width - size - 16;
  const y = 42;
  panel(ctx, x - 6, y - 24, size + 12, size + 32, 12);
  label(ctx, 'VALLEY MAP', x + size / 2, y - 8, 10.5, DIM, 'center', 700);
  const toMap = (wx, wz) => [
    x + ((wx + 3000) / 6000) * size,
    y + ((3000 - wz) / 6000) * size,
  ];
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, 8);
  ctx.clip();
  ctx.fillStyle = 'rgba(70,104,66,0.9)';
  ctx.fillRect(x, y, size, size);
  // River.
  ctx.strokeStyle = '#4a90c2';
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let z = -3000; z <= 3000; z += 250) {
    const [mx, my] = toMap(riverX(z), z);
    if (z === -3000) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
  }
  ctx.stroke();
  // Town.
  const [tx, ty] = toMap(950, -1250);
  ctx.fillStyle = 'rgba(230,215,184,0.9)';
  ctx.beginPath(); ctx.arc(tx, ty, size * 0.055, 0, Math.PI * 2); ctx.fill();
  // Runway.
  const [r1x, r1y] = toMap(0, -640);
  const [r2x, r2y] = toMap(0, 640);
  ctx.strokeStyle = '#e8edf2';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(r1x, r1y); ctx.lineTo(r2x, r2y); ctx.stroke();
  // Objectives.
  const active = currentObjective(state);
  for (const objective of state.objectives) {
    if (objective.type === 'land') continue;
    const [ox, oy] = toMap(objective.x, objective.z);
    ctx.beginPath();
    ctx.arc(ox, oy, objective === active ? 6.5 : 4, 0, Math.PI * 2);
    ctx.fillStyle = objective.done ? 'rgba(123,224,163,0.55)'
      : objective.type === 'drop' ? GREEN : AMBER;
    ctx.fill();
    if (objective === active) {
      ctx.beginPath();
      ctx.arc(ox, oy, 10 + Math.sin(state.time * 5) * 2, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,209,102,0.8)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  for (const pickup of state.scenery.pickups) {
    if (pickup.taken) continue;
    const [ox, oy] = toMap(pickup.x, pickup.z);
    ctx.fillStyle = pickup.kind === 'fuel' ? AMBER : GREEN;
    ctx.fillRect(ox - 2.4, oy - 2.4, 4.8, 4.8);
  }
  ctx.restore();
  // Aircraft triangle.
  const p = state.plane;
  const [px, py] = toMap(
    Math.max(-3000, Math.min(3000, p.x)),
    Math.max(-3000, Math.min(3000, p.z)),
  );
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(p.heading);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#17301f';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -8); ctx.lineTo(5.4, 6); ctx.lineTo(0, 3); ctx.lineTo(-5.4, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  label(ctx, 'N ↑', x + size - 4, y + 14, 10.5, INK, 'right', 700);
}

function drawWarningsAndMessage(ctx, width, height, state) {
  const p = state.plane;
  const warnings = [];
  if (p.stalled) warnings.push(['STALL — nose down, add power', RED]);
  if (!p.onGround && p.alt < 55 && p.vy < -7) warnings.push(['PULL UP', RED]);
  if (p.fuel <= 0 && !p.onGround) warnings.push(['ENGINE OUT — glide to the runway', RED]);
  else if (p.fuel < 16) warnings.push(['LOW FUEL — find a gold F orb', AMBER]);
  const objective = currentObjective(state);
  if (objective?.type === 'land' && !p.onGround && !p.gearDown && p.alt < 260) {
    warnings.push(['GEAR UP — press G before landing', AMBER]);
  }
  if (p.speed > 84) warnings.push(['OVERSPEED — throttle back', AMBER]);
  warnings.slice(0, 2).forEach(([text, colour], i) => {
    const w = Math.min(520, width * 0.6);
    const x = width / 2 - w / 2;
    const y = height * 0.24 + i * 46;
    const flash = 0.72 + 0.28 * Math.sin(state.time * 9);
    ctx.globalAlpha = flash;
    panel(ctx, x, y, w, 38, 10);
    label(ctx, `⚠ ${text}`, width / 2, y + 26, 18, colour, 'center', 800);
    ctx.globalAlpha = 1;
  });
  if (state.message && state.messageTime > 0) {
    const alpha = Math.min(1, state.messageTime / 0.6);
    ctx.globalAlpha = alpha;
    const w = Math.min(640, width * 0.72);
    panel(ctx, width / 2 - w / 2, height - 64, w, 40, 12);
    label(ctx, state.message, width / 2, height - 38, 17, INK, 'center', 700);
    ctx.globalAlpha = 1;
  }
}

function drawScore(ctx, state) {
  panel(ctx, 16, 14, 214, 84, 12);
  label(ctx, 'SCORE', 32, 38, 11, DIM, 'left', 700);
  const mins = Math.floor(state.time / 60);
  const secs = Math.floor(state.time % 60);
  label(ctx, `${mins}:${String(secs).padStart(2, '0')}`, 214, 38, 14, DIM, 'right', 700);
  label(ctx, String(state.score).padStart(6, '0'), 32, 72, 30, INK, 'left', 800);
  label(ctx, `rings ${state.ringsFlown} · drops ${state.dropsScored}`, 214, 90, 12, DIM, 'right');
}

export function drawHud(ctx, width, height, state) {
  drawScore(ctx, state);
  drawCompass(ctx, width, state);
  drawObjectiveBanner(ctx, width, state);
  drawGauges(ctx, width, height, state);
  drawSystems(ctx, width, height, state);
  drawMinimap(ctx, width, height, state);
  drawWarningsAndMessage(ctx, width, height, state);
  label(ctx, 'W/S throttle · A/D or arrow keys bank + pitch · F flaps · G gear · B brake · C camera · P pause · M mute',
    width / 2, height - 12, 12, 'rgba(226,236,245,0.72)', 'center', 600);
}

export function drawTitle(ctx, width, height, state, selected, best) {
  const panelW = Math.min(620, width * 0.62);
  const x = 36;
  const y = Math.max(30, height * 0.09);
  const panelH = Math.min(height - y - 30, 560);
  ctx.beginPath();
  ctx.roundRect(x, y, panelW, panelH, 20);
  ctx.fillStyle = 'rgba(10,20,34,0.78)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.5)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  label(ctx, 'EMBERWING COURIER', x + 34, y + 58, Math.min(46, panelW * 0.082), '#fff3c4', 'left', 900);
  label(ctx, 'Dawn mail over a river valley: rings, parcels, fuel, weather — and one runway home.',
    x + 34, y + 88, 15.5, DIM);
  label(ctx, 'Choose a sortie with 1 · 2 · 3, then press ENTER to roll.', x + 34, y + 114, 14, AMBER, 'left', 700);

  MISSIONS.forEach((mission, i) => {
    const my = y + 136 + i * 86;
    const isSel = i === selected;
    ctx.beginPath();
    ctx.roundRect(x + 26, my, panelW - 52, 74, 14);
    ctx.fillStyle = isSel ? 'rgba(255,209,102,0.2)' : 'rgba(255,255,255,0.07)';
    ctx.fill();
    ctx.strokeStyle = isSel ? AMBER : 'rgba(255,255,255,0.18)';
    ctx.lineWidth = isSel ? 2.2 : 1.2;
    ctx.stroke();
    label(ctx, `${i + 1}  ${mission.name}`, x + 46, my + 30, 19, isSel ? '#fff3c4' : INK, 'left', 800);
    // Wrap the brief by hand at a comfortable width.
    const words = mission.brief.split(' ');
    let line = '';
    let ly = my + 52;
    for (const word of words) {
      if ((line + ' ' + word).length > 66) {
        label(ctx, line, x + 46, ly, 13.5, DIM);
        ly += 17;
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    }
    if (line && ly < my + 74) label(ctx, line, x + 46, ly, 13.5, DIM);
    if (best[i]) label(ctx, `best ${best[i]}`, x + panelW - 46, my + 30, 13, GREEN, 'right', 700);
  });

  const controlsY = y + 136 + MISSIONS.length * 86 + 16;
  label(ctx, 'W/S throttle · A/D bank · Up climb, Down descend · drag mouse to steer', x + 34, controlsY, 13.5, INK);
  label(ctx, 'SPACE drop parcel · F flaps · G gear · B brake · C cockpit/chase · P pause · M mute', x + 34, controlsY + 22, 13.5, INK);
  label(ctx, 'Land gently, gear down, under 90 kt. Gold F orbs refill fuel; green + mends the hull.',
    x + 34, controlsY + 44, 13.5, DIM);
  void state;
}

export function drawEndScreen(ctx, width, height, state, best) {
  const won = state.outcome === 'win';
  ctx.fillStyle = 'rgba(8,14,24,0.45)';
  ctx.fillRect(0, 0, width, height);
  const w = Math.min(600, width * 0.8);
  const h = 330;
  const x = width / 2 - w / 2;
  const y = height / 2 - h / 2;
  panel(ctx, x, y, w, h, 20);
  ctx.strokeStyle = won ? GREEN : RED;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 20);
  ctx.stroke();
  label(ctx, won ? '✈ MAIL DELIVERED' : state.outcome === 'stranded' ? 'DOWN IN THE VALLEY' : 'THE EMBERWING IS DOWN',
    width / 2, y + 64, 34, won ? '#c9f5da' : '#ffd2cb', 'center', 900);
  label(ctx, state.outcomeDetail, width / 2, y + 100, 15.5, DIM, 'center');
  const mins = Math.floor(state.time / 60);
  const secs = Math.floor(state.time % 60);
  const rows = [
    ['Final score', String(state.score)],
    ['Rings flown', String(state.ringsFlown)],
    ['Parcels delivered', String(state.dropsScored)],
    ['Flight time', `${mins}:${String(secs).padStart(2, '0')}`],
    ['Fuel remaining', `${Math.round(state.plane.fuel)}`],
    ['Hull remaining', `${Math.round(state.plane.hull)}%`],
  ];
  if (best) rows.push(['Best on this sortie', String(best)]);
  rows.forEach(([name, value], i) => {
    const ry = y + 142 + i * 27;
    label(ctx, name, x + 70, ry, 15.5, DIM);
    label(ctx, value, x + w - 70, ry, 16.5, INK, 'right', 800);
  });
  label(ctx, won && state.missionIndex < MISSIONS.length - 1
    ? 'ENTER next sortie · R fly this one again · T title'
    : 'ENTER / R fly again · T title',
  width / 2, y + h - 24, 15, AMBER, 'center', 800);
}

export function drawPause(ctx, width, height) {
  ctx.fillStyle = 'rgba(8,14,24,0.5)';
  ctx.fillRect(0, 0, width, height);
  label(ctx, 'PAUSED', width / 2, height / 2 - 8, 44, INK, 'center', 900);
  label(ctx, 'P to resume · R restart sortie · T title', width / 2, height / 2 + 30, 16, DIM, 'center', 700);
}
