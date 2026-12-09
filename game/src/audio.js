// Procedural WebAudio synthesizer for Neon Vortex 3D Pinball:
// All 13 arcade SFX + toggleable ~118 BPM Synthwave BGM (bass, arpeggio, warm pad, kick/snare/hi-hat),
// independent SFX & BGM gain buses, auto-mute BGM on pause, strict silence when muted.
// Zero external audio files, zero network requests, safe no-op in headless/shot mode.
import { readMute, saveMute } from './storage.js';

export function createAudio(disabled = false) {
  let ctx = null;
  let master = null;
  let sfxGain = null;
  let bgmGain = null;
  let noiseBuffer = null;
  let muted = disabled ? true : readMute();
  let bgmEnabled = true;
  let sfxVolume = 0.92;
  let bgmVolume = 0.26;
  let bgmTimer = null;
  let bgmStep = 0;
  let bgmActive = false;

  const BASS_NOTES = [
    55.0, 55.0, 110.0, 55.0, 65.41, 65.41, 130.81, 65.41,
    73.42, 73.42, 146.83, 73.42, 65.41, 65.41, 82.41, 98.0,
  ];
  const ARP_NOTES = [
    220.0, 261.63, 329.63, 440.0, 329.63, 261.63, 220.0, 329.63,
    293.66, 349.23, 440.0, 523.25, 440.0, 349.23, 329.63, 293.66,
  ];
  const PAD_CHORDS = [
    [220.0, 261.63, 329.63], // Am
    [174.61, 220.0, 261.63], // F
  ];

  function applyBusGains() {
    if (!ctx || !master || !sfxGain || !bgmGain) return;
    const now = ctx.currentTime;
    master.gain.setValueAtTime(muted ? 0 : 0.36, now);
    sfxGain.gain.setValueAtTime(muted ? 0 : sfxVolume, now);
    bgmGain.gain.setValueAtTime((muted || !bgmEnabled || !bgmActive) ? 0 : bgmVolume, now);
  }

  function ensureContext() {
    if (disabled || muted) return false;
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.36;
        master.connect(ctx.destination);

        sfxGain = ctx.createGain();
        sfxGain.gain.value = sfxVolume;
        sfxGain.connect(master);

        bgmGain = ctx.createGain();
        bgmGain.gain.value = bgmEnabled && bgmActive ? bgmVolume : 0;
        bgmGain.connect(master);

        // Short white noise buffer for flipper clicks, plunger spring & synth snare/hi-hat
        const len = Math.floor(ctx.sampleRate * 0.25);
        noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = Math.random() * 2 - 1;
        }
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      applyBusGains();
      return true;
    } catch {
      return false;
    }
  }

  function tone(type, fStart, fEnd, dur, gainVal, delay = 0, targetBus = null) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, fStart), t0);
    if (fEnd !== fStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), t0 + dur);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gainVal, t0 + Math.min(0.012, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(targetBus || sfxGain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function padNote(freq, dur, gainVal, delay = 0) {
    if (!ctx || !bgmGain) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t0);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(760, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gainVal, t0 + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(filter);
    filter.connect(g);
    g.connect(bgmGain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  function noiseBurst(dur, gainVal, filterHz = 1200, delay = 0, targetBus = null, filterType = 'highpass') {
    if (!ctx || !noiseBuffer) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterHz, t0);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gainVal, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(targetBus || sfxGain);
    src.start(t0);
    src.stop(t0 + dur + 0.01);
  }

  function tickBgm() {
    if (disabled || muted || !bgmEnabled || !bgmActive || !ctx || ctx.state !== 'running') return;
    const step = bgmStep % 16;
    bgmStep++;
    // Driving synthwave sawtooth bass
    tone('sawtooth', BASS_NOTES[step], BASS_NOTES[step] * 0.99, 0.11, 0.24, 0, bgmGain);
    // Shimmering neon triangle arpeggio
    if (step % 2 === 0) {
      tone('triangle', ARP_NOTES[step], ARP_NOTES[step], 0.16, 0.14, 0, bgmGain);
    }
    // Warm filtered retrowave synth pad chord every 8 steps
    if (step === 0 || step === 8) {
      const chord = PAD_CHORDS[step === 0 ? 0 : 1];
      for (const f of chord) padNote(f, 0.92, 0.055);
    }
    // Synthesized drums: punchy kick (0,4,8,12), crisp snare (4,12), offbeat hi-hat
    if (step % 4 === 0) {
      tone('sine', 120, 38, 0.11, 0.36, 0, bgmGain);
    }
    if (step === 4 || step === 12) {
      tone('triangle', 190, 92, 0.075, 0.16, 0, bgmGain);
      noiseBurst(0.085, 0.16, 1750, 0, bgmGain, 'bandpass');
    }
    if (step % 2 === 1) {
      noiseBurst(0.032, 0.07, 5200, 0, bgmGain, 'highpass');
    }
  }

  function startBgmLoop() {
    if (disabled || bgmTimer !== null) return;
    bgmTimer = window.setInterval(tickBgm, 127); // ~118 BPM 16th-note pulse
  }

  function setBgmActive(active) {
    bgmActive = Boolean(active);
    applyBusGains();
    if (bgmActive && bgmEnabled && !muted && !disabled) {
      if (ensureContext()) startBgmLoop();
    }
  }

  function setBgmEnabled(enabled) {
    bgmEnabled = Boolean(enabled);
    applyBusGains();
    if (bgmEnabled && bgmActive && !muted && !disabled) {
      if (ensureContext()) startBgmLoop();
    }
    return bgmEnabled;
  }

  function toggleBgm() {
    return setBgmEnabled(!bgmEnabled);
  }

  function isBgmEnabled() {
    return bgmEnabled;
  }

  function setSfxVolume(v) {
    sfxVolume = Math.max(0, Math.min(1, Number(v) || 0));
    applyBusGains();
    return sfxVolume;
  }

  function setBgmVolume(v) {
    bgmVolume = Math.max(0, Math.min(1, Number(v) || 0));
    applyBusGains();
    return bgmVolume;
  }

  function getVolumes() {
    return { sfx: sfxVolume, bgm: bgmVolume, bgmEnabled, bgmActive, muted };
  }

  function unlock() {
    if (disabled || muted) return;
    if (ensureContext() && bgmActive && bgmEnabled) startBgmLoop();
  }

  function setMuted(nextMuted) {
    muted = disabled ? true : Boolean(nextMuted);
    if (!disabled) saveMute(muted);
    applyBusGains();
    if (!muted && bgmActive && bgmEnabled && ensureContext()) {
      startBgmLoop();
    }
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function isMuted() {
    return muted;
  }

  function playSound(id, extra = null) {
    if (disabled || muted) return;
    if (!ensureContext()) return;

    switch (id) {
      case 'flipperUp':
        // 1. Flipper solenoid snap-up: punchy low-end thump + crisp mechanical clack
        tone('sine', 195, 58, 0.075, 0.42);
        tone('triangle', 270, 96, 0.068, 0.36);
        noiseBurst(0.024, 0.28, 2200, 0, sfxGain, 'bandpass');
        noiseBurst(0.014, 0.20, 3600, 0, sfxGain, 'highpass');
        break;
      case 'flipperDown':
        // Crisp mechanical return stop
        tone('triangle', 110, 62, 0.048, 0.20);
        noiseBurst(0.014, 0.11, 1400, 0, sfxGain, 'bandpass');
        break;
      case 'flipperHit': {
        // Solid steel-ball-on-blade THWACK scaled by lever power (0.4..1.0)
        const pwr = Math.max(0.4, Math.min(1.0, Number(extra) || 0.75));
        tone('sine', 168 + pwr * 42, 48, 0.085, 0.36 + pwr * 0.14);
        tone('triangle', 420 + pwr * 180, 155, 0.055, 0.22 + pwr * 0.10);
        noiseBurst(0.026, 0.22 + pwr * 0.12, 2600 + pwr * 800, 0, sfxGain, 'bandpass');
        break;
      }
      case 'bumper': {
        // 2. Bumper: deep thunk + pitch rising per consecutive bumper combo
        const isObj = extra && typeof extra === 'object';
        const bid = isObj ? (Number(extra.id) || 0) : (Number(extra) || 0);
        const combo = isObj ? Math.max(1, Number(extra.combo) || 1) : 1;
        const bases = [440.0, 523.25, 622.25];
        const pitchMult = Math.pow(1.07, Math.min(combo - 1, 10));
        const f = (bases[bid] || 440.0) * pitchMult;
        tone('sine', 138 * Math.min(1.4, pitchMult), 48, 0.11, 0.34);
        tone('square', f, f * 1.38, 0.11, 0.22);
        tone('sine', f * 1.98, f * 1.08, 0.09, 0.15);
        break;
      }
      case 'slingshot':
        // 3. Slingshot: short electric zap
        tone('sawtooth', 360, 155, 0.088, 0.25);
        noiseBurst(0.024, 0.13, 2400);
        break;
      case 'rollover': {
        // 4. Rollover lane: ascending blip
        const freqs = [784, 988, 1175];
        const f = freqs[Number(extra) || 0] || 784;
        tone('sine', f, f * 1.09, 0.11, 0.22);
        break;
      }
      case 'target':
        // 5. Drop target: metallic clack/tok
        tone('square', 1046.5, 1318.5, 0.095, 0.22);
        noiseBurst(0.022, 0.12, 2800);
        break;
      case 'plungerPull': {
        // 6. Plunger pull: spring tension tick, pitch follows compression power (0..1)
        const charge = Math.max(0, Math.min(1, Number(extra) || 0));
        const f0 = 150 + charge * 280;
        tone('triangle', f0, f0 + 62, 0.055, 0.13);
        noiseBurst(0.018, 0.06, 1400 + charge * 1800, 0, sfxGain, 'bandpass');
        break;
      }
      case 'launch': {
        // 7. Plunger release: whoosh, intensity & pitch sweep scale with power
        const charge = Math.max(0.15, Math.min(1, Number(extra) || 0.7));
        const gain = 0.14 + charge * 0.18;
        noiseBurst(0.10 + charge * 0.09, gain * 0.85, 700 + charge * 900);
        tone('sine', 190 + charge * 90, 560 + charge * 560, 0.20 + charge * 0.12, gain);
        break;
      }
      case 'drain':
        // 8. Drain: descending tone
        tone('sawtooth', 390, 62, 0.72, 0.26);
        break;
      case 'jackpot':
        // 9. Jackpot 500,000: celebratory arpeggio fanfare
        [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) => {
          tone('sawtooth', f, f, 0.16, 0.22, i * 0.075);
          tone('sine', f * 2, f * 2, 0.14, 0.14, i * 0.075);
        });
        break;
      case 'combo': {
        // 10. Combo / announcement chime
        const tier = Math.min(6, Math.max(1, Number(extra) || 1));
        const scale = [523.25, 659.25, 783.99, 1046.5];
        scale.forEach((f, i) => {
          const fq = f * (1 + tier * 0.03);
          tone('sine', fq, fq * 1.02, 0.12, 0.22, i * 0.055);
        });
        break;
      }
      case 'tiltWarning':
        // 11. Tilt warning: harsh low dual-oscillator buzz (available; tilt HUD is display-only)
        tone('sawtooth', 108, 96, 0.28, 0.28);
        tone('square', 114, 101, 0.28, 0.20, 0.01);
        break;
      case 'ballSave':
        // 12. Ball save: upbeat 4-note rescue jingle
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          tone('triangle', f, f * 1.03, 0.13, 0.26, i * 0.065);
          tone('sine', f * 2, f * 2, 0.09, 0.11, i * 0.065);
        });
        break;
      case 'highScore':
        // 13. High score: bright 5-note victory jingle
        [587.33, 739.99, 880.0, 1174.66, 1479.98].forEach((f, i) => {
          tone('triangle', f, f * 1.01, 0.16, 0.24, i * 0.07);
          tone('sine', f * 1.5, f * 1.5, 0.11, 0.10, i * 0.07);
        });
        break;
      case 'rampEnter':
        tone('sine', 300, 1240, 0.38, 0.25);
        tone('triangle', 450, 1480, 0.32, 0.14, 0.04);
        break;
      case 'rampExit':
        tone('sine', 1568, 1760, 0.11, 0.24);
        break;
      case 'skillShot':
        [659.25, 783.99, 987.77, 1318.5].forEach((f, i) => {
          tone('sine', f, f, 0.09, 0.24, i * 0.07);
        });
        break;
      case 'modeStart':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          tone('square', f, f * 1.01, 0.11, 0.22, i * 0.07);
        });
        break;
      case 'vortexCapture':
        tone('sine', 240, 680, 0.24, 0.24);
        tone('triangle', 360, 880, 0.22, 0.16, 0.03);
        break;
      case 'vortexOrbit': {
        const orb = Math.max(1, Math.min(5, Number(extra) || 1));
        const base = 392 * Math.pow(1.18, orb);
        tone('sine', base, base * 1.32, 0.14, 0.26);
        tone('triangle', base * 1.5, base * 1.6, 0.10, 0.15, 0.02);
        break;
      }
      case 'vortexBank':
        [587.33, 739.99, 880, 1174.66].forEach((f, i) => {
          tone('triangle', f, f * 1.02, 0.16, 0.26, i * 0.06);
        });
        break;
      case 'vortexOverload':
        tone('sawtooth', 520, 110, 0.42, 0.30);
        tone('square', 340, 82, 0.38, 0.22, 0.05);
        break;
      case 'gameOver':
        [392, 329.63, 261.63, 196].forEach((f, i) => {
          tone('triangle', f, f * 0.98, 0.24, 0.26, i * 0.24);
        });
        break;
      default:
        break;
    }
  }

  return {
    unlock,
    playSound,
    setBgmActive,
    setBgmEnabled,
    toggleBgm,
    isBgmEnabled,
    setSfxVolume,
    setBgmVolume,
    getVolumes,
    setMuted,
    toggleMute,
    isMuted,
  };
}
