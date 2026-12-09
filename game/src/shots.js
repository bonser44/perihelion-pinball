// Deterministic gallery shot staging (?shot=cover|mode|launch|over&seed=7).
// Each shot pairs a distinct gameplay moment with a distinct camera mode so every
// brief & cover checklist element is readable at a glance even when shrunk to 768x480.
import { PHYSICS, TABLE } from './config.js';

function buildOrbitTrail(cx, cz, radius, startAngle, count = 16, dir = 1) {
  const pts = [];
  for (let i = 0; i < count; i++) {
    const a = startAngle - dir * i * 0.22;
    const r = radius + i * 0.008;
    pts.push({
      x: cx + Math.cos(a) * r,
      y: PHYSICS.ballRadius,
      z: cz + Math.sin(a) * r,
    });
  }
  return pts;
}

export const SHOT_SPECS = {
  // 1-cover.jpg — Isometric: full table + bumper combo + x12 + Jackpot 500,000 + central Vortex
  cover: {
    camera: 'isometric',
    stage: {
      mode: 'PLAYING',
      time: 12.4,
      score: 428900,
      best: 612500,
      isNewBest: false,
      ballsRemaining: 2,
      currentBall: 2,
      totalBalls: 3,
      baseMultiplier: 4,
      vortexBonusMultiplier: 0,
      perihelionTimer: 22.8,
      orbitRushTimer: 15.4,
      rampCombo: 2,
      rampComboTimer: 7.5,
      ballSaverTimer: 0,
      litLanes: [true, true, false],
      downTargets: [false, false, true],
      bumperFlash: [0.0, 0.22, 0.05],
      leftUp: true,
      rightUp: false,
      ballInPlay: true,
      plungerCharge: 0,
      onRamp: false,
      ball: { x: -1.12, y: PHYSICS.ballRadius, z: 0.72, vx: -3.2, vz: 5.2 },
      vortex: {
        active: false,
        status: 'FEEDING',
        orbits: 2,
        lastBankOrbits: 2,
        lastBankMult: 12,
        pulse: 0.72,
        spinPhase: 1.65,
      },
      bannerText: 'SUPER BUMPER COMBO! ×12',
      bannerSub: 'JACKPOT ARMED · FEED THE VORTEX',
      popups: [
        { text: '+50,000 BUMPER BONUS!', x: 1.18, z: -0.58, color: '#ffd23f', big: true },
        { text: '+12,000 RAMP!', x: -1.65, z: -0.45, color: '#00e5ff', big: false },
      ],
      sparks: [
        { x: 0.50, y: 0.34, z: -1.00, color: 0xffb830, count: 24 },
        { x: -0.20, y: 0.22, z: 0.95, color: 0x00e5ff, count: 14 },
      ],
    },
  },

  // 2-perihelion-mode.jpg — Ball Follow: Vortex orbit + VORTEX x3 + BANKED x3! + Jackpot moment
  mode: {
    camera: 'follow',
    stage: {
      mode: 'PLAYING',
      time: 18.6,
      score: 584250,
      best: 612500,
      isNewBest: false,
      ballsRemaining: 2,
      currentBall: 2,
      totalBalls: 3,
      baseMultiplier: 1,
      vortexBonusMultiplier: 0,
      perihelionTimer: 21.4,
      orbitRushTimer: 14.2,
      rampCombo: 3,
      rampComboTimer: 8.6,
      ballSaverTimer: 0,
      litLanes: [true, true, true],
      downTargets: [true, true, false],
      bumperFlash: [0.14, 0.14, 0.18],
      leftUp: false,
      rightUp: true,
      ballInPlay: true,
      plungerCharge: 0,
      onRamp: false,
      ball: {
        x: TABLE.vortex.x + Math.cos(0.65) * 0.48,
        y: PHYSICS.ballRadius,
        z: TABLE.vortex.z + Math.sin(0.65) * 0.48,
        vx: -5.2,
        vz: 7.4,
      },
      trail: buildOrbitTrail(TABLE.vortex.x, TABLE.vortex.z, 0.48, 0.65, 16, 1),
      vortex: {
        active: true,
        status: 'BANKED',
        orbits: 3,
        lastBankOrbits: 3,
        lastBankMult: 3,
        pulse: 1.0,
        spinPhase: 2.35,
      },
      bannerText: 'VORTEX ×3 · BANKED ×3!',
      bannerSub: '3 ORBITS BANKED · JACKPOT +500,000',
      popups: [
        { text: 'BANKED ×3! +45,000', x: TABLE.vortex.x, z: TABLE.vortex.z - 1.15, color: '#ffd23f', big: true },
        { text: 'VORTEX ×3 ORBIT!', x: TABLE.vortex.x + 0.65, z: TABLE.vortex.z + 1.05, color: '#00e5ff', big: false },
      ],
      sparks: [
        { x: TABLE.vortex.x, y: 0.32, z: TABLE.vortex.z, color: 0xffd23f, count: 34 },
        { x: TABLE.vortex.x + 0.38, y: 0.25, z: TABLE.vortex.z + 0.18, color: 0x00e5ff, count: 22 },
      ],
    },
  },

  // 3-launch.jpg — Top-Down: plunger compressed in golden skill band + ball rising + Vortex visible
  launch: {
    camera: 'topdown',
    stage: {
      mode: 'PLAYING',
      time: 3.1,
      score: 5000,
      best: 612500,
      isNewBest: false,
      ballsRemaining: 3,
      currentBall: 1,
      totalBalls: 3,
      baseMultiplier: 1,
      vortexBonusMultiplier: 0,
      perihelionTimer: 0,
      orbitRushTimer: 0,
      rampCombo: 0,
      rampComboTimer: 0,
      ballSaverTimer: 8.0,
      litLanes: [false, true, false],
      downTargets: [false, false, false],
      bumperFlash: [0.06, 0.0, 0.0],
      leftUp: false,
      rightUp: false,
      ballInPlay: false,
      plungerCharge: 0.85,
      onRamp: false,
      ball: { x: TABLE.plungerX, y: PHYSICS.ballRadius, z: 0.72, vx: 0.0, vz: -16.8 },
      vortex: {
        active: false,
        status: 'IDLE',
        orbits: 0,
        lastBankOrbits: 0,
        lastBankMult: 1,
        pulse: 0.35,
        spinPhase: 0.95,
      },
      bannerText: 'SKILL SHOT LAUNCH!',
      bannerSub: 'GOLD BAND RELEASE · +5,000 BONUS',
      popups: [
        { text: 'SKILL BAND +5,000', x: 0.72, z: 1.95, color: '#ffd23f', big: true },
      ],
      sparks: [
        { x: TABLE.plungerX, y: 0.22, z: 3.55, color: 0xffd23f, count: 22 },
      ],
    },
  },

  // 4-game-over.jpg — Isometric: final score + high score + NEW BEST + Vortex idle glow behind
  over: {
    camera: 'isometric',
    stage: {
      mode: 'GAME_OVER',
      time: 64.0,
      score: 642850,
      best: 642850,
      isNewBest: true,
      ballsRemaining: 0,
      currentBall: 3,
      totalBalls: 3,
      baseMultiplier: 1,
      vortexBonusMultiplier: 0,
      perihelionTimer: 0,
      orbitRushTimer: 0,
      rampCombo: 0,
      rampComboTimer: 0,
      ballSaverTimer: 0,
      litLanes: [true, true, true],
      downTargets: [false, false, false],
      bumperFlash: [0.04, 0.04, 0.04],
      leftUp: false,
      rightUp: false,
      ballInPlay: false,
      plungerCharge: 0,
      onRamp: false,
      ball: { x: TABLE.plungerX, y: PHYSICS.ballRadius, z: TABLE.plungerRestZ, vx: 0, vz: 0 },
      vortex: {
        active: false,
        status: 'IDLE',
        orbits: 0,
        lastBankOrbits: 3,
        lastBankMult: 12,
        pulse: 0.55,
        spinPhase: 1.4,
      },
      bannerText: '',
      bannerSub: '',
      popups: [],
      sparks: [],
    },
  },
};

export function stageShot(shotName, sim, scene3d) {
  const entry = SHOT_SPECS[shotName] || SHOT_SPECS.cover;
  scene3d.setCameraMode(entry.camera);
  sim.applyStage(entry.stage);
  return entry;
}
