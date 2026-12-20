// hud.js — flight instruments: heading tape, speed and altitude tapes,
// artificial horizon, throttle/fuel/hull bars, a valley minimap, the
// cockpit panel with lit gauges, and the title / help / debrief cards.

import { headingDegrees, compassPoint } from "./aircraft.js";
import { terrainHeight, RUNWAY } from "./world.js";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const INK = "#eaf6ff";
const AMBER = "#ffb52e";
const PANEL = "rgba(10,22,36,.62)";

function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = "rgba(160,210,240,.35)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size, colour = INK, align = "center", weight = 600) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}

function headingTape(ctx, W, plane) {
  const deg = headingDegrees(plane);
  const w = Math.min(520, W * 0.44), x = W / 2 - w / 2, y = 16;
  panel(ctx, x, y, w, 46);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, 46, 12); ctx.clip();
  for (let d = -60; d <= 60; d += 5) {
    const value = Math.round((deg + d) / 5) * 5;
    const offset = value - deg;
    const tx = W / 2 + (offset / 60) * (w / 2);
    const shown = ((value % 360) + 360) % 360;
    if (shown % 30 === 0) {
      const label = shown === 0 ? "N" : shown === 90 ? "E" : shown === 180 ? "S" : shown === 270 ? "W"
        : String(shown / 10).padStart(2, "0");
      text(ctx, label, tx, y + 17, 15, shown % 90 === 0 ? AMBER : INK);
      ctx.fillStyle = INK; ctx.fillRect(tx - 1, y + 30, 2, 9);
    } else {
      ctx.fillStyle = "rgba(234,246,255,.6)"; ctx.fillRect(tx - 1, y + 34, 2, 6);
    }
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 8, y + 46); ctx.lineTo(W / 2 + 8, y + 46); ctx.lineTo(W / 2, y + 56);
  ctx.closePath(); ctx.fill();
  text(ctx, `${String(Math.round(deg)).padStart(3, "0")}° ${compassPoint(deg)}`, W / 2, y + 72, 17, AMBER, "center", 700);
}

function tape(ctx, x, y, h, value, step, format, label, colour) {
  panel(ctx, x, y, 92, h);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, 92, h, 12); ctx.clip();
  const centre = y + h / 2;
  const base = Math.round(value / step) * step;
  for (let i = -5; i <= 5; i++) {
    const v = base + i * step;
    if (v < 0) continue;
    const ty = centre - ((v - value) / step) * 34;
    text(ctx, format(v), x + 46, ty, 15, "rgba(234,246,255,.8)");
    ctx.fillStyle = "rgba(234,246,255,.5)";
    ctx.fillRect(x + 6, ty - 1, 10, 2);
    ctx.fillRect(x + 76, ty - 1, 10, 2);
  }
  ctx.restore();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.roundRect(x + 8, centre - 19, 76, 38, 8);
  ctx.fill();
  text(ctx, format(Math.round(value)), x + 46, centre, 21, "#12202e", "center", 800);
  text(ctx, label, x + 46, y + h + 16, 13, INK, "center", 700);
}

function horizon(ctx, x, y, r, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.roll);
  const pitchPx = plane.pitch * r * 1.5;
  ctx.fillStyle = "#4d94c9";
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = "#7a5c38";
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = "#fff";
  ctx.fillRect(-r * 1.6, pitchPx - 1.5, r * 3.2, 3);
  for (const d of [-20, -10, 10, 20]) {
    const ly = pitchPx - d * r / 34;
    ctx.fillRect(-r * 0.34, ly - 1, r * 0.68, 2);
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(200,230,250,.8)"; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.strokeStyle = AMBER; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.62, y); ctx.lineTo(x - r * 0.18, y);
  ctx.lineTo(x, y + r * 0.14); ctx.lineTo(x + r * 0.18, y); ctx.lineTo(x + r * 0.62, y);
  ctx.stroke();
}

function bar(ctx, x, y, w, label, fraction, colour) {
  text(ctx, label, x, y, 12.5, INK, "left", 700);
  ctx.fillStyle = "rgba(255,255,255,.16)";
  ctx.beginPath(); ctx.roundRect(x + 62, y - 7, w, 14, 7); ctx.fill();
  ctx.fillStyle = fraction < 0.22 ? "#ff5a4a" : colour;
  ctx.beginPath(); ctx.roundRect(x + 62, y - 7, Math.max(8, w * clamp(fraction, 0, 1)), 14, 7); ctx.fill();
}

