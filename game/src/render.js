// render.js — pseudo-3D renderer on a 2D canvas. A real perspective
// projection of a heightfield valley: terrain mesh, runway, farms,
// pines, houses, clouds, target rings and the Kestrel herself, from a
// chase camera or from the cockpit. No libraries, no images.

import { terrainHeight, terrainColour, RUNWAY } from "./world.js";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

export function makeCamera() {
  return { heading: 0, pitch: 0, x: 0, y: 0, z: 0, ready: false };
}

function cameraBasis(cam) {
  const sh = Math.sin(cam.heading), ch = Math.cos(cam.heading);
  const sp = Math.sin(cam.pitch), cp = Math.cos(cam.pitch);
  return {
    right: [ch, 0, -sh],
    fwd: [sh * cp, sp, ch * cp],
    up: [-sh * sp, cp, -ch * sp],
  };
}

export function updateCamera(cam, plane, mode, dt) {
  const back = mode === "cockpit" ? 2 : 34;
  const lift = mode === "cockpit" ? 2.4 : 10.5;
  if (!cam.ready) {
    cam.heading = plane.heading;
    cam.ready = true;
  }
  // The camera trails the nose so turns feel like flying, not swivelling.
  let dh = plane.heading - cam.heading;
  while (dh > Math.PI) dh -= Math.PI * 2;
  while (dh < -Math.PI) dh += Math.PI * 2;
  cam.heading += dh * Math.min(1, dt * (mode === "cockpit" ? 14 : 3.4));
  const targetPitch = plane.pitch * (mode === "cockpit" ? 0.92 : 0.55) - (mode === "cockpit" ? 0.02 : 0.13);
  cam.pitch += (targetPitch - cam.pitch) * Math.min(1, dt * 4);
  const sh = Math.sin(cam.heading), ch = Math.cos(cam.heading);
  cam.x = plane.x - sh * back;
  cam.z = plane.z - ch * back;
  cam.y = plane.y + lift;
  cam.roll = plane.roll * (mode === "cockpit" ? 0.9 : 0.62);
  return cam;
}

function projector(ctx, cam, W, H) {
  const basis = cameraBasis(cam);
  const focal = H * 0.98;
  const cosR = Math.cos(-(cam.roll || 0)), sinR = Math.sin(-(cam.roll || 0));
  return function project(x, y, z) {
    const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    const cx = dx * basis.right[0] + dy * basis.right[1] + dz * basis.right[2];
    const cy = dx * basis.up[0] + dy * basis.up[1] + dz * basis.up[2];
    const cz = dx * basis.fwd[0] + dy * basis.fwd[1] + dz * basis.fwd[2];
    if (cz < 3) return null;
    let sx = (cx / cz) * focal;
    let sy = -(cy / cz) * focal;
    const rx = sx * cosR - sy * sinR;
    const ry = sx * sinR + sy * cosR;
    return { x: W / 2 + rx, y: H / 2 + ry, depth: cz, scale: focal / cz };
  };
}

function poly(ctx, points, fill) {
  if (points.some((p) => !p)) return false;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  return true;
}

function drawSky(ctx, W, H, palette, cam, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  if (palette === "dusk") {
    grad.addColorStop(0, "#2c3e70");
    grad.addColorStop(0.45, "#7a5a8e");
    grad.addColorStop(0.72, "#e88a5a");
    grad.addColorStop(1, "#f7c873");
  } else {
    grad.addColorStop(0, "#2e6fc2");
    grad.addColorStop(0.5, "#6fb1e4");
    grad.addColorStop(0.82, "#c4e2f2");
    grad.addColorStop(1, "#e8f3e9");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Sun, placed by heading so it swings across the sky as you turn.
  const sunAz = palette === "dusk" ? -0.7 : 0.9;
  let rel = sunAz - cam.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  const sunX = W / 2 + Math.tan(rel) * H * 0.98;
  const sunY = H * (palette === "dusk" ? 0.52 : 0.2) + cam.pitch * H * 0.7;
  if (sunX > -200 && sunX < W + 200) {
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 190);
    glow.addColorStop(0, palette === "dusk" ? "rgba(255,190,110,.95)" : "rgba(255,250,215,.95)");
    glow.addColorStop(0.18, "rgba(255,225,160,.45)");
    glow.addColorStop(1, "rgba(255,225,160,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
    ctx.beginPath();
    ctx.arc(sunX, sunY, palette === "dusk" ? 34 : 26, 0, Math.PI * 2);
    ctx.fillStyle = palette === "dusk" ? "#ffd9a0" : "#fffbe8";
    ctx.fill();
  }
  // A lazy flock of ridge swifts, purely for company.
  ctx.strokeStyle = "rgba(30,45,60,.55)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    const bx = ((i * 173 + time * 14) % (W + 240)) - 120;
    const by = H * 0.16 + Math.sin(time * 0.7 + i * 1.9) * 16 + (i % 3) * 22;
    const flap = Math.sin(time * 7 + i * 2.1) * 5;
    ctx.beginPath();
    ctx.moveTo(bx - 9, by + flap);
    ctx.quadraticCurveTo(bx - 3, by - 3, bx, by);
    ctx.quadraticCurveTo(bx + 3, by - 3, bx + 9, by + flap);
    ctx.stroke();
  }
}

