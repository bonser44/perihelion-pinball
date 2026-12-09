// Entry point for Neon Vortex 3D Pinball: boots Cannon-es simulation, Three.js 3D scene,
// procedural WebAudio synth, keyboard/mouse/touch input, HUD, and deterministic ?shot= capture mode.
import { PHYSICS } from './config.js';
import './physicsWorld.js';
import './flippers.js';
import './plunger.js';
import './ramp.js';
import './vortex.js';
import './elements.js';
import './scoring.js';
import './ballguard.js';
import { createSimulation } from './simulation.js';
import { createScene3D } from './scene3d.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createHud } from './hud.js';
import { stageShot } from './shots.js';

function parseParams() {
  const qs = new URLSearchParams(window.location.search);
  const shot = qs.get('shot');
  const seedRaw = Number.parseInt(qs.get('seed') || '7', 10);
  const seed = Number.isFinite(seedRaw) ? seedRaw : 7;
  const cam = qs.get('cam');
  return { shot, seed, cam };
}

function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  } catch {
    // Fullscreen unavailable in embedded/headless contexts
  }
}

export function runShot(shotName, seed, canvas) {
  const sim = createSimulation(seed);
  const scene3d = createScene3D(canvas, { shotMode: true });
  const hud = createHud({});

  scene3d.resize(window.innerWidth || 1280, window.innerHeight || 800);
  stageShot(shotName, sim, scene3d);

  scene3d.readyPromise.then(() => {
    // Paint two deterministic frames after Blender PBR textures finish uploading
    requestAnimationFrame(() => {
      scene3d.syncAndRender(sim, 0.045, true);
      requestAnimationFrame(() => {
        const stats = scene3d.syncAndRender(sim, 0.0, true);
        hud.update(sim, scene3d.getCameraInfo(), false, { fps: 60, drawCalls: stats.drawCalls }, stats.projectedPopups);
        window.__neonVortex = { sim, scene3d, shotName };
        window.__shotReady = true;
      });
    });
  });
}

export function runGame(seed, initialCam, canvas) {
  const sim = createSimulation(seed);
  const scene3d = createScene3D(canvas, { shotMode: false });
  const audio = createAudio(false);

  if (initialCam) scene3d.setCameraMode(initialCam);

  const hud = createHud({
    onStart: () => {
      audio.unlock();
      sim.startNewGame();
      canvas.focus({ preventScroll: true });
    },
    onRestart: () => {
      audio.unlock();
      sim.startNewGame();
      canvas.focus({ preventScroll: true });
    },
    onCycleCamera: () => {
      audio.unlock();
      scene3d.cycleCamera();
      canvas.focus({ preventScroll: true });
    },
    onToggleAudio: () => {
      audio.toggleMute();
      canvas.focus({ preventScroll: true });
    },
    onToggleBgm: () => {
      audio.unlock();
      audio.toggleBgm();
      canvas.focus({ preventScroll: true });
    },
    onSfxVolume: (v) => {
      audio.unlock();
      audio.setSfxVolume(v);
    },
    onBgmVolume: (v) => {
      audio.unlock();
      audio.setBgmVolume(v);
    },
    onTogglePause: () => {
      audio.unlock();
      sim.togglePause();
      canvas.focus({ preventScroll: true });
    },
    onToggleFullscreen: () => {
      toggleFullscreen();
      canvas.focus({ preventScroll: true });
    },
  });

  let lastTs = performance.now();
  let accumulator = 0;
  let fpsSmooth = 60;
  let lastDrawCalls = 96;

  function flushAudio() {
    const sounds = sim.drainAudioQueue();
    for (const s of sounds) {
      audio.playSound(s.id, s.extra);
    }
  }

  const input = createInput(canvas, {
    onUserGesture: () => audio.unlock(),
    onBlurPause: () => sim.pauseGame(),
    onFlipperPress: () => {
      // Zero-frame response: step physics & fire solenoid SFX immediately on click/key press
      if (sim.state.mode !== 'PLAYING' && sim.state.mode !== 'BALL_LOST') return;
      const snap = input.snapshot();
      sim.step(snap, PHYSICS.fixedDt);
      accumulator = Math.max(-PHYSICS.fixedDt, accumulator - PHYSICS.fixedDt);
      flushAudio();
    },
  }, false);

  input.bindTouchControl(hud.el.touchLeft, 'left');
  input.bindTouchControl(hud.el.touchRight, 'right');
  input.bindTouchControl(hud.el.touchLaunch, 'launch');

  const onResize = () => {
    scene3d.resize(window.innerWidth || 1280, window.innerHeight || 800);
  };
  window.addEventListener('resize', onResize);
  onResize();
  canvas.focus({ preventScroll: true });

  // Expose lightweight runtime inspection hooks for automated playtesting
  window.__neonVortex = {
    sim,
    scene3d,
    audio,
    setCamera: (id) => scene3d.setCameraMode(id),
    getState: () => ({
      mode: sim.state.mode,
      score: sim.scoring.state.score,
      best: sim.scoring.state.best,
      multiplier: sim.scoring.getMultiplier(),
      ballsRemaining: sim.scoring.state.ballsRemaining,
      ballInPlay: sim.plunger.state.ballInPlay,
      vortexStatus: sim.vortex.state.status,
      vortexOrbits: sim.vortex.state.orbits,
      camera: scene3d.getCameraInfo().id,
      muted: audio.isMuted(),
      audio: audio.getVolumes(),
      fps: Number(fpsSmooth.toFixed(1)),
      ballPos: {
        x: Number(sim.physics.ballBody.position.x.toFixed(3)),
        y: Number(sim.physics.ballBody.position.y.toFixed(3)),
        z: Number(sim.physics.ballBody.position.z.toFixed(3)),
      },
    }),
  };

  function frame(now) {
    const rawDt = Math.min(0.1, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    fpsSmooth = fpsSmooth * 0.92 + (1 / rawDt) * 0.08;

    const snap = input.snapshot();
    if (snap.cameraPressed) scene3d.cycleCamera();
    if (snap.mutePressed) audio.toggleMute();

    accumulator += rawDt;
    const stepDt = PHYSICS.fixedDt;
    let steps = 0;
    const maxSteps = 4;

    if (accumulator >= stepDt) {
      while (accumulator >= stepDt && steps < maxSteps) {
        const stepInput = steps === 0 ? snap : {
          leftFlipper: snap.leftFlipper,
          rightFlipper: snap.rightFlipper,
          launchHeld: snap.launchHeld,
          startPressed: false,
          pausePressed: false,
          restartPressed: false,
        };
        sim.step(stepInput, stepDt);
        accumulator -= stepDt;
        steps++;
      }
    } else if (snap.startPressed || snap.pausePressed || snap.restartPressed || snap.leftFlipPressed || snap.rightFlipPressed) {
      sim.step(snap, stepDt);
    }

    // Play queued procedural WebAudio SFX & toggle synthwave BGM
    flushAudio();
    audio.setBgmActive(sim.state.mode === 'PLAYING');

    // Sync 3D meshes & render via Bloom + SMAA EffectComposer
    const renderStats = scene3d.syncAndRender(sim, rawDt, false);
    lastDrawCalls = renderStats.drawCalls;

    hud.update(
      sim,
      scene3d.getCameraInfo(),
      audio.getVolumes(),
      { fps: fpsSmooth, drawCalls: lastDrawCalls },
      renderStats.projectedPopups,
    );

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

const canvas = document.getElementById('game-canvas');
const { shot, seed, cam } = parseParams();
if (shot) {
  runShot(shot, seed, canvas);
} else {
  runGame(seed, cam, canvas);
}