function minimap(ctx, x, y, size, game) {
  panel(ctx, x, y, size, size, 14);
  const toMap = (wx, wz) => [
    x + size / 2 + (wx / 4200) * size * 0.48,
    y + size / 2 - (wz / 4200) * size * 0.48,
  ];
  // Valley shoulders and the river of the course.
  ctx.fillStyle = "rgba(110,160,95,.5)";
  ctx.beginPath(); ctx.roundRect(x + 6, y + 6, size - 12, size - 12, 10); ctx.fill();
  ctx.strokeStyle = "rgba(90,150,210,.85)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let z = -3000; z <= 3200; z += 200) {
    const [mx, my] = toMap(Math.sin(z * 0.0008) * 520, z);
    z === -3000 ? ctx.moveTo(mx, my) : ctx.lineTo(mx, my);
  }
  ctx.stroke();
  const [rx0, ry0] = toMap(RUNWAY.x, RUNWAY.z0);
  const [rx1, ry1] = toMap(RUNWAY.x, RUNWAY.z1);
  ctx.strokeStyle = "#f2f2ea"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(rx0, ry0); ctx.lineTo(rx1, ry1); ctx.stroke();
  game.rings.forEach((ring, i) => {
    const [mx, my] = toMap(ring.x, ring.z);
    ctx.beginPath(); ctx.arc(mx, my, i === game.nextRing ? 7 : 4.5, 0, Math.PI * 2);
    ctx.fillStyle = ring.passed ? "#57d98a" : i === game.nextRing ? AMBER : "#bfe9ff";
    ctx.fill();
    ctx.strokeStyle = "rgba(10,25,40,.7)"; ctx.lineWidth = 1.5; ctx.stroke();
  });
  const [px, py] = toMap(game.plane.x, game.plane.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(game.plane.heading);
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(6, 8); ctx.lineTo(0, 4); ctx.lineTo(-6, 8);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#17324a"; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.restore();
  text(ctx, "N", x + size - 16, y + 16, 13, AMBER, "center", 800);
}

