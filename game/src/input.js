// Unified keyboard, mouse, and mobile touch controller for Neon Vortex 3D Pinball.
// Supports Z / ArrowLeft (left flipper), Slash / ArrowRight (right flipper),
// Space / ArrowDown (plunger), C (camera), P / Escape (pause), R (restart), M (audio).

const PREVENT_KEYS = new Set([
  'Space', 'ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp',
  'Slash', 'KeyZ', 'KeyC', 'KeyP', 'KeyR', 'KeyM', 'Escape', 'Enter',
]);

export function createInput(canvas, callbacks = {}, disabled = false) {
  const held = new Set();
  const touchState = {
    left: false,
    right: false,
    launch: false,
  };
  const oneShot = {
    startPressed: false,
    pausePressed: false,
    restartPressed: false,
    cameraPressed: false,
    mutePressed: false,
  };

  function releaseAll() {
    held.clear();
    touchState.left = false;
    touchState.right = false;
    touchState.launch = false;
  }

  function onKeyDown(e) {
    if (disabled) return;
    if (PREVENT_KEYS.has(e.code)) e.preventDefault();
    if (callbacks.onUserGesture) callbacks.onUserGesture();

    held.add(e.code);
    if (e.repeat) return;

    if (e.code === 'Space' || e.code === 'Enter') oneShot.startPressed = true;
    if (e.code === 'KeyP' || e.code === 'Escape') oneShot.pausePressed = true;
    if (e.code === 'KeyR') oneShot.restartPressed = true;
    if (e.code === 'KeyC') oneShot.cameraPressed = true;
    if (e.code === 'KeyM') oneShot.mutePressed = true;
  }

  function onKeyUp(e) {
    if (disabled) return;
    held.delete(e.code);
  }

  function onBlur() {
    if (disabled) return;
    releaseAll();
    if (callbacks.onBlurPause) callbacks.onBlurPause();
  }

  function onVisibility() {
    if (disabled) return;
    if (document.hidden) {
      releaseAll();
      if (callbacks.onBlurPause) callbacks.onBlurPause();
    }
  }

  // Desktop mouse on canvas: left button = left flipper (or plunger if on far right), right button = right flipper
  let mouseLeftHeld = false;
  let mouseRightHeld = false;
  let mouseLaunchHeld = false;

  function onPointerDown(e) {
    if (disabled) return;
    if (e.target !== canvas) return;
    if (callbacks.onUserGesture) callbacks.onUserGesture();
    canvas.focus({ preventScroll: true });

    const rect = canvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width);

    if (e.pointerType === 'touch') {
      if (nx > 0.78) touchState.launch = true;
      else if (nx < 0.5) touchState.left = true;
      else touchState.right = true;
      return;
    }

    if (e.button === 2) {
      mouseRightHeld = true;
    } else if (e.button === 0) {
      if (nx > 0.80) {
        mouseLaunchHeld = true;
      } else {
        mouseLeftHeld = true;
      }
      oneShot.startPressed = true;
    }
  }

  function onPointerUp(e) {
    if (disabled) return;
    if (e.pointerType === 'touch') {
      touchState.left = false;
      touchState.right = false;
      touchState.launch = false;
      return;
    }
    if (e.button === 2) mouseRightHeld = false;
    else if (e.button === 0) {
      mouseLeftHeld = false;
      mouseLaunchHeld = false;
    }
  }

  function onContextMenu(e) {
    if (e.target === canvas) e.preventDefault();
  }

  if (!disabled) {
    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('contextmenu', onContextMenu);
  }

  function bindTouchControl(el, key) {
    if (!el || disabled) return;
    const down = (e) => {
      e.preventDefault();
      if (callbacks.onUserGesture) callbacks.onUserGesture();
      touchState[key] = true;
      el.classList.add('active');
    };
    const up = (e) => {
      e.preventDefault();
      touchState[key] = false;
      el.classList.remove('active');
    };
    el.addEventListener('pointerdown', down, { passive: false });
    el.addEventListener('pointerup', up, { passive: false });
    el.addEventListener('pointerleave', up, { passive: false });
    el.addEventListener('pointercancel', up, { passive: false });
  }

  function snapshot() {
    const snap = {
      leftFlipper: held.has('KeyZ') || held.has('ArrowLeft') || mouseLeftHeld || touchState.left,
      rightFlipper: held.has('Slash') || held.has('ArrowRight') || mouseRightHeld || touchState.right,
      launchHeld: held.has('Space') || held.has('ArrowDown') || mouseLaunchHeld || touchState.launch,
      startPressed: oneShot.startPressed,
      pausePressed: oneShot.pausePressed,
      restartPressed: oneShot.restartPressed,
      cameraPressed: oneShot.cameraPressed,
      mutePressed: oneShot.mutePressed,
    };
    oneShot.startPressed = false;
    oneShot.pausePressed = false;
    oneShot.restartPressed = false;
    oneShot.cameraPressed = false;
    oneShot.mutePressed = false;
    return snap;
  }

  return {
    snapshot,
    bindTouchControl,
    releaseAll,
  };
}