function drawTerrain(ctx, project, plane, palette) {
  const step = 175;
  const extent = 2625;
  const originX = Math.round(plane.x / step) * step;
  const originZ = Math.round(plane.z / step) * step;
  const cells = [];
  for (let gx = -extent; gx < extent; gx += step) {
    for (let gz = -extent; gz < extent; gz += step) {
      const x = originX + gx, z = originZ + gz;
      const h00 = terrainHeight(x, z), h10 = terrainHeight(x + step, z);
      const h11 = terrainHeight(x + step, z + step), h01 = terrainHeight(x, z + step);
      const cx = x + step / 2, cz = z + step / 2;
      const dist = Math.hypot(cx - plane.x, cz - plane.z);
      if (dist > extent + step) continue;
      const p = [
        project(x, h00, z), project(x + step, h10, z),
        project(x + step, h11, z + step), project(x, h01, z + step),
      ];
      if (p.some((q) => !q)) continue;
      const hAvg = (h00 + h10 + h11 + h01) / 4;
      const slope = Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00)) / step;
      const checker = ((Math.round(x / step) + Math.round(z / step)) & 1) === 0;
      cells.push({ p, dist, hAvg, slope, checker });
    }
  }
  cells.sort((a, b) => b.dist - a.dist);
  const fog = palette === "dusk" ? "233,150,105" : "196,226,242";
  for (const cell of cells) {
    poly(ctx, cell.p, terrainColour(cell.hAvg, cell.slope, cell.checker));
    const fogA = clamp((cell.dist - 900) / 2400, 0, 0.78);
    if (fogA > 0.02) poly(ctx, cell.p, `rgba(${fog},${fogA.toFixed(3)})`);
  }
}

function drawFarms(ctx, project, farms, plane) {
  const tones = ["rgba(201,180,88,.62)", "rgba(168,191,94,.62)", "rgba(143,174,78,.62)", "rgba(216,196,122,.58)", "rgba(125,156,82,.62)"];
  for (const f of farms) {
    if (Math.hypot(f.x - plane.x, f.z - plane.z) > 3200) continue;
    const cos = Math.cos(f.rot), sin = Math.sin(f.rot);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
      const x = f.x + (a * f.w / 2) * cos - (b * f.d / 2) * sin;
      const z = f.z + (a * f.w / 2) * sin + (b * f.d / 2) * cos;
      return project(x, terrainHeight(x, z) + 1.2, z);
    });
    poly(ctx, corners, tones[Math.floor(f.tone * tones.length) % tones.length]);
  }
}