export function drawHud(ctx, W, H, game) {
  const p = game.plane;
  const knots = p.speed * 1.944;
  const feet = p.y * 3.281;
  const agl = Math.max(0, (p.y - terrainHeight(p.x, p.z)) * 3.281);
  headingTape(ctx, W, p);
  tape(ctx, 22, H * 0.3, 230, knots, 10, (v) => String(v), "KNOTS", knots < 52 ? "#ff8a6a" : AMBER);
  tape(ctx, W - 114, H * 0.3, 230, feet, 200, (v) => String(v), "ALT FT", "#9fe0b0");
  text(ctx, `AGL ${Math.round(agl)} ft`, W - 68, H * 0.3 + 278, 13.5, agl < 160 ? "#ff9a7a" : INK, "center", 700);
  if (game.mode !== "cockpit") horizon(ctx, 92, H - 118, 56, p);

  // Score block, top left.
  panel(ctx, 22, 16, 248, 108);
  text(ctx, game.mission.name.toUpperCase(), 40, 38, 14, AMBER, "left", 800);
  text(ctx, `Score ${game.score}`, 40, 64, 22, INK, "left", 800);
  const ringText = game.rings.length ? `Rings ${game.ringsPassed}/${game.rings.length}` : "Land on runway 36";
  text(ctx, ringText, 40, 92, 15, INK, "left", 600);
  const mins = Math.floor(game.time / 60), secs = Math.floor(game.time % 60);
  text(ctx, `${mins}:${String(secs).padStart(2, "0")}`, 252, 64, 20, INK, "right", 700);

  // Next-ring distance, top right.
  const next = game.rings[game.nextRing];
  panel(ctx, W - 270, 16, 248, 108);
  if (next) {
    const dist = Math.hypot(next.x - p.x, next.y - p.y, next.z - p.z);
    text(ctx, `NEXT RING ${game.nextRing + 1}`, W - 252, 38, 14, AMBER, "left", 800);
    text(ctx, `${Math.round(dist)} m`, W - 252, 66, 26, INK, "left", 800);
    const dy = Math.round(next.y - p.y);
    text(ctx, dy > 12 ? `climb ${dy} m` : dy < -12 ? `descend ${-dy} m` : "level with the gate", W - 252, 94, 14.5, INK, "left", 600);
  } else {
    const dist = Math.hypot(0 - p.x, 0 - p.z);
    text(ctx, "RETURN & LAND", W - 252, 38, 14, AMBER, "left", 800);
    text(ctx, `${Math.round(dist)} m`, W - 252, 66, 26, INK, "left", 800);
    text(ctx, "runway 36 · gentle touchdown", W - 252, 94, 14.5, INK, "left", 600);
  }

  // Engine and airframe bars, bottom centre-left (the cockpit panel
  // carries its own gauges, so chase view only).
  if (game.mode !== "cockpit") {
  panel(ctx, 178, H - 104, 330, 86);
  bar(ctx, 196, H - 80, 190, "THR", p.throttle, AMBER);
  bar(ctx, 196, H - 54, 190, "FUEL", game.fuel / game.mission.fuel, "#6fc7e8");
  bar(ctx, 196, H - 28, 190, "HULL", game.hull / 100, "#7ed491");
  text(ctx, `${Math.round(p.throttle * 100)}%`, 492, H - 80, 13, INK, "right", 700);
  minimap(ctx, W - 196, H - 196, 174, game);
  }

  // Warnings and transient messages.
  if (p.stalled && game.phase === "flying") {
    const flash = Math.floor(game.time * 3) % 2 === 0;
    if (flash) text(ctx, "⚠ STALL — nose down, add power", W / 2, H * 0.24, 27, "#ff6a55", "center", 800);
  } else if (game.fuel <= 0 && game.phase === "flying") {
    text(ctx, "ENGINE OUT — glide her home", W / 2, H * 0.24, 25, "#ff9a5a", "center", 800);
  } else if (agl < 130 && p.vy < -7 && game.phase === "flying") {
    text(ctx, "SINK RATE", W / 2, H * 0.24, 24, "#ffb52e", "center", 800);
  }
  if (game.message && game.messageUntil > game.time) {
    const my = game.mode === "cockpit" ? H * 0.6 : H * 0.78;
    ctx.font = "700 19px system-ui, sans-serif";
    const mw = Math.min(W - 90, Math.max(480, ctx.measureText(game.message).width + 72));
    panel(ctx, W / 2 - mw / 2, my, mw, 48, 24);
    text(ctx, game.message, W / 2, my + 24, 19, "#fff3d6", "center", 700);
  }
  // Centre flight-path marker.
  ctx.strokeStyle = "rgba(255,220,140,.85)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(W / 2, H / 2, 13, 0, Math.PI * 2);
  ctx.moveTo(W / 2 - 30, H / 2); ctx.lineTo(W / 2 - 16, H / 2);
  ctx.moveTo(W / 2 + 16, H / 2); ctx.lineTo(W / 2 + 30, H / 2);
  ctx.stroke();
}

