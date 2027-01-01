# SWEEP A RIVER

[![Competition](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![Rank](https://make.fun/badge/best-curling-game-20261228-2125/duborui117-jpg/sweep-a-river-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![Reward](https://make.fun/badge/best-curling-game-20261228-2125/duborui117-jpg/sweep-a-river-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

**SWEEP A RIVER — your brooms carve meltwater that pulls the stone home · 12 rinks · 96 ends · 1,536 river bends**

## The Law

Sweeping while a stone slides melts a wide, vivid blue **meltwater river channel** into the pebbled ice along the swept path:
- **Persistent river physics**: Carved rivers stay active for the entire end and fade slowly between ends. Inside a river, friction drops sharply, spin curl strengthens, and the channel centerline & current actively pull and steer stones around guards toward the button. On dry pebbled ice, drag is higher and curl is weaker.
- **Shared ice, double-edged currents**: Both Scarlet and Gold carve persistent channels — hijack your rival's river for a curved takeout, or watch an opposing cross-current betray a careless draw. Sweeping also extends and reshapes the meltwater channel ahead of your stone.
- **Real physics telemetry**: Whenever a meltwater channel steers a stone, a live `RIVER PULL +X.Xm` readout compares the stone's actual position against a parallel dry-ice baseline throw.

## How to Play

1. **Full 8-End Curling Matches** (plus Extra End on ties), 8 stones per team (16 throws per end), authentic hammer rotation (non-scoring team earns hammer; blank end keeps hammer), far hog-line rule, 5-rock Free Guard Zone protection, and brass-caliper house scoring.
2. **12-Rink Meltwater Tour**: Compete across 12 distinct clubs (`12 rinks · 96 ends · 1,536 deterministic river-bend states`), each with unique ice speed, curl strength, melt rate, river pull strength, and AI rival skip personality.
3. **First-second playable**: Move your mouse to aim your curling arc, adjust weight, and click or press `Space` to throw. **Hold `Space` or Left Mouse** while sliding to sweep with two brooms — melting a vivid blue river that carries and bends the stone!

## Controls

| Action | Control |
| :--- | :--- |
| **Aim** | Move Mouse over sheet, or `↑` / `↓` arrows |
| **Weight** | Mouse Wheel, `W` / `S`, or click/drag the Weight Gauge (`GUARD / DRAW / FREEZE / HIT / PEEL`) |
| **Turn (Curl)** | `A` / `←` (Out-Turn ↺) · `D` / `→` (In-Turn ↻) |
| **Throw Stone** | Left Click on sheet, `Space`, or `THROW ROCK` button |
| **Sweep & Carve River** | **Hold** `Space` or **Hold** Left Mouse while your stone slides |
| **Skip Decision Cards** | `1`, `2`, `3` (or click a tactical card to snap aim/weight/turn) |
| **12-Rink Selector** | `L` (or click the top-left Rink badge) |
| **Mute Audio** | `M` |
| **Restart End / Match** | `R` (restart end) · `Shift + R` (restart full match) |

## Screenshot Modes

Deterministic staged states for capture (via `shots.json`):
- `?shot=cover&seed=1` — Late End 6, wide blue S-curve river weaving around guards to the unobstructed button, Scarlet stone mid-river with two chunky sweepers, frothy brush trail, and live physics `RIVER PULL` readout.
- `?shot=takeout&seed=2` — Scarlet stone riding a curved blue river into a house takeout with target Gold rock flying out and meltwater splash burst.
- `?shot=house&seed=3` — End 5 scored (`+2 Scarlet`), brass caliper `#1/#2/#3` arcs radiating from the pin, both teams' persistent river channels visible on the ice.
- `?shot=score&seed=4` — Final End 8 tied `6–6` with Scarlet crouched in the hack holding hammer, predicted river-guided arc vs dry-ice baseline.

## Project Structure

```
game/
  index.html           Static offline entrypoint (zero build step, zero network requests)
  src/
    config.js          Sheet dimensions, river & physics constants, weight zones, palette & layout
    rng.js             Deterministic Mulberry32 PRNG & FNV-1a hashing
    campaign.js        12 rinks × 8 ends × 16 stones = 1,536 river-bend generator
    river.js           Meltwater river channels, sweep carving, pull field & between-end fade
    physics.js         2D curling slide, dry vs river friction/curl, pull telemetry & collisions
    rules.js           Full curling rules: 8 ends, hammer, hog line, 5-rock FGZ, calipers
    ai-skip.js         River-aware AI skip solver, AI river-carving sweeps & 1-3 Decision Cards
    audio.js           Procedural WebAudio rumble, meltwater glide, broom swish, clack & crowd
    input.js           Keyboard, mouse, gauge drag & canvas hit-testing controller
    render-sheet.js    Pebbled ice, headwaters, vivid blue rivers, granite stones, sweepers & calipers
    render-hud.js      Scoreboard grid, Consequence Banner, Weight Gauge, cards & 12-rink drawer
    shots.js           Deterministic ?shot=cover|takeout|house|score scene stager
    main.js            Real-time game loop, state machine & screenshot hook
```