function drawRunway(ctx, project, time, palette) {
  const { x, z0, z1, halfWidth } = RUNWAY;
  const y = terrainHeight(x, 0) + 0.6;
  const apron = [
    project(x - halfWidth - 16, y, z0 - 26), project(x + halfWidth + 16, y, z0 - 26),
    project(x + halfWidth + 16, y, z1 + 26), project(x - halfWidth - 16, y, z1 + 26),
  ];
  poly(ctx, apron, "#8b8f7d");
  const strip = [
    project(x - halfWidth, y + 0.4, z0), project(x + halfWidth, y + 0.4, z0),
    project(x + halfWidth, y + 0.4, z1), project(x - halfWidth, y + 0.4, z1),
  ];
  poly(ctx, strip, "#3c4148");
  // Centreline dashes and threshold bars.
  for (let z = z0 + 30; z < z1 - 20; z += 62) {
    poly(ctx, [
      project(x - 1.6, y + 0.8, z), project(x + 1.6, y + 0.8, z),
      project(x + 1.6, y + 0.8, z + 34), project(x - 1.6, y + 0.8, z + 34),
    ], "#f4f6f2");
  }
  for (const endZ of [z0 + 8, z1 - 44]) {
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      poly(ctx, [
        project(x + i * 6.4 - 1.8, y + 0.8, endZ), project(x + i * 6.4 + 1.8, y + 0.8, endZ),
        project(x + i * 6.4 + 1.8, y + 0.8, endZ + 36), project(x + i * 6.4 - 1.8, y + 0.8, endZ + 36),
      ], "#eef1ea");
    }
  }
  // Edge lights, lit amber at dusk and always faintly on.
  for (let z = z0; z <= z1; z += 84) {
    for (const side of [-1, 1]) {
      const p = project(x + side * (halfWidth + 4), y + 1.6, z);
      if (!p) continue;
      const r = clamp(p.scale * 1.1, 1.2, 6);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = palette === "dusk" ? "#ffcf7a" : "rgba(255,220,150,.85)";
      ctx.fill();
    }
  }
  const num = project(x, y + 1, z0 + 95);
  if (num && num.scale > 0.35) {
    ctx.save();
    ctx.translate(num.x, num.y);
    ctx.font = `700 ${clamp(num.scale * 26, 10, 64)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(244,246,242,.92)";
    ctx.fillText("36", 0, 0);
    ctx.restore();
  }
  // Windsock by the apron, swinging with a lazy valley breeze.
  const poleBase = project(x + 62, terrainHeight(x + 62, -120), -120);
  const poleTop = project(x + 62, terrainHeight(x + 62, -120) + 15, -120);
  if (poleBase && poleTop) {
    ctx.strokeStyle = "#e8ecef";
    ctx.lineWidth = Math.max(1.5, poleTop.scale * 0.5);
    ctx.beginPath(); ctx.moveTo(poleBase.x, poleBase.y); ctx.lineTo(poleTop.x, poleTop.y); ctx.stroke();
    const sway = Math.sin(time * 1.7) * 0.25;
    const tip = project(x + 62 + Math.cos(sway) * 13, terrainHeight(x + 62, -120) + 14 + Math.sin(sway) * 2, -120 + Math.sin(sway) * 6);
    if (tip) {
      ctx.strokeStyle = "#ff7a3c";
      ctx.lineWidth = Math.max(2.5, poleTop.scale * 1.6);
      ctx.beginPath(); ctx.moveTo(poleTop.x, poleTop.y); ctx.lineTo(tip.x, tip.y); ctx.stroke();
    }
  }
}

function drawTreesAndHouses(ctx, project, scenery, plane) {
  const items = [];
  for (const t of scenery.trees) {
    const d = Math.hypot(t.x - plane.x, t.z - plane.z);
    if (d < 2100) items.push({ kind: "tree", ...t, d });
  }
  for (const h of scenery.houses) {
    const d = Math.hypot(h.x - plane.x, h.z - plane.z);
    if (d < 2600) items.push({ kind: "house", ...h, d });
  }
  items.sort((a, b) => b.d - a.d);
  for (const item of items) {
    if (item.kind === "tree") {
      const base = project(item.x, item.h, item.z);
      const top = project(item.x, item.h + item.size, item.z);
      if (!base || !top) continue;
      const w = clamp(base.scale * item.size * 0.34, 1, 46);
      ctx.fillStyle = item.tone > 0.5 ? "#2e5d3a" : "#38694a";
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(base.x - w, base.y);
      ctx.lineTo(base.x + w, base.y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgba(20,40,26,.55)";
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(base.x, base.y);
      ctx.lineTo(base.x + w, base.y);
      ctx.closePath();
      ctx.fill();
    } else {
      const s = 11, wallH = 8;
      const cos = Math.cos(item.rot), sin = Math.sin(item.rot);
      const corner = (a, b, up) => {
        const x = item.x + a * s * cos - b * s * sin;
        const z = item.z + a * s * sin + b * s * cos;
        return project(x, item.h + up, z);
      };
      const walls = item.tone > 0.5 ? "#e8ddc8" : "#d9c9ae";
      poly(ctx, [corner(-1, -1, 0), corner(1, -1, 0), corner(1, -1, wallH), corner(-1, -1, wallH)], walls);
      poly(ctx, [corner(1, -1, 0), corner(1, 1, 0), corner(1, 1, wallH), corner(1, -1, wallH)], "#cbb894");
      poly(ctx, [corner(-1.15, -1.15, wallH), corner(1.15, -1.15, wallH), corner(0, 0, wallH + 8)], "#9a4a38");
      poly(ctx, [corner(1.15, -1.15, wallH), corner(1.15, 1.15, wallH), corner(0, 0, wallH + 8)], "#7e3c2e");
      poly(ctx, [corner(1.15, 1.15, wallH), corner(-1.15, 1.15, wallH), corner(0, 0, wallH + 8)], "#8a4434");
      poly(ctx, [corner(-1.15, 1.15, wallH), corner(-1.15, -1.15, wallH), corner(0, 0, wallH + 8)], "#a5503c");
    }
  }
}

function drawClouds(ctx, project, clouds, plane, palette) {
  const sorted = clouds
    .map((c) => ({ c, d: Math.hypot(c.x - plane.x, c.z - plane.z) }))
    .filter(({ d }) => d < 6500)
    .sort((a, b) => b.d - a.d);
  for (const { c } of sorted) {
    const p = project(c.x, c.y, c.z);
    if (!p) continue;
    const w = c.r * p.scale;
    if (w < 6) continue;
    ctx.fillStyle = palette === "dusk" ? "rgba(255,214,190,.78)" : "rgba(255,255,255,.86)";
    for (let i = 0; i < c.puffs; i++) {
      const off = (i / (c.puffs - 1) - 0.5) * w * 1.5;
      const lift = Math.sin(c.seed + i * 2.4) * w * 0.12;
      ctx.beginPath();
      ctx.ellipse(p.x + off, p.y + lift, w * (0.42 - Math.abs(i / (c.puffs - 1) - 0.5) * 0.25), w * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = palette === "dusk" ? "rgba(190,120,130,.35)" : "rgba(170,200,225,.4)";
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + w * 0.13, w * 0.78, w * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function ringPoints(project, ring) {
  const rx = Math.cos(ring.heading), rz = -Math.sin(ring.heading);
  const points = [];
  for (let i = 0; i <= 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const x = ring.x + rx * Math.cos(a) * ring.radius;
    const z = ring.z + rz * Math.cos(a) * ring.radius;
    const y = ring.y + Math.sin(a) * ring.radius;
    points.push(project(x, y, z));
  }
  return points;
}

function drawRings(ctx, project, rings, nextIndex, time, W, H) {
  rings.forEach((ring, i) => {
    const points = ringPoints(project, ring);
    if (points.some((p) => !p)) return;
    const centre = project(ring.x, ring.y, ring.z);
    const isNext = i === nextIndex;
    const colour = ring.passed ? "rgba(90,220,140,.5)"
      : ring.missed ? "rgba(230,90,80,.45)"
      : isNext ? "#ffb52e" : "rgba(140,225,255,.75)";
    ctx.save();
    if (isNext) {
      ctx.shadowColor = "rgba(255,170,40,.9)";
      ctx.shadowBlur = 18 + Math.sin(time * 5) * 6;
    }
    ctx.strokeStyle = colour;
    ctx.lineWidth = clamp((centre ? centre.scale : 1) * (isNext ? 3.4 : 2.2), 2, 15);
    ctx.beginPath();
    points.forEach((p, j) => (j === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
    // Segment ticks make the gate read as a built structure, not a hoop.
    ctx.shadowBlur = 0;
    ctx.strokeStyle = isNext ? "rgba(255,240,210,.9)" : "rgba(255,255,255,.55)";
    ctx.lineWidth = clamp((centre ? centre.scale : 1) * 1.1, 1, 5);
    for (let j = 0; j < points.length - 1; j += 4) {
      ctx.beginPath();
      ctx.moveTo(points[j].x, points[j].y);
      ctx.lineTo(points[j + 1].x, points[j + 1].y);
      ctx.stroke();
    }
    if (centre && !ring.passed) {
      ctx.font = `700 ${clamp(centre.scale * 15, 11, 30)}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillStyle = isNext ? "#fff3d6" : "rgba(230,248,255,.85)";
      ctx.fillText(String(i + 1), centre.x, centre.y - ring.radius * centre.scale - 8);
    }
    ctx.restore();
  });
  // Off-screen pointer toward the next ring.
  const next = rings[nextIndex];
  if (next) {
    const p = project(next.x, next.y, next.z);
    const margin = 74;
    if (!p || p.x < margin || p.x > W - margin || p.y < margin || p.y > H - margin) {
      const angle = p ? Math.atan2(p.y - H / 2, p.x - W / 2) : -Math.PI / 2;
      const ex = clamp(W / 2 + Math.cos(angle) * W * 0.42, margin, W - margin);
      const ey = clamp(H / 2 + Math.sin(angle) * H * 0.38, margin, H - margin);
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(angle);
      ctx.fillStyle = "#ffb52e";
      ctx.beginPath();
      ctx.moveTo(18, 0); ctx.lineTo(-10, -11); ctx.lineTo(-4, 0); ctx.lineTo(-10, 11);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
}

function drawShadow(ctx, project, plane) {
  const groundY = terrainHeight(plane.x, plane.z) + 0.8;
  const p = project(plane.x, groundY, plane.z);
  if (!p) return;
  const heightAbove = plane.y - groundY;
  const alpha = clamp(0.42 - heightAbove / 1400, 0.05, 0.42);
  const w = clamp(p.scale * 15, 3, 90);
  ctx.fillStyle = `rgba(18,32,24,${alpha.toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, w, w * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
}

// The Kestrel from behind: broad wing, cream-and-teal paint, lit nav
// lights, a blurred prop disc and fixed gear with wheel spats.
export function drawAircraft(ctx, W, H, plane, time) {
  const cx = W / 2 + Math.sin(plane.roll) * W * 0.012;
  const cy = H * 0.635 + plane.pitch * H * 0.05;
  const s = H / 720;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.88);
  ctx.scale(s, s);

  const wing = (side) => {
    ctx.beginPath();
    ctx.moveTo(side * 18, -6);
    ctx.lineTo(side * 196, 16);
    ctx.quadraticCurveTo(side * 214, 20, side * 208, 34);
    ctx.lineTo(side * 30, 30);
    ctx.closePath();
  };
  // Tailplane first, then main wing, so the fuselage sits over both.
  ctx.fillStyle = "#17616b";
  ctx.beginPath();
  ctx.moveTo(-72, 74); ctx.lineTo(72, 74); ctx.lineTo(58, 92); ctx.lineTo(-58, 92);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#f2e7cf";
  wing(-1); ctx.fill();
  wing(1); ctx.fill();
  ctx.fillStyle = "#1b7a86";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 128, 8); ctx.lineTo(side * 196, 16);
    ctx.quadraticCurveTo(side * 214, 20, side * 208, 34); ctx.lineTo(side * 132, 27);
    ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = "rgba(90,70,40,.35)";
  ctx.lineWidth = 2;
  for (const side of [-1, 1]) { wing(side); ctx.stroke(); }

  // Fuselage tapering from the tail (near camera) to the engine.
  const body = ctx.createLinearGradient(0, -120, 0, 96);
  body.addColorStop(0, "#f7efdb");
  body.addColorStop(0.55, "#efe0c2");
  body.addColorStop(1, "#d9c69c");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-17, -108);
  ctx.quadraticCurveTo(0, -122, 17, -108);
  ctx.quadraticCurveTo(30, -30, 27, 34);
  ctx.quadraticCurveTo(24, 82, 10, 96);
  ctx.lineTo(-10, 96);
  ctx.quadraticCurveTo(-24, 82, -27, 34);
  ctx.quadraticCurveTo(-30, -30, -17, -108);
  ctx.closePath(); ctx.fill();
  // Teal cheatline along the spine.
  ctx.fillStyle = "#1b7a86";
  ctx.beginPath();
  ctx.moveTo(-6, -104); ctx.lineTo(6, -104); ctx.lineTo(9, 88); ctx.lineTo(-9, 88);
  ctx.closePath(); ctx.fill();

  // Canopy glass with a sky reflection.
  const glass = ctx.createLinearGradient(0, -86, 0, -18);
  glass.addColorStop(0, "#bfe6f7");
  glass.addColorStop(0.5, "#4d84a8");
  glass.addColorStop(1, "#274b66");
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(-15, -80);
  ctx.quadraticCurveTo(0, -94, 15, -80);
  ctx.quadraticCurveTo(19, -38, 13, -16);
  ctx.lineTo(-13, -16);
  ctx.quadraticCurveTo(-19, -38, -15, -80);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.65)";
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-8, -78); ctx.quadraticCurveTo(-12, -48, -7, -24); ctx.stroke();

  // Fin and rudder.
  ctx.fillStyle = "#17616b";
  ctx.beginPath();
  ctx.moveTo(-4, 44); ctx.lineTo(4, 44); ctx.lineTo(7, 96); ctx.lineTo(-7, 96);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#ffb52e";
  ctx.beginPath();
  ctx.moveTo(-5, 78); ctx.lineTo(5, 78); ctx.lineTo(6, 92); ctx.lineTo(-6, 92);
  ctx.closePath(); ctx.fill();

  // Propeller disc and spinner, ahead of the nose.
  ctx.fillStyle = "rgba(40,44,50,.20)";
  ctx.beginPath(); ctx.ellipse(0, -116, 62, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(40,44,50,.4)";
  ctx.lineWidth = 3;
  const blade = Math.cos(plane.propPhase) * 58;
  ctx.beginPath(); ctx.moveTo(-blade, -116); ctx.lineTo(blade, -116); ctx.stroke();
  ctx.fillStyle = "#c8452c";
  ctx.beginPath(); ctx.ellipse(0, -114, 9, 7, 0, 0, Math.PI * 2); ctx.fill();

  // Fixed gear legs and spats.
  ctx.strokeStyle = "#5a5148";
  ctx.lineWidth = 6;
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 20, 34); ctx.lineTo(side * 44, 78); ctx.stroke();
    ctx.fillStyle = "#1b7a86";
    ctx.beginPath(); ctx.ellipse(side * 47, 84, 10, 17, side * 0.25, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#2b2b2b";
    ctx.beginPath(); ctx.ellipse(side * 47, 96, 7, 6, 0, 0, Math.PI * 2); ctx.fill();
  }

  // Navigation lights: red port, green starboard, white tail strobe.
  const blink = (time % 1.1) < 0.12;
  const light = (x, y, colour, r) => {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = colour; ctx.fill();
  };
  light(-206, 26, "#ff4a3c", 5);
  light(206, 26, "#3ce06a", 5);
  if (blink) light(0, 96, "#ffffff", 6);
  ctx.restore();
}

function drawParticles(ctx, project, particles) {
  for (const pt of particles) {
    const p = project(pt.x, pt.y, pt.z);
    if (!p) continue;
    const r = clamp(p.scale * pt.size, 1, 26);
    ctx.fillStyle = pt.colour.replace("A", String(clamp(pt.life, 0, 1) * 0.55));
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
  }
}

export function drawScene(ctx, state) {
  const { W, H, plane, scenery, rings, nextRing, camera, palette, time, particles } = state;
  const project = projector(ctx, camera, W, H);
  drawSky(ctx, W, H, palette, camera, time);
  drawTerrain(ctx, project, plane, palette);
  drawFarms(ctx, project, scenery.farms, plane);
  drawRunway(ctx, project, time, palette);
  drawTreesAndHouses(ctx, project, scenery, plane);
  drawShadow(ctx, project, plane);
  drawRings(ctx, project, rings, nextRing, time, W, H);
  drawParticles(ctx, project, particles);
  drawClouds(ctx, project, scenery.clouds, plane, palette);
  if (state.mode === "chase") drawAircraft(ctx, W, H, plane, time);
}
