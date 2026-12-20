// main.js — Kestrel Ridge game loop: sorties, scoring, ring gates,
// landing judgement, fuel and hull, screens, and a gentle autopilot
// (key T) that also flies the attract/demo mode.

import { MISSIONS, buildScenery, terrainHeight } from "./world.js";
import { makeAircraft, stepAircraft } from "./aircraft.js";
import { makeCamera, updateCamera, drawScene } from "./render.js";
import { drawHud, drawCockpit, drawCard } from "./hud.js";
import { makeInput } from "./input.js";
import { makeAudio } from "./audio.js";

const canvas = document.getElementById("sky");
const ctx = canvas.getContext("2d");
const W = canvas.width, H = canvas.height;
const input = makeInput(canvas);
const audio = makeAudio();
const scenery = buildScenery();
const params = new URLSearchParams(location.search);

const game = {
  phase: "title", // title | flying | paused | debrief
  missionIndex: 0,
  mission: MISSIONS[0],
  plane: makeAircraft(MISSIONS[0].start),
  rings: MISSIONS[0].rings(),
  nextRing: 0,
  ringsPassed: 0,
  score: 0,
  fuel: MISSIONS[0].fuel,
  hull: 100,
  time: 0,
  mode: "chase",
  palette: "day",
  camera: makeCamera(),
  particles: [],
  message: "",
  messageUntil: 0,
  help: false,
  autopilot: false,
  result: null,
  prevRingSide: null,
  stallHornAt: 0,
  shake: 0,
};

function say(message, seconds = 3.2) {
  game.message = message;
  game.messageUntil = game.time + seconds;
}

function startMission(index) {
  game.missionIndex = index;
  game.mission = MISSIONS[index];
  game.plane = makeAircraft(game.mission.start);
  game.rings = game.mission.rings();
  game.nextRing = 0;
  game.ringsPassed = 0;
  game.score = 0;
  game.fuel = game.mission.fuel;
  game.hull = 100;
  game.time = 0;
  game.particles = [];
  game.result = null;
  game.prevRingSide = null;
  game.palette = game.mission.id === "landing" ? "dusk" : "day";
  game.camera = makeCamera();
  game.autopilot = false;
  game.phase = "flying";
  say(game.mission.brief, 5);
}

function burst(x, y, z, colour, count = 26, speed = 16) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const b = (Math.random() - 0.5) * Math.PI;
    game.particles.push({
      x, y, z,
      vx: Math.cos(a) * Math.cos(b) * speed * Math.random(),
      vy: Math.sin(b) * speed * Math.random() + 4,
      vz: Math.sin(a) * Math.cos(b) * speed * Math.random(),
      life: 1, size: 2.4 + Math.random() * 2.6, colour,
    });
  }
}

function finish(kind, headline, detail) {
  const timeBonus = Math.max(0, Math.round((game.mission.par - game.time) * 4));
  const fuelBonus = Math.round(game.fuel * 6);
  const hullBonus = Math.round(game.hull * 3);
  if (kind === "won") game.score += 1000 + timeBonus + fuelBonus + hullBonus;
  game.result = { kind, headline, detail, timeBonus, fuelBonus, hullBonus };
  game.phase = "debrief";
  if (kind === "won") audio.fanfare();
}

function checkRingGate() {
  const ring = game.rings[game.nextRing];
  if (!ring) return;
  const p = game.plane;
  const fx = Math.sin(ring.heading), fz = Math.cos(ring.heading);
  const side = (p.x - ring.x) * fx + (p.z - ring.z) * fz;
  const dist = Math.hypot(p.x - ring.x, p.y - ring.y, p.z - ring.z);
  const crossed = game.prevRingSide !== null && game.prevRingSide < 0 && side >= 0;
  game.prevRingSide = side;
  if (dist < ring.radius * 0.55 || (crossed && dist < ring.radius)) {
    ring.passed = true;
    game.ringsPassed++;
    const centreBonus = Math.round(300 * Math.max(0, 1 - dist / ring.radius));
    game.score += 500 + centreBonus;
    burst(ring.x, ring.y, ring.z, "rgba(255,190,70,A)", 34, 20);
    audio.ring();
    say(centreBonus > 210 ? `Dead centre! +${500 + centreBonus}` : `Ring ${game.nextRing + 1} clean · +${500 + centreBonus}`);
    game.nextRing++;
    game.prevRingSide = null;
    if (game.nextRing >= game.rings.length) say("All rings threaded — bring her home to runway 36", 5);
  } else if (crossed && dist < ring.radius * 2.4) {
    ring.missed = true;
    audio.miss();
    say(`Ring ${game.nextRing + 1} missed — it stays behind you`, 3.6);
    game.nextRing++;
    game.prevRingSide = null;
  }
}

