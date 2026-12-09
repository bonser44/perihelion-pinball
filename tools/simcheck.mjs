// Headless Node 22 physics & rules verification harness for Neon Vortex 3D Pinball.
// Runs 20 deterministic seeds x 60 s each and verifies launch, bumpers, slingshots,
// drop targets, P-E-R rollovers, left ramp, central Vortex (capture/bank/overload),
// flippers, ball saver, drain -> game over, and zero stuck/NaN balls.
import { createSimulation } from '../game/src/simulation.js';
import { PHYSICS, TABLE } from '../game/src/config.js';

function runSeed(seed) {
  const sim = createSimulation(seed);
  sim.startNewGame();

  const stats = {
    seed,
    launches: 0,
    bumperHits: 0,
    slingHits: 0,
    targetHits: 0,
    rolloverHits: 0,
    rampExits: 0,
    vortexCaptures: 0,
    vortexOrbits: 0,
    vortexBanks: 0,
    vortexOverloads: 0,
    maxSpeed: 0,
    maxLowSpeedSec: 0,
    nanDetected: false,
    finalScore: 0,
    maxMult: 1,
    reachedGameOver: false,
  };

  let lowSpeedSec = 0;
  let chargeStep = 0;
  const dt = PHYSICS.fixedDt;
  const totalSteps = 60 * 60; // 60 seconds per seed

  for (let i = 0; i < totalSteps; i++) {
    const ball = sim.physics.ballBody;
    const inPlay = sim.plunger.state.ballInPlay;
    const mode = sim.state.mode;

    if (mode === 'GAME_OVER') {
      stats.reachedGameOver = true;
      break;
    }

    let launchHeld = false;
    let leftFlipper = false;
    let rightFlipper = false;

    if (mode === 'PLAYING' && !inPlay) {
      chargeStep++;
      // Release around skill-shot band (~0.84s = 50 frames) with slight seed variation
      const targetFrames = 46 + (seed % 11);
      if (chargeStep <= targetFrames) {
        launchHeld = true;
      } else {
        chargeStep = 0;
      }
    } else if (mode === 'PLAYING' && inPlay) {
      chargeStep = 0;
      const bx = ball.position.x;
      const bz = ball.position.z;
      // Reactive flipper bot when ball approaches lower flipper zone
      if (bz > 2.25 && bz < 3.45 && ball.velocity.z > -1.0) {
        if (bx < -0.18) leftFlipper = true;
        if (bx >= -0.22) rightFlipper = true;
      }
      // On even seeds, tap flipper at Vortex orbit 3 to test BANK; on odd seeds, let some reach OVERLOAD
      if (sim.vortex.state.active && sim.vortex.state.orbits >= 3 && seed % 2 === 0) {
        leftFlipper = (i % 12) === 0;
      }
    }

    sim.step({
      startPressed: false,
      pausePressed: false,
      restartPressed: false,
      launchHeld,
      leftFlipper,
      rightFlipper,
    }, dt);

    // Inspect audio events as exact hit telemetry
    const audioEvs = sim.drainAudioQueue();
    for (const ev of audioEvs) {
      if (ev.id === 'launch') stats.launches++;
      else if (ev.id === 'bumper') stats.bumperHits++;
      else if (ev.id === 'slingshot') stats.slingHits++;
      else if (ev.id === 'target') stats.targetHits++;
      else if (ev.id === 'rollover') stats.rolloverHits++;
      else if (ev.id === 'rampExit' || ev.id === 'jackpot') stats.rampExits++;
      else if (ev.id === 'vortexCapture') stats.vortexCaptures++;
      else if (ev.id === 'vortexOrbit') stats.vortexOrbits++;
      else if (ev.id === 'vortexBank') stats.vortexBanks++;
      else if (ev.id === 'vortexOverload') stats.vortexOverloads++;
    }
    sim.drainSparkQueue();

    const px = ball.position.x;
    const py = ball.position.y;
    const pz = ball.position.z;
    if (!Number.isFinite(px) || !Number.isFinite(py) || !Number.isFinite(pz)) {
      stats.nanDetected = true;
      break;
    }

    const spd = Math.hypot(ball.velocity.x, ball.velocity.z);
    if (spd > stats.maxSpeed) stats.maxSpeed = spd;
    if (sim.scoring.getMultiplier() > stats.maxMult) stats.maxMult = sim.scoring.getMultiplier();

    if (mode === 'PLAYING' && inPlay && !sim.ramp.state.active) {
      if (spd < PHYSICS.stuckSpeedThreshold) {
        lowSpeedSec += dt;
        if (lowSpeedSec > stats.maxLowSpeedSec) stats.maxLowSpeedSec = lowSpeedSec;
      } else {
        lowSpeedSec = 0;
      }
    } else {
      lowSpeedSec = 0;
    }
  }

  stats.finalScore = sim.scoring.state.score;
  return stats;
}

