// aircraft.js — flight model for the little Kestrel taildragger.
// Deliberately forgiving, but throttle, bank and energy all matter:
// climb bleeds speed, a steep bank turns hard and sinks, and below
// stall speed the nose drops until the wing flies again.

import { terrainHeight, onRunway } from "./world.js";

export const STALL_SPEED = 26; // m/s, about 50 knots

export function makeAircraft(start) {
  return {
    x: start.x, y: start.y, z: start.z,
    heading: start.heading, // radians, 0 = north, clockwise
    pitch: 0,                // radians, positive = nose up
    roll: 0,                 // radians, positive = banked right
    speed: start.speed,      // m/s along the flight path
    throttle: 0.62,
    vy: 0,
    onGround: false,
    gearDown: true,
    stalled: false,
    propPhase: 0,
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// controls: { pitch, roll, yaw } each -1..1, throttleDelta, brake
// Returns events that happened this step ("touchdown", "crash", "stall").
export function stepAircraft(p, controls, dt, fuel) {
  const events = [];
  p.throttle = clamp(p.throttle + controls.throttleDelta * dt, 0, 1);

  // Control authority fades as the wing slows down.
  const authority = clamp(p.speed / 55, 0.25, 1.15);
  const targetRoll = controls.roll * 1.05;
  p.roll += (targetRoll - p.roll) * Math.min(1, dt * 3.2);
  const pitchRate = controls.pitch * 0.85 * authority;
  p.pitch = clamp(p.pitch + pitchRate * dt, -0.72, 0.62);
  if (!controls.pitch) p.pitch += (0 - p.pitch) * Math.min(1, dt * 0.55);

  // Banked lift turns the aircraft; the rudder adds a gentle yaw.
  const turnRate = Math.tan(clamp(p.roll, -1.1, 1.1)) * 9.81 / Math.max(24, p.speed);
  p.heading += (turnRate + controls.yaw * 0.22 * authority) * dt;

  // Energy: thrust pushes toward a throttle speed, gravity trades
  // height for speed, drag and braking pull the other way.
  const thrustSpeed = fuel > 0 ? 18 + p.throttle * 78 : 0;
  let accel = (thrustSpeed - p.speed) * (fuel > 0 ? 0.16 : 0.05);
  accel -= Math.sin(p.pitch) * 9.81 * 0.92;
  accel -= Math.abs(p.roll) * 2.4;
  if (!p.gearDown && !p.onGround) accel += 1.6; // clean airframe, less drag
  if (controls.brake) accel -= 14;
  if (p.onGround) accel -= p.speed * 0.12 + (controls.brake ? 10 : 0);
  p.speed = clamp(p.speed + accel * dt, 0, 128);

  p.stalled = !p.onGround && p.speed < STALL_SPEED;
  if (p.stalled) {
    p.pitch = clamp(p.pitch - dt * 0.9, -0.72, 0.62); // nose drops
    if (!p.wasStalled) events.push("stall");
  }
  p.wasStalled = p.stalled;

  const liftSink = p.stalled ? -9 : -Math.abs(p.roll) * 3.2;
  const climb = Math.sin(p.pitch) * p.speed + liftSink;
  p.vy = p.onGround ? 0 : climb;
  const groundSpeed = Math.cos(p.pitch) * p.speed;
  p.x += Math.sin(p.heading) * groundSpeed * dt;
  p.z += Math.cos(p.heading) * groundSpeed * dt;
  p.y += p.vy * dt;
  p.propPhase += dt * (6 + p.throttle * 46);

  const ground = terrainHeight(p.x, p.z);
  const floor = ground + 2.2;
  if (p.y <= floor) {
    const gentle = p.vy > -6.5 && Math.abs(p.roll) < 0.38 && p.pitch > -0.22;
    const aligned = Math.abs(Math.sin(p.heading)) < 0.42;
    if (!p.onGround) {
      if (onRunway(p.x, p.z) && gentle && aligned && p.gearDown) {
        events.push("touchdown");
      } else if (gentle && p.speed < 34 && p.gearDown) {
        events.push("rough-landing");
      } else {
        events.push("crash");
      }
    }
    p.y = floor;
    p.onGround = true;
    p.pitch += (0 - p.pitch) * Math.min(1, dt * 6);
    p.roll += (0 - p.roll) * Math.min(1, dt * 6);
    // Rolling fast enough with the nose up lifts off again.
    if (p.speed > 44 && controls.pitch > 0.25) {
      p.onGround = false;
      p.y = floor + 1.5;
      events.push("liftoff");
    }
  } else if (p.y > floor + 3) {
    p.onGround = false;
  }
  return events;
}

export function headingDegrees(p) {
  const deg = (p.heading * 180 / Math.PI) % 360;
  return (deg + 360) % 360;
}

export function compassPoint(deg) {
  const points = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return points[Math.round(deg / 45) % 8];
}
