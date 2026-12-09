// Left and right pinball flippers built with Cannon-es HingeConstraint, motor drive,
// and strict angular limit constraints (65 ms snap up, hold, 99 ms release).
import * as CANNON from '../vendor/cannon-es/cannon-es.min.js';
import { TABLE } from './config.js';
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
    mass: 8.0,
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
  hinge.setMotorMaxForce(2800);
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
    angularVel: 0,
    pressed: false,
    prevPressed: false,
    rising: false,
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
      if (f.pressed && !f.prevPressed) events.push({ type: 'flipperUp', side: f.side });
      if (!f.pressed && f.prevPressed) events.push({ type: 'flipperDown', side: f.side });
      f.prevPressed = f.pressed;

      const target = f.pressed ? f.cfg.activeAngle : f.cfg.restAngle;
      const diff = target - f.angle;
      const maxRate = f.pressed ? TABLE.flippers.upSpeed : TABLE.flippers.downSpeed;
      const maxDelta = maxRate * dt;

      if (Math.abs(diff) <= maxDelta + 0.002) {
        f.angularVel = Math.abs(diff) > 1e-4 ? diff / dt : 0;
        f.angle = target;
        f.rising = false;
      } else {
        const sign = Math.sign(diff);
        f.angularVel = sign * maxRate;
        f.angle = Math.max(f.minAngle, Math.min(f.maxAngle, f.angle + sign * maxDelta));
        f.rising = f.pressed;
      }

      // Drive Cannon HingeConstraint motor + synchronized body angular velocity for accurate impulse
      f.hinge.setMotorSpeed(f.angularVel);
      f.body.angularVelocity.set(0, f.angularVel, 0);
      f.body.quaternion.setFromEuler(0, f.angle, 0);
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
    if (!f.rising) return;
    // Lever arm from pivot determines shot strength (tip = full power, root = soft)
    const dx = ballBody.position.x - f.cfg.px;
    const dz = ballBody.position.z - f.cfg.pz;
    const lever = Math.min(TABLE.flippers.length, Math.hypot(dx, dz));
    const ratio = 0.35 + 0.65 * (lever / TABLE.flippers.length);
    // Outward normal of flipper top face during upward swing
    const cosA = Math.cos(f.angle);
    const sinA = Math.sin(f.angle);
    // Blade tangent (dir*cosA, -dir*sinA) -> upward normal toward -Z is (-sinA, -cosA) for both sides
    const nx = -sinA;
    const nz = -cosA;
    const targetSpeed = (8.8 + 7.4 * ratio);
    const curVn = ballBody.velocity.x * nx + ballBody.velocity.z * nz;
    if (curVn < targetSpeed) {
      const add = targetSpeed - curVn;
      ballBody.velocity.x += nx * add;
      ballBody.velocity.z += nz * add;
    }
  }

  function setAngles(leftAngle, rightAngle) {
    left.angle = Math.max(left.minAngle, Math.min(left.maxAngle, leftAngle));
    right.angle = Math.max(right.minAngle, Math.min(right.maxAngle, rightAngle));
    left.angularVel = 0;
    right.angularVel = 0;
    left.rising = false;
    right.rising = false;
    left.pressed = false;
    left.prevPressed = false;
    right.pressed = false;
    right.prevPressed = false;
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
    setAngles,
    reset,
  };
}
