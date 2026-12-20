// input.js — keyboard and mouse, merged into one control snapshot.
// Arrows / WASD steer, W-S is throttle when using arrows... to keep it
// simple: ArrowUp/Down pitch, ArrowLeft/Right bank, A/D rudder,
// Shift/Ctrl or +/- throttle, mouse position steers when it moves.

export function makeInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, active: false, down: false };
  const pressed = new Set(); // edge-triggered keys, drained by the game

  addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
    if (!keys.has(k)) pressed.add(k);
    keys.add(k);
  });
  addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
  addEventListener("blur", () => { keys.clear(); mouse.down = false; });

  canvas.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    mouse.y = ((e.clientY - r.top) / r.height) * 2 - 1;
    mouse.active = true;
  });
  canvas.addEventListener("pointerdown", (e) => {
    mouse.down = true;
    pressed.add("click");
    canvas.setPointerCapture?.(e.pointerId);
  });
  addEventListener("pointerup", () => { mouse.down = false; });
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    pressed.add(e.deltaY < 0 ? "wheelup" : "wheeldown");
  }, { passive: false });

  const held = (...names) => names.some((n) => keys.has(n));

  return {
    mouse,
    takePressed() {
      const out = new Set(pressed);
      pressed.clear();
      return out;
    },
    controls() {
      let pitch = 0, roll = 0, yaw = 0, throttleDelta = 0;
      if (held("arrowup")) pitch += 1;      // pull back: nose up
      if (held("arrowdown")) pitch -= 1;
      if (held("arrowleft")) roll -= 1;
      if (held("arrowright")) roll += 1;
      if (held("a")) yaw -= 1;
      if (held("d")) yaw += 1;
      if (held("w", "shift", "=", "+")) throttleDelta += 0.55;
      if (held("s", "control", "-", "_")) throttleDelta -= 0.55;
      // Mouse steers like a stick: right banks right, up climbs.
      if (mouse.active && pitch === 0 && roll === 0) {
        const dead = 0.06;
        if (Math.abs(mouse.x) > dead) roll = Math.max(-1, Math.min(1, mouse.x * 1.25));
        if (Math.abs(mouse.y) > dead) pitch = Math.max(-1, Math.min(1, -mouse.y * 1.15));
      }
      return { pitch, roll, yaw, throttleDelta, brake: held(" ", "b") };
    },
  };
}