function handleEvents(events) {
  const p = game.plane;
  for (const event of events) {
    if (event === "stall") {
      say("Stall! Ease the nose down and add power");
    } else if (event === "liftoff") {
      say("Airborne again");
      game.score += 120;
    } else if (event === "touchdown") {
      audio.thump();
      burst(p.x, p.y, p.z, "rgba(220,215,200,A)", 18, 8);
      const centreline = Math.max(0, 1 - Math.abs(p.x) / 26);
      const softness = Math.max(0, 1 - Math.abs(p.vy) / 7);
      const landingScore = Math.round(400 + centreline * 350 + softness * 350);
      game.score += landingScore;
      const done = game.nextRing >= game.rings.length;
      if (done) {
        const grade = landingScore > 950 ? "A greaser — the clubhouse applauds."
          : landingScore > 750 ? "A tidy arrival, right on the numbers."
          : "Down safely, if a little firmly.";
        finish("won", "Sortie complete", `${grade} Landing +${landingScore}.`);
      } else {
        say(`Touchdown +${landingScore} — throttle up and take off again for the rings`, 4.5);
      }
    } else if (event === "rough-landing") {
      audio.thump();
      game.hull = Math.max(0, game.hull - 32);
      game.shake = 0.7;
      burst(p.x, p.y, p.z, "rgba(190,160,110,A)", 30, 13);
      say("Rough arrival in the rough — hull damaged");
      if (game.hull <= 0) finish("lost", "She won't fly again", "The Kestrel folded her gear in the meadow.");
    } else if (event === "crash") {
      audio.crash();
      game.hull = 0;
      game.shake = 1.4;
      burst(p.x, p.y + 3, p.z, "rgba(255,140,70,A)", 60, 26);
      finish("lost", "Down in the valley", "The ridge always collects its toll. Fly the approach slower.");
    }
  }
}

// Autopilot: a calm co-pilot that aims at the next ring, then the runway.
// It flies through the same controls a player uses, nothing more.
function autopilotControls() {
  const p = game.plane;
  const ring = game.rings[game.nextRing];
  const target = ring
    ? { x: ring.x, y: ring.y, z: ring.z }
    : { x: 0, y: terrainHeight(0, -700) + 90, z: -700 };
  const dx = target.x - p.x, dz = target.z - p.z;
  const desired = Math.atan2(dx, dz);
  let dh = desired - p.heading;
  while (dh > Math.PI) dh -= Math.PI * 2;
  while (dh < -Math.PI) dh += Math.PI * 2;
  const dist = Math.hypot(dx, dz);
  const desiredPitch = Math.max(-0.32, Math.min(0.3, Math.atan2(target.y - p.y, Math.max(60, dist))));
  return {
    roll: Math.max(-1, Math.min(1, dh * 1.7)),
    pitch: Math.max(-1, Math.min(1, (desiredPitch - p.pitch) * 3.2)),
    yaw: 0,
    throttleDelta: p.speed < 60 ? 0.4 : p.speed > 72 ? -0.5 : 0,
    brake: false,
  };
}