// Cockpit view: glareshield, lit round gauges, yoke and the nose ahead.
export function drawCockpit(ctx, W, H, game) {
  const p = game.plane;
  const dashY = H * 0.7;
  // Windshield pillars.
  ctx.fillStyle = "#22303c";
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, H * 0.18); ctx.lineTo(W * 0.075, H * 0.3); ctx.lineTo(W * 0.1, H);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W, H); ctx.lineTo(W, H * 0.18); ctx.lineTo(W * 0.925, H * 0.3); ctx.lineTo(W * 0.9, H);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, W, H * 0.045);
  // Engine cowling and prop blur over the nose.
  ctx.fillStyle = "#1b7a86";
  ctx.beginPath();
  ctx.moveTo(W * 0.38, dashY + 10);
  ctx.quadraticCurveTo(W / 2, H * 0.52, W * 0.62, dashY + 10);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#f2e7cf";
  ctx.beginPath();
  ctx.moveTo(W * 0.46, dashY + 8);
  ctx.quadraticCurveTo(W / 2, H * 0.555, W * 0.54, dashY + 8);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(35,40,46,.13)";
  ctx.beginPath(); ctx.ellipse(W / 2, H * 0.565, W * 0.09, H * 0.032, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(35,40,46,.4)"; ctx.lineWidth = 4;
  const blade = Math.cos(p.propPhase) * W * 0.085;
  ctx.beginPath(); ctx.moveTo(W / 2 - blade, H * 0.565); ctx.lineTo(W / 2 + blade, H * 0.565); ctx.stroke();
  ctx.fillStyle = "#c8452c";
  ctx.beginPath(); ctx.ellipse(W / 2, H * 0.565, 14, 11, 0, 0, Math.PI * 2); ctx.fill();

  // Panel.
  const grad = ctx.createLinearGradient(0, dashY, 0, H);
  grad.addColorStop(0, "#2c3a46");
  grad.addColorStop(1, "#141e28");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(W * 0.06, H);
  ctx.lineTo(W * 0.09, dashY + 26);
  ctx.quadraticCurveTo(W / 2, dashY - 34, W * 0.91, dashY + 26);
  ctx.lineTo(W * 0.94, H);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(255,190,90,.5)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(W * 0.09, dashY + 26);
  ctx.quadraticCurveTo(W / 2, dashY - 34, W * 0.91, dashY + 26);
  ctx.stroke();

  const gauge = (x, y, r, label, valueText, fraction, colour = AMBER) => {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = "#0d1620"; ctx.fill();
    ctx.strokeStyle = "rgba(255,205,130,.85)"; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = "rgba(234,246,255,.55)"; ctx.lineWidth = 2;
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
      ctx.lineTo(x + Math.cos(a) * r * 0.94, y + Math.sin(a) * r * 0.94);
      ctx.stroke();
    }
    const a = Math.PI * 0.75 + clamp(fraction, 0, 1) * Math.PI * 1.5;
    ctx.strokeStyle = colour; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fillStyle = "#e8eef4"; ctx.fill();
    text(ctx, label, x, y + r * 0.52, 12, "#ffd9a0", "center", 700);
    text(ctx, valueText, x, y - r * 0.42, 15, INK, "center", 800);
  };
  const gy = dashY + H * 0.115, gr = H * 0.072;
  gauge(W * 0.3, gy, gr, "KNOTS", String(Math.round(p.speed * 1.944)), p.speed / 110);
  horizon(ctx, W * 0.42, gy, gr, p);
  gauge(W * 0.54, gy, gr, "ALT FT", String(Math.round(p.y * 3.281)), (p.y * 3.281) / 4000, "#9fe0b0");
  gauge(W * 0.66, gy, gr, "HEADING", `${String(Math.round(headingDegrees(p))).padStart(3, "0")}°`, headingDegrees(p) / 360, "#8fd0ff");
  gauge(W * 0.78, gy, gr * 0.82, "FUEL", `${Math.round(game.fuel)}`, game.fuel / game.mission.fuel, "#6fc7e8");

  // Yoke, turning with the bank.
  ctx.save();
  ctx.translate(W / 2, H * 0.96);
  ctx.rotate(p.roll * 0.8);
  ctx.strokeStyle = "#0d1319"; ctx.lineWidth = 15; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-86, -34); ctx.quadraticCurveTo(-40, 6, 0, 6);
  ctx.quadraticCurveTo(40, 6, 86, -34);
  ctx.stroke();
  ctx.fillStyle = "#1b7a86";
  ctx.beginPath(); ctx.roundRect(-26, -8, 52, 26, 8); ctx.fill();
  text(ctx, "KESTREL", 0, 5, 11, "#fff3d6", "center", 800);
  ctx.restore();
  // Throttle quadrant.
  panel(ctx, W * 0.845, dashY + H * 0.05, 54, H * 0.17, 10);
  ctx.fillStyle = "rgba(255,255,255,.18)";
  ctx.fillRect(W * 0.845 + 24, dashY + H * 0.07, 6, H * 0.13);
  const knobY = dashY + H * 0.07 + (1 - p.throttle) * H * 0.13;
  ctx.beginPath(); ctx.arc(W * 0.845 + 27, knobY, 13, 0, Math.PI * 2);
  ctx.fillStyle = "#c8452c"; ctx.fill();
  text(ctx, "THR", W * 0.845 + 27, dashY + H * 0.245, 11, "#ffd9a0", "center", 700);
}

export function drawCard(ctx, W, H, title, lines, footer) {
  ctx.fillStyle = "rgba(8,18,32,.45)";
  ctx.fillRect(0, 0, W, H);
  const w = Math.min(760, W * 0.82);
  const h = 150 + lines.length * 34;
  const x = W / 2 - w / 2, y = H / 2 - h / 2;
  panel(ctx, x, y, w, h, 22);
  ctx.strokeStyle = "rgba(255,181,46,.75)"; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 22); ctx.stroke();
  text(ctx, title, W / 2, y + 58, 44, "#fff3d6", "center", 800);
  lines.forEach((line, i) => {
    const isHead = line.startsWith("## ");
    text(ctx, isHead ? line.slice(3) : line, W / 2, y + 118 + i * 34,
      isHead ? 19 : 17.5, isHead ? AMBER : INK, "center", isHead ? 800 : 550);
  });
  if (footer) text(ctx, footer, W / 2, y + h - 30, 16, AMBER, "center", 700);
}
