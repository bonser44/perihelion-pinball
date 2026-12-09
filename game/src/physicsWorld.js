// Cannon-es 0.20.0 physics world builder: tilted gravity, materials, thick anti-clipping walls,
// semicircular arch, one-way shooter gate, posts, bumpers, slingshots, drop targets, and steel ball.
import * as CANNON from '../vendor/cannon-es/cannon-es.min.js';
import { PHYSICS, TABLE } from './config.js';

export const GROUP_BALL = 1;
export const GROUP_STATIC = 2;
export const GROUP_FLIPPER = 4;

export function createPhysicsWorld() {
  const world = new CANNON.World({
    gravity: new CANNON.Vec3(0, PHYSICS.gravityY, PHYSICS.gravityZ),
  });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.allowSleep = false;
  world.solver.iterations = 14;
  world.solver.tolerance = 0.0005;

  const materials = {
    ball: new CANNON.Material('ball'),
    playfield: new CANNON.Material('playfield'),
    wall: new CANNON.Material('wall'),
    post: new CANNON.Material('post'),
    bumper: new CANNON.Material('bumper'),
    slingshot: new CANNON.Material('slingshot'),
    flipper: new CANNON.Material('flipper'),
    target: new CANNON.Material('target'),
  };

  const addCM = (m1, m2, friction, restitution) => {
    world.addContactMaterial(new CANNON.ContactMaterial(m1, m2, {
      friction,
      restitution,
      contactEquationStiffness: 1e7,
      contactEquationRelaxation: 3,
    }));
  };

  addCM(materials.ball, materials.playfield, PHYSICS.playfieldFriction, 0.04);
  addCM(materials.ball, materials.wall, PHYSICS.wallFriction, PHYSICS.wallRestitution);
  addCM(materials.ball, materials.post, 0.05, PHYSICS.postRestitution);
  addCM(materials.ball, materials.bumper, 0.02, PHYSICS.bumperRestitution);
  addCM(materials.ball, materials.slingshot, 0.05, 0.65);
  addCM(materials.ball, materials.flipper, 0.14, PHYSICS.flipperRestitution);
  addCM(materials.ball, materials.target, 0.08, PHYSICS.targetRestitution);

  // Playfield floor plane (y = 0, normal +Y)
  const floorBody = new CANNON.Body({
    mass: 0,
    material: materials.playfield,
    collisionFilterGroup: GROUP_STATIC,
    collisionFilterMask: GROUP_BALL,
  });
  floorBody.addShape(new CANNON.Plane());
  floorBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  floorBody.userData = { kind: 'floor' };
  world.addBody(floorBody);

  // Invisible glass ceiling plane (y = 0.42, normal -Y) keeps ball on playfield during impacts
  const ceilingBody = new CANNON.Body({
    mass: 0,
    material: materials.playfield,
    collisionFilterGroup: GROUP_STATIC,
    collisionFilterMask: GROUP_BALL,
  });
  ceilingBody.addShape(new CANNON.Plane());
  ceilingBody.quaternion.setFromEuler(Math.PI / 2, 0, 0);
  ceilingBody.position.set(0, 0.44, 0);
  ceilingBody.userData = { kind: 'ceiling' };
  world.addBody(ceilingBody);

  // Helper: oriented static wall box along (x1,z1)->(x2,z2) with optional outward normal shift
  const addWallSegment = (x1, z1, x2, z2, halfThick, height, material, userData, outwardShift = 0) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) return null;
    const angle = Math.atan2(-dz, dx);
    // Right-hand normal in XZ plane
    const nx = dz / len;
    const nz = -dx / len;
    const mx = (x1 + x2) * 0.5 + nx * outwardShift;
    const mz = (z1 + z2) * 0.5 + nz * outwardShift;
    const body = new CANNON.Body({
      mass: 0,
      material,
      collisionFilterGroup: GROUP_STATIC,
      collisionFilterMask: GROUP_BALL,
    });
    body.addShape(new CANNON.Box(new CANNON.Vec3(len * 0.5 + 0.02, height * 0.5, halfThick)));
    body.position.set(mx, height * 0.5, mz);
    body.quaternion.setFromEuler(0, angle, 0);
    body.userData = userData;
    world.addBody(body);
    return body;
  };

  const wallHeight = 0.56;
  const outerHalfThick = 0.28;

  // Outer left wall (inner face at x = -2.30)
  addWallSegment(TABLE.wallLeft, -1.62, TABLE.wallLeft, 4.30, outerHalfThick, wallHeight, materials.wall, { kind: 'wall' }, -outerHalfThick);
  // Outer right wall (inner face at x = +2.30)
  addWallSegment(TABLE.wallRight, -1.62, TABLE.wallRight, 4.30, outerHalfThick, wallHeight, materials.wall, { kind: 'wall' }, outerHalfThick);

  // Semicircular upper arch W-ARCH (32 thick segments, inner radius 2.30)
  const { cx, cz, radius, segments } = TABLE.arch;
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI;
    const a1 = ((i + 1) / segments) * Math.PI;
    const x0 = cx + Math.cos(a0) * radius;
    const z0 = cz - Math.sin(a0) * radius;
    const x1 = cx + Math.cos(a1) * radius;
    const z1 = cz - Math.sin(a1) * radius;
    const segLen = Math.hypot(x1 - x0, z1 - z0);
    const midA = (a0 + a1) * 0.5;
    const outX = Math.cos(midA);
    const outZ = -Math.sin(midA);
    const mx = cx + outX * (radius + outerHalfThick);
    const mz = cz + outZ * (radius + outerHalfThick);
    const angle = Math.atan2(-(z1 - z0), x1 - x0);
    const body = new CANNON.Body({
      mass: 0,
      material: materials.wall,
      collisionFilterGroup: GROUP_STATIC,
      collisionFilterMask: GROUP_BALL,
    });
    body.addShape(new CANNON.Box(new CANNON.Vec3(segLen * 0.5 + 0.05, wallHeight * 0.5, outerHalfThick)));
    body.position.set(mx, wallHeight * 0.5, mz);
    body.quaternion.setFromEuler(0, angle, 0);
    body.userData = { kind: 'arch' };
    world.addBody(body);
  }

  // Plunger divider wall W-DIV (x = +1.90, z: -1.18 -> +4.30)
  addWallSegment(TABLE.dividerX, TABLE.dividerTopZ, TABLE.dividerX, 4.30, 0.032, wallHeight, materials.wall, { kind: 'wall' });
  // Smooth rounded tip at top of divider
  const divTip = new CANNON.Body({
    mass: 0,
    material: materials.post,
    collisionFilterGroup: GROUP_STATIC,
    collisionFilterMask: GROUP_BALL,
  });
  divTip.addShape(new CANNON.Cylinder(0.036, 0.036, wallHeight, 12));
  divTip.position.set(TABLE.dividerX, wallHeight * 0.5, TABLE.dividerTopZ);
  divTip.userData = { kind: 'post' };
  world.addBody(divTip);

  // Plunger lane bottom backstop (deep enough for spring retraction without floor clipping)
  const plungerFloor = new CANNON.Body({
    mass: 0,
    material: materials.wall,
    collisionFilterGroup: GROUP_STATIC,
    collisionFilterMask: GROUP_BALL,
  });
  plungerFloor.addShape(new CANNON.Box(new CANNON.Vec3(0.24, wallHeight * 0.5, 0.22)));
  plungerFloor.position.set(TABLE.plungerX, wallHeight * 0.5, TABLE.plungerFloorZ + 0.54);
  plungerFloor.userData = { kind: 'plunger-floor' };
  world.addBody(plungerFloor);

  // One-way gate at shooter lane exit (collisionResponse toggled dynamically once ball enters play)
  const gateBody = addWallSegment(
    TABLE.gate.ax, TABLE.gate.az, TABLE.gate.bx, TABLE.gate.bz,
    0.03, wallHeight, materials.wall, { kind: 'gate' },
  );
  gateBody.collisionResponse = false;

  // Inlane dividers and angled flipper feed rails
  for (const seg of TABLE.inlanes) {
    addWallSegment(seg.x1, seg.z1, seg.x2, seg.z2, 0.03, 0.34, materials.wall, { kind: 'inlane' });
    for (const [px, pz] of [[seg.x1, seg.z1], [seg.x2, seg.z2]]) {
      const cap = new CANNON.Body({
        mass: 0,
        material: materials.post,
        collisionFilterGroup: GROUP_STATIC,
        collisionFilterMask: GROUP_BALL,
      });
      cap.addShape(new CANNON.Cylinder(0.032, 0.032, 0.34, 10));
      cap.position.set(px, 0.17, pz);
      cap.userData = { kind: 'post' };
      world.addBody(cap);
    }
  }

  // Lower apron funnels below outlanes (angled below flipper level so drained balls exit cleanly)
  addWallSegment(-2.30, 3.48, -1.06, 4.30, 0.08, 0.36, materials.wall, { kind: 'apron' });
  addWallSegment(1.90, 3.48, 0.66, 4.30, 0.08, 0.36, materials.wall, { kind: 'apron' });

  // Rollover lane posts POST-1..4
  for (const post of TABLE.posts) {
    const body = new CANNON.Body({
      mass: 0,
      material: materials.post,
      collisionFilterGroup: GROUP_STATIC,
      collisionFilterMask: GROUP_BALL,
    });
    body.addShape(new CANNON.Cylinder(post.r, post.r, 0.38, 14));
    body.position.set(post.x, 0.19, post.z);
    body.userData = { kind: 'post' };
    world.addBody(body);
  }

  // Pop Bumpers B1..B3
  const bumperBodies = [];
  for (const b of TABLE.bumpers) {
    const body = new CANNON.Body({
      mass: 0,
      material: materials.bumper,
      collisionFilterGroup: GROUP_STATIC,
      collisionFilterMask: GROUP_BALL,
    });
    body.addShape(new CANNON.Cylinder(b.r, b.r, 0.44, 20));
    body.position.set(b.x, 0.22, b.z);
    body.userData = { kind: 'bumper', id: b.id, x: b.x, z: b.z };
    world.addBody(body);
    bumperBodies.push(body);
  }

  // Slingshots SL-L & SL-R (triangular walls + corner posts)
  const slingshotBodies = [];
  for (let i = 0; i < TABLE.slingshots.length; i++) {
    const s = TABLE.slingshots[i];
    const kicker = addWallSegment(
      s.a.x, s.a.z, s.c.x, s.c.z,
      0.036, 0.34, materials.slingshot,
      { kind: 'slingshot-kicker', id: i, side: s.side, nx: s.nx, nz: s.nz },
    );
    addWallSegment(s.a.x, s.a.z, s.b.x, s.b.z, 0.034, 0.34, materials.wall, { kind: 'slingshot-wall', id: i });
    addWallSegment(s.b.x, s.b.z, s.c.x, s.c.z, 0.034, 0.34, materials.wall, { kind: 'slingshot-wall', id: i });
    for (const pt of [s.a, s.b, s.c]) {
      const pBody = new CANNON.Body({
        mass: 0,
        material: materials.post,
        collisionFilterGroup: GROUP_STATIC,
        collisionFilterMask: GROUP_BALL,
      });
      pBody.addShape(new CANNON.Cylinder(0.044, 0.044, 0.36, 12));
      pBody.position.set(pt.x, 0.18, pt.z);
      pBody.userData = { kind: 'post' };
      world.addBody(pBody);
    }
    slingshotBodies.push(kicker);
  }

  // Drop Targets DT-1..3
  const targetBodies = [];
  for (const dt of TABLE.dropTargets) {
    const body = new CANNON.Body({
      mass: 0,
      material: materials.target,
      collisionFilterGroup: GROUP_STATIC,
      collisionFilterMask: GROUP_BALL,
    });
    body.addShape(new CANNON.Box(new CANNON.Vec3(dt.w * 0.5, 0.18, dt.d * 0.5)));
    body.position.set(dt.x, 0.18, dt.z);
    body.userData = { kind: 'dropTarget', id: dt.id, x: dt.x, z: dt.z };
    world.addBody(body);
    targetBodies.push(body);
  }

  // Dynamic steel pinball
  const ballBody = new CANNON.Body({
    mass: PHYSICS.ballMass,
    material: materials.ball,
    linearDamping: PHYSICS.linearDamping,
    angularDamping: PHYSICS.angularDamping,
    collisionFilterGroup: GROUP_BALL,
    collisionFilterMask: GROUP_STATIC | GROUP_FLIPPER,
  });
  ballBody.addShape(new CANNON.Sphere(PHYSICS.ballRadius));
  ballBody.position.set(TABLE.plungerX, PHYSICS.ballRadius, TABLE.plungerRestZ);
  ballBody.userData = { kind: 'ball' };
  world.addBody(ballBody);

  return {
    world,
    materials,
    ballBody,
    floorBody,
    ceilingBody,
    gateBody,
    bumperBodies,
    slingshotBodies,
    targetBodies,
  };
}