function step(dt) {
  const pressed = input.takePressed();
  if (pressed.has("h")) game.help = !game.help;
  if (pressed.has("m")) {
    game.muted = !game.muted;
    audio.setMuted(game.muted);
    say(game.muted ? "Sound off" : "Sound on", 1.6);
  }
  if (pressed.has("c") && game.phase === "flying") {
    game.mode = game.mode === "chase" ? "cockpit" : "chase";
    say(game.mode === "cockpit" ? "Cockpit view" : "Chase view", 1.6);
  }
  if (pressed.has("t") && game.phase === "flying") {
    game.autopilot = !game.autopilot;
    say(game.autopilot ? "Autopilot on — she flies the course" : "You have control", 2.4);
  }
  if (pressed.has("g") && game.phase === "flying") {
    game.plane.gearDown = !game.plane.gearDown;
    say(game.plane.gearDown ? "Gear down" : "Gear up — cleaner, faster, land carefully", 2.2);
  }
  for (const key of ["1", "2", "3"]) {
    if (pressed.has(key) && game.phase !== "flying") startMission(Number(key) - 1);
  }
  if ((pressed.has("enter") || pressed.has("click")) && game.phase === "title") {
    audio.unlock();
    startMission(game.missionIndex);
  } else if (pressed.has("enter") && game.phase === "debrief") {
    startMission(game.missionIndex);
  }
  if (pressed.has("r") && (game.phase === "flying" || game.phase === "debrief" || game.phase === "paused")) {
    startMission(game.missionIndex);
  }
  if ((pressed.has("p") || pressed.has("escape")) && (game.phase === "flying" || game.phase === "paused")) {
    game.phase = game.phase === "flying" ? "paused" : "flying";
  }
  if (pressed.has("wheelup")) game.plane.throttle = Math.min(1, game.plane.throttle + 0.07);
  if (pressed.has("wheeldown")) game.plane.throttle = Math.max(0, game.plane.throttle - 0.07);

  if (game.phase === "title") {
    // Attract mode: the Kestrel circles the valley behind the title card.
    game.time += dt;
    game.autopilot = true;
    const events = stepAircraft(game.plane, autopilotControls(), dt, 80);
    void events;
    updateCamera(game.camera, game.plane, game.mode, dt);
    updateParticles(dt);
    return;
  }
  if (game.phase !== "flying") return;

  game.time += dt;
  const controls = game.autopilot ? autopilotControls() : input.controls();
  const events = stepAircraft(game.plane, controls, dt, game.fuel);
  handleEvents(events);
  checkRingGate();

  // Fuel burn follows the throttle; an empty tank means a glider.
  if (game.fuel > 0) {
    game.fuel = Math.max(0, game.fuel - dt * (0.32 + game.plane.throttle * 1.05));
    if (game.fuel === 0) say("Tank dry — glide her home", 4);
  }
  const p = game.plane;
  if (p.stalled && game.time > game.stallHornAt) {
    audio.stallHorn();
    game.stallHornAt = game.time + 0.55;
  }
  if (Math.hypot(p.x, p.z) > 4600) say("Edge of the valley — turn back toward the field", 2.5);
  // Exhaust puffs and ground-roll dust.
  if (Math.random() < dt * 22 && game.fuel > 0) {
    game.particles.push({
      x: p.x - Math.sin(p.heading) * 7, y: p.y - 1, z: p.z - Math.cos(p.heading) * 7,
      vx: (Math.random() - 0.5) * 2, vy: 1.2, vz: (Math.random() - 0.5) * 2,
      life: 0.8, size: 1.6, colour: "rgba(235,240,245,A)",
    });
  }
  if (p.onGround && p.speed > 12 && Math.random() < dt * 30) {
    game.particles.push({
      x: p.x, y: p.y - 1.6, z: p.z,
      vx: (Math.random() - 0.5) * 5, vy: 2.4, vz: (Math.random() - 0.5) * 5,
      life: 0.9, size: 2.6, colour: "rgba(205,190,155,A)",
    });
  }
  updateCamera(game.camera, p, game.mode, dt);
  updateParticles(dt);
  audio.update(p.throttle, p.speed, true);
  game.shake = Math.max(0, game.shake - dt * 1.6);
}

function updateParticles(dt) {
  for (const pt of game.particles) {
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
    pt.vy -= dt * 3;
    pt.life -= dt * 0.9;
  }
  game.particles = game.particles.filter((pt) => pt.life > 0);
}

