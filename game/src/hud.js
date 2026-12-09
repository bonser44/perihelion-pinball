// DOM Heads-Up Display, 3D-projected floating score popups, Plunger Skill-Shot meter,
// Vortex status indicator, telemetry card, and Title/Pause/Ball-Lost/Game-Over overlays.
import { BRAND, PHYSICS, SCORE } from './config.js';
import { formatScore } from './scoring.js';

export function createHud(callbacks = {}) {
  const el = {
    score: document.getElementById('hud-score'),
    jackpot: document.getElementById('hud-jackpot'),
    best: document.getElementById('hud-best'),
    comboBanner: document.getElementById('hud-combo-banner'),
    comboTitle: document.getElementById('hud-combo-title'),
    comboSub: document.getElementById('hud-combo-sub'),

    ballLabel: document.getElementById('hud-ball-label'),
    ballIcons: document.getElementById('hud-ball-icons'),
    multValue: document.getElementById('hud-mult-value'),

    vortexCard: document.getElementById('hud-vortex-card'),
    vortexTitle: document.getElementById('hud-vortex-title'),
    vortexStatus: document.getElementById('hud-vortex-status'),
    vortexOrbits: document.getElementById('hud-vortex-orbits'),
    vortexPips: document.getElementById('hud-vortex-pips'),
    vortexBankCallout: document.getElementById('hud-vortex-bank'),

    periCard: document.getElementById('hud-peri-card'),
    periText: document.getElementById('hud-peri-text'),
    periBar: document.getElementById('hud-peri-bar'),
    rushCard: document.getElementById('hud-rush-card'),
    rushText: document.getElementById('hud-rush-text'),
    rushBar: document.getElementById('hud-rush-bar'),
    rampComboRow: document.getElementById('hud-ramp-combo'),
    saverRow: document.getElementById('hud-ball-saver'),

    plungerMeter: document.getElementById('hud-plunger-meter'),
    plungerFill: document.getElementById('hud-plunger-fill'),
    plungerTag: document.getElementById('hud-plunger-tag'),

    perfFps: document.getElementById('perf-fps'),
    perfDraws: document.getElementById('perf-draws'),

    btnCam: document.getElementById('btn-cam'),
    btnAudio: document.getElementById('btn-audio'),
    btnPause: document.getElementById('btn-pause'),
    btnFullscreen: document.getElementById('btn-fullscreen'),

    touchLeft: document.getElementById('btn-flip-left'),
    touchRight: document.getElementById('btn-flip-right'),
    touchLaunch: document.getElementById('btn-launch'),

    popupsLayer: document.getElementById('floating-popups'),

    overlayTitle: document.getElementById('overlay-title'),
    titleHook: document.getElementById('title-hook'),
    titleInventory: document.getElementById('title-inventory'),
    btnPlay: document.getElementById('btn-play'),

    overlayPause: document.getElementById('overlay-pause'),
    pauseInventory: document.getElementById('pause-inventory'),
    btnPauseAudio: document.getElementById('btn-pause-audio'),
    btnPauseBgm: document.getElementById('btn-pause-bgm'),
    sliderSfx: document.getElementById('slider-sfx'),
    sliderBgm: document.getElementById('slider-bgm'),
    valSfx: document.getElementById('val-sfx'),
    valBgm: document.getElementById('val-bgm'),
    btnResume: document.getElementById('btn-resume'),
    btnRestartPause: document.getElementById('btn-restart-pause'),

    overlayBallLost: document.getElementById('overlay-ball-lost'),
    ballLostBonus: document.getElementById('ball-lost-bonus'),

    overlayOver: document.getElementById('overlay-over'),
    overScore: document.getElementById('over-score'),
    overBest: document.getElementById('over-best'),
    overNewBest: document.getElementById('over-new-best'),
    btnPlayAgain: document.getElementById('btn-play-again'),
  };

  // Populate authoritative hook & numbered inventory strings
  if (el.titleHook) el.titleHook.textContent = BRAND.hook;
  if (el.titleInventory) el.titleInventory.textContent = BRAND.inventory;
  if (el.pauseInventory) el.pauseInventory.textContent = BRAND.inventory;

  // Bind UI buttons
  if (el.btnCam && callbacks.onCycleCamera) {
    el.btnCam.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onCycleCamera(); });
  }
  if (el.btnAudio && callbacks.onToggleAudio) {
    el.btnAudio.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onToggleAudio(); });
  }
  if (el.btnPause && callbacks.onTogglePause) {
    el.btnPause.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onTogglePause(); });
  }
  if (el.btnFullscreen && callbacks.onToggleFullscreen) {
    el.btnFullscreen.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onToggleFullscreen(); });
  }
  if (el.btnPlay && callbacks.onStart) {
    el.btnPlay.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onStart(); });
  }
  if (el.btnResume && callbacks.onTogglePause) {
    el.btnResume.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onTogglePause(); });
  }
  if (el.btnRestartPause && callbacks.onRestart) {
    el.btnRestartPause.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onRestart(); });
  }
  if (el.btnPauseAudio && callbacks.onToggleAudio) {
    el.btnPauseAudio.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onToggleAudio(); });
  }
  if (el.btnPauseBgm && callbacks.onToggleBgm) {
    el.btnPauseBgm.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onToggleBgm(); });
  }
  if (el.sliderSfx && callbacks.onSfxVolume) {
    el.sliderSfx.addEventListener('input', (e) => {
      e.stopPropagation();
      const pct = Number(e.target.value) || 0;
      if (el.valSfx) el.valSfx.textContent = `${pct}%`;
      callbacks.onSfxVolume(pct / 100);
    });
  }
  if (el.sliderBgm && callbacks.onBgmVolume) {
    el.sliderBgm.addEventListener('input', (e) => {
      e.stopPropagation();
      const pct = Number(e.target.value) || 0;
      if (el.valBgm) el.valBgm.textContent = `${pct}%`;
      callbacks.onBgmVolume(pct / 100);
    });
  }
  if (el.btnPlayAgain && callbacks.onStart) {
    el.btnPlayAgain.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onStart(); });
  }

  let lastBallIconKey = '';

  function renderBallIcons(remaining, total) {
    const key = `${remaining}/${total}`;
    if (key === lastBallIconKey || !el.ballIcons) return;
    lastBallIconKey = key;
    const count = Math.max(3, total);
    let html = '';
    for (let i = 0; i < count; i++) {
      const active = i < remaining;
      html += `<span class="ball-dot ${active ? 'active' : 'used'}"></span>`;
    }
    el.ballIcons.innerHTML = html;
  }

  function renderFloatingPopups(projectedPopups) {
    if (!el.popupsLayer) return;
    if (!projectedPopups || projectedPopups.length === 0) {
      if (el.popupsLayer.childElementCount > 0) el.popupsLayer.innerHTML = '';
      return;
    }
    const isNarrow = window.innerWidth <= 820;
    if (isNarrow) {
      // Dock mobile popups into the unobstructed band strictly below both side wings and above bottom controls
      let safeTop = 432;
      const wings = document.querySelectorAll('.wing');
      let maxWingBottom = 0;
      for (const w of wings) {
        const r = w.getBoundingClientRect();
        if (r.height > 0 && r.bottom > maxWingBottom) maxWingBottom = r.bottom;
      }
      const bottomBar = document.querySelector('.bottom-bar');
      const bottomLimit = bottomBar ? bottomBar.getBoundingClientRect().top - 64 : window.innerHeight - 160;
      if (maxWingBottom > 0) {
        safeTop = Math.min(Math.max(120, bottomLimit), Math.ceil(maxWingBottom) + 10);
      }
      el.popupsLayer.style.top = `${safeTop}px`;
      let html = '';
      for (let i = 0; i < projectedPopups.length; i++) {
        const p = projectedPopups[i];
        const cls = p.big ? 'float-popup big' : 'float-popup';
        html += `<div class="${cls}" style="color:${p.color};opacity:${p.alpha.toFixed(2)}">${p.text}</div>`;
      }
      el.popupsLayer.innerHTML = html;
      return;
    }
    if (el.popupsLayer.style.top) el.popupsLayer.style.top = '';
    // Keep floating popups clear of top header (y >= 16%) and bottom controls (y <= 85%)
    let html = '';
    for (let i = 0; i < projectedPopups.length; i++) {
      const p = projectedPopups[i];
      const clampedX = Math.max(24, Math.min(76, p.nx));
      const clampedY = Math.max(18, Math.min(82, p.ny));
      const cls = p.big ? 'float-popup big' : 'float-popup';
      html += `<div class="${cls}" style="left:${clampedX.toFixed(1)}%;top:${clampedY.toFixed(1)}%;color:${p.color};opacity:${p.alpha.toFixed(2)}">${p.text}</div>`;
    }
    el.popupsLayer.innerHTML = html;
  }

  function update(sim, cameraInfo, audioState, perf, projectedPopups) {
    const sc = sim.scoring.state;
    const vx = sim.vortex.state;
    const pl = sim.plunger.state;
    const mult = sim.scoring.getMultiplier();
    const mode = sim.state.mode;
    const muted = typeof audioState === 'object' && audioState !== null ? Boolean(audioState.muted) : Boolean(audioState);
    const bgmEnabled = typeof audioState === 'object' && audioState !== null ? Boolean(audioState.bgmEnabled) : true;

    // Main Top-Center Scoreboard
    if (el.score) el.score.textContent = formatScore(sc.score);
    if (el.jackpot) el.jackpot.textContent = formatScore(sc.jackpotValue);
    if (el.best) el.best.textContent = formatScore(sc.best);

    if (el.comboBanner) {
      const showBanner = sc.bannerTimer > 0 && sc.bannerText && mode !== 'TITLE' && mode !== 'GAME_OVER';
      el.comboBanner.classList.toggle('visible', Boolean(showBanner));
      if (showBanner) {
        el.comboTitle.textContent = sc.bannerText;
        el.comboSub.textContent = sc.bannerSub || '';
      }
    }

    // Left Wing: Balls, Multiplier, Central Vortex Status
    const ballDisplay = mode === 'GAME_OVER' ? 0 : sc.currentBall;
    if (el.ballLabel) el.ballLabel.textContent = `BALL ${ballDisplay}/${sc.totalBalls}`;
    renderBallIcons(mode === 'GAME_OVER' ? 0 : sc.ballsRemaining, sc.totalBalls);

    if (el.multValue) {
      el.multValue.textContent = `×${mult}`;
      el.multValue.className = 'mult-value ' + (mult >= 6 ? 'tier-gold' : (mult >= 2 ? 'tier-orange' : 'tier-base'));
    }

    // Central Vortex HUD Indicator ("VORTEX xN" + orbits + FEEDING / BANKED / OVERLOAD)
    const vortexMultShow = vx.status === 'BANKED' ? vx.lastBankMult : mult;
    if (el.vortexTitle) el.vortexTitle.textContent = `VORTEX ×${vortexMultShow}`;
    if (el.vortexStatus) {
      el.vortexStatus.textContent = vx.status;
      el.vortexStatus.className = `vortex-pill st-${vx.status.toLowerCase()}`;
    }
    if (el.vortexCard) {
      el.vortexCard.className = `hud-card vortex-card st-${vx.status.toLowerCase()}`;
    }
    const orbitShow = vx.status === 'BANKED' ? vx.lastBankOrbits : vx.orbits;
    if (el.vortexOrbits) {
      el.vortexOrbits.textContent = `ORBITS ${orbitShow}/5`;
    }
    if (el.vortexPips) {
      let pipHtml = '';
      for (let i = 0; i < 5; i++) {
        const lit = i < orbitShow;
        const danger = i === 4 ? 'danger' : '';
        pipHtml += `<span class="v-pip ${lit ? 'lit' : ''} ${danger}"></span>`;
      }
      el.vortexPips.innerHTML = pipHtml;
    }
    if (el.vortexBankCallout) {
      if (vx.status === 'BANKED') {
        el.vortexBankCallout.textContent = `BANKED ×${vx.lastBankMult}!`;
        el.vortexBankCallout.className = 'vortex-callout banked';
      } else if (vx.status === 'OVERLOAD') {
        el.vortexBankCallout.textContent = 'OVERLOAD! EJECT!';
        el.vortexBankCallout.className = 'vortex-callout overload';
      } else if (vx.status === 'FEEDING') {
        el.vortexBankCallout.textContent = vx.orbits >= 3 ? 'ESCAPE TO BANK!' : 'FEEDING ORBIT...';
        el.vortexBankCallout.className = 'vortex-callout feeding';
      } else {
        el.vortexBankCallout.textContent = '3 ORBITS BANK · 5 OVERLOAD';
        el.vortexBankCallout.className = 'vortex-callout idle';
      }
    }

    // Right Wing: Modes, Ramp Combo, Ball Saver, Plunger Skill Meter, Telemetry
    if (el.periCard) {
      const periOn = sc.perihelionTimer > 0;
      el.periCard.classList.toggle('active', periOn);
      el.periText.textContent = periOn ? `PERIHELION ×3 · ${sc.perihelionTimer.toFixed(1)}s` : 'LIGHT P · E · R';
      el.periBar.style.width = `${Math.min(100, (sc.perihelionTimer / SCORE.perihelionDuration) * 100).toFixed(1)}%`;
    }
    if (el.rushCard) {
      const rushOn = sc.orbitRushTimer > 0;
      el.rushCard.classList.toggle('active', rushOn);
      el.rushText.textContent = rushOn ? `ORBIT RUSH · ${sc.orbitRushTimer.toFixed(1)}s` : 'DROP BANK -> RUSH';
      el.rushBar.style.width = `${Math.min(100, (sc.orbitRushTimer / SCORE.orbitRushDuration) * 100).toFixed(1)}%`;
    }
    if (el.rampComboRow) {
      const hasRamp = sc.rampCombo > 0 && sc.rampComboTimer > 0;
      el.rampComboRow.textContent = hasRamp ? `RAMP COMBO ×${sc.rampCombo}` : 'RAMP READY (+1,500)';
      el.rampComboRow.classList.toggle('lit', hasRamp);
    }
    if (el.saverRow) {
      const saverOn = sim.ballguard.state.ballSaverTimer > 0;
      el.saverRow.textContent = saverOn ? `BALL SAVER ${sim.ballguard.state.ballSaverTimer.toFixed(1)}s` : 'BALL SAVER ARMED';
      el.saverRow.classList.toggle('lit', saverOn);
    }

    // Plunger Skill-Shot Meter (prominent when ball is waiting/charging in shooter lane)
    if (el.plungerMeter) {
      const showPlunger = mode === 'PLAYING' && (!pl.ballInPlay || pl.charge > 0.01);
      el.plungerMeter.classList.toggle('visible', showPlunger);
      if (showPlunger) {
        const pct = Math.min(100, Math.max(0, pl.charge * 100));
        el.plungerFill.style.height = `${pct.toFixed(1)}%`;
        const inSkill = pl.charge >= PHYSICS.skillBandMin && pl.charge <= PHYSICS.skillBandMax;
        el.plungerMeter.classList.toggle('skill-lit', inSkill);
        if (el.plungerTag) {
          el.plungerTag.textContent = inSkill ? 'SKILL SHOT BAND!' : (pl.charge > 0 ? 'RELEASE TO LAUNCH' : 'HOLD SPACE');
        }
      }
    }

    // Telemetry
    if (el.perfFps && perf) el.perfFps.textContent = String(Math.round(perf.fps));
    if (el.perfDraws && perf) el.perfDraws.textContent = String(perf.drawCalls);

    // Bottom Action Buttons & Pause Audio Controls
    if (el.btnCam && cameraInfo) el.btnCam.textContent = `CAM: ${cameraInfo.label}`;
    if (el.btnAudio) el.btnAudio.textContent = `AUDIO: ${muted ? 'OFF' : 'ON'}`;
    if (el.btnPauseAudio) el.btnPauseAudio.textContent = `AUDIO: ${muted ? 'OFF' : 'ON'}`;
    if (el.btnPauseBgm) el.btnPauseBgm.textContent = `BGM: ${bgmEnabled ? 'ON' : 'OFF'}`;
    if (el.btnPause) el.btnPause.textContent = mode === 'PAUSED' ? 'RESUME' : 'PAUSE';

    // Screen Overlays
    if (el.overlayTitle) el.overlayTitle.classList.toggle('visible', mode === 'TITLE');
    if (el.overlayPause) el.overlayPause.classList.toggle('visible', mode === 'PAUSED');
    if (el.overlayBallLost) {
      el.overlayBallLost.classList.toggle('visible', mode === 'BALL_LOST');
      if (mode === 'BALL_LOST' && el.ballLostBonus) {
        el.ballLostBonus.textContent = `BONUS +${formatScore(sc.lastEndOfBallBonus)}`;
      }
    }
    if (el.overlayOver) {
      el.overlayOver.classList.toggle('visible', mode === 'GAME_OVER');
      if (mode === 'GAME_OVER') {
        if (el.overScore) el.overScore.textContent = formatScore(sc.score);
        if (el.overBest) el.overBest.textContent = formatScore(sc.best);
        if (el.overNewBest) el.overNewBest.classList.toggle('visible', Boolean(sc.isNewBest));
      }
    }

    // Floating 3D-projected score popups (hidden during Title / Game Over)
    renderFloatingPopups((mode === 'PLAYING' || mode === 'BALL_LOST') ? projectedPopups : []);
  }

  return {
    el,
    update,
  };
}
