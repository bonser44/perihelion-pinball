// Left and right pinball flippers built with Cannon-es HingeConstraint, motor drive,
// and strict angular limit constraints (~36 ms snap up, hold, ~59 ms release).
import * as CANNON from '../vendor/cannon-es/cannon-es.min.js';
import { PHYSICS, TABLE } from './config.js';
import { GROUP_BALL, GROUP_FLIPPER } from './physicsWorld.js';

function getYaw(q) {
  const siny = 2 * (q.w * q.y + q.x * q.z);
  const cosy = 1 - 2 * (q.y * q.y + q.z * q.z);
  return Math.atan2(siny, cosy);
}

function buildFlipperSide(world, flipperMat, side) {
  const cfg = TABLE.flippers[side];
  const dir = side === 'left' ? 1 : -1;
  const len = TABLE.flippers.length;
  const h = 0.36;
  const yMid = 0.16;

  // Static pivot anchor body (non-colliding)
  const pivotBody = new CANNON.Body({
    mass: 0,
    collisionResponse: false,
    collisionFilterGroup: 0,
    collisionFilterMask: 0,
  });
  pivotBody.position.set(cfg.px, yMid, cfg.pz);
  world.addBody(pivotBody);

  // Dynamic hinged flipper body with tapered multi-shape geometry
  const body = new CANNON.Body({
    mass: 12.0,
    material: flipperMat,
    linearDamping: 0.0,
    angularDamping: 0.02,
    collisionFilterGroup: GROUP_FLIPPER,
    collisionFilterMask: GROUP_BALL,
  });
  body.linearFactor.set(0, 0, 0);
  body.angularFactor.set(0, 1, 0);
  body.position.set(cfg.px, yMid, cfg.pz);

  // Tapered capsule approximation: pivot cylinder + mid cylinder + tip cylinder + solid blade box
  body.addShape(new CANNON.Cylinder(TABLE.flippers.pivotR, TABLE.flippers.pivotR, h, 14), new CANNON.Vec3(0, 0, 0));
  body.addShape(new CANNON.Cylinder(0.108, 0.108, h, 12), new CANNON.Vec3(dir * len * 0.46, 0, 0));
  body.addShape(new CANNON.Cylinder(TABLE.flippers.tipR, TABLE.flippers.tipR, h, 12), new CANNON.Vec3(dir * len, 0, 0));
  body.addShape(
    new CANNON.Box(new CANNON.Vec3(len * 0.5, h * 0.5, 0.092)),
    new CANNON.Vec3(dir * len * 0.5, 0, 0),
  );
  body.quaternion.setFromEuler(0, cfg.restAngle, 0);
  body.userData = { kind: 'flipper', side };
  world.addBody(body);

  // Rotational HingeConstraint around +Y
  const hinge = new CANNON.HingeConstraint(pivotBody, body, {
    pivotA: new CANNON.Vec3(0, 0, 0),
    axisA: new CANNON.Vec3(0, 1, 0),
    pivotB: new CANNON.Vec3(0, 0, 0),
    axisB: new CANNON.Vec3(0, 1, 0),
    collideConnected: false,
    maxForce: 1e6,
  });
  hinge.enableMotor();
  hinge.setMotorMaxForce(4800);
  hinge.setMotorSpeed(0);
  world.addConstraint(hinge);

  const minAngle = Math.min(cfg.restAngle, cfg.activeAngle);
  const maxAngle = Math.max(cfg.restAngle, cfg.activeAngle);

  return {
    side,
    dir,
    cfg,
    pivotBody,
    body,
    hinge,
    minAngle,
    maxAngle,
    angle: cfg.restAngle,
    prevAngle: cfg.restAngle,
    angularVel: 0,
    pressed: false,
    prevPressed: false,
    rising: false,
    minSnapTimer: 0,
    riseGraceTimer: 0,
    hitCooldown: 0,
    flash: 0,
  };
}

