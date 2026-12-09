// Safe localStorage wrapper with in-memory fallback so storage-blocked browsers never throw.
import { STORAGE_KEYS } from './config.js';

let memBest = 0;
let memMute = false;

export function readBest() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.best);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    if (Number.isFinite(parsed) && parsed > memBest) memBest = parsed;
  } catch {
    // Storage disabled or headless sandbox: keep in-memory best
  }
  return memBest;
}

export function saveBest(score) {
  const val = Math.max(0, Math.floor(score));
  if (val > memBest) memBest = val;
  try {
    window.localStorage.setItem(STORAGE_KEYS.best, String(memBest));
  } catch {
    // Ignore write failures when storage is unavailable
  }
  return memBest;
}

export function readMute() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.mute);
    if (raw === '1' || raw === 'true') memMute = true;
    else if (raw === '0' || raw === 'false') memMute = false;
  } catch {
    // Ignore read failures
  }
  return memMute;
}

export function saveMute(muted) {
  memMute = Boolean(muted);
  try {
    window.localStorage.setItem(STORAGE_KEYS.mute, memMute ? '1' : '0');
  } catch {
    // Ignore write failures
  }
  return memMute;
}
