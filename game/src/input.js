// DOM pointer, wheel, and keyboard input controller for SWEEP A RIVER.

import { SHEET } from './config.js';

const PREVENT_SCROLL_KEYS = new Set([
  'Space',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

function clamp(val, lo, hi) {
  return val < lo ? lo : val > hi ? hi : val;
}

function hitTestTopmost(regions, x, y) {
  if (!regions || regions.length === 0) return null;
  for (let i = regions.length - 1; i >= 0; i--) {
    const box = regions[i];
    if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) {
      return box;
    }
  }
  return null;
}

function slotForCardKey(code) {
  switch (code) {
    case 'Digit1':
    case 'Numpad1':
      return 1;
    case 'Digit2':
    case 'Numpad2':
      return 2;
    case 'Digit3':
    case 'Numpad3':
      return 3;
    default:
      return 0;
  }
}

export function createInputController(canvas, callbacks) {
  const state = {
    x: 0,
    y: 0,
    onSheet: false,
    pointerDown: false,
    draggingWeight: false,
    mouseSweep: false,
    keySweep: false,
    hoveredRegion: null,
    heldKeys: new Set(),
  };

  function updateCanvasCoords(evt) {
    const bounds = canvas.getBoundingClientRect();
    state.x = evt.clientX - bounds.left;
    state.y = evt.clientY - bounds.top;
  }

  function applyWeightFromGauge(x, gaugeBox) {
    if (!gaugeBox) return;
    const ratio = (x - gaugeBox.x) / Math.max(1, gaugeBox.w);
    callbacks.onWeightSet(clamp(ratio, 0.05, 1));
  }

  function projectAimToSheet(x, y) {
    const layout = callbacks.getLayout();
    if (!layout) return;

    const inHoriz = x >= layout.sheetX && x <= layout.sheetX + layout.sheetW;
    const inVert = y >= layout.sheetY - 18 && y <= layout.sheetY + layout.sheetH + 18;
    state.onSheet = inHoriz && inVert;
    if (!state.onSheet) return;

    const wx = layout.screenToWorldX(x);
    const wy = layout.screenToWorldY(y);
    const dx = Math.max(4.5, wx - SHEET.HACK_X);
    const aim = clamp(Math.atan2(wy - SHEET.CENTER_Y, dx), SHEET.MIN_AIM_ANGLE, SHEET.MAX_AIM_ANGLE);
    callbacks.onAimChange(aim, wx, wy);
  }

  function activateHudRegion(region, x, evt) {
    switch (region.type) {
      case 'weight_gauge':
        state.draggingWeight = true;
        applyWeightFromGauge(x, region);
        return true;
      case 'turn_in':
        callbacks.onTurnSet(1);
        return true;
      case 'turn_out':
        callbacks.onTurnSet(-1);
        return true;
      case 'card':
        callbacks.onSelectCard(region.slot);
        return true;
      case 'toggle_rinks':
        callbacks.onToggleRinks();
        return true;
      case 'select_rink':
        callbacks.onSelectRink(region.rinkIndex);
        return true;
      case 'close_rinks':
        callbacks.onCloseRinks();
        return true;
      case 'toggle_mute':
        callbacks.onToggleMute();
        return true;
      case 'restart':
        callbacks.onRestart(evt.shiftKey);
        return true;
      case 'next_end':
        callbacks.onConfirmAdvance();
        return true;
      case 'throw_btn':
        if (callbacks.canAim()) callbacks.onThrow();
        return true;
      default:
        return false;
    }
  }

  function handlePointerMove(evt) {
    updateCanvasCoords(evt);
    const { x, y } = state;
    const regions = callbacks.getInteractiveRegions();
    state.hoveredRegion = hitTestTopmost(regions, x, y);

    if (state.hoveredRegion) {
      canvas.style.cursor = 'pointer';
    } else if (callbacks.canAim() && state.onSheet) {
      canvas.style.cursor = 'crosshair';
    } else {
      canvas.style.cursor = 'default';
    }

    if (state.draggingWeight) {
      const gauge = regions ? regions.find((item) => item.type === 'weight_gauge') : null;
      applyWeightFromGauge(x, gauge);
      return;
    }

    if (callbacks.canAim() && !callbacks.isDrawerOpen() && !state.hoveredRegion) {
      projectAimToSheet(x, y);
    }
  }

  function handlePointerDown(evt) {
    if (evt.button !== 0) return;
    callbacks.onFirstInteraction();
    updateCanvasCoords(evt);
    state.pointerDown = true;

    const hit = hitTestTopmost(callbacks.getInteractiveRegions(), state.x, state.y);
    if (hit && activateHudRegion(hit, state.x, evt)) return;

    if (callbacks.isDrawerOpen()) {
      callbacks.onCloseRinks();
    } else if (callbacks.canAdvancePhase()) {
      callbacks.onConfirmAdvance();
    } else if (callbacks.canSweep()) {
      state.mouseSweep = true;
    } else if (callbacks.canAim()) {
      projectAimToSheet(state.x, state.y);
      if (state.onSheet) callbacks.onThrow();
    }
  }

  function handlePointerUp() {
    state.pointerDown = false;
    state.draggingWeight = false;
    state.mouseSweep = false;
  }

  function handleWheel(evt) {
    evt.preventDefault();
    callbacks.onFirstInteraction();
    if (!callbacks.canAim() || callbacks.isDrawerOpen()) return;
    callbacks.onWeightDelta(evt.deltaY < 0 ? 0.035 : -0.035);
  }

  function handleAutoRepeat(code) {
    switch (code) {
      case 'KeyW':
        callbacks.onWeightDelta(0.018);
        break;
      case 'KeyS':
        callbacks.onWeightDelta(-0.018);
        break;
      case 'ArrowUp':
        callbacks.onAimDelta(-0.014);
        break;
      case 'ArrowDown':
        callbacks.onAimDelta(0.014);
        break;
      default:
        break;
    }
  }

  function handleKeyDown(evt) {
    callbacks.onFirstInteraction();
    const { code } = evt;
    if (PREVENT_SCROLL_KEYS.has(code)) evt.preventDefault();

    if (evt.repeat) {
      handleAutoRepeat(code);
      return;
    }
    state.heldKeys.add(code);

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

    const cardSlot = slotForCardKey(code);
    if (cardSlot > 0) {
      callbacks.onSelectCard(cardSlot);
      return;
    }

    switch (code) {
      case 'KeyA':
      case 'ArrowLeft':
        callbacks.onTurnSet(-1);
        break;
      case 'KeyD':
      case 'ArrowRight':
        callbacks.onTurnSet(1);
        break;
      case 'KeyW':
        callbacks.onWeightDelta(0.03);
        break;
      case 'KeyS':
        callbacks.onWeightDelta(-0.03);
        break;
      case 'ArrowUp':
        callbacks.onAimDelta(-0.018);
        break;
      case 'ArrowDown':
        callbacks.onAimDelta(0.018);
        break;
      case 'Space':
      case 'Enter':
        if (callbacks.canAdvancePhase()) callbacks.onConfirmAdvance();
        else if (callbacks.canSweep()) state.keySweep = true;
        else if (callbacks.canAim()) callbacks.onThrow();
        break;
      default:
        break;
    }
  }

  function handleKeyUp(evt) {
    state.heldKeys.delete(evt.code);
    if (evt.code === 'Space' || evt.code === 'Enter') {
      state.keySweep = false;
    }
  }

  const listeners = [
    [canvas, 'pointermove', handlePointerMove, undefined],
    [canvas, 'pointerdown', handlePointerDown, undefined],
    [window, 'pointerup', handlePointerUp, undefined],
    [canvas, 'wheel', handleWheel, { passive: false }],
    [window, 'keydown', handleKeyDown, undefined],
    [window, 'keyup', handleKeyUp, undefined],
  ];

  for (const [node, eventName, fn, opts] of listeners) {
    node.addEventListener(eventName, fn, opts);
  }

  return {
    isSweepingHeld: () => state.mouseSweep || state.keySweep,
    getHoveredTarget: () => state.hoveredRegion,
    resetSweep() {
      state.mouseSweep = false;
      state.keySweep = false;
    },
    destroy() {
      for (const [node, eventName, fn] of listeners) {
        node.removeEventListener(eventName, fn);
      }
    },
  };
}