export function createFlippers(physics) {
  const left = buildFlipperSide(physics.world, physics.materials.flipper, 'left');
  const right = buildFlipperSide(physics.world, physics.materials.flipper, 'right');
  const list = [left, right];

  function preStep(leftPressed, rightPressed, dt) {
    left.pressed = Boolean(leftPressed);
    right.pressed = Boolean(rightPressed);

    const events = [];
    for (const f of list) {
      f.prevAngle = f.angle;

      if (f.pressed && !f.prevPressed) {
        f.minSnapTimer = 0.042;
        f.flash = Math.max(f.flash, 0.42);
        events.push({ type: 'flipperUp', side: f.side });
      }
      if (!f.pressed && f.prevPressed) events.push({ type: 'flipperDown', side: f.side });
      f.prevPressed = f.pressed;

      if (f.minSnapTimer > 0) f.minSnapTimer = Math.max(0, f.minSnapTimer - dt);
      if (f.riseGraceTimer > 0) f.riseGraceTimer = Math.max(0, f.riseGraceTimer - dt);
      if (f.hitCooldown > 0) f.hitCooldown = Math.max(0, f.hitCooldown - dt);
      if (f.flash > 0) f.flash = Math.max(0, f.flash - dt * 7.5);

      const wantUp = f.pressed || f.minSnapTimer > 0;
      const target = wantUp ? f.cfg.activeAngle : f.cfg.restAngle;
      const diff = target - f.angle;
      const maxRate = wantUp ? TABLE.flippers.upSpeed : TABLE.flippers.downSpeed;
      const maxDelta = maxRate * dt;

      if (Math.abs(diff) <= maxDelta + 0.002) {
        const movedUp = wantUp && Math.abs(diff) > 1e-4;
        f.angularVel = movedUp ? Math.sign(diff) * maxRate : (Math.abs(diff) > 1e-4 ? diff / dt : 0);
        f.angle = target;
        if (movedUp) f.riseGraceTimer = 0.030;
        f.rising = movedUp || f.riseGraceTimer > 0;
      } else {
        const sign = Math.sign(diff);
        f.angularVel = sign * maxRate;
        f.angle = Math.max(f.minAngle, Math.min(f.maxAngle, f.angle + sign * maxDelta));
        f.rising = wantUp;
        if (wantUp) f.riseGraceTimer = 0.030;
      }

      // Drive Cannon HingeConstraint motor from start-of-substep pose (prevents teleport-through-ball)
      f.hinge.setMotorSpeed(f.angularVel);
      f.body.angularVelocity.set(0, f.angularVel, 0);
      f.body.quaternion.setFromEuler(0, f.prevAngle, 0);
      f.body.position.set(f.cfg.px, 0.16, f.cfg.pz);
      f.body.velocity.set(0, 0, 0);
    }
    return events;
  }

  function postStep() {
    for (const f of list) {
      // Enforce strict angular limit constraint & keep pivot locked
      let yaw = getYaw(f.body.quaternion);
      if (yaw < f.minAngle) {
        yaw = f.minAngle;
        if (f.body.angularVelocity.y < 0) f.body.angularVelocity.y = 0;
      } else if (yaw > f.maxAngle) {
        yaw = f.maxAngle;
        if (f.body.angularVelocity.y > 0) f.body.angularVelocity.y = 0;
      }
      // Keep synchronized with exact limit-clamped angle
      f.body.quaternion.setFromEuler(0, f.angle, 0);
      f.body.position.set(f.cfg.px, 0.16, f.cfg.pz);
      f.body.velocity.set(0, 0, 0);
    }
  }

  function boostBallOnHit(side, ballBody) {
    const f = side === 'left' ? left : right;
    if (!f.rising) return null;
    // Lever arm from pivot determines shot strength (tip = full power, root = controlled power)
    const dx = ballBody.position.x - f.cfg.px;
    const dz = ballBody.position.z - f.cfg.pz;
    const cosA = Math.cos(f.angle);
    const sinA = Math.sin(f.angle);
    const tx = f.dir * cosA;
    const tz = -f.dir * sinA;
    // Outward normal of flipper top face during upward swing toward -Z is (-sinA, -cosA) for both sides
    const nx = -sinA;
    const nz = -cosA;

    const along = dx * tx + dz * tz;
    const perp = dx * nx + dz * nz;
    // Ignore hits purely underneath the flipper blade
    if (perp < -0.14) return null;

    const tFrac = Math.max(0, Math.min(1, along / TABLE.flippers.length));
    const bladeR = TABLE.flippers.pivotR + (TABLE.flippers.tipR - TABLE.flippers.pivotR) * tFrac;
    const surfaceDist = bladeR + PHYSICS.ballRadius;
    if (along >= -0.05 && along <= TABLE.flippers.length + 0.08 && perp < surfaceDist + 0.008) {
      const push = (surfaceDist + 0.012) - perp;
      ballBody.position.x += nx * push;
      ballBody.position.z += nz * push;
    }

    const lever = Math.min(TABLE.flippers.length, Math.hypot(dx, dz));
    const ratio = 0.40 + 0.60 * (lever / TABLE.flippers.length);
    const targetSpeed = (12.6 + 10.6 * ratio);
    const curVn = ballBody.velocity.x * nx + ballBody.velocity.z * nz;
    if (curVn < targetSpeed) {
      const add = targetSpeed - curVn;
      ballBody.velocity.x += nx * add;
      ballBody.velocity.z += nz * add;
    }
    f.flash = 1.0;
    if (f.hitCooldown <= 0) {
      f.hitCooldown = 0.055;
      return {
        side,
        ratio,
        x: ballBody.position.x,
        z: ballBody.position.z,
      };
    }
    return null;
  }

  // Swept-blade continuous collision guard so a fast-snapping flipper never tunnels through the ball
  function resolveSweptHits(ballBody) {
    const hits = [];
    for (const f of list) {
      if (!f.rising) continue;
      const dx = ballBody.position.x - f.cfg.px;
      const dz = ballBody.position.z - f.cfg.pz;
      const cosNow = Math.cos(f.angle);
      const sinNow = Math.sin(f.angle);
      const txNow = f.dir * cosNow;
      const tzNow = -f.dir * sinNow;
      const alongNow = dx * txNow + dz * tzNow;
      if (alongNow < -0.04 || alongNow > TABLE.flippers.length + 0.07) continue;

      const nxNow = -sinNow;
      const nzNow = -cosNow;
      const perpNow = dx * nxNow + dz * nzNow;

      const nxPrev = -Math.sin(f.prevAngle);
      const nzPrev = -Math.cos(f.prevAngle);
      const perpPrev = dx * nxPrev + dz * nzPrev;

      const tFrac = Math.max(0, Math.min(1, alongNow / TABLE.flippers.length));
      const bladeR = TABLE.flippers.pivotR + (TABLE.flippers.tipR - TABLE.flippers.pivotR) * tFrac;
      const surfaceDist = bladeR + PHYSICS.ballRadius;

      if (perpNow < surfaceDist + 0.015 && perpPrev >= -surfaceDist * 0.65) {
        const hit = boostBallOnHit(f.side, ballBody);
        if (hit) hits.push(hit);
      }
    }
    return hits;
  }

  function setAngles(leftAngle, rightAngle) {
    left.angle = Math.max(left.minAngle, Math.min(left.maxAngle, leftAngle));
    right.angle = Math.max(right.minAngle, Math.min(right.maxAngle, rightAngle));
    left.prevAngle = left.angle;
    right.prevAngle = right.angle;
    left.angularVel = 0;
    right.angularVel = 0;
    left.rising = false;
    right.rising = false;
    left.pressed = false;
    left.prevPressed = false;
    right.pressed = false;
    right.prevPressed = false;
    left.minSnapTimer = 0;
    right.minSnapTimer = 0;
    left.riseGraceTimer = 0;
    right.riseGraceTimer = 0;
    left.hitCooldown = 0;
    right.hitCooldown = 0;
    left.flash = 0;
    right.flash = 0;
    left.body.quaternion.setFromEuler(0, left.angle, 0);
    right.body.quaternion.setFromEuler(0, right.angle, 0);
  }

  function reset() {
    setAngles(left.cfg.restAngle, right.cfg.restAngle);
  }

  return {
    left,
    right,
    list,
    preStep,
    postStep,
    boostBallOnHit,
    resolveSweptHits,
    setAngles,
    reset,
  };
}