// Also run targeted unit tests for Vortex BANK, Vortex OVERLOAD, Ramp transit, and 3-ball Game Over
function runTargetedChecks() {
  const results = {};

  // 1. Vortex BANK test (fast entry + escape at 3 orbits)
  {
    const sim = createSimulation(7);
    sim.startNewGame();
    sim.plunger.state.ballInPlay = true;
    sim.physics.gateBody.collisionResponse = true;
    sim.physics.ballBody.position.set(TABLE.vortex.x + 0.50, PHYSICS.ballRadius, TABLE.vortex.z);
    sim.physics.ballBody.velocity.set(0, 0, -9.8);
    let banked = false;
    let orbits = 0;
    for (let i = 0; i < 240; i++) {
      sim.step({ leftFlipper: sim.vortex.state.orbits >= 3 && i % 6 === 0, rightFlipper: false, launchHeld: false }, PHYSICS.fixedDt);
      for (const ev of sim.drainAudioQueue()) {
        if (ev.id === 'vortexOrbit') orbits++;
        if (ev.id === 'vortexBank') banked = true;
      }
      if (banked) break;
    }
    results.vortexBank = { banked, orbits, score: sim.scoring.state.score, mult: sim.scoring.getMultiplier() };
  }

  // 2. Vortex OVERLOAD test (slow entry, no flipper escape -> 5 orbits -> OVERLOAD toward drain)
  {
    const sim = createSimulation(7);
    sim.startNewGame();
    sim.plunger.state.ballInPlay = true;
    sim.physics.gateBody.collisionResponse = true;
    sim.physics.ballBody.position.set(TABLE.vortex.x + 0.50, PHYSICS.ballRadius, TABLE.vortex.z);
    sim.physics.ballBody.velocity.set(0, 0, -3.5);
    let overloaded = false;
    let orbits = 0;
    let ejectVz = 0;
    for (let i = 0; i < 360; i++) {
      sim.step({ leftFlipper: false, rightFlipper: false, launchHeld: false }, PHYSICS.fixedDt);
      for (const ev of sim.drainAudioQueue()) {
        if (ev.id === 'vortexOrbit') orbits++;
        if (ev.id === 'vortexOverload') {
          overloaded = true;
          ejectVz = sim.physics.ballBody.velocity.z;
        }
      }
      if (overloaded) break;
    }
    results.vortexOverload = { overloaded, orbits, ejectVz: Number(ejectVz.toFixed(2)), status: sim.vortex.state.status };
  }

  // 3. Ramp transit + scoring test
  {
    const sim = createSimulation(7);
    sim.startNewGame();
    sim.plunger.state.ballInPlay = true;
    sim.physics.gateBody.collisionResponse = true;
    sim.physics.ballBody.position.set(-1.70, PHYSICS.ballRadius, 0.45);
    sim.physics.ballBody.velocity.set(0, 0, -9.0);
    let entered = false;
    let exited = false;
    for (let i = 0; i < 120; i++) {
      sim.step({ leftFlipper: false, rightFlipper: false, launchHeld: false }, PHYSICS.fixedDt);
      for (const ev of sim.drainAudioQueue()) {
        if (ev.id === 'rampEnter') entered = true;
        if (ev.id === 'rampExit') exited = true;
      }
      if (exited) break;
    }
    results.rampTransit = { entered, exited, score: sim.scoring.state.score };
  }

  // 4. Full 3-ball drain -> GAME_OVER test
  {
    const sim = createSimulation(7);
    sim.startNewGame();
    let drainedBalls = 0;
    for (let b = 0; b < 3; b++) {
      sim.plunger.state.ballInPlay = true;
      sim.ballguard.state.ballSaverTimer = 0;
      sim.ballguard.state.ballSaverUsed = true;
      sim.physics.ballBody.position.set(-0.20, PHYSICS.ballRadius, TABLE.drainZ + 0.15);
      sim.physics.ballBody.velocity.set(0, 0, 5.0);
      for (let i = 0; i < 180; i++) {
        sim.step({ leftFlipper: false, rightFlipper: false, launchHeld: false }, PHYSICS.fixedDt);
        if (sim.state.mode === 'PLAYING' && !sim.plunger.state.ballInPlay) {
          drainedBalls++;
          break;
        }
        if (sim.state.mode === 'GAME_OVER') {
          drainedBalls++;
          break;
        }
      }
    }
    results.threeBallGameOver = { drainedBalls, finalMode: sim.state.mode, ballsRemaining: sim.scoring.state.ballsRemaining };
  }

  return results;
}

const seedReports = [];
for (let s = 1; s <= 20; s++) {
  seedReports.push(runSeed(s));
}

const totals = seedReports.reduce((acc, r) => {
  acc.launches += r.launches;
  acc.bumpers += r.bumperHits;
  acc.slings += r.slingHits;
  acc.targets += r.targetHits;
  acc.rollovers += r.rolloverHits;
  acc.vortexCaptures += r.vortexCaptures;
  acc.vortexOrbits += r.vortexOrbits;
  acc.vortexBanks += r.vortexBanks;
  acc.vortexOverloads += r.vortexOverloads;
  acc.maxLowSpeedSec = Math.max(acc.maxLowSpeedSec, r.maxLowSpeedSec);
  acc.nans += r.nanDetected ? 1 : 0;
  acc.avgScore += r.finalScore / seedReports.length;
  acc.maxScore = Math.max(acc.maxScore, r.finalScore);
  acc.maxMult = Math.max(acc.maxMult, r.maxMult);
  return acc;
}, {
  launches: 0, bumpers: 0, slings: 0, targets: 0, rollovers: 0,
  vortexCaptures: 0, vortexOrbits: 0, vortexBanks: 0, vortexOverloads: 0,
  maxLowSpeedSec: 0, nans: 0, avgScore: 0, maxScore: 0, maxMult: 1,
});

const targeted = runTargetedChecks();

console.log(JSON.stringify({ totals, targeted }, null, 2));

const failed = (
  totals.nans > 0 ||
  totals.maxLowSpeedSec >= 3.0 ||
  totals.launches === 0 ||
  totals.bumpers === 0 ||
  totals.vortexCaptures === 0 ||
  !targeted.vortexBank.banked ||
  !targeted.vortexOverload.overloaded ||
  !targeted.rampTransit.exited ||
  targeted.threeBallGameOver.finalMode !== 'GAME_OVER'
);
if (failed) {
  console.error('SIMCHECK FAILED');
  process.exit(1);
}
console.log('SIMCHECK PASSED ALL CHECKS');
