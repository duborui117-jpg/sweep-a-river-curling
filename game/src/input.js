// Keyboard & Mouse Input Controller:
// Handles sheet aiming, mouse-wheel & key weight adjustment, drag-to-adjust weight gauge,
// A/D & arrow turn toggles, click/Space throw, hold-Space/Mouse sweeping,
// 1-3 Decision Card selection, L rink drawer, M mute, R restart, and HUD hit-testing.

import { SHEET } from './config.js';

export function createInputController(canvas, callbacks) {
  const state = {
    mouseX: 0,
    mouseY: 0,
    pointerOnSheet: false,
    mouseDown: false,
    draggingGauge: false,
    sweepHeldMouse: false,
    sweepHeldKey: false,
    keysDown: new Set(),
    hoveredTarget: null,
  };

  function getCanvasCoords(evt) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: evt.clientX - rect.left,
      y: evt.clientY - rect.top,
    };
  }

  function hitTest(x, y, regions) {
    if (!regions) return null;
    for (let i = regions.length - 1; i >= 0; i--) {
      const r = regions[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
        return r;
      }
    }
    return null;
  }

  function updateAimFromPoint(x, y) {
    const layout = callbacks.getLayout();
    if (!layout) return;
    if (
      y >= layout.sheetY - 18 &&
      y <= layout.sheetY + layout.sheetH + 18 &&
      x >= layout.sheetX &&
      x <= layout.sheetX + layout.sheetW
    ) {
      state.pointerOnSheet = true;
      const wx = layout.screenToWorldX(x);
      const wy = layout.screenToWorldY(y);
      const dx = Math.max(4.5, wx - SHEET.HACK_X);
      const dy = wy - SHEET.CENTER_Y;
      const angle = Math.max(
        SHEET.MIN_AIM_ANGLE,
        Math.min(SHEET.MAX_AIM_ANGLE, Math.atan2(dy, dx))
      );
      callbacks.onAimChange(angle, wx, wy);
    } else {
      state.pointerOnSheet = false;
    }
  }

  function updateGaugeFromX(x, gaugeRect) {
    if (!gaugeRect) return;
    const norm = Math.max(0.05, Math.min(1.0, (x - gaugeRect.x) / Math.max(1, gaugeRect.w)));
    callbacks.onWeightSet(norm);
  }

  function onPointerMove(evt) {
    const { x, y } = getCanvasCoords(evt);
    state.mouseX = x;
    state.mouseY = y;

    const regions = callbacks.getInteractiveRegions();
    const hit = hitTest(x, y, regions);
    state.hoveredTarget = hit;
    canvas.style.cursor = hit
      ? 'pointer'
      : callbacks.canAim() && state.pointerOnSheet
        ? 'crosshair'
        : 'default';

    if (state.draggingGauge) {
      const gauge = regions.find((r) => r.type === 'weight_gauge');
      updateGaugeFromX(x, gauge);
      return;
    }

    if (callbacks.canAim() && !callbacks.isDrawerOpen() && !hit) {
      updateAimFromPoint(x, y);
    }
  }

  function onPointerDown(evt) {
    if (evt.button !== 0) return;
    callbacks.onFirstInteraction();
    const { x, y } = getCanvasCoords(evt);
    state.mouseX = x;
    state.mouseY = y;
    state.mouseDown = true;

    const regions = callbacks.getInteractiveRegions();
    const hit = hitTest(x, y, regions);

    if (hit) {
      if (hit.type === 'weight_gauge') {
        state.draggingGauge = true;
        updateGaugeFromX(x, hit);
        return;
      }
      if (hit.type === 'turn_in') {
        callbacks.onTurnSet(1);
        return;
      }
      if (hit.type === 'turn_out') {
        callbacks.onTurnSet(-1);
        return;
      }
      if (hit.type === 'card') {
        callbacks.onSelectCard(hit.slot);
        return;
      }
      if (hit.type === 'toggle_rinks') {
        callbacks.onToggleRinks();
        return;
      }
      if (hit.type === 'select_rink') {
        callbacks.onSelectRink(hit.rinkIndex);
        return;
      }
      if (hit.type === 'close_rinks') {
        callbacks.onCloseRinks();
        return;
      }
      if (hit.type === 'toggle_mute') {
        callbacks.onToggleMute();
        return;
      }
      if (hit.type === 'restart') {
        callbacks.onRestart(evt.shiftKey);
        return;
      }
      if (hit.type === 'next_end') {
        callbacks.onConfirmAdvance();
        return;
      }
      if (hit.type === 'throw_btn') {
        if (callbacks.canAim()) callbacks.onThrow();
        return;
      }
    }

    // If rink drawer is open and clicked outside it, close drawer.
    if (callbacks.isDrawerOpen()) {
      callbacks.onCloseRinks();
      return;
    }

    // If end scored or match over, clicking sheet advances.
    if (callbacks.canAdvancePhase()) {
      callbacks.onConfirmAdvance();
      return;
    }

    // If stone is sliding (player's stone), holding mouse activates sweeping!
    if (callbacks.canSweep()) {
      state.sweepHeldMouse = true;
      return;
    }

    // Otherwise if aiming on the sheet, update aim and throw!
    if (callbacks.canAim()) {
      updateAimFromPoint(x, y);
      if (state.pointerOnSheet) {
        callbacks.onThrow();
      }
    }
  }

  function onPointerUp() {
    state.mouseDown = false;
    state.draggingGauge = false;
    state.sweepHeldMouse = false;
  }

  function onWheel(evt) {
    evt.preventDefault();
    callbacks.onFirstInteraction();
    if (!callbacks.canAim() || callbacks.isDrawerOpen()) return;
    const delta = evt.deltaY < 0 ? 0.035 : -0.035;
    callbacks.onWeightDelta(delta);
  }

  function onKeyDown(evt) {
    callbacks.onFirstInteraction();
    const code = evt.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      evt.preventDefault();
    }

    if (evt.repeat) {
      // Allow holding W/S or ArrowUp/Down for smooth continuous weight/aim.
      if (code === 'KeyW') callbacks.onWeightDelta(0.018);
      if (code === 'KeyS') callbacks.onWeightDelta(-0.018);
      if (code === 'ArrowUp') callbacks.onAimDelta(-0.014);
      if (code === 'ArrowDown') callbacks.onAimDelta(0.014);
      return;
    }

    state.keysDown.add(code);

    if (code === 'KeyM') {
      callbacks.onToggleMute();
      return;
    }
    if (code === 'KeyL') {
      callbacks.onToggleRinks();
      return;
    }
    if (code === 'Escape' && callbacks.isDrawerOpen()) {
      callbacks.onCloseRinks();
      return;
    }
    if (code === 'KeyR') {
      callbacks.onRestart(evt.shiftKey);
      return;
    }

    if (callbacks.isDrawerOpen()) return;

    if (code === 'Digit1' || code === 'Numpad1') {
      callbacks.onSelectCard(1);
      return;
    }
    if (code === 'Digit2' || code === 'Numpad2') {
      callbacks.onSelectCard(2);
      return;
    }
    if (code === 'Digit3' || code === 'Numpad3') {
      callbacks.onSelectCard(3);
      return;
    }

    if (code === 'KeyA' || code === 'ArrowLeft') {
      callbacks.onTurnSet(-1);
      return;
    }
    if (code === 'KeyD' || code === 'ArrowRight') {
      callbacks.onTurnSet(1);
      return;
    }
    if (code === 'KeyW') {
      callbacks.onWeightDelta(0.03);
      return;
    }
    if (code === 'KeyS') {
      callbacks.onWeightDelta(-0.03);
      return;
    }
    if (code === 'ArrowUp') {
      callbacks.onAimDelta(-0.018);
      return;
    }
    if (code === 'ArrowDown') {
      callbacks.onAimDelta(0.018);
      return;
    }

    if (code === 'Space' || code === 'Enter') {
      if (callbacks.canAdvancePhase()) {
        callbacks.onConfirmAdvance();
      } else if (callbacks.canSweep()) {
        state.sweepHeldKey = true;
      } else if (callbacks.canAim()) {
        callbacks.onThrow();
      }
    }
  }

  function onKeyUp(evt) {
    const code = evt.code;
    state.keysDown.delete(code);
    if (code === 'Space' || code === 'Enter') {
      state.sweepHeldKey = false;
    }
  }

  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  return {
    isSweepingHeld() {
      return state.sweepHeldMouse || state.sweepHeldKey;
    },
    getHoveredTarget() {
      return state.hoveredTarget;
    },
    resetSweep() {
      state.sweepHeldMouse = false;
      state.sweepHeldKey = false;
    },
    destroy() {
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    },
  };
}