function draw() {
  ctx.save();
  if (game.shake > 0) {
    ctx.translate((Math.random() - 0.5) * game.shake * 16, (Math.random() - 0.5) * game.shake * 12);
  }
  drawScene(ctx, {
    W, H,
    plane: game.plane,
    scenery,
    rings: game.rings,
    nextRing: game.nextRing,
    camera: game.camera,
    palette: game.palette,
    time: game.time,
    particles: game.particles,
    mode: game.mode,
  });
  if (game.mode === "cockpit" && game.phase !== "title") drawCockpit(ctx, W, H, game);
  if (game.phase !== "title") drawHud(ctx, W, H, game);
  ctx.restore();

  if (game.phase === "title") {
    drawCard(ctx, W, H, "✈  KESTREL RIDGE", [
      "## A small flight game over one green valley",
      "Thread the amber rings, mind your fuel and your airspeed,",
      "then bring the little Kestrel home to runway 36.",
      "",
      "1 · Ridge Circuit — 8 rings, then land",
      "2 · Canyon Slalom — 6 low gates, fast and tight",
      "3 · Dusk Landing — high, heavy, short on fuel",
      "",
      "Mouse or arrow keys steer · W/S throttle · A/D rudder",
      "C cockpit · G gear · T autopilot · Space brake · H help",
    ], "Press Enter or click to fly the Ridge Circuit — or 1 / 2 / 3 for a sortie");
  } else if (game.phase === "paused") {
    drawCard(ctx, W, H, "Paused", [
      "The valley waits. So does the wind.",
      "",
      "P or Esc to resume · R to restart the sortie",
    ], "");
  } else if (game.phase === "debrief" && game.result) {
    const r = game.result;
    const lines = [
      r.detail,
      "",
      `Rings ${game.ringsPassed}/${game.rings.length} · time ${Math.floor(game.time / 60)}:${String(Math.floor(game.time % 60)).padStart(2, "0")}`,
    ];
    if (r.kind === "won") {
      lines.push(`Completion 1000 · time bonus ${r.timeBonus} · fuel ${r.fuelBonus} · hull ${r.hullBonus}`);
    }
    lines.push("", `## Final score ${game.score}`);
    drawCard(ctx, W, H, r.kind === "won" ? "🏆 " + r.headline : r.headline, lines,
      "Enter to fly it again · 1 / 2 / 3 for another sortie");
  }
  if (game.help) {
    drawCard(ctx, W, H, "How to fly", [
      "## Controls",
      "Mouse — steer like a stick (up climbs, right banks right)",
      "Arrow keys — pitch and bank · A / D — rudder",
      "W / S or mouse wheel — throttle · Space — brake",
      "C — chase / cockpit · G — landing gear · T — autopilot",
      "P — pause · R — restart · M — mute · H — this card",
      "",
      "## Flying well",
      "Climbing bleeds speed; below ~50 kt the wing stalls.",
      "Bank to turn, rudder to tidy, throttle to decide.",
      "Land on 36: gear down, aligned, gentle sink, wings level.",
    ], "H to close");
  }
}

// Demo entry points (?shot=cover|cockpit|dusk|title) compose a real
// in-flight moment for screenshots; the autopilot then flies it live.
function applyShotPreset(name) {
  if (name === "cover" || name === "cockpit") {
    startMission(0);
    game.autopilot = true;
    game.mode = name === "cockpit" ? "cockpit" : "chase";
    game.rings[0].passed = true;
    game.ringsPassed = 1;
    game.nextRing = 1;
    game.score = 1240;
    game.time = 38;
    Object.assign(game.plane, { x: 120, y: 292, z: -330, heading: 0.42, pitch: 0.04, roll: 0.34, speed: 71, throttle: 0.74 });
    game.camera = makeCamera();
    updateCamera(game.camera, game.plane, game.mode, 1);
    say("Ring 1 clean · +740", 9);
  } else if (name === "dusk") {
    startMission(2);
    game.autopilot = true;
    game.score = 0;
    game.time = 54;
    game.fuel = 17;
    Object.assign(game.plane, { x: 260, y: 330, z: -1650, heading: -0.16, pitch: -0.06, roll: -0.18, speed: 57, throttle: 0.38 });
    game.camera = makeCamera();
    updateCamera(game.camera, game.plane, game.mode, 1);
    say("Runway 36 ahead — gear down, gentle sink", 9);
  } else if (name === "title") {
    Object.assign(game.plane, { x: 0, y: 300, z: -1750, heading: 0, pitch: 0, roll: 0, speed: 66, throttle: 0.66 });
    updateCamera(game.camera, game.plane, game.mode, 1);
  }
}
if (params.get("shot")) applyShotPreset(params.get("shot"));
if (params.get("demo")) { startMission(0); game.autopilot = true; }

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  step(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
