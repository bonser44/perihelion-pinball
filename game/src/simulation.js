// Master game simulation orchestrating Cannon-es physics, flippers, Hooke plunger,
// multilevel spline ramp, playfield elements, scoring/modes, ballguard, and game state machine.
import { PHYSICS, TABLE } from './config.js';
import { createRandom } from './random.js';
import { createPhysicsWorld } from './physicsWorld.js';
import { createFlippers } from './flippers.js';
import { createPlunger } from './plunger.js';
import { createRamp } from './ramp.js';
import { createElements } from './elements.js';
import { createScoring } from './scoring.js';
import { createBallGuard } from './ballguard.js';
import { createVortex } from './vortex.js';

export function createSimulation(seed = 7) {
  const rng = createRandom(seed);
  const physics = createPhysicsWorld();
  const flippers = createFlippers(physics);
  const plunger = createPlunger();
  const ramp = createRamp();
  const elements = createElements(physics);
  const scoring = createScoring();
  const ballguard = createBallGuard();
  const vortex = createVortex();

  const pendingHits = [];
  physics.ballBody.addEventListener('collide', (ev) => {
    const ud = ev.body && ev.body.userData;
    if (!ud) return;
    pendingHits.push(ud);
  });

  const state = {
    mode: 'TITLE', // TITLE | PLAYING | PAUSED | BALL_LOST | GAME_OVER
    time: 0,
    ballLostTimer: 0,
    gameOverTimer: 0,
    shakeTimer: 0,
    shakeAmp: 0,
    trail: [],
    sparks: [],
    audioQueue: [],
    lastLeftFlip: false,
    lastRightFlip: false,
  };

  function emitAudio(id, extra = null) {
    state.audioQueue.push({ id, extra });
  }

  function emitSparks(x, z, color, count = 10, y = 0.24) {
    state.sparks.push({ x, y, z, color, count });
  }

  function triggerShake(amp, duration = 0.14) {
    if (amp > state.shakeAmp || state.shakeTimer <= 0) {
      state.shakeAmp = amp;
      state.shakeTimer = duration;
    }
  }

  function placeBallAtPlunger() {
    const b = physics.ballBody;
    b.collisionResponse = true;
    physics.ceilingBody.collisionResponse = true;
    physics.gateBody.collisionResponse = false;
    b.position.set(TABLE.plungerX, PHYSICS.ballRadius, TABLE.plungerRestZ);
    b.velocity.set(0, 0, 0);
    b.angularVelocity.set(0, 0, 0);
    b.quaternion.set(0, 0, 0, 1);
    plunger.resetForNewBall();
    ramp.reset();
    vortex.resetForNewBall();
    state.trail.length = 0;
  }

  function startNewGame() {
    scoring.resetForNewGame();
    elements.resetForNewGame();
    ballguard.resetForNewBall();
    vortex.resetForNewGame();
    flippers.reset();
    placeBallAtPlunger();
    state.mode = 'PLAYING';
    state.ballLostTimer = 0;
    state.gameOverTimer = 0;
    scoring.setBanner('BALL 1 · READY', 'HOLD SPACE TO LAUNCH', 2.4);
    emitAudio('modeStart');
  }

  function startNextBall() {
    scoring.state.ballsRemaining -= 1;
    scoring.state.currentBall += 1;
    scoring.resetForNextBall();
    elements.resetForNewBall();
    ballguard.resetForNewBall();
    flippers.reset();
    placeBallAtPlunger();
    state.mode = 'PLAYING';
    scoring.setBanner(`BALL ${scoring.state.currentBall} · READY`, 'HOLD SPACE TO LAUNCH', 2.0);
  }

  function pauseGame() {
    if (state.mode === 'PLAYING') {
      state.mode = 'PAUSED';
    }
  }

  function resumeGame() {
    if (state.mode === 'PAUSED') {
      state.mode = 'PLAYING';
    }
  }

  function togglePause() {
    if (state.mode === 'PLAYING') pauseGame();
    else if (state.mode === 'PAUSED') resumeGame();
  }

  function drainAudioQueue() {
    if (state.audioQueue.length === 0) return [];
    const out = state.audioQueue.slice();
    state.audioQueue.length = 0;
    return out;
  }

  function drainSparkQueue() {
    if (state.sparks.length === 0) return [];
    const out = state.sparks.slice();
    state.sparks.length = 0;
    return out;
  }

  function processPendingHits() {
    const ball = physics.ballBody;
    for (let i = 0; i < pendingHits.length; i++) {
      const ud = pendingHits[i];
      if (ud.kind === 'bumper') {
        const hit = elements.handleBumperHit(ud.id, ball);
        if (hit) {
          scoring.onBumper(hit.x, hit.z);
          const col = TABLE.bumpers[ud.id].color;
          emitSparks(hit.x, hit.z, col, 12, 0.30);
          emitAudio('bumper', { id: ud.id, combo: scoring.state.bumperCombo });
          if (scoring.state.bumperCombo >= 3 && scoring.state.bumperCombo % 3 === 0) {
            emitAudio('combo', scoring.state.bumperCombo);
          }
          if (hit.impactSpeed >= 7.0) triggerShake(0.06, 0.12);
        }
      } else if (ud.kind === 'slingshot-kicker') {
        const hit = elements.handleSlingshotHit(ud.id, ball);
        if (hit) {
          scoring.onSlingshot(hit.x, hit.z);
          emitSparks(hit.x, hit.z, 0x00e5ff, 8, 0.22);
          emitAudio('slingshot');
          triggerShake(0.04, 0.09);
        }
      } else if (ud.kind === 'dropTarget') {
        const evs = elements.handleDropTargetHit(ud.id);
        for (const ev of evs) {
          if (ev.type === 'dropTarget') {
            scoring.onDropTarget(ev.x, ev.z);
            emitSparks(ev.x, ev.z, 0xff5522, 14, 0.24);
            emitAudio('target');
          } else if (ev.type === 'dropBankComplete') {
            scoring.onDropBankComplete(ev.x, ev.z);
            emitSparks(ev.x, ev.z, 0xff1ec8, 26, 0.32);
            emitAudio('modeStart');
            triggerShake(0.08, 0.18);
          }
        }
      } else if (ud.kind === 'flipper') {
        const hit = flippers.boostBallOnHit(ud.side, ball);
        if (hit) {
          emitSparks(hit.x, hit.z, 0xffd23f, Math.round(9 + hit.ratio * 7), 0.22);
          emitAudio('flipperHit', hit.ratio);
          triggerShake(0.032 + hit.ratio * 0.028, 0.085);
        }
      }
    }
    pendingHits.length = 0;
  }

  function step(input, dt = PHYSICS.fixedDt) {
    // Handle one-shot menu/state actions
    if (input.pausePressed) {
      togglePause();
    }
    if (input.restartPressed && (state.mode === 'PAUSED' || state.mode === 'GAME_OVER' || state.mode === 'PLAYING')) {
      startNewGame();
      return;
    }
    if (state.mode === 'TITLE') {
      state.time += dt;
      vortex.state.spinPhase = (vortex.state.spinPhase + dt * 1.35) % (Math.PI * 2);
      if (input.startPressed) {
        startNewGame();
      }
      return;
    }
    if (state.mode === 'PAUSED') {
      if (input.startPressed) resumeGame();
      return;
    }
    if (state.mode === 'GAME_OVER') {
      state.time += dt;
      state.gameOverTimer += dt;
      vortex.state.spinPhase = (vortex.state.spinPhase + dt * 1.15) % (Math.PI * 2);
      if (state.gameOverTimer >= PHYSICS.gameOverLockoutSeconds && input.startPressed) {
        startNewGame();
      }
      return;
    }
    if (state.mode === 'BALL_LOST') {
      state.time += dt;
      state.ballLostTimer -= dt;
      // Flippers still respond smoothly during ball-lost transition
      flippers.preStep(input.leftFlipper, input.rightFlipper, dt);
      flippers.postStep();
      scoring.step(dt);
      if (state.ballLostTimer <= 0) {
        if (scoring.state.ballsRemaining > 1) {
          startNextBall();
        } else {
          scoring.state.ballsRemaining = 0;
          state.mode = 'GAME_OVER';
          state.gameOverTimer = 0;
          emitAudio('gameOver');
        }
      }
      return;
    }

    // Active PLAYING simulation
    state.time += dt;
    if (state.shakeTimer > 0) state.shakeTimer = Math.max(0, state.shakeTimer - dt);

    // Cyclic P-E-R lane change & Vortex escape impulse on fresh flipper press while ball is in play
    const freshLeftFlip = Boolean(input.leftFlipper) && !state.lastLeftFlip;
    const freshRightFlip = Boolean(input.rightFlipper) && !state.lastRightFlip;
    if (plunger.state.ballInPlay) {
      if (freshLeftFlip) elements.shiftRollovers(-1);
      if (freshRightFlip) elements.shiftRollovers(1);
    }
    state.lastLeftFlip = Boolean(input.leftFlipper);
    state.lastRightFlip = Boolean(input.rightFlipper);

    // Plunger charge / Hooke spring launch
    const plungerEvents = plunger.step(
      Boolean(input.launchHeld),
      physics.ballBody,
      physics.gateBody,
      rng,
      dt,
    );
    for (const ev of plungerEvents) {
      if (ev.type === 'plungerPull') emitAudio('plungerPull', ev.charge);
      else if (ev.type === 'launch') emitAudio('launch', ev.charge);
      else if (ev.type === 'ballEnteredPlay') {
        ballguard.armBallSaver();
        if (ev.skillShot) {
          scoring.onSkillShot();
          emitSparks(1.2, -2.2, 0xffd23f, 24, 0.30);
          emitAudio('skillShot');
          triggerShake(0.08, 0.20);
        }
      }
    }

    // Physics substeps (2x 1/120 s per 60 Hz frame prevents fast-flipper clipping)
    const substeps = PHYSICS.substeps;
    const subDt = dt / substeps;
    const ball = physics.ballBody;

    for (let s = 0; s < substeps; s++) {
      const flipEvents = flippers.preStep(input.leftFlipper, input.rightFlipper, subDt);
      for (const fe of flipEvents) emitAudio(fe.type);

      if (!ramp.state.active) {
        physics.world.step(subDt);
        flippers.postStep();
        const sweptHits = flippers.resolveSweptHits(ball);
        for (const hit of sweptHits) {
          emitSparks(hit.x, hit.z, 0xffd23f, Math.round(9 + hit.ratio * 7), 0.22);
          emitAudio('flipperHit', hit.ratio);
          triggerShake(0.032 + hit.ratio * 0.028, 0.085);
        }
        processPendingHits();

        // Keep ball planted smoothly on playfield y = R and clamp top velocity
        ball.position.y = PHYSICS.ballRadius;
        ball.velocity.y = 0;
        const speed = Math.hypot(ball.velocity.x, ball.velocity.z);
        if (speed > PHYSICS.maxBallSpeed) {
          const k = PHYSICS.maxBallSpeed / speed;
          ball.velocity.x *= k;
          ball.velocity.z *= k;
        }
        // Blend crisp rolling spin so specular steel sphere visibly rolls
        ball.angularVelocity.set(ball.velocity.z / PHYSICS.ballRadius, 0, -ball.velocity.x / PHYSICS.ballRadius);
      } else {
        flippers.postStep();
        pendingHits.length = 0;
      }
    }

    // Central Neon Vortex orbital zone (radial pull + tangential swirl, 3-orbit BANK, 5-orbit OVERLOAD)
    const escapeBoost = freshLeftFlip || freshRightFlip;
    const vortexEvents = vortex.step(ball, plunger.state.ballInPlay, ramp.state.active, escapeBoost, dt);
    for (const ev of vortexEvents) {
      if (ev.type === 'vortexCapture') {
        emitSparks(ev.x, ev.z, 0xff1ec8, 14, 0.24);
        emitAudio('vortexCapture');
      } else if (ev.type === 'vortexOrbit') {
        const res = scoring.onVortexOrbit(ev.orbits, ev.x, ev.z);
        vortex.state.lastBankMult = res.mult;
        emitSparks(ev.x, ev.z, ev.orbits >= 4 ? 0xff6a00 : 0x00e5ff, 14, 0.26);
        emitAudio('vortexOrbit', ev.orbits);
        triggerShake(0.045, 0.10);
      } else if (ev.type === 'vortexBank') {
        const res = scoring.onVortexBank(ev.orbits, ev.x, ev.z);
        vortex.state.lastBankMult = res.mult;
        emitSparks(ev.x, ev.z, 0xffd23f, res.jackpotHit ? 40 : 28, 0.34);
        emitAudio(res.jackpotHit ? 'jackpot' : 'vortexBank');
        triggerShake(res.jackpotHit ? 0.12 : 0.08, 0.22);
      } else if (ev.type === 'vortexOverload') {
        scoring.onVortexOverload(ev.orbits, ev.x, ev.z);
        emitSparks(ev.x, ev.z, 0xff3b30, 30, 0.32);
        emitAudio('vortexOverload');
        triggerShake(0.10, 0.24);
      }
    }

    // Ramp spline entry & elevated transit
    const rampEvents = ramp.step(ball, physics.ceilingBody, plunger.state.ballInPlay, dt);
    for (const ev of rampEvents) {
      if (ev.type === 'rampEnter') {
        emitSparks(ev.x, ev.z, 0x00e5ff, 14, 0.22);
        emitAudio('rampEnter');
      } else if (ev.type === 'rampExit') {
        const res = scoring.onRampExit(ev.x, ev.z);
        emitSparks(ev.x, ev.z, res.jackpotHit ? 0xffd23f : 0x00e5ff, res.jackpotHit ? 36 : 18, 0.32);
        emitAudio(res.jackpotHit ? 'jackpot' : 'rampExit');
        if (res.jackpotHit) triggerShake(0.12, 0.28);
      }
    }

    // Sensors (rollovers, timers, drop target animations)
    const elemEvents = elements.stepSensorsAndTimers(ball, plunger.state.ballInPlay, ramp.state.active, dt);
    for (const ev of elemEvents) {
      if (ev.type === 'rollover') {
        scoring.onRollover(ev.label, ev.wasLit, ev.x, ev.z);
        emitSparks(ev.x, ev.z, 0x00e5ff, 8, 0.18);
        emitAudio('rollover', ev.id);
      } else if (ev.type === 'rolloverComplete') {
        scoring.onRolloverComplete(ev.x, ev.z);
        emitSparks(ev.x, ev.z, 0xffd23f, 28, 0.35);
        emitAudio('modeStart');
        triggerShake(0.09, 0.22);
      }
    }

    // Ball guard (saver, stuck rescue, out-of-bounds respawn, drain)
    const guardEvents = ballguard.step(ball, plunger.state.ballInPlay, ramp.state.active, rng, dt);
    for (const ev of guardEvents) {
      if (ev.type === 'oobRespawn') {
        placeBallAtPlunger();
        scoring.setBanner('BALL RESET', 'RETURNED TO LAUNCHER', 1.4);
      } else if (ev.type === 'ballSaved') {
        placeBallAtPlunger();
        // Auto-relaunch saved ball cleanly into play!
        ball.velocity.set(0, 0, -16.2);
        scoring.setBanner('BALL SAVED!', 'AUTO RELAUNCH', 2.0);
        scoring.pushPopup('BALL SAVED!', -0.2, 2.2, '#00e5ff', true);
        emitAudio('ballSave');
      } else if (ev.type === 'drain') {
        scoring.computeEndOfBallBonus();
        state.mode = 'BALL_LOST';
        state.ballLostTimer = PHYSICS.ballLostPauseSeconds;
        emitAudio('drain');
      }
    }

    // Scoring timers & popups
    scoring.step(dt);
    if (scoring.consumeHighScoreEvent()) {
      emitAudio('highScore');
    }

    // Record ball trail positions (18 samples at 60 Hz)
    state.trail.unshift({
      x: ball.position.x,
      y: ball.position.y,
      z: ball.position.z,
    });
    if (state.trail.length > 18) state.trail.pop();
  }

  // Deterministic stage helper exclusively used by shots.js for ?shot= gallery captures
  function applyStage(spec) {
    startNewGame();
    state.mode = spec.mode || 'PLAYING';
    state.time = spec.time ?? 4.2;
    scoring.state.score = spec.score ?? 0;
    scoring.state.best = Math.max(spec.best ?? 450000, scoring.state.score);
    scoring.state.isNewBest = Boolean(spec.isNewBest);
    scoring.state.ballsRemaining = spec.ballsRemaining ?? 3;
    scoring.state.currentBall = spec.currentBall ?? 1;
    scoring.state.totalBalls = spec.totalBalls ?? 3;
    scoring.state.baseMultiplier = spec.baseMultiplier ?? 1;
    scoring.state.vortexBonusMultiplier = spec.vortexBonusMultiplier ?? 0;
    scoring.state.perihelionTimer = spec.perihelionTimer ?? 0;
    scoring.state.orbitRushTimer = spec.orbitRushTimer ?? 0;
    scoring.state.rampCombo = spec.rampCombo ?? 0;
    scoring.state.rampComboTimer = spec.rampComboTimer ?? 0;
    scoring.state.bannerText = spec.bannerText ?? '';
    scoring.state.bannerSub = spec.bannerSub ?? '';
    scoring.state.bannerTimer = spec.bannerText ? 2.0 : 0;
    scoring.state.popups.length = 0;
    if (Array.isArray(spec.popups)) {
      for (const p of spec.popups) {
        scoring.pushPopup(p.text, p.x, p.z, p.color || '#ffd23f', Boolean(p.big));
      }
    }

    // Rollover lamps
    const litLanes = spec.litLanes || [false, false, false];
    for (let i = 0; i < 3; i++) {
      elements.rollovers[i].lit = Boolean(litLanes[i]);
    }

    // Drop targets
    const downTargets = spec.downTargets || [false, false, false];
    for (let i = 0; i < 3; i++) {
      elements.dropTargets[i].down = Boolean(downTargets[i]);
      elements.dropTargets[i].dropAnim = downTargets[i] ? 1 : 0;
      elements.dropTargets[i].body.collisionResponse = !downTargets[i];
    }

    // Bumper flash / pop
    for (let i = 0; i < 3; i++) {
      elements.bumpers[i].flash = (spec.bumperFlash && spec.bumperFlash[i]) || 0;
      elements.bumpers[i].pop = elements.bumpers[i].flash > 0 ? 0.85 : 0;
    }

    // Flippers
    flippers.setAngles(
      spec.leftUp ? TABLE.flippers.left.activeAngle : TABLE.flippers.left.restAngle,
      spec.rightUp ? TABLE.flippers.right.activeAngle : TABLE.flippers.right.restAngle,
    );

    // Plunger / ball placement
    const bx = spec.ball?.x ?? TABLE.plungerX;
    const by = spec.ball?.y ?? PHYSICS.ballRadius;
    const bz = spec.ball?.z ?? TABLE.plungerRestZ;
    const bvx = spec.ball?.vx ?? 0;
    const bvz = spec.ball?.vz ?? 0;
    physics.ballBody.position.set(bx, by, bz);
    physics.ballBody.velocity.set(bvx, 0, bvz);
    plunger.state.ballInPlay = spec.ballInPlay !== undefined ? spec.ballInPlay : true;
    plunger.state.ballInLane = !plunger.state.ballInPlay;
    plunger.state.charge = spec.plungerCharge ?? 0;
    plunger.state.charging = plunger.state.charge > 0;
    plunger.state.springOffset = plunger.state.charge * plunger.state.maxCompression;
    ramp.state.active = Boolean(spec.onRamp);
    ramp.state.flashTimer = spec.onRamp ? 0.65 : 0;
    ballguard.state.ballSaverTimer = spec.ballSaverTimer ?? 0;
    vortex.applyStage(spec.vortex || null);

    // Backfill smooth trail (either explicit orbital trail or linear velocity trail)
    state.trail.length = 0;
    if (Array.isArray(spec.trail) && spec.trail.length > 0) {
      for (const pt of spec.trail) {
        state.trail.push({ x: pt.x, y: pt.y ?? by, z: pt.z });
      }
    } else {
      for (let i = 0; i < 16; i++) {
        const backT = i / 60;
        state.trail.push({
          x: bx - bvx * backT,
          y: by,
          z: bz - bvz * backT,
        });
      }
    }

    if (Array.isArray(spec.sparks)) {
      for (const sp of spec.sparks) emitSparks(sp.x, sp.z, sp.color, sp.count || 16, sp.y || 0.30);
    }
  }

  return {
    state,
    physics,
    flippers,
    plunger,
    ramp,
    elements,
    scoring,
    ballguard,
    vortex,
    startNewGame,
    pauseGame,
    resumeGame,
    togglePause,
    step,
    applyStage,
    drainAudioQueue,
    drainSparkQueue,
  };
}
