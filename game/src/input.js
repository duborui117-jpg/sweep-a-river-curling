// Player input: pointer aiming, weight gauge, keyboard calls.
//
// The controller owns no game state. It translates raw DOM events into
// the callback vocabulary main.js supplies (aim, weight, turn, throw,
// sweep, cards, rink drawer, mute, restart) and answers three questions
// back: is sweep held, what is hovered, and reset/destroy for teardown.
//
// Priority on a click, highest first: HUD hit regions (gauge, cards,
// buttons) → close an open rink drawer → advance a finished phase →
// hold-to-sweep while a stone slides → aim-and-throw on the sheet.
// That ordering is what keeps a click on a card from also throwing.

import { SHEET } from './config.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Keys whose browser default (scrolling) must never fire mid-game.
const SWALLOW_DEFAULT = new Set([
  'Space',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

// Held-key auto-repeat only drives the continuous adjustments.
const REPEAT_ACTIONS = {
  KeyW: (cb) => cb.onWeightDelta(0.018),
  KeyS: (cb) => cb.onWeightDelta(-0.018),
  ArrowUp: (cb) => cb.onAimDelta(-0.014),
  ArrowDown: (cb) => cb.onAimDelta(0.014),
};

// Card slots by key code, top row and numpad alike.
const CARD_KEYS = {
  Digit1: 1,
  Numpad1: 1,
  Digit2: 2,
  Numpad2: 2,
  Digit3: 3,
  Numpad3: 3,
};

export function createInputController(canvas, callbacks) {
  const pointer = { x: 0, y: 0, onSheet: false, down: false };
  let draggingGauge = false;
  let sweepFromMouse = false;
  let sweepFromKey = false;
  let hovered = null;
  const keysDown = new Set();

  // HUD regions are registered back-to-front; the last one containing
  // the point is the topmost, so scan in reverse.
  function regionAt(x, y) {
    const regions = callbacks.getInteractiveRegions();
    if (!regions) return null;
    for (let i = regions.length - 1; i >= 0; i -= 1) {
      const r = regions[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
    }
    return null;
  }

  function canvasPoint(evt) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = evt.clientX - rect.left;
    pointer.y = evt.clientY - rect.top;
    return pointer;
  }

  /**
   * Convert a canvas point into an aim angle from the hack. Points a
   * little outside the sheet vertically still count (forgiving edges),
   * but horizontally the pointer must be over the ice.
   */
  function aimAt(x, y) {
    const layout = callbacks.getLayout();
    if (!layout) return;
    const withinX = x >= layout.sheetX && x <= layout.sheetX + layout.sheetW;
    const withinY =
      y >= layout.sheetY - 18 && y <= layout.sheetY + layout.sheetH + 18;
    pointer.onSheet = withinX && withinY;
    if (!pointer.onSheet) return;

    const worldX = layout.screenToWorldX(x);
    const worldY = layout.screenToWorldY(y);
    // Never aim backwards: the run from hack to target is floored.
    const run = Math.max(4.5, worldX - SHEET.HACK_X);
    const angle = clamp(
      Math.atan2(worldY - SHEET.CENTER_Y, run),
      SHEET.MIN_AIM_ANGLE,
      SHEET.MAX_AIM_ANGLE,
    );
    callbacks.onAimChange(angle, worldX, worldY);
  }

  function gaugeToWeight(x, gaugeRect) {
    if (!gaugeRect) return;
    const fraction = (x - gaugeRect.x) / Math.max(1, gaugeRect.w);
    callbacks.onWeightSet(clamp(fraction, 0.05, 1));
  }

  // What each HUD region does when clicked. Returning true means the
  // click is consumed; the gauge additionally starts a drag.
  const regionActions = {
    weight_gauge: (hit, x) => {
      draggingGauge = true;
      gaugeToWeight(x, hit);
    },
    turn_in: () => callbacks.onTurnSet(1),
    turn_out: () => callbacks.onTurnSet(-1),
    card: (hit) => callbacks.onSelectCard(hit.slot),
    toggle_rinks: () => callbacks.onToggleRinks(),
    select_rink: (hit) => callbacks.onSelectRink(hit.rinkIndex),
    close_rinks: () => callbacks.onCloseRinks(),
    toggle_mute: () => callbacks.onToggleMute(),
    restart: (hit, x, evt) => callbacks.onRestart(evt.shiftKey),
    next_end: () => callbacks.onConfirmAdvance(),
    throw_btn: () => {
      if (callbacks.canAim()) callbacks.onThrow();
    },
  };

  function onPointerMove(evt) {
    const { x, y } = canvasPoint(evt);
    hovered = regionAt(x, y);
    canvas.style.cursor = hovered
      ? 'pointer'
      : callbacks.canAim() && pointer.onSheet
        ? 'crosshair'
        : 'default';

    if (draggingGauge) {
      const gauge = callbacks
        .getInteractiveRegions()
        .find((r) => r.type === 'weight_gauge');
      gaugeToWeight(x, gauge);
      return;
    }
    if (callbacks.canAim() && !callbacks.isDrawerOpen() && !hovered) {
      aimAt(x, y);
    }
  }

  function onPointerDown(evt) {
    if (evt.button !== 0) return; // left button only
    callbacks.onFirstInteraction();
    const { x, y } = canvasPoint(evt);
    pointer.down = true;

    const hit = regionAt(x, y);
    if (hit && regionActions[hit.type]) {
      regionActions[hit.type](hit, x, evt);
      return;
    }
    if (callbacks.isDrawerOpen()) {
      callbacks.onCloseRinks();
    } else if (callbacks.canAdvancePhase()) {
      callbacks.onConfirmAdvance();
    } else if (callbacks.canSweep()) {
      sweepFromMouse = true; // hold to sweep until pointerup
    } else if (callbacks.canAim()) {
      aimAt(x, y);
      if (pointer.onSheet) callbacks.onThrow();
    }
  }

  function onPointerUp() {
    pointer.down = false;
    draggingGauge = false;
    sweepFromMouse = false;
  }

  function onWheel(evt) {
    evt.preventDefault();
    callbacks.onFirstInteraction();
    if (!callbacks.canAim() || callbacks.isDrawerOpen()) return;
    callbacks.onWeightDelta(evt.deltaY < 0 ? 0.035 : -0.035);
  }

  function onKeyDown(evt) {
    callbacks.onFirstInteraction();
    const { code } = evt;
    if (SWALLOW_DEFAULT.has(code)) evt.preventDefault();

    if (evt.repeat) {
      REPEAT_ACTIONS[code]?.(callbacks);
      return;
    }
    keysDown.add(code);

    // Global keys work even with the drawer open.
    if (code === 'KeyM') return callbacks.onToggleMute();
    if (code === 'KeyL') return callbacks.onToggleRinks();
    if (code === 'Escape' && callbacks.isDrawerOpen()) {
      return callbacks.onCloseRinks();
    }
    if (code === 'KeyR') return callbacks.onRestart(evt.shiftKey);
    if (callbacks.isDrawerOpen()) return undefined;

    if (code in CARD_KEYS) return callbacks.onSelectCard(CARD_KEYS[code]);
    if (code === 'KeyA' || code === 'ArrowLeft') return callbacks.onTurnSet(-1);
    if (code === 'KeyD' || code === 'ArrowRight') return callbacks.onTurnSet(1);
    if (code === 'KeyW') return callbacks.onWeightDelta(0.03);
    if (code === 'KeyS') return callbacks.onWeightDelta(-0.03);
    if (code === 'ArrowUp') return callbacks.onAimDelta(-0.018);
    if (code === 'ArrowDown') return callbacks.onAimDelta(0.018);

    if (code === 'Space' || code === 'Enter') {
      if (callbacks.canAdvancePhase()) callbacks.onConfirmAdvance();
      else if (callbacks.canSweep()) sweepFromKey = true;
      else if (callbacks.canAim()) callbacks.onThrow();
    }
    return undefined;
  }

  function onKeyUp(evt) {
    keysDown.delete(evt.code);
    if (evt.code === 'Space' || evt.code === 'Enter') sweepFromKey = false;
  }

  const bindings = [
    [canvas, 'pointermove', onPointerMove],
    [canvas, 'pointerdown', onPointerDown],
    [window, 'pointerup', onPointerUp],
    [canvas, 'wheel', onWheel, { passive: false }],
    [window, 'keydown', onKeyDown],
    [window, 'keyup', onKeyUp],
  ];
  for (const [target, type, handler, options] of bindings) {
    target.addEventListener(type, handler, options);
  }

  return {
    isSweepingHeld: () => sweepFromMouse || sweepFromKey,
    getHoveredTarget: () => hovered,
    resetSweep() {
      sweepFromMouse = false;
      sweepFromKey = false;
    },
    destroy() {
      for (const [target, type, handler] of bindings) {
        target.removeEventListener(type, handler);
      }
    },
  };
}
