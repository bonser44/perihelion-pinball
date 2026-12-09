// Multilevel elevated ramp spline controller (Catmull-Rom 3D curve matching scene3d.js).
// Triggers on clean upward shots into the left ramp mouth, elevates ball smoothly above playfield,
// and exits onto the upper bumper cluster with ramp combo tracking.
import { PHYSICS, TABLE } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    (2 * p1) +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

function sampleSpline(points, u) {
  const n = points.length - 1;
  const scaled = Math.max(0, Math.min(n - 1e-6, u * n));
  const i = Math.floor(scaled);
  const t = scaled - i;
  const p0 = points[Math.max(0, i - 1)];
  const p1 = points[i];
  const p2 = points[Math.min(n, i + 1)];
  const p3 = points[Math.min(n, i + 2)];
  return {
    x: catmullRom(p0.x, p1.x, p2.x, p3.x, t),
    y: catmullRom(p0.y, p1.y, p2.y, p3.y, t),
    z: catmullRom(p0.z, p1.z, p2.z, p3.z, t),
  };
}

export function createRamp() {
  const pts = TABLE.ramp.points;
  // Precompute approximate arc length for constant-speed spline traversal
  const lut = [];
  let totalLen = 0;
  const steps = 64;
  let prev = sampleSpline(pts, 0);
  lut.push({ u: 0, s: 0, p: prev });
  for (let i = 1; i <= steps; i++) {
    const u = i / steps;
    const p = sampleSpline(pts, u);
    totalLen += Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z);
    lut.push({ u, s: totalLen, p });
    prev = p;
  }

  function pointAtDistance(dist) {
    const clamped = Math.max(0, Math.min(totalLen, dist));
    for (let i = 1; i < lut.length; i++) {
      if (lut[i].s >= clamped) {
        const a = lut[i - 1];
        const b = lut[i];
        const frac = (clamped - a.s) / Math.max(1e-6, b.s - a.s);
        return {
          x: a.p.x + (b.p.x - a.p.x) * frac,
          y: a.p.y + (b.p.y - a.p.y) * frac,
          z: a.p.z + (b.p.z - a.p.z) * frac,
        };
      }
    }
    return lut[lut.length - 1].p;
  }

  const state = {
    active: false,
    distance: 0,
    totalLen,
    reentryCooldown: 0,
    flashTimer: 0,
  };

  function reset() {
    state.active = false;
    state.distance = 0;
    state.reentryCooldown = 0;
    state.flashTimer = 0;
  }

  function step(ballBody, ceilingBody, ballInPlay, dt) {
    const events = [];
    if (state.reentryCooldown > 0) state.reentryCooldown = Math.max(0, state.reentryCooldown - dt);
    if (state.flashTimer > 0) state.flashTimer = Math.max(0, state.flashTimer - dt);

    if (!state.active) {
      if (ballInPlay && state.reentryCooldown <= 0) {
        const m = TABLE.ramp.mouth;
        const px = ballBody.position.x;
        const pz = ballBody.position.z;
        if (
          px >= m.xMin && px <= m.xMax &&
          pz >= m.zMin && pz <= m.zMax &&
          ballBody.velocity.z <= TABLE.ramp.entryMinVz
        ) {
          state.active = true;
          state.distance = 0;
          state.flashTimer = 0.75;
          ceilingBody.collisionResponse = false;
          ballBody.collisionResponse = false;
          events.push({ type: 'rampEnter', x: px, z: pz });
        }
      }
      return events;
    }

    // Guided spline transit elevated above playfield
    const prevPos = pointAtDistance(state.distance);
    state.distance += TABLE.ramp.speed * dt;
    const nextPos = pointAtDistance(state.distance);
    const vx = (nextPos.x - prevPos.x) / Math.max(dt, 1e-4);
    const vy = (nextPos.y - prevPos.y) / Math.max(dt, 1e-4);
    const vz = (nextPos.z - prevPos.z) / Math.max(dt, 1e-4);

    ballBody.position.set(nextPos.x, nextPos.y, nextPos.z);
    ballBody.velocity.set(vx, vy, vz);
    ballBody.angularVelocity.set(vz / PHYSICS.ballRadius, 0, -vx / PHYSICS.ballRadius);

    if (state.distance >= totalLen) {
      state.active = false;
      state.reentryCooldown = 0.6;
      state.flashTimer = 0.55;
      ceilingBody.collisionResponse = true;
      ballBody.collisionResponse = true;
      const exit = TABLE.ramp.exitVel;
      ballBody.position.set(nextPos.x, PHYSICS.ballRadius + 0.04, nextPos.z);
      ballBody.velocity.set(exit.x, exit.y, exit.z);
      events.push({ type: 'rampExit', x: nextPos.x, z: nextPos.z });
    }
    return events;
  }

  return {
    state,
    pointAtDistance,
    reset,
    step,
  };
}
