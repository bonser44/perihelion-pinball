// Scoring engine, stacked modes (PERIHELION x3 & ORBIT RUSH up to x12), combos,
// Jackpot (500,000), extra ball at 75,000, end-of-ball bonus, and floating score popups.
import { SCORE } from './config.js';
import { readBest, saveBest } from './storage.js';

export function formatScore(value) {
  return Math.floor(value).toLocaleString('en-US');
}

export function createScoring() {
  const state = {
    score: 0,
    best: readBest(),
    initialBest: readBest(),
    isNewBest: false,
    highScoreJinglePending: false,
    highScoreJingleFired: false,
    ballsRemaining: SCORE.ballsPerGame,
    currentBall: 1,
    totalBalls: SCORE.ballsPerGame,
    extraBallAwarded: false,
    baseMultiplier: 1,
    vortexBonusMultiplier: 0,
    vortexOrbitsTotal: 0,
    vortexBanks: 0,
    perihelionTimer: 0,
    orbitRushTimer: 0,
    rampCombo: 0,
    rampComboTimer: 0,
    bumperCombo: 0,
    bumperComboTimer: 0,
    jackpotValue: SCORE.jackpot,
    jackpotWonCount: 0,
    ballBumperHits: 0,
    ballTargetHits: 0,
    ballRampHits: 0,
    lastEndOfBallBonus: 0,
    bannerText: '',
    bannerSub: '',
    bannerTimer: 0,
    modeFlash: 0,
    popups: [],
  };

  let popupSeq = 1;

  function getMultiplier() {
    const raw = state.baseMultiplier * (state.perihelionTimer > 0 ? SCORE.perihelionMultiplier : 1) + state.vortexBonusMultiplier;
    return Math.min(SCORE.maxMultiplier, Math.max(1, raw));
  }

  function pushPopup(text, x, z, color = '#ffd23f', big = false) {
    state.popups.push({
      id: popupSeq++,
      text,
      x,
      y: 0.55,
      z,
      color,
      big,
      age: 0,
      life: big ? 1.55 : 1.05,
    });
    if (state.popups.length > 18) state.popups.shift();
  }

  function setBanner(text, sub = '', duration = 2.0) {
    state.bannerText = text;
    state.bannerSub = sub;
    state.bannerTimer = duration;
  }

  function addRawPoints(points) {
    const add = Math.round(points);
    if (add <= 0) return 0;
    state.score += add;
    if (state.score > state.best) {
      state.best = saveBest(state.score);
      state.isNewBest = true;
      const threshold = state.initialBest > 0 ? state.initialBest : 10000;
      if (!state.highScoreJingleFired && state.score > threshold) {
        state.highScoreJingleFired = true;
        state.highScoreJinglePending = true;
      }
    }
    if (!state.extraBallAwarded && state.score >= SCORE.extraBallThreshold) {
      state.extraBallAwarded = true;
      state.ballsRemaining += 1;
      state.totalBalls += 1;
      setBanner('EXTRA BALL!', '+1 BALL AT 75,000', 2.4);
      pushPopup('EXTRA BALL!', -0.2, 0.8, '#00e5ff', true);
    }
    return add;
  }

  function addMultiplied(basePoints) {
    return addRawPoints(basePoints * getMultiplier());
  }

  function onBumper(x, z) {
    state.ballBumperHits += 1;
    state.bumperCombo = state.bumperComboTimer > 0 ? state.bumperCombo + 1 : 1;
    state.bumperComboTimer = SCORE.bumperComboWindow;
    const pts = addMultiplied(SCORE.bumper);
    pushPopup(`+${formatScore(pts)}`, x, z, '#ff9d2e', false);
    if (state.bumperCombo >= 3 && state.bumperCombo % 3 === 0) {
      setBanner(`SUPER BUMPER COMBO! x${getMultiplier()}`, `${state.bumperCombo} HITS`, 1.7);
    }
    return pts;
  }

  function onSlingshot(x, z) {
    const pts = addMultiplied(SCORE.slingshot);
    pushPopup(`+${formatScore(pts)}`, x, z, '#00e5ff', false);
    return pts;
  }

  function onRollover(label, wasLit, x, z) {
    const base = wasLit ? SCORE.rolloverLit : SCORE.rolloverNew;
    const pts = addMultiplied(base);
    pushPopup(`+${formatScore(pts)} ${label}`, x, z, '#00e5ff', false);
    return pts;
  }

  function onRolloverComplete(x, z) {
    state.perihelionTimer = SCORE.perihelionDuration;
    state.modeFlash = 0.55;
    const pts = addMultiplied(SCORE.rolloverComplete);
    setBanner('PERIHELION ×3!', `30s TRIPLE SCORE (+${formatScore(pts)})`, 2.6);
    pushPopup(`+${formatScore(pts)} PERIHELION ×3!`, x, z, '#ffd23f', true);
    return pts;
  }

  function onDropTarget(x, z) {
    state.ballTargetHits += 1;
    const pts = addMultiplied(SCORE.dropTarget);
    pushPopup(`+${formatScore(pts)}`, x, z, '#ff5c38', false);
    return pts;
  }

  function onDropBankComplete(x, z) {
    state.baseMultiplier = Math.min(SCORE.maxBaseMultiplier, state.baseMultiplier + 1);
    state.orbitRushTimer = SCORE.orbitRushDuration;
    state.modeFlash = 0.45;
    const pts = addMultiplied(SCORE.dropBankComplete);
    setBanner('ORBIT RUSH!', `MULTIPLIER ×${getMultiplier()} · RAMP 5,000`, 2.5);
    pushPopup(`+${formatScore(pts)} BANK CLEAR!`, x, z, '#ff1ec8', true);
    return pts;
  }

  function onRampExit(x, z) {
    state.ballRampHits += 1;
    state.rampCombo = state.rampComboTimer > 0 ? state.rampCombo + 1 : 1;
    state.rampComboTimer = SCORE.rampComboWindow;

    const baseRamp = state.orbitRushTimer > 0 ? SCORE.rampOrbitRush : SCORE.rampBase;
    const comboIdx = Math.min(state.rampCombo, SCORE.rampComboBonus.length - 1);
    const comboBonus = SCORE.rampComboBonus[comboIdx];
    const pts = addMultiplied(baseRamp + comboBonus);

    let jackpotHit = false;
    if (state.perihelionTimer > 0 && state.orbitRushTimer > 0 && state.rampCombo >= 3) {
      addRawPoints(state.jackpotValue);
      state.jackpotWonCount += 1;
      state.modeFlash = 0.85;
      jackpotHit = true;
      setBanner('VORTEX JACKPOT!', `+${formatScore(state.jackpotValue)}`, 3.2);
      pushPopup(`+${formatScore(state.jackpotValue)} JACKPOT!`, -0.2, 0.2, '#ffd23f', true);
    } else if (comboBonus > 0) {
      setBanner(`RAMP COMBO ×${state.rampCombo}!`, `+${formatScore(pts)}`, 2.0);
      pushPopup(`+${formatScore(pts)} RAMP COMBO!`, x, z, '#00e5ff', true);
    } else {
      setBanner(state.orbitRushTimer > 0 ? 'ORBIT RUSH RAMP!' : 'VORTEX RAMP!', `+${formatScore(pts)}`, 1.7);
      pushPopup(`+${formatScore(pts)} RAMP!`, x, z, '#00e5ff', true);
    }
    return { pts, jackpotHit };
  }

  function onSkillShot() {
    // Skill shot is unmultiplied (+5,000) per PRD v1
    const pts = addRawPoints(SCORE.skillShot);
    state.modeFlash = 0.40;
    setBanner('SKILL SHOT!', `+${formatScore(pts)}`, 2.2);
    pushPopup(`+${formatScore(pts)} SKILL SHOT!`, 1.3, -2.3, '#ffd23f', true);
    return pts;
  }

  function onVortexOrbit(orbits, x, z) {
    state.vortexOrbitsTotal += 1;
    if (getMultiplier() < SCORE.maxMultiplier) {
      state.vortexBonusMultiplier += 1;
    }
    const mult = getMultiplier();
    const pts = addRawPoints(SCORE.vortexOrbitBase * mult);
    pushPopup(`+${formatScore(pts)} VORTEX ×${mult}`, x, z, '#00e5ff', orbits >= 3);
    if (orbits === 3) {
      setBanner(`VORTEX ×${mult} · ESCAPE READY!`, 'FLIP TO BANK OR RISK OVERLOAD', 1.5);
    } else if (orbits === 4) {
      setBanner('VORTEX CRITICAL (4/5)!', 'ESCAPE NOW · ORBIT 5 = OVERLOAD', 1.5);
    }
    return { pts, mult };
  }

  function onVortexBank(orbits, x, z) {
    state.vortexBanks += 1;
    const mult = getMultiplier();
    const pts = addRawPoints(orbits * SCORE.vortexBankPerOrbit * mult);
    state.modeFlash = 0.52;
    let jackpotHit = false;
    if (state.perihelionTimer > 0 && orbits >= 3 && mult >= 9) {
      addRawPoints(state.jackpotValue);
      state.jackpotWonCount += 1;
      state.modeFlash = 0.85;
      jackpotHit = true;
      setBanner(`VORTEX JACKPOT! BANKED ×${mult}!`, `+${formatScore(state.jackpotValue + pts)}`, 3.0);
      pushPopup(`BANKED ×${mult}! +${formatScore(state.jackpotValue)}`, x, z, '#ffd23f', true);
    } else {
      setBanner(`BANKED ×${mult}!`, `${orbits} ORBITS · +${formatScore(pts)}`, 2.4);
      pushPopup(`BANKED ×${mult}! +${formatScore(pts)}`, x, z, '#ffd23f', true);
    }
    return { pts, mult, jackpotHit };
  }

  function onVortexOverload(orbits, x, z) {
    state.modeFlash = 0.48;
    setBanner('OVERLOAD!', `ORBIT ${orbits}/5 · EJECTED TO DRAIN!`, 2.2);
    pushPopup('OVERLOAD!', x, z, '#ff3b30', true);
  }

  function computeEndOfBallBonus() {
    const raw = (
      state.ballBumperHits * SCORE.bonusPerBumper +
      state.ballTargetHits * SCORE.bonusPerTarget +
      state.ballRampHits * SCORE.bonusPerRamp
    );
    const bonus = raw * state.baseMultiplier;
    state.lastEndOfBallBonus = addRawPoints(bonus);
    return state.lastEndOfBallBonus;
  }

  function resetForNextBall() {
    state.baseMultiplier = 1;
    state.vortexBonusMultiplier = 0;
    state.perihelionTimer = 0;
    state.orbitRushTimer = 0;
    state.rampCombo = 0;
    state.rampComboTimer = 0;
    state.bumperCombo = 0;
    state.bumperComboTimer = 0;
    state.ballBumperHits = 0;
    state.ballTargetHits = 0;
    state.ballRampHits = 0;
    state.bannerText = '';
    state.bannerSub = '';
    state.bannerTimer = 0;
  }

  function consumeHighScoreEvent() {
    if (!state.highScoreJinglePending) return false;
    state.highScoreJinglePending = false;
    return true;
  }

  function resetForNewGame() {
    state.score = 0;
    state.best = readBest();
    state.initialBest = state.best;
    state.isNewBest = false;
    state.highScoreJinglePending = false;
    state.highScoreJingleFired = false;
    state.ballsRemaining = SCORE.ballsPerGame;
    state.currentBall = 1;
    state.totalBalls = SCORE.ballsPerGame;
    state.extraBallAwarded = false;
    state.jackpotWonCount = 0;
    state.vortexOrbitsTotal = 0;
    state.vortexBanks = 0;
    state.lastEndOfBallBonus = 0;
    state.modeFlash = 0;
    state.popups.length = 0;
    resetForNextBall();
  }

  function step(dt) {
    if (state.perihelionTimer > 0) state.perihelionTimer = Math.max(0, state.perihelionTimer - dt);
    if (state.orbitRushTimer > 0) state.orbitRushTimer = Math.max(0, state.orbitRushTimer - dt);
    if (state.rampComboTimer > 0) {
      state.rampComboTimer = Math.max(0, state.rampComboTimer - dt);
      if (state.rampComboTimer === 0) state.rampCombo = 0;
    }
    if (state.bumperComboTimer > 0) {
      state.bumperComboTimer = Math.max(0, state.bumperComboTimer - dt);
      if (state.bumperComboTimer === 0) state.bumperCombo = 0;
    }
    if (state.bannerTimer > 0) state.bannerTimer = Math.max(0, state.bannerTimer - dt);
    if (state.modeFlash > 0) state.modeFlash = Math.max(0, state.modeFlash - dt);

    for (let i = state.popups.length - 1; i >= 0; i--) {
      const p = state.popups[i];
      p.age += dt;
      p.y += dt * 0.55;
      if (p.age >= p.life) state.popups.splice(i, 1);
    }
  }

  return {
    state,
    getMultiplier,
    pushPopup,
    setBanner,
    onBumper,
    onSlingshot,
    onRollover,
    onRolloverComplete,
    onDropTarget,
    onDropBankComplete,
    onRampExit,
    onSkillShot,
    onVortexOrbit,
    onVortexBank,
    onVortexOverload,
    computeEndOfBallBonus,
    consumeHighScoreEvent,
    resetForNextBall,
    resetForNewGame,
    step,
  };
}
