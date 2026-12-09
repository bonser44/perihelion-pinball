// Hooke's Law elastic spring plunger: hold Space to compress (0 -> 1 in 1.2 s),
// release to launch steel ball up the shooter lane; golden band 0.78-0.92 triggers Skill Shot.
import { PHYSICS, TABLE } from './config.js';

export function createPlunger() {
  const state = {
    charge: 0,
    charging: false,
    wasCharging: false,
    ballInLane: true,
    ballInPlay: false,
    lastLaunchCharge: 0,
    skillShotArmed: false,
    springOffset: 0,
    springVel: 0,
    maxCompression: 0.44,
    pullSoundTimer: 0,
  };

  function resetForNewBall() {
    state.charge = 0;
    state.charging = false;
    state.wasCharging = false;
    state.ballInLane = true;
    state.ballInPlay = false;
    state.lastLaunchCharge = 0;
    state.skillShotArmed = false;
    state.springOffset = 0;
    state.springVel = 0;
    state.pullSoundTimer = 0;
  }

  function isBallRestingAtPlunger(ballBody) {
    if (state.ballInPlay) return false;
    if (state.charging) return true;
    return (
      ballBody.position.x > TABLE.dividerX + 0.04 &&
      ballBody.position.z >= TABLE.plungerRestZ - 0.16 &&
      ballBody.velocity.z >= -0.6
    );
  }

  function computeLaunchSpeed(charge) {
    // Hooke's Law elastic potential: F = k * x -> impulse maps charge [0..1] to 12.4..38.8 u/s
    const x = charge * state.maxCompression;
    const springForce = PHYSICS.plungerSpringK * x;
    return 12.4 + (springForce / (PHYSICS.plungerSpringK * state.maxCompression)) * 26.4;
  }

  function step(held, ballBody, gateBody, rng, dt) {
    const events = [];

    if (!state.ballInPlay) {
      // Detect when ball has cleared the one-way gate into the main playfield
      if (ballBody.position.x < TABLE.dividerX - 0.04 || (ballBody.position.z < -1.65 && ballBody.position.x < 1.98)) {
        state.ballInPlay = true;
        state.ballInLane = false;
        gateBody.collisionResponse = true;
        events.push({ type: 'ballEnteredPlay', skillShot: state.skillShotArmed });
        state.skillShotArmed = false;
      } else {
        gateBody.collisionResponse = false;
        // Support ball resting on plunger tip when not actively launching upward
        const supportZ = TABLE.plungerRestZ + state.springOffset * 0.65;
        if (!state.charging && ballBody.position.x > TABLE.dividerX + 0.04 && ballBody.position.z >= supportZ && ballBody.velocity.z >= 0) {
          ballBody.position.set(TABLE.plungerX, PHYSICS.ballRadius, supportZ);
          ballBody.velocity.set(0, 0, 0);
          ballBody.angularVelocity.set(0, 0, 0);
        }
      }
    } else {
      gateBody.collisionResponse = true;
    }

    const atPlunger = isBallRestingAtPlunger(ballBody);

    if (atPlunger && held) {
      if (!state.charging) {
        state.pullSoundTimer = 0;
        events.push({ type: 'plungerPull', charge: state.charge });
      }
      state.charging = true;
      state.charge = Math.min(1.0, state.charge + dt / PHYSICS.plungerChargeTime);
      state.pullSoundTimer += dt;
      if (state.pullSoundTimer >= 0.16 && state.charge < 0.995) {
        state.pullSoundTimer = 0;
        events.push({ type: 'plungerPull', charge: state.charge });
      }
      state.springOffset = state.charge * state.maxCompression;
      state.springVel = 0;
      // Ball rides smoothly back on the retracting metallic plunger head
      ballBody.position.set(TABLE.plungerX, PHYSICS.ballRadius, TABLE.plungerRestZ + state.springOffset * 0.65);
      ballBody.velocity.set(0, 0, 0);
      ballBody.angularVelocity.set(0, 0, 0);
    } else if (state.charging && !held) {
      // Released! Fire Hooke spring impulse upward along -Z
      const c = Math.max(0.12, state.charge);
      const speed = computeLaunchSpeed(c) + rng.range(-0.14, 0.14);
      const inSkillBand = c >= PHYSICS.skillBandMin && c <= PHYSICS.skillBandMax;
      state.lastLaunchCharge = c;
      state.skillShotArmed = inSkillBand;
      state.charging = false;
      state.charge = 0;
      // Spring snaps forward with elastic rebound velocity
      state.springVel = -16.0 * c;

      ballBody.position.set(TABLE.plungerX, PHYSICS.ballRadius, TABLE.plungerRestZ - 0.03);
      ballBody.velocity.set(rng.range(-0.05, 0.05), 0, -speed);
      ballBody.angularVelocity.set(-speed / PHYSICS.ballRadius, 0, 0);
      events.push({ type: 'launch', charge: c, speed, skillBand: inSkillBand });
    } else {
      if (!atPlunger && state.charging) {
        state.charging = false;
        state.charge = 0;
      }
      // Damped harmonic spring return animation (Hooke's law: a = -k*x - c*v)
      const acc = -180 * state.springOffset - 16 * state.springVel;
      state.springVel += acc * dt;
      state.springOffset += state.springVel * dt;
      if (Math.abs(state.springOffset) < 0.001 && Math.abs(state.springVel) < 0.01) {
        state.springOffset = 0;
        state.springVel = 0;
      }
    }

    state.wasCharging = state.charging;
    state.ballInLane = !state.ballInPlay;
    return events;
  }

  return {
    state,
    resetForNewBall,
    isBallRestingAtPlunger,
    computeLaunchSpeed,
    step,
  };
}
