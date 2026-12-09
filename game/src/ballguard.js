// Ball protection systems: 8.0 s Ball Saver (free relaunch once per ball),
// stuck-ball rescue (2.5 s low speed), out-of-bounds recovery to plunger, and drain trigger.
import { PHYSICS, TABLE } from './config.js';

export function createBallGuard() {
  const state = {
    ballSaverTimer: 0,
    ballSaverUsed: false,
    stuckTimer: 0,
    rescueCount: 0,
    oobCount: 0,
  };

  function resetForNewBall() {
    state.ballSaverTimer = 0;
    state.ballSaverUsed = false;
    state.stuckTimer = 0;
  }

  function armBallSaver() {
    if (!state.ballSaverUsed) {
      state.ballSaverTimer = PHYSICS.ballSaverSeconds;
    }
  }

  function step(ballBody, ballInPlay, onRamp, rng, dt) {
    const events = [];

    if (state.ballSaverTimer > 0 && ballInPlay) {
      state.ballSaverTimer = Math.max(0, state.ballSaverTimer - dt);
    }

    if (onRamp) {
      state.stuckTimer = 0;
      return events;
    }

    const px = ballBody.position.x;
    const py = ballBody.position.y;
    const pz = ballBody.position.z;

    // Out-of-bounds safety recovery -> respawn cleanly at plunger
    if (
      !Number.isFinite(px) || !Number.isFinite(py) || !Number.isFinite(pz) ||
      px < TABLE.wallLeft - 0.35 || px > TABLE.wallRight + 0.35 ||
      pz < -4.35 || py < -0.5 || py > 2.2
    ) {
      state.oobCount += 1;
      state.stuckTimer = 0;
      events.push({ type: 'oobRespawn', x: px, y: py, z: pz });
      return events;
    }

    // Drain outlane / center gap trigger
    if (ballInPlay && pz > TABLE.drainZ) {
      state.stuckTimer = 0;
      if (state.ballSaverTimer > 0 && !state.ballSaverUsed) {
        state.ballSaverUsed = true;
        state.ballSaverTimer = 0;
        events.push({ type: 'ballSaved' });
      } else {
        events.push({ type: 'drain' });
      }
      return events;
    }

    // Stuck ball rescue outside plunger lane and ramp
    if (ballInPlay) {
      const speed = Math.hypot(ballBody.velocity.x, ballBody.velocity.z);
      if (speed < PHYSICS.stuckSpeedThreshold) {
        state.stuckTimer += dt;
        if (state.stuckTimer >= PHYSICS.stuckRescueSeconds) {
          state.stuckTimer = 0;
          state.rescueCount += 1;
          ballBody.velocity.x = rng.sign() * 1.85;
          ballBody.velocity.z = -5.4;
          events.push({ type: 'stuckRescue', x: px, z: pz });
        }
      } else {
        state.stuckTimer = 0;
      }
    } else {
      state.stuckTimer = 0;
    }

    return events;
  }

  return {
    state,
    resetForNewBall,
    armBallSaver,
    step,
  };
}
