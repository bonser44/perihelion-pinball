// Playfield interactive elements: pop bumpers (radial impulse + light flash),
// slingshots (angled rubber kick), P-E-R rollover lane sensors + cyclic lane change,
// and 3 right-side drop targets with automatic 1.5 s bank reset.
import { PHYSICS, TABLE } from './config.js';

export function createElements(physics) {
  const bumpers = TABLE.bumpers.map((b) => ({
    id: b.id,
    x: b.x,
    z: b.z,
    cooldown: 0,
    flash: 0,
    pop: 0,
  }));

  const slingshots = TABLE.slingshots.map((s, idx) => ({
    id: idx,
    side: s.side,
    nx: s.nx,
    nz: s.nz,
    cooldown: 0,
    flash: 0,
  }));

  const rollovers = TABLE.rollovers.map((r) => ({
    id: r.id,
    label: r.label,
    x: r.x,
    z: r.z,
    hw: r.hw,
    hd: r.hd,
    lit: false,
    inside: false,
    flash: 0,
  }));

  const dropTargets = TABLE.dropTargets.map((dt, idx) => ({
    id: dt.id,
    x: dt.x,
    z: dt.z,
    down: false,
    flash: 0,
    dropAnim: 0, // 0 = up, 1 = fully dropped
    body: physics.targetBodies[idx],
  }));

  let bankResetTimer = 0;

  function resetAllTargets(up = true) {
    for (const dt of dropTargets) {
      dt.down = !up;
      dt.dropAnim = up ? 0 : 1;
      dt.flash = 0;
      dt.body.collisionResponse = up;
    }
    bankResetTimer = 0;
  }

  function resetForNewBall() {
    for (const b of bumpers) {
      b.cooldown = 0;
      b.flash = 0;
      b.pop = 0;
    }
    for (const s of slingshots) {
      s.cooldown = 0;
      s.flash = 0;
    }
    for (const r of rollovers) {
      r.inside = false;
      r.flash = 0;
    }
    resetAllTargets(true);
  }

  function resetForNewGame() {
    for (const r of rollovers) {
      r.lit = false;
      r.inside = false;
      r.flash = 0;
    }
    resetForNewBall();
  }

  function shiftRollovers(direction) {
    // Rotate lit P-E-R pattern left (-1) or right (+1) when >= 1 lane is lit
    const anyLit = rollovers.some((r) => r.lit);
    if (!anyLit) return false;
    const prev = rollovers.map((r) => r.lit);
    if (direction < 0) {
      rollovers[0].lit = prev[1];
      rollovers[1].lit = prev[2];
      rollovers[2].lit = prev[0];
    } else {
      rollovers[0].lit = prev[2];
      rollovers[1].lit = prev[0];
      rollovers[2].lit = prev[1];
    }
    return true;
  }

  function handleBumperHit(id, ballBody) {
    const b = bumpers[id];
    if (!b || b.cooldown > 0) return null;
    b.cooldown = PHYSICS.bumperCooldown;
    b.flash = 0.22;
    b.pop = 1.0;

    // Outward radial direction from bumper center to ball
    let dx = ballBody.position.x - b.x;
    let dz = ballBody.position.z - b.z;
    const dist = Math.hypot(dx, dz) || 1;
    dx /= dist;
    dz /= dist;

    // Ensure crisp minimum radial kick speed
    const currentOut = ballBody.velocity.x * dx + ballBody.velocity.z * dz;
    const desired = Math.max(currentOut, PHYSICS.bumperKickSpeed);
    const tangentX = -dz;
    const tangentZ = dx;
    const vt = (ballBody.velocity.x * tangentX + ballBody.velocity.z * tangentZ) * 0.65;
    ballBody.velocity.x = dx * desired + tangentX * vt;
    ballBody.velocity.z = dz * desired + tangentZ * vt;

    return {
      type: 'bumper',
      id,
      x: b.x,
      z: b.z,
      impactSpeed: Math.hypot(ballBody.velocity.x, ballBody.velocity.z),
    };
  }

  function handleSlingshotHit(id, ballBody) {
    const s = slingshots[id];
    if (!s || s.cooldown > 0) return null;
    s.cooldown = PHYSICS.slingshotCooldown;
    s.flash = 0.16;

    const currentOut = ballBody.velocity.x * s.nx + ballBody.velocity.z * s.nz;
    const desired = Math.max(currentOut, PHYSICS.slingshotKickSpeed);
    const tx = -s.nz;
    const tz = s.nx;
    const vt = (ballBody.velocity.x * tx + ballBody.velocity.z * tz) * 0.55;
    ballBody.velocity.x = s.nx * desired + tx * vt;
    ballBody.velocity.z = s.nz * desired + tz * vt;

    return {
      type: 'slingshot',
      id,
      side: s.side,
      x: ballBody.position.x,
      z: ballBody.position.z,
    };
  }

  function handleDropTargetHit(id) {
    const dt = dropTargets[id];
    if (!dt || dt.down) return [];
    dt.down = true;
    dt.flash = 0.22;
    dt.body.collisionResponse = false;

    const events = [{ type: 'dropTarget', id, x: dt.x, z: dt.z }];
    if (dropTargets.every((t) => t.down)) {
      bankResetTimer = PHYSICS.targetBankResetSeconds;
      events.push({ type: 'dropBankComplete', x: 1.55, z: 0.62 });
    }
    return events;
  }

  function stepSensorsAndTimers(ballBody, ballInPlay, onRamp, dt) {
    const events = [];

    for (const b of bumpers) {
      if (b.cooldown > 0) b.cooldown = Math.max(0, b.cooldown - dt);
      if (b.flash > 0) b.flash = Math.max(0, b.flash - dt);
      if (b.pop > 0) b.pop = Math.max(0, b.pop - dt * 7.5);
    }

    for (const s of slingshots) {
      if (s.cooldown > 0) s.cooldown = Math.max(0, s.cooldown - dt);
      if (s.flash > 0) s.flash = Math.max(0, s.flash - dt);
    }

    for (const dtItem of dropTargets) {
      if (dtItem.flash > 0) dtItem.flash = Math.max(0, dtItem.flash - dt);
      const targetAnim = dtItem.down ? 1 : 0;
      dtItem.dropAnim += (targetAnim - dtItem.dropAnim) * Math.min(1, dt * 16);
    }

    if (bankResetTimer > 0) {
      bankResetTimer -= dt;
      if (bankResetTimer <= 0) {
        resetAllTargets(true);
        events.push({ type: 'dropBankReset' });
      }
    }

    // Rollover lane sensors P-E-R
    const px = ballBody.position.x;
    const pz = ballBody.position.z;
    for (const r of rollovers) {
      if (r.flash > 0) r.flash = Math.max(0, r.flash - dt);
      const isInside = (
        ballInPlay &&
        !onRamp &&
        Math.abs(px - r.x) <= r.hw &&
        Math.abs(pz - r.z) <= r.hd
      );
      if (isInside && !r.inside) {
        const wasLit = r.lit;
        r.lit = true;
        r.flash = 0.25;
        events.push({ type: 'rollover', id: r.id, label: r.label, wasLit, x: r.x, z: r.z });
      }
      r.inside = isInside;
    }

    // Check P-E-R full completion -> triggers PERIHELION x3 mode & resets lanes
    if (rollovers.every((r) => r.lit)) {
      for (const r of rollovers) {
        r.lit = false;
        r.flash = 0.45;
      }
      events.push({ type: 'rolloverComplete', x: -0.20, z: -2.60 });
    }

    return events;
  }

  return {
    bumpers,
    slingshots,
    rollovers,
    dropTargets,
    resetAllTargets,
    resetForNewBall,
    resetForNewGame,
    shiftRollovers,
    handleBumperHit,
    handleSlingshotHit,
    handleDropTargetHit,
    stepSensorsAndTimers,
  };
}
