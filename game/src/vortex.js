// Central Neon Vortex orbital force-field zone at playfield center (-0.20, 0.95).
// Captures the steel ball into a shrinking radial/tangential orbit: each full revolution adds
// +1 multiplier (capped at x12) and +1,000 x multiplier; escaping at >=3 orbits or high velocity
// boosts the ball out and banks orbits x 5,000 x multiplier; reaching 5 orbits triggers OVERLOAD
// and ejects the ball downward toward the center drain.
import { TABLE } from './config.js';

function normalizeAngleDelta(delta) {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function createVortex() {
  const cfg = TABLE.vortex;

  const state = {
    x: cfg.x,
    z: cfg.z,
    radius: cfg.captureRadius,
    active: false,
    status: 'IDLE', // IDLE | FEEDING | BANKED | OVERLOAD
    statusTimer: 0,
    orbits: 0,
    lastBankOrbits: 0,
    lastBankMult: 1,
    orbitAngle: 0,
    orbitDir: 1,
    accumulatedAngle: 0,
    orbitRadius: cfg.orbitStartRadius,
    tangentialSpeed: 0,
    captureTimer: 0,
    cooldown: 0,
    pulse: 0,
    spinPhase: 0,
    captureCount: 0,
    bankCount: 0,
    overloadCount: 0,
  };

  function resetForNewBall() {
    state.active = false;
    state.status = 'IDLE';
    state.statusTimer = 0;
    state.orbits = 0;
    state.accumulatedAngle = 0;
    state.orbitRadius = cfg.orbitStartRadius;
    state.tangentialSpeed = 0;
    state.captureTimer = 0;
    state.cooldown = 0;
    state.pulse = 0;
  }

  function resetForNewGame() {
    resetForNewBall();
    state.lastBankOrbits = 0;
    state.lastBankMult = 1;
    state.captureCount = 0;
    state.bankCount = 0;
    state.overloadCount = 0;
  }

  function step(ballBody, ballInPlay, onRamp, escapeBoostPressed, dt) {
    const events = [];

    // Continuous visual rotation speed reacts to Vortex intensity
    const spinRate = state.active
      ? (3.6 + state.orbits * 1.15)
      : (state.status === 'OVERLOAD' ? 7.0 : (state.status === 'BANKED' ? 5.2 : 1.45));
    state.spinPhase = (state.spinPhase + dt * spinRate) % (Math.PI * 2);

    if (state.cooldown > 0) state.cooldown = Math.max(0, state.cooldown - dt);
    if (state.pulse > 0) state.pulse = Math.max(0, state.pulse - dt * 2.2);
    if (state.statusTimer > 0) {
      state.statusTimer = Math.max(0, state.statusTimer - dt);
      if (state.statusTimer === 0 && !state.active) {
        state.status = 'IDLE';
      }
    }

    if (!ballInPlay || onRamp) {
      if (state.active) {
        state.active = false;
        state.status = 'IDLE';
      }
      return events;
    }

    const dx = ballBody.position.x - cfg.x;
    const dz = ballBody.position.z - cfg.z;
    const dist = Math.hypot(dx, dz);

    if (!state.active) {
      if (state.cooldown > 0 || dist > cfg.captureRadius) {
        return events;
      }

      // Outer rim (~0.74..0.90): gentle centripetal + swirling gravity field pulls ball inward
      const invDist = dist > 1e-4 ? 1 / dist : 0;
      const rx = dx * invDist;
      const rz = dz * invDist;
      const cross = dx * ballBody.velocity.z - dz * ballBody.velocity.x;
      const swirlDir = cross >= 0 ? 1 : -1;
      const tx = -rz * swirlDir;
      const tz = rx * swirlDir;

      if (dist > cfg.coreRadius) {
        const pull = 7.5 * dt;
        const swirl = 4.2 * dt;
        ballBody.velocity.x += (-rx * pull + tx * swirl);
        ballBody.velocity.z += (-rz * pull + tz * swirl);
        return events;
      }

      // Captured inside the Vortex core!
      const speed = Math.hypot(ballBody.velocity.x, ballBody.velocity.z);
      state.active = true;
      state.status = 'FEEDING';
      state.statusTimer = 0;
      state.orbits = 0;
      state.accumulatedAngle = 0;
      state.captureTimer = 0;
      state.orbitAngle = Math.atan2(dz, dx);
      state.orbitDir = swirlDir;
      state.orbitRadius = Math.max(0.40, Math.min(cfg.orbitStartRadius, dist));
      state.tangentialSpeed = Math.max(4.6, Math.min(10.0, speed * 0.88 + 1.4));
      state.pulse = 0.85;
      state.captureCount += 1;
      events.push({ type: 'vortexCapture', x: cfg.x, z: cfg.z });
      return events;
    }

    // Active orbital motion via radial spring + tangential swirl velocity field (no new constraints)
    state.captureTimer += dt;
    const revolutions = state.accumulatedAngle / (Math.PI * 2);
    const targetRadius = Math.max(
      cfg.orbitMinRadius,
      cfg.orbitStartRadius - revolutions * cfg.radiusShrinkPerOrbit,
    );
    state.orbitRadius += (targetRadius - state.orbitRadius) * Math.min(1, dt * 6.5);

    // Build tangential velocity gradually; flipper tap on orbit >= 2 boosts toward escape
    const accel = escapeBoostPressed && state.orbits >= 2 ? 5.6 : 2.15;
    state.tangentialSpeed = Math.min(16.8, state.tangentialSpeed + accel * dt);

    const safeDist = Math.max(dist, 0.08);
    const rx = dx / safeDist;
    const rz = dz / safeDist;
    const tx = -rz * state.orbitDir;
    const tz = rx * state.orbitDir;
    const radialVel = (state.orbitRadius - safeDist) * 14.5;

    ballBody.velocity.x = tx * state.tangentialSpeed + rx * radialVel;
    ballBody.velocity.z = tz * state.tangentialSpeed + rz * radialVel;

    // Accumulate signed angular progress
    const curAngle = Math.atan2(dz, dx);
    const dAngle = normalizeAngleDelta(curAngle - state.orbitAngle);
    state.orbitAngle = curAngle;
    state.accumulatedAngle += Math.abs(dAngle);

    // Check full revolutions completed
    const completed = Math.floor(state.accumulatedAngle / (Math.PI * 2));
    if (completed > state.orbits) {
      state.orbits = completed;
      state.pulse = 1.0;
      events.push({
        type: 'vortexOrbit',
        orbits: state.orbits,
        x: ballBody.position.x,
        z: ballBody.position.z,
      });

      // Risk: reaching 5 full orbits (or safety timeout) triggers OVERLOAD toward the drain!
      if (state.orbits >= cfg.overloadOrbits || state.captureTimer >= cfg.maxCaptureSeconds) {
        state.active = false;
        state.status = 'OVERLOAD';
        state.statusTimer = 2.6;
        state.cooldown = 2.0;
        state.pulse = 1.25;
        state.overloadCount += 1;
        const aimX = (cfg.x - ballBody.position.x) * 0.9;
        ballBody.velocity.set(Math.max(-1.4, Math.min(1.4, aimX)), 0, 10.2);
        events.push({ type: 'vortexOverload', orbits: state.orbits, x: cfg.x, z: cfg.z });
        return events;
      }
    }

    // Escape & Bank: >=3 orbits with sufficient speed/flipper boost, or high-speed early sling
    const canEscapeAtThree = (
      state.orbits >= cfg.escapeOrbits &&
      (state.tangentialSpeed >= cfg.escapeSpeedThreshold || escapeBoostPressed)
    );
    const canEarlyEscape = (
      state.orbits >= 2 &&
      state.tangentialSpeed >= cfg.earlyEscapeSpeedThreshold
    );

    if (canEscapeAtThree || canEarlyEscape) {
      const bankedOrbits = state.orbits;
      state.active = false;
      state.status = 'BANKED';
      state.statusTimer = 2.6;
      state.cooldown = cfg.reentryCooldown;
      state.pulse = 1.2;
      state.bankCount += 1;
      state.lastBankOrbits = bankedOrbits;

      // Boost outward along exit tangent blended slightly toward ramp/upper playfield
      let ex = tx;
      let ez = tz;
      if (ez > 0.35) {
        // Redirect downward exits horizontally toward side lanes / ramp approach rather than straight drain
        ez = -0.35;
      } else {
        ez -= 0.25;
      }
      const emag = Math.hypot(ex, ez) || 1;
      const launchSpeed = 11.8 + Math.min(2.5, bankedOrbits * 0.6);
      ballBody.velocity.set((ex / emag) * launchSpeed, 0, (ez / emag) * launchSpeed);

      events.push({
        type: 'vortexBank',
        orbits: bankedOrbits,
        x: ballBody.position.x,
        z: ballBody.position.z,
      });
      return events;
    }

    // Hard safety timeout guarantees zero stuck balls
    if (state.captureTimer >= cfg.maxCaptureSeconds) {
      state.active = false;
      state.status = 'OVERLOAD';
      state.statusTimer = 2.2;
      state.cooldown = 2.0;
      state.overloadCount += 1;
      ballBody.velocity.set(0.4, 0, 9.6);
      events.push({ type: 'vortexOverload', orbits: Math.max(1, state.orbits), x: cfg.x, z: cfg.z });
    }

    return events;
  }

  function applyStage(spec) {
    resetForNewBall();
    if (!spec) return;
    state.active = Boolean(spec.active);
    state.status = spec.status || (state.active ? 'FEEDING' : 'IDLE');
    state.statusTimer = spec.status && spec.status !== 'IDLE' ? 2.2 : 0;
    state.orbits = spec.orbits ?? 0;
    state.lastBankOrbits = spec.lastBankOrbits ?? state.orbits;
    state.lastBankMult = spec.lastBankMult ?? 1;
    state.pulse = spec.pulse ?? (state.active ? 0.9 : 0.2);
    state.spinPhase = spec.spinPhase ?? 1.2;
    state.orbitRadius = spec.orbitRadius ?? 0.44;
  }

  return {
    state,
    resetForNewBall,
    resetForNewGame,
    step,
    applyStage,
  };
}
