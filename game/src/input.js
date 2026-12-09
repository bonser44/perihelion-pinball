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
    leftFlipLatched: false,
    rightFlipLatched: false,
  };

  // Cached canvas bounds to avoid forced synchronous layout reflow on every mouse click
  let cachedLeft = 0;
  let cachedWidth = Math.max(1, window.innerWidth || 1280);
  function refreshCanvasBounds() {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    cachedLeft = rect.left;
    cachedWidth = Math.max(1, rect.width || window.innerWidth || 1280);
  }
  refreshCanvasBounds();

  function releaseAll() {
    held.clear();
    touchState.left = false;
    touchState.right = false;
    touchState.launch = false;
    mouseLeftHeld = false;
    mouseRightHeld = false;
    mouseLaunchHeld = false;
    oneShot.leftFlipLatched = false;
    oneShot.rightFlipLatched = false;
  }

  function triggerFlipperPress(side) {
    if (side === 'left') oneShot.leftFlipLatched = true;
    else if (side === 'right') oneShot.rightFlipLatched = true;
    if (callbacks.onFlipperPress) callbacks.onFlipperPress(side);
  }

  function onKeyDown(e) {
    if (disabled) return;
    if (PREVENT_KEYS.has(e.code)) e.preventDefault();
    if (callbacks.onUserGesture) callbacks.onUserGesture();

    const wasHeld = held.has(e.code);
    held.add(e.code);
    if (e.repeat || wasHeld) return;

    if (e.code === 'KeyZ' || e.code === 'ArrowLeft') triggerFlipperPress('left');
    if (e.code === 'Slash' || e.code === 'ArrowRight') triggerFlipperPress('right');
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
    e.preventDefault();
    if (callbacks.onUserGesture) callbacks.onUserGesture();
    if (document.activeElement !== canvas) canvas.focus({ preventScroll: true });

    const nx = (e.clientX - cachedLeft) / cachedWidth;

    if (e.pointerType === 'touch') {
      if (nx > 0.78) touchState.launch = true;
      else if (nx < 0.5) {
        const fresh = !touchState.left;
        touchState.left = true;
        if (fresh) triggerFlipperPress('left');
      } else {
        const fresh = !touchState.right;
        touchState.right = true;
        if (fresh) triggerFlipperPress('right');
      }
      return;
    }

    if (e.button === 2) {
      const fresh = !mouseRightHeld;
      mouseRightHeld = true;
      if (fresh) triggerFlipperPress('right');
    } else if (e.button === 0) {
      if (nx > 0.80) {
        mouseLaunchHeld = true;
      } else {
        const fresh = !mouseLeftHeld;
        mouseLeftHeld = true;
        if (fresh) triggerFlipperPress('left');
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
    window.addEventListener('resize', refreshCanvasBounds, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('contextmenu', onContextMenu);
  }

  function bindTouchControl(el, key) {
    if (!el || disabled) return;
    const down = (e) => {
      e.preventDefault();
      if (callbacks.onUserGesture) callbacks.onUserGesture();
      const fresh = !touchState[key];
      touchState[key] = true;
      el.classList.add('active');
      if (fresh && (key === 'left' || key === 'right')) triggerFlipperPress(key);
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
      leftFlipper: held.has('KeyZ') || held.has('ArrowLeft') || mouseLeftHeld || touchState.left || oneShot.leftFlipLatched,
      rightFlipper: held.has('Slash') || held.has('ArrowRight') || mouseRightHeld || touchState.right || oneShot.rightFlipLatched,
      launchHeld: held.has('Space') || held.has('ArrowDown') || mouseLaunchHeld || touchState.launch,
      startPressed: oneShot.startPressed,
      pausePressed: oneShot.pausePressed,
      restartPressed: oneShot.restartPressed,
      cameraPressed: oneShot.cameraPressed,
      mutePressed: oneShot.mutePressed,
      leftFlipPressed: oneShot.leftFlipLatched,
      rightFlipPressed: oneShot.rightFlipLatched,
    };
    oneShot.startPressed = false;
    oneShot.pausePressed = false;
    oneShot.restartPressed = false;
    oneShot.cameraPressed = false;
    oneShot.mutePressed = false;
    oneShot.leftFlipLatched = false;
    oneShot.rightFlipLatched = false;
    return snap;
  }

  return {
    snapshot,
    bindTouchControl,
    releaseAll,
  };
}
