// Top-Down Curling Sheet, Meltwater River, Sweepers & Action Renderer ("SWEEP A RIVER"):
// Bright pebbled glacial ice, deep navy venue boards & tiered seating silhouettes (no confetti),
// left delivery bay with meltwater spring sluice grates, oak-and-brass spare stone racks &
// fully in-frame thrower, organic carved blue meltwater river with icy frosted banks, foam edges &
// flow chevrons (translucent glaze over concentric regulation house rings so the target is ALWAYS
// crisp and unbroken!), chunky authentic granite curling stones with two-post short thick handles,
// large readable athletic sweepers with striding legs & angled brooms, bold broadcast callouts,
// and brass calipers.

import { PALETTE, RIVER_CONFIG, RULES_CONFIG, SHEET, TEAM_META, TEAMS } from './config.js';
import { createRng } from './rng.js';
import { getStoneSpeed } from './physics.js';
import { scoreHouse } from './rules.js';

const ORIGINAL_VENUES_SPONSORS = [
  ['NORTHWIND GRANITE CO.', 'BOREAL BROOMWORKS'],
  ['TIMBERLINE PEBBLE CO.', 'NORTHERN STONEWORKS'],
  ['HIGHLAND QUARRY GUILD', 'AILSA ICE WORKS'],
  ['SUPERIOR ICE FOUNDRY', 'COPPER PEBBLE CO.'],
  ['PRAIRIE CRISP ICEWORKS', 'SILVER BIRCH GRANITE'],
  ['FJORDLAND BROOMWORKS', 'ARCTIC STREAM STONE CO.'],
  ['SUMMIT PEBBLE GUILD', 'ALPINE GRANITE WORKS'],
  ['HOKKAIDO ICE WORKS', 'LANTERN STREAM SUPPLY'],
  ['ABERDEEN QUARRY GUILD', 'IRON PEBBLE FOUNDRY'],
  ['OULU CASCADE STONEWORKS', 'BOREAL CURLING GUILD'],
  ['ROCKY CREST GRANITE', 'GLACIER BROOMWORKS'],
  ['SVALBARD MELTWATER CO.', 'POLAR GRANITE GUILD'],
];

export function createSheetRenderer() {
  let cachedKey = '';
  let iceCanvas = null;
  let crowdCache = [];
  const graniteCache = new Map();

  function getStoneVisualDetails(stone) {
    const key = stone.grainSeed || stone.id || 1;
    if (graniteCache.has(key)) return graniteCache.get(key);
    const rng = createRng(key * 37 + 13);

    const speckles = [];
    for (let i = 0; i < 72; i++) {
      const a = rng.range(0, Math.PI * 2);
      const rad = Math.sqrt(rng.next()) * 0.94;
      speckles.push({
        x: Math.cos(a) * rad,
        y: Math.sin(a) * rad,
        r: rng.range(0.018, 0.048),
        shade: rng.pick([
          'rgba(244, 248, 250, 0.40)',
          'rgba(18, 24, 30, 0.52)',
          'rgba(196, 206, 214, 0.34)',
          'rgba(46, 54, 62, 0.44)',
          'rgba(132, 146, 158, 0.30)',
        ]),
      });
    }

    const details = { speckles };
    if (graniteCache.size > 160) graniteCache.clear();
    graniteCache.set(key, details);
    return details;
  }

  function ensureCache(layout, rink) {
    const key = `${rink.id}_${Math.round(layout.sheetW)}_${Math.round(layout.sheetH)}_${layout.standsH}`;
    if (key === cachedKey && iceCanvas) return;
    cachedKey = key;

    const w = Math.max(64, Math.round(layout.sheetW));
    const h = Math.max(64, Math.round(layout.sheetH));
    iceCanvas = document.createElement('canvas');
    iceCanvas.width = w;
    iceCanvas.height = h;
    const ictx = iceCanvas.getContext('2d');
    const rng = createRng(rink.seed * 17 + 91);

    // 1. Bright, crisp curling ice with subtle cool edge depth & broadcast center illumination.
    const bgGrad = ictx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0.0, '#cfe1ec');
    bgGrad.addColorStop(0.09, '#e3eff5');
    bgGrad.addColorStop(0.25, rink.iceTint || PALETTE.iceBase);
    bgGrad.addColorStop(0.5, '#f6f9fa');
    bgGrad.addColorStop(0.75, rink.iceTint || PALETTE.iceBase);
    bgGrad.addColorStop(0.91, '#e3eff5');
    bgGrad.addColorStop(1.0, '#cde0eb');
    ictx.fillStyle = bgGrad;
    ictx.fillRect(0, 0, w, h);

    // Overhead arena light reflections along the sheet.
    for (let i = 0; i < 6; i++) {
      const lx = (i + 0.45) * (w / 6);
      const ly = h * (i % 2 === 0 ? 0.28 : 0.72);
      const rad = ictx.createRadialGradient(lx, ly, 8, lx, ly, h * 0.40);
      rad.addColorStop(0, 'rgba(255, 255, 255, 0.36)');
      rad.addColorStop(0.5, 'rgba(252, 254, 255, 0.12)');
      rad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ictx.fillStyle = rad;
      ictx.fillRect(0, 0, w, h);
    }

    // Subtle groomed curling-lane scrape streaks down the ice.
    ictx.lineWidth = 1.1;
    for (let i = 0; i < 150; i++) {
      const x1 = rng.range(w * 0.02, w * 0.94);
      const len = rng.range(50, 250);
      const y1 = rng.range(10, h - 10);
      const drift = rng.range(-4.5, 4.5);
      ictx.strokeStyle = rng.chance(0.55)
        ? 'rgba(255, 255, 255, 0.36)'
        : 'rgba(116, 156, 182, 0.16)';
      ictx.beginPath();
      ictx.moveTo(x1, y1);
      ictx.quadraticCurveTo(x1 + len * 0.55, y1 + drift * 0.3, x1 + len, y1 + drift);
      ictx.stroke();
    }

    // Crisp pebbled curling ice grain droplets across the entire sheet.
    const pebbleCount = Math.min(5400, Math.floor((w * h) / 88));
    for (let i = 0; i < pebbleCount; i++) {
      const px = rng.range(2, w - 2);
      const py = rng.range(2, h - 2);
      const pr = rng.range(0.65, 1.5);
      ictx.fillStyle = rng.chance(0.56)
        ? 'rgba(255, 255, 255, 0.45)'
        : 'rgba(120, 160, 186, 0.22)';
      ictx.beginPath();
      ictx.arc(px, py, pr, 0, Math.PI * 2);
      ictx.fill();
    }

    const topEdge = ictx.createLinearGradient(0, 0, 0, 24);
    topEdge.addColorStop(0, 'rgba(32, 76, 108, 0.26)');
    topEdge.addColorStop(1, 'rgba(32, 76, 108, 0)');
    ictx.fillStyle = topEdge;
    ictx.fillRect(0, 0, w, 24);

    const botEdge = ictx.createLinearGradient(0, h, 0, h - 24);
    botEdge.addColorStop(0, 'rgba(32, 76, 108, 0.26)');
    botEdge.addColorStop(1, 'rgba(32, 76, 108, 0)');
    ictx.fillStyle = botEdge;
    ictx.fillRect(0, h - 24, w, 24);

    // Architectural tiered seating silhouettes (deep navy tones — ZERO confetti!).
    crowdCache = [];
    const crowdRng = createRng(rink.seed * 31 + 7);
    const mutedCoats = ['#102436', '#162f45', '#1d384f', '#122738', '#233c50', '#183044'];
    const seatSpacing = 19;
    const cols = Math.floor(layout.sheetW / seatSpacing);
    for (let side = 0; side < 2; side++) {
      for (let row = 0; row < 2; row++) {
        for (let i = 0; i < cols; i++) {
          if (i % 11 === 5) continue;
          if (crowdRng.chance(0.20)) continue;
          crowdCache.push({
            side,
            row,
            u: (i + 0.5 + (row === 1 ? 0.25 : 0)) / cols,
            coat: crowdRng.pick(mutedCoats),
            size: crowdRng.range(0.95, 1.12),
            phase: crowdRng.range(0, Math.PI * 2),
          });
        }
      }
    }
  }

  // Deep navy venue boards & tiered stadium seating silhouettes.
  function drawArenaAndStands(ctx, layout, match, timeSec, cheerPulse) {
    const rink = match.rink;
    const sponsors = ORIGINAL_VENUES_SPONSORS[rink.id % ORIGINAL_VENUES_SPONSORS.length];
    ctx.fillStyle = PALETTE.bgOuter;
    ctx.fillRect(0, layout.arenaTop, layout.width, layout.arenaH);

    const sx = layout.sheetX;
    const sy = layout.sheetY;
    const sw = layout.sheetW;
    const sh = layout.sheetH;
    const boardH = 19;

    const topStandY = layout.arenaTop;
    const topStandH = Math.max(12, sy - boardH - topStandY);
    const botStandY = sy + sh + boardH;
    const botStandH = Math.max(12, layout.arenaBottom - botStandY);

    const drawTieredStand = (yTop, stripH, isTop) => {
      const grad = ctx.createLinearGradient(0, yTop, 0, yTop + stripH);
      if (isTop) {
        grad.addColorStop(0, '#05101b');
        grad.addColorStop(0.55, '#0a1c2d');
        grad.addColorStop(1, '#112a40');
      } else {
        grad.addColorStop(0, '#112a40');
        grad.addColorStop(0.45, '#0a1c2d');
        grad.addColorStop(1, '#05101b');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, yTop, layout.width, stripH);

      ctx.strokeStyle = 'rgba(155, 200, 230, 0.14)';
      ctx.lineWidth = 1;
      for (let t = 1; t <= 2; t++) {
        const ry = yTop + (stripH * t) / 3;
        ctx.beginPath();
        ctx.moveTo(0, ry);
        ctx.lineTo(layout.width, ry);
        ctx.stroke();
      }

      const cols = Math.floor(sw / 19);
      for (let i = 5; i < cols; i += 11) {
        const ax = sx + ((i + 0.5) / cols) * sw;
        ctx.fillStyle = 'rgba(14, 34, 52, 0.9)';
        ctx.fillRect(ax - 7, yTop, 14, stripH);
        ctx.fillStyle = 'rgba(224, 171, 67, 0.30)';
        ctx.fillRect(ax - 4, yTop + stripH * 0.32, 8, 1.5);
        ctx.fillRect(ax - 4, yTop + stripH * 0.68, 8, 1.5);
      }

      ctx.fillStyle = 'rgba(190, 224, 244, 0.18)';
      ctx.fillRect(sx - 10, isTop ? yTop + stripH - 2 : yTop, sw + 20, 2);
    };

    drawTieredStand(topStandY, topStandH, true);
    drawTieredStand(botStandY, botStandH, false);

    for (let i = 0; i < crowdCache.length; i++) {
      const p = crowdCache[i];
      const cx = sx + p.u * sw;
      if (cx < 14 || cx > layout.width - 14) continue;
      const isFront = p.row === 1;
      const baseY =
        p.side === 0
          ? topStandY + topStandH * (isFront ? 0.72 : 0.32)
          : botStandY + botStandH * (isFront ? 0.28 : 0.68);
      const hop = cheerPulse > 0.01 ? Math.sin(timeSec * 8 + p.phase) * 1.8 * cheerPulse : 0;
      const r = (isFront ? 5.6 : 4.8) * p.size;

      ctx.fillStyle = p.coat;
      ctx.beginPath();
      ctx.ellipse(cx, baseY + hop, r * 1.48, r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();

      const headY = baseY + hop + (p.side === 0 ? 1.8 : -1.8);
      ctx.fillStyle = '#0a1724';
      ctx.beginPath();
      ctx.arc(cx, headY, r * 0.54, 0, Math.PI * 2);
      ctx.fill();
    }

    const drawDasherWall = (bx, by, bw, bh, isTop) => {
      const boardGrad = ctx.createLinearGradient(0, by, 0, by + bh);
      boardGrad.addColorStop(0, isTop ? '#091b2c' : rink.boardPrimary);
      boardGrad.addColorStop(0.5, rink.boardPrimary);
      boardGrad.addColorStop(1, isTop ? rink.boardPrimary : '#081826');
      ctx.fillStyle = boardGrad;
      ctx.fillRect(bx, by, bw, bh);

      ctx.fillStyle = 'rgba(220, 238, 248, 0.22)';
      ctx.fillRect(bx, isTop ? by : by + bh - 2, bw, 2);
      ctx.fillStyle = rink.boardAccent;
      ctx.fillRect(bx, isTop ? by + bh - 3 : by, bw, 3);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1;
      for (let k = 1; k < 8; k++) {
        const px = bx + (bw * k) / 8;
        ctx.beginPath();
        ctx.moveTo(px, by + 2);
        ctx.lineTo(px, by + bh - 2);
        ctx.stroke();
      }
    };

    drawDasherWall(sx - 10, sy - boardH, sw + 20, boardH, true);
    drawDasherWall(sx - 10, sy + sh, sw + 20, boardH, false);

    ctx.fillStyle = rink.boardPrimary;
    ctx.fillRect(sx - 10, sy - boardH, 10, sh + boardH * 2);
    ctx.fillRect(sx + sw, sy - boardH, 10, sh + boardH * 2);
    ctx.fillStyle = rink.boardAccent;
    ctx.fillRect(sx - 3, sy, 3, sh);
    ctx.fillRect(sx + sw, sy, 3, sh);

    const drawBoardPanel = (u, wFrac, text, y, isAccent = false) => {
      const pw = sw * wFrac;
      const px = sx + sw * u - pw * 0.5;
      const ph = boardH - 5;
      const py = y + 2;
      ctx.fillStyle = isAccent ? '#12314a' : '#0a1d2e';
      roundRect(ctx, px, py, pw, ph, 2.5);
      ctx.fill();
      ctx.strokeStyle = isAccent ? rink.boardAccent : 'rgba(160, 204, 232, 0.34)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = rink.boardAccent;
      ctx.fillRect(px + 3, py + 2.5, 3, ph - 5);
      ctx.fillRect(px + pw - 6, py + 2.5, 3, ph - 5);

      ctx.fillStyle = '#f2f5f7';
      ctx.font = '800 9.5px "Trebuchet MS", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, px + pw * 0.5, py + ph * 0.5 + 0.5);
    };

    ctx.save();
    drawBoardPanel(0.055, 0.10, `RINK ${rink.number}/12`, sy - boardH - 1, true);
    drawBoardPanel(0.945, 0.10, 'SHEET A', sy - boardH - 1, true);

    drawBoardPanel(0.125, 0.22, `${rink.name} · ${rink.city.toUpperCase()}`, sy + sh + 1.5, true);
    drawBoardPanel(0.375, 0.21, sponsors[1], sy + sh + 1.5, false);
    drawBoardPanel(0.625, 0.23, `SWEEP A RIVER · ${rink.iceTag} · MELT ${rink.meltRate.toFixed(2)}x`, sy + sh + 1.5, true);
    drawBoardPanel(0.875, 0.21, `SKIP: ${rink.skip.name.toUpperCase()}`, sy + sh + 1.5, false);
    ctx.restore();
  }

  // Oak-and-brass spare stone racks on the left end showing exact remaining granite stones.
  function drawSpareStoneRacks(ctx, layout, match) {
    const scale = layout.scale;
    const rackX = layout.worldToScreenX(1.05);
    const rackW = scale * 4.95;
    const rackH = scale * 1.76;

    const drawRack = (team, wyTop, isTop) => {
      const ry = layout.worldToScreenY(wyTop);
      const meta = TEAM_META[team];
      const rem = match.stonesRemaining[team];

      ctx.save();
      ctx.fillStyle = 'rgba(8, 22, 36, 0.24)';
      roundRect(ctx, rackX + 2.5, ry + 3, rackW, rackH, 6);
      ctx.fill();

      const trayGrad = ctx.createLinearGradient(rackX, ry, rackX, ry + rackH);
      trayGrad.addColorStop(0, '#142d42');
      trayGrad.addColorStop(1, '#0b1b29');
      ctx.fillStyle = trayGrad;
      roundRect(ctx, rackX, ry, rackW, rackH, 6);
      ctx.fill();
      ctx.strokeStyle = 'rgba(224, 171, 67, 0.78)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const headerH = rackH * 0.31;
      const headerY = isTop ? ry : ry + rackH - headerH;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.fillRect(rackX + 2, headerY + 1, rackW - 4, headerH - 1);

      ctx.fillStyle = meta.handleMain;
      roundRect(ctx, rackX + 5, headerY + 3, 7, headerH - 6, 2);
      ctx.fill();

      ctx.fillStyle = '#eff4f7';
      ctx.font = '800 9.5px "Trebuchet MS", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${meta.name} RACK`, rackX + 16, headerY + headerH * 0.5 + 0.5);
      ctx.textAlign = 'right';
      ctx.fillStyle = rem > 0 ? meta.handleHighlight : '#6e8a9c';
      ctx.fillText(`${rem} LEFT`, rackX + rackW - 7, headerY + headerH * 0.5 + 0.5);

      const slotsY = isTop ? ry + headerH + (rackH - headerH) * 0.5 : ry + (rackH - headerH) * 0.5;
      const slotSpacing = (rackW - 12) / 8;
      const sr = Math.min((rackH - headerH) * 0.38, slotSpacing * 0.43);
      for (let i = 0; i < 8; i++) {
        const cx = rackX + 6 + (i + 0.5) * slotSpacing;
        const cy = slotsY;
        if (i < rem) {
          ctx.fillStyle = 'rgba(4, 10, 16, 0.55)';
          ctx.beginPath();
          ctx.arc(cx + 1, cy + 1.4, sr, 0, Math.PI * 2);
          ctx.fill();

          const gGrad = ctx.createRadialGradient(cx - sr * 0.3, cy - sr * 0.3, 1, cx, cy, sr);
          gGrad.addColorStop(0, '#9faab4');
          gGrad.addColorStop(0.65, '#55606a');
          gGrad.addColorStop(1, '#2c343b');
          ctx.fillStyle = gGrad;
          ctx.beginPath();
          ctx.arc(cx, cy, sr, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = meta.handleMain;
          roundRect(ctx, cx - sr * 0.46, cy - sr * 0.22, sr * 0.92, sr * 0.44, sr * 0.2);
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
          ctx.beginPath();
          ctx.arc(cx, cy, sr * 0.68, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(130, 168, 190, 0.22)';
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
      }
      ctx.restore();
    };

    drawRack(TEAMS.PLAYER, -SHEET.HALF_WIDTH + 0.22, true);
    drawRack(TEAMS.RIVAL, SHEET.HALF_WIDTH - 1.98, false);
  }

  // Left-half richness: sleek Meltwater Spring sluice grates along left wall, clean Delivery Bay,
  // and top/bottom wing venue strips (ZERO faint grey logo circle, ZERO tiny clutter text!).
  function drawHeadwatersAndSheetArt(ctx, layout, match) {
    const scale = layout.scale;
    const rink = match.rink;
    const sponsors = ORIGINAL_VENUES_SPONSORS[rink.id % ORIGINAL_VENUES_SPONSORS.length];
    const teeY = layout.worldToScreenY(0);

    ctx.save();

    // 1. Sleek Meltwater Spring sluice strip flush against left wall (leaves generous clearance for thrower!)
    const basinX = layout.sheetX;
    const basinW = scale * 0.68;
    const basinGrad = ctx.createLinearGradient(basinX, 0, basinX + basinW, 0);
    basinGrad.addColorStop(0, '#0a3a66');
    basinGrad.addColorStop(0.65, '#1572bd');
    basinGrad.addColorStop(1.0, 'rgba(76, 196, 255, 0)');
    ctx.fillStyle = basinGrad;
    ctx.fillRect(basinX, layout.sheetY, basinW, layout.sheetH);

    const grateYs = [-4.6, 0.0, 4.6];
    for (let i = 0; i < grateYs.length; i++) {
      const gy = layout.worldToScreenY(grateYs[i]);
      const gw = scale * 0.48;
      const gh = scale * (i === 1 ? 2.4 : 1.75);
      ctx.fillStyle = '#0c2336';
      roundRect(ctx, basinX + 2, gy - gh * 0.5, gw, gh, 3);
      ctx.fill();
      ctx.strokeStyle = '#e0ab43';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      const slots = i === 1 ? 6 : 4;
      for (let s = 0; s < slots; s++) {
        const sy = gy - gh * 0.36 + (gh * 0.72 * s) / (slots - 1);
        ctx.fillStyle = '#38bdf8';
        roundRect(ctx, basinX + 5, sy - 1.8, gw - 6, 3.6, 1.5);
        ctx.fill();
      }
    }

    // Subtle meltwater spring ripples radiating from left sluice
    ctx.strokeStyle = 'rgba(26, 138, 224, 0.20)';
    ctx.lineWidth = 1.5;
    for (let r = 1; r <= 3; r++) {
      ctx.beginPath();
      ctx.arc(basinX + scale * 0.3, teeY, scale * (1.2 + r * 0.85), -0.9, 0.9);
      ctx.stroke();
    }

    // 2. Clean Delivery Bay lane outline + directional arrows (minimal crisp text — zero noise!)
    const delivLeft = layout.worldToScreenX(1.25);
    const delivRight = layout.worldToScreenX(7.75);
    const delivTop = layout.worldToScreenY(-2.45);
    const delivBot = layout.worldToScreenY(2.45);

    ctx.fillStyle = 'rgba(18, 66, 104, 0.045)';
    roundRect(ctx, delivLeft, delivTop, delivRight - delivLeft, delivBot - delivTop, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(22, 68, 104, 0.26)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([7, 6]);
    roundRect(ctx, delivLeft, delivTop, delivRight - delivLeft, delivBot - delivTop, 8);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = 'rgba(20, 120, 198, 0.26)';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    for (let cx = 5.4; cx <= 7.2; cx += 0.9) {
      const px = layout.worldToScreenX(cx);
      for (const side of [-1, 1]) {
        const py = layout.worldToScreenY(side * 1.92);
        ctx.beginPath();
        ctx.moveTo(px - 5, py - 5);
        ctx.lineTo(px + 4, py);
        ctx.lineTo(px - 5, py + 5);
        ctx.stroke();
      }
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tagX = layout.worldToScreenX(4.55);
    ctx.fillStyle = 'rgba(16, 46, 72, 0.68)';
    ctx.font = `900 ${Math.round(scale * 0.45)}px "Trebuchet MS", system-ui, sans-serif`;
    ctx.fillText('DELIVERY BAY', tagX, layout.worldToScreenY(-3.55));

    // 3. Clean under-ice top/bottom wing venue strips (auto-fitted, zero overflow!)
    const midX = layout.worldToScreenX((SHEET.NEAR_HOG_X + SHEET.FAR_HOG_X) * 0.5);
    const stripW = scale * 8.1;
    const stripH = scale * 1.15;

    const drawWingStrip = (wy, text, accentColor) => {
      const sy = layout.worldToScreenY(wy);
      ctx.globalAlpha = 0.50;
      ctx.fillStyle = rink.boardPrimary;
      roundRect(ctx, midX - stripW * 0.5, sy - stripH * 0.5, stripW, stripH, 5);
      ctx.fill();
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.globalAlpha = 0.82;
      ctx.fillStyle = '#f2f7fa';
      let fSize = Math.round(scale * 0.34);
      ctx.font = `900 ${fSize}px "Trebuchet MS", system-ui, sans-serif`;
      while (ctx.measureText(text).width > stripW - 16 && fSize > 8) {
        fSize -= 0.5;
        ctx.font = `900 ${fSize}px "Trebuchet MS", system-ui, sans-serif`;
      }
      ctx.fillText(text, midX, sy + 0.5);
    };

    drawWingStrip(-6.78, sponsors[0], rink.boardAccent);
    drawWingStrip(6.78, `${rink.name} · ${rink.iceTag}`, '#38bdf8');

    ctx.globalAlpha = 0.40;
    ctx.strokeStyle = '#1b4a70';
    ctx.lineWidth = 1.5;
    for (let x = 9.5; x <= 29.5; x += 2.0) {
      const px = layout.worldToScreenX(x);
      ctx.beginPath();
      ctx.moveTo(px, layout.sheetY + 2);
      ctx.lineTo(px, layout.sheetY + 10);
      ctx.moveTo(px, layout.sheetY + layout.sheetH - 2);
      ctx.lineTo(px, layout.sheetY + layout.sheetH - 10);
      ctx.stroke();
    }

    ctx.restore();
  }

  // FIX #1: EXACT CONCENTRIC REGULATION CURLING HOUSE RINGS (12ft blue, 8ft white, 4ft red, white button)
  // All 4 rings share the exact center (teeX, teeY) with authentic Olympic proportions (12 : 8 : 4 : 1.3)!
  function drawHouseRings(ctx, layout, overlayMode = false) {
    const scale = layout.scale;
    const teeX = layout.worldToScreenX(SHEET.TEE_X);
    const teeY = layout.worldToScreenY(SHEET.CENTER_Y);

    const r12 = SHEET.HOUSE_12FT_R * scale;
    const r8 = SHEET.HOUSE_12FT_R * (8 / 12) * scale;
    const r4 = SHEET.HOUSE_12FT_R * (4.15 / 12) * scale;
    const rBtn = SHEET.HOUSE_12FT_R * (1.3 / 12) * scale;

    ctx.save();
    if (!overlayMode) {
      // Solid painted under-ice bullseye rings — bold, crisp, 100% concentric!
      ctx.beginPath();
      ctx.arc(teeX, teeY, r12, 0, Math.PI * 2);
      ctx.fillStyle = '#1d568c';
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = '#103457';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(teeX, teeY, r8, 0, Math.PI * 2);
      ctx.fillStyle = '#f6f9fb';
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = 'rgba(18, 48, 76, 0.42)';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(teeX, teeY, r4, 0, Math.PI * 2);
      ctx.fillStyle = '#cc2f40';
      ctx.fill();
      ctx.lineWidth = 2.0;
      ctx.strokeStyle = '#7d1924';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(teeX, teeY, rBtn, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#14324c';
      ctx.stroke();
    } else {
      // Crisp ring boundary reinforcement + bright button & pin crosshair drawn OVER translucent
      // meltwater glaze so the concentric target structure NEVER looks shifted, broken, or obscured!
      ctx.strokeStyle = 'rgba(16, 44, 72, 0.55)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(teeX, teeY, r12, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(teeX, teeY, r8, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(180, 28, 46, 0.82)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(teeX, teeY, r4, 0, Math.PI * 2);
      ctx.stroke();

      // Clean bright button & high-contrast dark crosshair pin
      ctx.beginPath();
      ctx.arc(teeX, teeY, rBtn, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
      ctx.fill();
      ctx.strokeStyle = '#122f47';
      ctx.lineWidth = 2.0;
      ctx.stroke();

      // Crisp Tee & Center crosshair through the button
      ctx.strokeStyle = '#0e263b';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(teeX - 10, teeY);
      ctx.lineTo(teeX + 10, teeY);
      ctx.moveTo(teeX, teeY - 10);
      ctx.lineTo(teeX, teeY + 10);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(teeX, teeY, Math.max(3.4, SHEET.PIN_R * scale), 0, Math.PI * 2);
      ctx.fillStyle = '#0e263b';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawIceAndMarkings(ctx, layout, match) {
    const sx = layout.sheetX;
    const sy = layout.sheetY;
    const sw = layout.sheetW;
    const sh = layout.sheetH;
    const scale = layout.scale;

    ctx.save();
    ctx.beginPath();
    ctx.rect(sx, sy, sw, sh);
    ctx.clip();

    ctx.drawImage(iceCanvas, sx, sy, sw, sh);
    drawHeadwatersAndSheetArt(ctx, layout, match);

    const fgzActive = match.throwsCompleted < RULES_CONFIG.FGZ_PROTECTED_THROWS;
    if (fgzActive) {
      const fgzLeft = layout.worldToScreenX(SHEET.FAR_HOG_X);
      const fgzRight = layout.worldToScreenX(SHEET.TEE_X - SHEET.HOUSE_12FT_R);
      ctx.fillStyle = 'rgba(26, 92, 142, 0.065)';
      ctx.fillRect(fgzLeft, sy, Math.max(0, fgzRight - fgzLeft), sh);
      ctx.fillStyle = 'rgba(20, 58, 88, 0.65)';
      ctx.font = '800 10px "Trebuchet MS", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        `FREE GUARD ZONE (${RULES_CONFIG.FGZ_PROTECTED_THROWS - match.throwsCompleted} LEFT)`,
        (fgzLeft + fgzRight) * 0.5 + scale * 0.4,
        sy + sh - 10
      );
    }

    // Solid concentric regulation house rings painted under the ice!
    drawHouseRings(ctx, layout, false);

    // Regulation Ice Lines
    const teeX = layout.worldToScreenX(SHEET.TEE_X);
    const teeY = layout.worldToScreenY(SHEET.CENTER_Y);
    const nearHogX = layout.worldToScreenX(SHEET.NEAR_HOG_X);
    const farHogX = layout.worldToScreenX(SHEET.FAR_HOG_X);
    const backLineX = layout.worldToScreenX(SHEET.BACK_LINE_X);
    const hackX = layout.worldToScreenX(SHEET.HACK_X);

    ctx.strokeStyle = 'rgba(22, 48, 70, 0.50)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(hackX, teeY);
    ctx.lineTo(backLineX, teeY);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(18, 42, 62, 0.66)';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(teeX, sy);
    ctx.lineTo(teeX, sy + sh);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(18, 42, 62, 0.74)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(backLineX, sy);
    ctx.lineTo(backLineX, sy + sh);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(176, 44, 60, 0.86)';
    ctx.lineWidth = Math.max(3.4, scale * 0.14);
    ctx.beginPath();
    ctx.moveTo(nearHogX, sy);
    ctx.lineTo(nearHogX, sy + sh);
    ctx.moveTo(farHogX, sy);
    ctx.lineTo(farHogX, sy + sh);
    ctx.stroke();

    ctx.font = '800 10px "Trebuchet MS", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(156, 36, 52, 0.88)';
    ctx.fillText('HOG', nearHogX + 18, sy + sh - 8);
    ctx.fillText('FAR HOG', farHogX - 28, sy + sh - 8);
    ctx.fillStyle = 'rgba(24, 50, 72, 0.82)';
    ctx.fillText('BACK', backLineX - 18, sy + sh - 8);

    // Hack rubber footholds
    const hackW = scale * 0.68;
    const hackH = scale * 0.40;
    const drawFootplate = (fy) => {
      ctx.fillStyle = '#1b2834';
      roundRect(ctx, hackX - hackW * 0.65, fy - hackH * 0.5, hackW, hackH, 3);
      ctx.fill();
      ctx.strokeStyle = '#7b99b0';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    };
    drawFootplate(teeY - scale * 0.46);
    drawFootplate(teeY + scale * 0.46);

    drawSpareStoneRacks(ctx, layout, match);
    ctx.restore();
  }

  // FIX #3 & #1: Organic Carved Meltwater River (~22% thinner, icy fractured banks + foam edges,
  // vivid sapphire/cerulean water + flow chevrons, drawn in 2 passes so over the house it renders
  // as a translucent wet meltwater glaze that NEVER obscures or distorts the concentric rings!).
  function renderRiverPass(ctx, layout, sortedChannels, timeSec, opacityMult) {
    const scale = layout.scale;

    for (let c = 0; c < sortedChannels.length; c++) {
      const ch = sortedChannels[c];
      const rawPts = ch.leadTip ? [...ch.points, ch.leadTip] : ch.points;
      if (!rawPts || rawPts.length < 2) continue;

      const strength = Math.max(0.18, Math.min(1.15, ch.strength || 1.0));
      const baseAlpha =
        ch.ageEnds > 0 ? Math.min(0.55, strength * 0.92) : Math.min(0.95, 0.74 + strength * 0.20);
      const alpha = baseAlpha * opacityMult;
      // Visually ~22% narrower than v3a (reads as a sleek carved river in ice, not a plastic slide!)
      const visW = (ch.baseWidth || RIVER_CONFIG.BASE_WIDTH) * 0.76 * scale;
      const teamMeta = TEAM_META[ch.team] || TEAM_META.scarlet;
      const seedOffset = (ch.id || 1) * 1.73;

      const pts = rawPts.map((p, idx) => {
        const frac = idx / Math.max(1, rawPts.length - 1);
        // Subtle organic icy bank variation (wider in bends, tapered smoothly at ends)
        const organicWave =
          1.0 +
          0.075 * Math.sin(idx * 1.15 + seedOffset) +
          0.045 * Math.cos(idx * 2.35 - seedOffset);
        const endTaper = 0.76 + 0.28 * Math.sin(Math.min(1, frac) * Math.PI);
        const halfW = visW * 0.5 * Math.max(0.68, Math.min(1.12, organicWave * endTaper));
        return {
          x: layout.worldToScreenX(p.x),
          y: layout.worldToScreenY(p.y),
          ux: p.ux ?? 1,
          uy: p.uy ?? 0,
          halfW,
        };
      });

      // Build organic closed river bank polygon (left bank forward, right bank backward)
      const traceBankPoly = (widthMult = 1.0, ox = 0, oy = 0) => {
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          const nx = -p.uy;
          const ny = p.ux;
          const x = p.x + nx * p.halfW * widthMult + ox;
          const y = p.y + ny * p.halfW * widthMult + oy;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        // Rounded river mouth cap
        const last = pts[pts.length - 1];
        const lastAng = Math.atan2(last.uy, last.ux);
        ctx.arc(
          last.x + ox,
          last.y + oy,
          last.halfW * widthMult,
          lastAng + Math.PI * 0.5,
          lastAng - Math.PI * 0.5,
          true
        );
        for (let i = pts.length - 1; i >= 0; i--) {
          const p = pts[i];
          const nx = -p.uy;
          const ny = p.ux;
          const x = p.x - nx * p.halfW * widthMult + ox;
          const y = p.y - ny * p.halfW * widthMult + oy;
          ctx.lineTo(x, y);
        }
        // Rounded headwaters cap
        const first = pts[0];
        const firstAng = Math.atan2(first.uy, first.ux);
        ctx.arc(
          first.x + ox,
          first.y + oy,
          first.halfW * widthMult,
          firstAng - Math.PI * 0.5,
          firstAng + Math.PI * 0.5,
          true
        );
        ctx.closePath();
      };

      // Layer 1: Outer translucent thawed wet-ice apron
      ctx.globalAlpha = alpha * 0.28;
      ctx.fillStyle = '#1484d8';
      traceBankPoly(1.30);
      ctx.fill();

      // Layer 2: Carved frosty crystalline ice-bank shelf (upper-left bright frost + lower-right recessed bevel!)
      ctx.globalAlpha = alpha * 0.88;
      ctx.fillStyle = '#e8f8ff';
      traceBankPoly(1.13, -1.6, -1.6);
      ctx.fill();

      ctx.globalAlpha = alpha * 0.72;
      ctx.fillStyle = '#073c6f';
      traceBankPoly(1.09, 1.8, 2.2);
      ctx.fill();

      // Layer 3: Deep sapphire carved meltwater trough
      ctx.globalAlpha = alpha * 0.92;
      ctx.fillStyle = '#0b5da8';
      traceBankPoly(1.0);
      ctx.fill();

      // Layer 4: Vivid cerulean mid-channel water
      ctx.globalAlpha = alpha * 0.94;
      ctx.fillStyle = '#1791e6';
      traceBankPoly(0.80);
      ctx.fill();

      // Layer 5: Luminous turquoise-cyan fast centerline stream
      ctx.globalAlpha = alpha * 0.84;
      ctx.fillStyle = '#3dc2ff';
      traceBankPoly(0.46, -0.5, -0.5);
      ctx.fill();

      // Layer 6: Frothy white-cyan icy foam bank lines & subtle crystalline ice-edge ticks!
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const side of [-1, 1]) {
        ctx.globalAlpha = alpha * 0.82;
        ctx.strokeStyle = '#e6f9ff';
        ctx.lineWidth = Math.max(1.8, visW * 0.032);
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          const nx = -p.uy;
          const ny = p.ux;
          const foamOff = side * p.halfW * 0.92;
          const fx = p.x + nx * foamOff;
          const fy = p.y + ny * foamOff;
          if (i === 0) ctx.moveTo(fx, fy);
          else ctx.lineTo(fx, fy);
        }
        ctx.stroke();

        // Crisp crystalline ice-shelf notch glints along outer bank
        ctx.globalAlpha = alpha * 0.65;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.3;
        for (let i = 2; i < pts.length - 2; i += 3) {
          const p = pts[i];
          const nx = -p.uy;
          const ny = p.ux;
          const bx = p.x + nx * side * p.halfW * 1.04;
          const by = p.y + ny * side * p.halfW * 1.04;
          ctx.beginPath();
          ctx.moveTo(bx - p.ux * 4, by - p.uy * 4);
          ctx.lineTo(bx + nx * side * 4.5 + p.ux * 2, by + ny * side * 4.5 + p.uy * 2);
          ctx.stroke();
        }
      }

      // Layer 7: Painterly organic water streamlines inside the channel
      ctx.globalAlpha = alpha * 0.60;
      ctx.strokeStyle = '#e4f9ff';
      ctx.lineWidth = Math.max(1.7, visW * 0.032);
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const nx = -p.uy;
        const ny = p.ux;
        const wave = Math.sin(i * 0.72 - timeSec * 4.0) * p.halfW * 0.20;
        const wx = p.x + nx * wave;
        const wy = p.y + ny * wave;
        if (i === 0) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.stroke();

      // Layer 8: Crisp directional current chevrons `»` showing meltwater pull direction!
      const chevStep = Math.max(4, Math.floor(pts.length / 7));
      for (let i = 3; i < pts.length - 2; i += chevStep) {
        const p = pts[i];
        const ang = Math.atan2(p.uy, p.ux);
        const chevR = Math.max(6.2, p.halfW * 0.34);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);
        ctx.globalAlpha = Math.min(0.92, alpha * 0.88 + 0.16);
        ctx.strokeStyle = '#f0fcff';
        ctx.lineWidth = Math.max(2.1, visW * 0.036);
        ctx.beginPath();
        ctx.moveTo(-chevR * 0.62, -chevR * 0.68);
        ctx.lineTo(chevR * 0.50, 0);
        ctx.lineTo(-chevR * 0.62, chevR * 0.68);
        ctx.stroke();
        ctx.restore();
      }

      // Subtle team-origin marker dot at headwaters
      if (ch.ageEnds === 0 && opacityMult > 0.7) {
        const head = pts[0];
        ctx.globalAlpha = 0.90;
        ctx.fillStyle = teamMeta.handleMain;
        ctx.beginPath();
        ctx.arc(head.x, head.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }
  }

  function drawRiverChannels(ctx, layout, riverChannels, timeSec) {
    if (!riverChannels || riverChannels.length === 0) return;
    const sorted = [...riverChannels].sort((a, b) => (a.strength || 0) - (b.strength || 0));
    const teeX = layout.worldToScreenX(SHEET.TEE_X);
    const teeY = layout.worldToScreenY(SHEET.CENTER_Y);
    const r12 = SHEET.HOUSE_12FT_R * layout.scale;

    // Pass 1: Outside the 12ft house circle -> full vivid carved blue river on bright pebbled ice!
    ctx.save();
    ctx.beginPath();
    ctx.rect(layout.sheetX, layout.sheetY, layout.sheetW, layout.sheetH);
    ctx.arc(teeX, teeY, r12, 0, Math.PI * 2, true);
    ctx.clip('evenodd');
    renderRiverPass(ctx, layout, sorted, timeSec, 1.0);
    ctx.restore();

    // Pass 2: Inside the 12ft house circle -> translucent glossy meltwater glaze so the concentric
    // blue/white/red/button regulation rings stay 100% vibrant, symmetrical, and readable!
    ctx.save();
    ctx.beginPath();
    ctx.rect(layout.sheetX, layout.sheetY, layout.sheetW, layout.sheetH);
    ctx.clip();
    ctx.beginPath();
    ctx.arc(teeX, teeY, r12, 0, Math.PI * 2);
    ctx.clip();
    renderRiverPass(ctx, layout, sorted, timeSec, 0.36);
    ctx.restore();
  }

  // Thick frothy brush trail inside the river (both active fresh sweeping & faded persistent trails!).
  function drawBrushTrails(ctx, layout, trails) {
    if (!trails || trails.length < 2) return;
    const scale = layout.scale;

    ctx.save();
    ctx.beginPath();
    ctx.rect(layout.sheetX, layout.sheetY, layout.sheetW, layout.sheetH);
    ctx.clip();

    const groups = new Map();
    for (let i = 0; i < trails.length; i++) {
      const seg = trails[i];
      if (!groups.has(seg.stoneId)) groups.set(seg.stoneId, []);
      groups.get(seg.stoneId).push(seg);
    }

    for (const segs of groups.values()) {
      if (segs.length < 2) continue;
      const n = segs.length;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (let i = 1; i < n; i++) {
        const t = i / (n - 1);
        const fade = Math.pow(t, 0.65);
        const a = segs[i - 1];
        const b = segs[i];
        const ax = layout.worldToScreenX(a.x);
        const ay = layout.worldToScreenY(a.y);
        const bx = layout.worldToScreenX(b.x);
        const by = layout.worldToScreenY(b.y);
        const alpha = b.alpha * (0.38 + 0.62 * fade);
        const wakeW = SHEET.BASE_STONE_R * scale * (0.56 + 0.72 * t);

        ctx.strokeStyle = `rgba(218, 249, 255, ${0.56 * alpha})`;
        ctx.lineWidth = wakeW;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 255, 255, ${0.84 * alpha})`;
        ctx.lineWidth = Math.max(2.6, wakeW * 0.30);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();
      }

      // Alternating white broom-scrub arcs & spray flecks along the brushed path
      for (let i = 2; i < n; i += 2) {
        const t = i / (n - 1);
        const s = segs[i];
        const px = layout.worldToScreenX(s.x);
        const py = layout.worldToScreenY(s.y);
        const nx = -s.uy;
        const ny = s.ux;
        const halfSpan = SHEET.BASE_STONE_R * scale * (0.34 + 0.36 * t);
        const sweepDir = i % 4 === 0 ? 1 : -1;
        const skew = sweepDir * scale * 0.18;
        const a = s.alpha * (0.35 + 0.65 * Math.pow(t, 0.75));

        ctx.strokeStyle = `rgba(255, 255, 255, ${0.88 * a})`;
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.moveTo(px - nx * halfSpan - s.ux * skew, py - ny * halfSpan - s.uy * skew);
        ctx.quadraticCurveTo(
          px + s.ux * scale * 0.14,
          py + s.uy * scale * 0.14,
          px + nx * halfSpan + s.ux * skew,
          py + ny * halfSpan + s.uy * skew
        );
        ctx.stroke();

        if (t > 0.18) {
          ctx.fillStyle = `rgba(235, 252, 255, ${0.90 * a})`;
          ctx.beginPath();
          ctx.arc(
            px + nx * halfSpan * 1.18 * sweepDir,
            py + ny * halfSpan * 1.18 * sweepDir,
            2.1,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      }
    }

    ctx.restore();
  }

  // Broadcast Shot-Rock distance circle & crisp readable #1 SHOT tag.
  function drawShotRockIndicator(ctx, layout, match, effects) {
    if (match.phase === 'end_scored') return;
    if (effects && effects.motionArrows && effects.motionArrows.length > 0) return;
    const resting = match.stones.filter((s) => s.inPlay && !s.isShooter && getStoneSpeed(s) < 0.25);
    if (resting.length === 0) return;

    const house = scoreHouse(resting);
    if (!house || !house.ranked || house.ranked.length === 0) return;
    const top = house.ranked[0];
    const scale = layout.scale;
    const teeX = layout.worldToScreenX(SHEET.TEE_X);
    const teeY = layout.worldToScreenY(SHEET.CENTER_Y);
    const sx = layout.worldToScreenX(top.stone.x);
    const sy = layout.worldToScreenY(top.stone.y);
    const distPx = Math.hypot(sx - teeX, sy - teeY);
    const meta = TEAM_META[top.team];

    ctx.save();
    ctx.beginPath();
    ctx.rect(layout.sheetX, layout.sheetY, layout.sheetW, layout.sheetH);
    ctx.clip();

    ctx.beginPath();
    ctx.arc(teeX, teeY, distPx, 0, Math.PI * 2);
    ctx.strokeStyle =
      top.team === TEAMS.RIVAL ? 'rgba(245, 200, 66, 0.65)' : 'rgba(244, 86, 100, 0.65)';
    ctx.lineWidth = 1.9;
    ctx.setLineDash([5, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    const sr = SHEET.BASE_STONE_R * scale;
    const tagY = Math.max(layout.sheetY + 22, sy - sr - 14);
    const tagText = `SHOT · ${top.feet.toFixed(1)}ft`;
    ctx.font = '900 11.5px "Trebuchet MS", system-ui, sans-serif';
    const tw = ctx.measureText(tagText).width + 16;
    const th = 20;

    ctx.fillStyle = 'rgba(8, 22, 36, 0.94)';
    roundRect(ctx, sx - tw * 0.5, tagY - th * 0.5, tw, th, 5);
    ctx.fill();
    ctx.strokeStyle = meta.handleMain;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = meta.handleHighlight;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tagText, sx, tagY + 0.5);

    ctx.restore();
  }

  // FIX #4: Chunky, unmistakable human athletic curler torso & prominent head (ZERO insect look!).
  function drawHumanCurlerUpperBody(ctx, figS, meta, headOffsetX = 0.24) {
    // Broad human athletic jacket torso (rounded trapezoid/shoulders, clean white raglan shoulder caps!)
    ctx.beginPath();
    ctx.ellipse(-figS * 0.04, 0, figS * 0.44, figS * 0.66, 0, 0, Math.PI * 2);
    const jGrad = ctx.createLinearGradient(-figS * 0.42, -figS * 0.58, figS * 0.42, figS * 0.58);
    jGrad.addColorStop(0, meta.handleHighlight);
    jGrad.addColorStop(0.45, meta.jersey);
    jGrad.addColorStop(1, meta.handleShadow);
    ctx.fillStyle = jGrad;
    ctx.fill();
    ctx.strokeStyle = '#0a1622';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Athletic shoulder patches (clean cream-white side shoulder accents — reads as sports jersey, NOT bug wings!)
    ctx.fillStyle = '#f4efe2';
    ctx.beginPath();
    ctx.ellipse(-figS * 0.02, -figS * 0.46, figS * 0.22, figS * 0.14, 0.15, 0, Math.PI * 2);
    ctx.ellipse(-figS * 0.02, figS * 0.46, figS * 0.22, figS * 0.14, -0.15, 0, Math.PI * 2);
    ctx.fill();

    // Dark athletic jacket collar & neck ring
    ctx.fillStyle = '#112030';
    ctx.beginPath();
    ctx.ellipse(figS * 0.10, 0, figS * 0.25, figS * 0.29, 0, 0, Math.PI * 2);
    ctx.fill();

    // Prominent, clearly readable human head: warm skin-tone face/brow facing forward + dark hair/toque!
    const hx = figS * headOffsetX;
    // Face & cheeks
    ctx.fillStyle = '#f2c7a2';
    ctx.beginPath();
    ctx.ellipse(hx + figS * 0.11, 0, figS * 0.26, figS * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2a1f18';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Natural dark hair / athletic knit toque covering back/crown of head (clear human head silhouette!)
    const capGrad = ctx.createRadialGradient(
      hx - figS * 0.06,
      -figS * 0.06,
      figS * 0.03,
      hx - figS * 0.02,
      0,
      figS * 0.28
    );
    capGrad.addColorStop(0, '#44586c');
    capGrad.addColorStop(0.55, '#1d2c3c');
    capGrad.addColorStop(1, '#0e1722');
    ctx.fillStyle = capGrad;
    ctx.beginPath();
    ctx.ellipse(hx - figS * 0.04, 0, figS * 0.26, figS * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#09121b';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Subtle knit cap brim highlight
    ctx.strokeStyle = 'rgba(244, 238, 224, 0.72)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(hx - figS * 0.03, 0, figS * 0.23, -1.05, 1.05);
    ctx.stroke();
  }

  // FIX #5: Fully in-frame crouched delivery curler in the hack (zero clipping at left edge!).
  function drawHackThrower(ctx, layout, team, aimAngle, turn) {
    const scale = layout.scale;
    const meta = TEAM_META[team] || TEAM_META.scarlet;
    const hx = layout.worldToScreenX(SHEET.HACK_X);
    const hy = layout.worldToScreenY(SHEET.CENTER_Y);
    const figS = scale * 1.22;

    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(aimAngle * 0.45);

    ctx.fillStyle = 'rgba(8, 22, 36, 0.26)';
    ctx.beginPath();
    ctx.ellipse(-scale * 0.96, scale * 0.14, scale * 1.38, scale * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();

    // Compact crouched curling lunge legs — trailing slider shoe stays safely inside sheet at x >= 1.55!
    ctx.fillStyle = '#182838';
    roundRect(ctx, -scale * 1.82, -scale * 0.20, scale * 1.10, scale * 0.38, 6);
    ctx.fill();
    roundRect(ctx, -scale * 1.24, -scale * 0.66, scale * 0.92, scale * 0.44, 6);
    ctx.fill();
    ctx.strokeStyle = '#0a141e';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // Crisp white curling slider shoe
    ctx.fillStyle = '#eef4f8';
    roundRect(ctx, -scale * 1.88, -scale * 0.16, scale * 0.22, scale * 0.30, 3);
    ctx.fill();

    // Stabilizer curling broom held firmly to the side
    ctx.strokeStyle = '#162432';
    ctx.lineWidth = Math.max(3.8, scale * 0.14);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-scale * 0.90, -scale * 0.48);
    ctx.lineTo(-scale * 0.30, -scale * 1.95);
    ctx.stroke();
    ctx.save();
    ctx.translate(-scale * 0.30, -scale * 1.95);
    ctx.rotate(0.30);
    ctx.fillStyle = '#132230';
    roundRect(ctx, -scale * 0.50, -scale * 0.18, scale * 1.00, scale * 0.36, 4);
    ctx.fill();
    ctx.fillStyle = meta.handleMain;
    roundRect(ctx, -scale * 0.40, -scale * 0.09, scale * 0.80, scale * 0.18, 2);
    ctx.fill();
    ctx.restore();

    // Thick delivery sleeve gripping stone handle
    ctx.strokeStyle = '#0c1824';
    ctx.lineWidth = Math.max(10.5, scale * 0.36);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-scale * 0.92, scale * 0.40);
    ctx.lineTo(-scale * 0.46, scale * 0.34);
    ctx.lineTo(-scale * 0.05, scale * 0.03);
    ctx.stroke();
    ctx.strokeStyle = meta.jersey;
    ctx.lineWidth = Math.max(7.8, scale * 0.28);
    ctx.stroke();

    // Support arm
    ctx.beginPath();
    ctx.moveTo(-scale * 0.94, -scale * 0.42);
    ctx.lineTo(-scale * 0.68, -scale * 0.88);
    ctx.stroke();

    ctx.fillStyle = '#14202b';
    ctx.beginPath();
    ctx.arc(-scale * 0.04, scale * 0.02, scale * 0.19, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(-scale * 0.96, 0);
    drawHumanCurlerUpperBody(ctx, figS, meta, 0.26);
    ctx.restore();

    ctx.restore();

    // Crisp turn-spin indicator arc around the stone in the hack
    const spinR = SHEET.BASE_STONE_R * scale * 1.48;
    ctx.save();
    ctx.strokeStyle = '#0f304a';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    if (turn > 0) ctx.arc(hx, hy, spinR, -0.82, 0.82, false);
    else ctx.arc(hx, hy, spinR, 0.82, -0.82, true);
    ctx.stroke();
    ctx.restore();
  }

  // Large readable follow-through thrower gliding past the hack watching their shot!
  function drawFollowThroughThrower(ctx, layout, shooter) {
    if (!shooter || !shooter.inPlay || shooter.x < SHEET.NEAR_HOG_X + 0.8) return;
    const scale = layout.scale;
    const meta = TEAM_META[shooter.team] || TEAM_META.scarlet;
    const glideX = Math.min(SHEET.NEAR_HOG_X - 1.45, SHEET.HACK_X + (shooter.x - SHEET.HACK_X) * 0.22);
    const glideY = Math.max(-2.0, Math.min(2.0, shooter.y * 0.28));
    const sx = layout.worldToScreenX(glideX);
    const sy = layout.worldToScreenY(glideY);
    const lookAngle = Math.atan2(shooter.y - glideY, shooter.x - glideX) * 0.42;
    const figS = scale * 1.32;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(lookAngle);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-scale * 2.8, -scale * 0.28);
    ctx.lineTo(-scale * 0.7, -scale * 0.28);
    ctx.moveTo(-scale * 2.5, scale * 0.24);
    ctx.lineTo(-scale * 0.5, scale * 0.24);
    ctx.stroke();

    ctx.fillStyle = 'rgba(8, 22, 36, 0.26)';
    ctx.beginPath();
    ctx.ellipse(-scale * 0.12, scale * 0.14, scale * 1.56, scale * 0.94, 0, 0, Math.PI * 2);
    ctx.fill();

    // Clear striding lunge legs + white slider shoe
    ctx.fillStyle = '#182838';
    roundRect(ctx, -scale * 1.62, -scale * 0.18, scale * 1.46, scale * 0.38, 6);
    ctx.fill();
    roundRect(ctx, -scale * 0.40, -scale * 0.62, scale * 1.04, scale * 0.46, 6);
    ctx.fill();
    ctx.fillStyle = '#edf3f7';
    roundRect(ctx, -scale * 1.68, -scale * 0.14, scale * 0.24, scale * 0.30, 3);
    ctx.fill();

    // Stabilizer broom trailing on left side
    ctx.strokeStyle = '#162432';
    ctx.lineWidth = Math.max(3.8, scale * 0.14);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-scale * 0.58, -scale * 1.72);
    ctx.lineTo(scale * 0.56, -scale * 0.50);
    ctx.stroke();
    ctx.save();
    ctx.translate(-scale * 0.58, -scale * 1.72);
    ctx.rotate(-0.68);
    ctx.fillStyle = '#132230';
    roundRect(ctx, -scale * 0.50, -scale * 0.18, scale * 1.00, scale * 0.36, 4);
    ctx.fill();
    ctx.fillStyle = meta.handleMain;
    roundRect(ctx, -scale * 0.40, -scale * 0.09, scale * 0.80, scale * 0.18, 2);
    ctx.fill();
    ctx.restore();

    // Extended follow-through arm
    ctx.strokeStyle = '#0c1824';
    ctx.lineWidth = Math.max(10.2, scale * 0.35);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(scale * 0.10, scale * 0.42);
    ctx.lineTo(scale * 1.15, scale * 0.12);
    ctx.stroke();
    ctx.strokeStyle = meta.jersey;
    ctx.lineWidth = Math.max(7.6, scale * 0.27);
    ctx.stroke();
    ctx.fillStyle = '#14202b';
    ctx.beginPath();
    ctx.arc(scale * 1.18, scale * 0.11, scale * 0.18, 0, Math.PI * 2);
    ctx.fill();

    drawHumanCurlerUpperBody(ctx, figS, meta, 0.26);
    ctx.restore();
  }

  // Aiming preview: predicted curved river-guided trajectory + dry-ice line + hack thrower!
  function drawAimPreview(ctx, layout, match, aimState, preview, sweptPreview, dryPreview, isLiveSlideArc) {
    if (!preview || !preview.path || preview.path.length < 2) return;
    const scale = layout.scale;
    const teamMeta = TEAM_META[match.currentTeam];

    ctx.save();
    ctx.beginPath();
    ctx.rect(layout.sheetX, layout.sheetY, layout.sheetW, layout.sheetH);
    ctx.clip();

    // 1. Faint dry-ice baseline comparison arc when aiming into an active river
    if (dryPreview && dryPreview.length > 2 && !isLiveSlideArc) {
      ctx.strokeStyle = 'rgba(58, 86, 108, 0.62)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      for (let i = 0; i < dryPreview.length; i++) {
        const pt = dryPreview[i];
        const px = layout.worldToScreenX(pt.x);
        const py = layout.worldToScreenY(pt.y);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      const dEnd = dryPreview[dryPreview.length - 1];
      const dex = layout.worldToScreenX(dEnd.x);
      const dey = layout.worldToScreenY(dEnd.y);
      const dryLabelY = dey - 34;
      ctx.strokeStyle = 'rgba(120, 158, 184, 0.62)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(dex, dey);
      ctx.lineTo(dex, dryLabelY + 10);
      ctx.stroke();
      ctx.font = '900 11px "Trebuchet MS", system-ui, sans-serif';
      const dw = ctx.measureText('DRY ICE LINE').width + 16;
      ctx.fillStyle = 'rgba(8, 24, 38, 0.94)';
      roundRect(ctx, dex - dw * 0.5, dryLabelY - 10, dw, 20, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(165, 202, 226, 0.58)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#e2eff8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('DRY ICE LINE', dex, dryLabelY + 0.5);
    } else if (sweptPreview && sweptPreview.path && sweptPreview.path.length > 2 && !isLiveSlideArc) {
      ctx.strokeStyle = 'rgba(26, 146, 224, 0.54)';
      ctx.lineWidth = 2.3;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      for (let i = 0; i < sweptPreview.path.length; i++) {
        const pt = sweptPreview.path[i];
        const px = layout.worldToScreenX(pt.x);
        const py = layout.worldToScreenY(pt.y);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 2. Primary predicted path
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(8, 22, 36, 0.60)';
    ctx.lineWidth = 6.0;
    ctx.setLineDash([10, 7]);
    ctx.beginPath();
    for (let i = 0; i < preview.path.length; i++) {
      const pt = preview.path[i];
      const px = layout.worldToScreenX(pt.x);
      const py = layout.worldToScreenY(pt.y);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    ctx.strokeStyle = isLiveSlideArc ? '#fff7d6' : teamMeta.handleHighlight;
    ctx.lineWidth = 3.1;
    ctx.stroke();
    ctx.setLineDash([]);

    const endPt = preview.path[preview.path.length - 1];
    const ex = layout.worldToScreenX(endPt.x);
    const ey = layout.worldToScreenY(endPt.y);
    const ghostR = SHEET.BASE_STONE_R * scale;

    ctx.fillStyle =
      match.currentTeam === TEAMS.PLAYER
        ? 'rgba(220, 38, 38, 0.22)'
        : 'rgba(229, 164, 16, 0.22)';
    ctx.beginPath();
    ctx.arc(ex, ey, ghostR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = preview.hogged ? '#d9483b' : '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    if (preview.path.length >= 6) {
      const idxs = [Math.floor(preview.path.length * 0.45), Math.floor(preview.path.length * 0.78)];
      for (const idx of idxs) {
        const a = preview.path[Math.max(0, idx - 1)];
        const b = preview.path[Math.min(preview.path.length - 1, idx)];
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        const ax = layout.worldToScreenX(b.x);
        const ay = layout.worldToScreenY(b.y);
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(ang);
        ctx.fillStyle = '#fff8de';
        ctx.beginPath();
        ctx.moveTo(7, 0);
        ctx.lineTo(-4.5, -5);
        ctx.lineTo(-4.5, 5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    if (!isLiveSlideArc && match.phase === 'aiming' && match.currentTeam === TEAMS.PLAYER) {
      const hackStone = {
        id: 0,
        team: TEAMS.PLAYER,
        x: SHEET.HACK_X,
        y: SHEET.CENTER_Y,
        angle: aimState.angle,
        grainSeed: 777,
        riverImmersion: 0,
      };
      drawSingleStone(ctx, layout, hackStone);
      drawHackThrower(ctx, layout, TEAMS.PLAYER, aimState.angle, aimState.turn);
    }

    ctx.restore();
  }

  // Drawn ABOVE stones so the aiming River Plan badge is NEVER occluded!
  function drawAimRiverPlanBadge(ctx, layout, preview) {
    if (!preview || !preview.path || preview.path.length < 2) return;
    if (!preview.everEnteredRiver || (preview.riverPullMeters || 0) < 0.40) return;
    const scale = layout.scale;
    const endPt = preview.path[preview.path.length - 1];
    const ex = layout.worldToScreenX(endPt.x);
    const ey = layout.worldToScreenY(endPt.y);
    const ghostR = SHEET.BASE_STONE_R * scale;

    ctx.save();
    const pullLabel = `RIVER PLAN +${preview.riverPullMeters.toFixed(1)}m PULL`;
    ctx.font = '900 13px "Trebuchet MS", system-ui, sans-serif';
    const tw = ctx.measureText(pullLabel).width + 22;
    const th = 26;
    const px = Math.min(layout.sheetX + layout.sheetW - tw * 0.5 - 12, Math.max(layout.sheetX + tw * 0.5 + 12, ex + scale * 1.1));
    const py = Math.min(layout.sheetY + layout.sheetH - 22, ey + ghostR + 28);

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.84)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(px, py - th * 0.5);
    ctx.stroke();

    ctx.fillStyle = 'rgba(7, 25, 42, 0.96)';
    roundRect(ctx, px - tw * 0.5, py - th * 0.5, tw, th, 6);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.0;
    ctx.stroke();

    ctx.fillStyle = '#d4f5ff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pullLabel, px, py + 0.5);
    ctx.restore();
  }

  // FIX #2: AUTHENTIC CHUNKY GRANITE CURLING STONE (NO compass/gauge needle!).
  // Chunky speckled granite body, subtle bevel + satin running band, recessed team collar,
  // and short, thick curling handle bar with TWO solid mounting posts in team colour!
  function drawSingleStone(ctx, layout, stone) {
    const scale = layout.scale;
    const cx = layout.worldToScreenX(stone.x);
    const cy = layout.worldToScreenY(stone.y);
    const r = SHEET.BASE_STONE_R * scale;
    const meta = TEAM_META[stone.team] || TEAM_META.scarlet;
    const details = getStoneVisualDetails(stone);

    ctx.save();

    // 1. Glossy water-wake rings when stone actively slides inside a meltwater river
    const spd = getStoneSpeed(stone);
    if (stone.riverImmersion > 0.14 && spd > 0.4) {
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.30, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(225, 250, 255, 0.78)';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.54, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(84, 204, 255, 0.46)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // 2. Heavy grounded cast shadow + tight ambient occlusion base
    ctx.fillStyle = 'rgba(8, 20, 32, 0.34)';
    ctx.beginPath();
    ctx.ellipse(cx + r * 0.11, cy + r * 0.15, r * 1.05, r * 0.97, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(5, 12, 20, 0.48)';
    ctx.beginPath();
    ctx.ellipse(cx + r * 0.03, cy + r * 0.05, r * 0.99, r * 0.96, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. Outer dark Scottish granite rim & subtle satin running-band shoulder
    const bodyGrad = ctx.createRadialGradient(
      cx - r * 0.28,
      cy - r * 0.32,
      r * 0.12,
      cx,
      cy,
      r
    );
    bodyGrad.addColorStop(0.0, '#96a1ab');
    bodyGrad.addColorStop(0.55, '#68737d');
    bodyGrad.addColorStop(0.84, '#4c555e');
    bodyGrad.addColorStop(0.94, '#7d8892'); // subtle satin striking-band bevel highlight
    bodyGrad.addColorStop(1.0, '#2c333a');

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.lineWidth = Math.max(2.0, r * 0.065);
    ctx.strokeStyle = '#151c22';
    ctx.stroke();

    // Subtle machined striking-band chamfer groove (soft tonal blend — NEVER a harsh gauge bezel!)
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.85, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(20, 28, 36, 0.26)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Rich Scottish granite mineral speckles + soft top-left studio gloss
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.96, 0, Math.PI * 2);
    ctx.clip();
    const cosA = Math.cos(stone.angle || 0);
    const sinA = Math.sin(stone.angle || 0);
    for (let i = 0; i < details.speckles.length; i++) {
      const sp = details.speckles[i];
      const rx = (sp.x * cosA - sp.y * sinA) * r;
      const ry = (sp.x * sinA + sp.y * cosA) * r;
      ctx.fillStyle = sp.shade;
      ctx.beginPath();
      ctx.arc(cx + rx, cy + ry, Math.max(0.85, sp.r * r), 0, Math.PI * 2);
      ctx.fill();
    }
    // Broad subtle top dome lighting
    const domeHighlight = ctx.createRadialGradient(
      cx - r * 0.34,
      cy - r * 0.36,
      r * 0.04,
      cx - r * 0.20,
      cy - r * 0.20,
      r * 0.72
    );
    domeHighlight.addColorStop(0.0, 'rgba(255, 255, 255, 0.30)');
    domeHighlight.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = domeHighlight;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 4. Bold Team-Colour Curling Handle Collar (clear team ID at 768px!)
    const collarR = r * 0.48;
    ctx.beginPath();
    ctx.arc(cx, cy, collarR * 1.08, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(14, 20, 26, 0.56)';
    ctx.fill();

    const collarGrad = ctx.createRadialGradient(
      cx - collarR * 0.25,
      cy - collarR * 0.28,
      collarR * 0.06,
      cx,
      cy,
      collarR
    );
    collarGrad.addColorStop(0.0, meta.handleHighlight);
    collarGrad.addColorStop(0.62, meta.handleMain);
    collarGrad.addColorStop(1.0, meta.handleShadow);
    ctx.beginPath();
    ctx.arc(cx, cy, collarR, 0, Math.PI * 2);
    ctx.fillStyle = collarGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(14, 18, 22, 0.62)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Inner recessed stone well inside the collar so the two-post handle bar pops cleanly in 3D!
    ctx.beginPath();
    ctx.arc(cx, cy, collarR * 0.62, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(24, 30, 36, 0.38)';
    ctx.fill();

    // 5. SHORT, THICK CURLING HANDLE BAR WITH TWO SOLID MOUNTING POSTS (zero compass needle!)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(stone.angle || 0);

    const barLen = r * 0.96; // Short, chunky stadium grip spanning across the collar
    const barThick = Math.max(6.8, r * 0.30);
    const postOffset = barLen * 0.30;
    const postR = Math.max(3.6, barThick * 0.52);

    // Grounded handle cast shadow
    ctx.fillStyle = 'rgba(6, 10, 14, 0.52)';
    roundRect(ctx, -barLen * 0.5 + 2.2, -barThick * 0.5 + 2.8, barLen, barThick, barThick * 0.5);
    ctx.fill();

    // Two mounting posts underneath/at ends of the grip bar
    for (const px of [-postOffset, postOffset]) {
      ctx.beginPath();
      ctx.arc(px, 0, postR * 1.15, 0, Math.PI * 2);
      ctx.fillStyle = meta.handleShadow;
      ctx.fill();
      ctx.strokeStyle = '#12181e';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Thick rounded stadium curling handle bar connecting the two posts
    const barGrad = ctx.createLinearGradient(0, -barThick * 0.5, 0, barThick * 0.5);
    barGrad.addColorStop(0.0, meta.handleHighlight);
    barGrad.addColorStop(0.48, meta.handleMain);
    barGrad.addColorStop(1.0, meta.handleShadow);
    ctx.fillStyle = barGrad;
    roundRect(ctx, -barLen * 0.5, -barThick * 0.5, barLen, barThick, barThick * 0.48);
    ctx.fill();
    ctx.strokeStyle = '#12181e';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Crisp molded top sheen stripe & two flush post caps along the chunky bar
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.44)';
    ctx.lineWidth = Math.max(1.5, barThick * 0.16);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-barLen * 0.28, -barThick * 0.16);
    ctx.lineTo(barLen * 0.28, -barThick * 0.16);
    ctx.stroke();

    for (const px of [-postOffset, postOffset]) {
      ctx.beginPath();
      ctx.arc(px, 0, Math.max(2.0, barThick * 0.22), 0, Math.PI * 2);
      ctx.fillStyle = meta.handleHighlight;
      ctx.fill();
      ctx.strokeStyle = 'rgba(18, 24, 30, 0.65)';
      ctx.lineWidth = 1.0;
      ctx.stroke();
    }

    ctx.restore();
    ctx.restore();
  }

  // FIX #4: Large, chunky, unmistakable athletic curler sweepers (visible striding legs, broad
  // team-colour jackets, prominent human heads, bent arms gripping angled brooms with wide brush
  // heads flat on the ice ahead of the sliding stone!).
  function drawSweepers(ctx, layout, shooter, sweepPhase) {
    if (!shooter || !shooter.inPlay) return;
    const speed = getStoneSpeed(shooter);
    if (speed < 0.30) return;

    const scale = layout.scale;
    const ux = shooter.vx / speed;
    const uy = shooter.vy / speed;
    const nx = -uy;
    const ny = ux;
    const meta = TEAM_META[shooter.team] || TEAM_META.scarlet;
    const stroke = Math.sin(sweepPhase * 11.0);

    const drawOneSweeper = (side) => {
      // Generous athletic stance flanking the path ahead of the sliding rock
      const lead = shooter.radius * 1.55 + (side < 0 ? 0.35 : -0.40);
      const offset = side * (shooter.radius * 2.55 + 0.65);
      const wx = shooter.x + ux * lead + nx * offset;
      const wy = shooter.y + uy * lead + ny * offset;

      const sx = layout.worldToScreenX(wx);
      const sy = layout.worldToScreenY(wy);
      const heading = Math.atan2(uy, ux);

      // Broom brush pad actively scrubbing on the ice right ahead of the sliding rock!
      const padLead = shooter.radius * 1.92 + (side < 0 ? 0.68 : -0.02);
      const padLat = stroke * 0.44 * side;
      const padX = layout.worldToScreenX(shooter.x + ux * padLead + nx * padLat);
      const padY = layout.worldToScreenY(shooter.y + uy * padLead + ny * padLat);

      const figS = scale * 1.48;
      const toPadAngle = Math.atan2(padY - sy, padX - sx);
      const bodyAngle = toPadAngle - side * 0.14;

      ctx.save();

      // 1) Frothy meltwater spray mist + splashing droplets at broom head
      const sprayGrad = ctx.createRadialGradient(padX, padY, 2, padX, padY, scale * 1.12);
      sprayGrad.addColorStop(0, 'rgba(255, 255, 255, 0.94)');
      sprayGrad.addColorStop(0.50, 'rgba(134, 226, 255, 0.56)');
      sprayGrad.addColorStop(1, 'rgba(53, 180, 245, 0)');
      ctx.fillStyle = sprayGrad;
      ctx.beginPath();
      ctx.arc(padX, padY, scale * 1.12, 0, Math.PI * 2);
      ctx.fill();

      for (let k = 0; k < 12; k++) {
        const ang = (k / 12) * Math.PI * 2 + sweepPhase * 2.1;
        const dist = scale * (0.26 + ((k * 13) % 7) * 0.095);
        const px = padX + Math.cos(ang) * dist;
        const py = padY + Math.sin(ang) * dist;
        ctx.fillStyle = k % 2 === 0 ? 'rgba(255, 255, 255, 0.98)' : 'rgba(148, 232, 255, 0.92)';
        ctx.beginPath();
        ctx.arc(px, py, k % 3 === 0 ? 2.8 : 1.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2) Wide, unmistakable rectangular curling broom head flat on the ice!
      ctx.save();
      ctx.translate(padX, padY);
      ctx.rotate(heading + Math.PI * 0.5);
      ctx.fillStyle = 'rgba(6, 18, 30, 0.42)';
      roundRect(ctx, -scale * 0.62 + 2.5, -scale * 0.24 + 2.5, scale * 1.24, scale * 0.48, 4);
      ctx.fill();
      ctx.fillStyle = '#142433';
      roundRect(ctx, -scale * 0.62, -scale * 0.24, scale * 1.24, scale * 0.48, 4);
      ctx.fill();
      ctx.fillStyle = meta.handleMain;
      roundRect(ctx, -scale * 0.50, -scale * 0.13, scale * 1.00, scale * 0.26, 2.5);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      roundRect(ctx, -scale * 0.62, -scale * 0.24, scale * 1.24, scale * 0.48, 4);
      ctx.stroke();
      ctx.restore();

      // 3) Ground shadow beneath athletic sweeper
      ctx.fillStyle = 'rgba(8, 22, 36, 0.30)';
      ctx.beginPath();
      ctx.ellipse(sx + 3.5, sy + 5, figS * 0.92, figS * 0.64, heading, 0, Math.PI * 2);
      ctx.fill();

      // 4) CLEARLY VISIBLE STRIDING LEGS & WHITE CURLING SHOES (behind & beside hips!)
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(heading);
      // Trailing push leg
      ctx.fillStyle = '#1a2b3c';
      ctx.strokeStyle = '#09121b';
      ctx.lineWidth = 1.8;
      roundRect(ctx, -figS * 1.10, -figS * 0.34 * side - figS * 0.14, figS * 1.02, figS * 0.30, 6);
      ctx.fill();
      ctx.stroke();
      // Leading stride leg
      roundRect(ctx, -figS * 0.30, figS * 0.28 * side - figS * 0.14, figS * 0.92, figS * 0.30, 6);
      ctx.fill();
      ctx.stroke();
      // Crisp bright athletic curling shoes at both feet!
      ctx.fillStyle = '#f2f6f9';
      roundRect(ctx, -figS * 1.18, -figS * 0.34 * side - figS * 0.12, figS * 0.22, figS * 0.26, 4);
      ctx.fill();
      roundRect(ctx, figS * 0.48, figS * 0.28 * side - figS * 0.12, figS * 0.22, figS * 0.26, 4);
      ctx.fill();
      ctx.restore();

      // 5) Thick bent jacket sleeves & dark-carbon broom shaft angled across to the broom head
      const dirX = padX - sx;
      const dirY = padY - sy;
      const gripUpperX = sx + dirX * 0.30;
      const gripUpperY = sy + dirY * 0.30;
      const gripLowerX = sx + dirX * 0.56;
      const gripLowerY = sy + dirY * 0.56;

      const shL_X = sx + Math.cos(bodyAngle - 1.35) * figS * 0.44;
      const shL_Y = sy + Math.sin(bodyAngle - 1.35) * figS * 0.44;
      const shR_X = sx + Math.cos(bodyAngle + 1.35) * figS * 0.44;
      const shR_Y = sy + Math.sin(bodyAngle + 1.35) * figS * 0.44;

      const elb1X = (shL_X + gripUpperX) * 0.5 + Math.cos(bodyAngle - 1.2) * figS * 0.18;
      const elb1Y = (shL_Y + gripUpperY) * 0.5 + Math.sin(bodyAngle - 1.2) * figS * 0.18;
      const elb2X = (shR_X + gripLowerX) * 0.5 + Math.cos(bodyAngle + 1.2) * figS * 0.18;
      const elb2Y = (shR_Y + gripLowerY) * 0.5 + Math.sin(bodyAngle + 1.2) * figS * 0.18;

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#0a1622';
      ctx.lineWidth = Math.max(11.5, figS * 0.29);
      ctx.beginPath();
      ctx.moveTo(shL_X, shL_Y);
      ctx.quadraticCurveTo(elb1X, elb1Y, gripUpperX, gripUpperY);
      ctx.moveTo(shR_X, shR_Y);
      ctx.quadraticCurveTo(elb2X, elb2Y, gripLowerX, gripLowerY);
      ctx.stroke();

      ctx.strokeStyle = meta.jersey;
      ctx.lineWidth = Math.max(8.5, figS * 0.22);
      ctx.stroke();

      // Solid broom shaft with high-contrast grip highlight
      ctx.strokeStyle = '#12202c';
      ctx.lineWidth = Math.max(4.8, scale * 0.165);
      ctx.beginPath();
      ctx.moveTo(sx - dirX * 0.14, sy - dirY * 0.14);
      ctx.lineTo(padX, padY);
      ctx.stroke();
      ctx.strokeStyle = '#f8f4e8';
      ctx.lineWidth = Math.max(2.0, scale * 0.07);
      ctx.beginPath();
      ctx.moveTo(gripUpperX, gripUpperY);
      ctx.lineTo(gripLowerX, gripLowerY);
      ctx.stroke();

      // Gloved hands
      ctx.fillStyle = '#121d26';
      ctx.beginPath();
      ctx.arc(gripUpperX, gripUpperY, figS * 0.125, 0, Math.PI * 2);
      ctx.arc(gripLowerX, gripLowerY, figS * 0.125, 0, Math.PI * 2);
      ctx.fill();

      // 6) Chunky athletic torso & prominent human head
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(bodyAngle);
      drawHumanCurlerUpperBody(ctx, figS, meta, 0.26);
      ctx.restore();

      ctx.restore();
    };

    drawOneSweeper(-1);
    drawOneSweeper(1);
  }

  // Live Physics "RIVER PULL +X.Xm" Callout & Dry-Ice Deviation Bracket!
  function drawRiverPullTelemetry(ctx, layout, shooter, effects) {
    if (!shooter || !shooter.inPlay) return;
    const pullM = shooter.riverPullMeters || 0;
    const active =
      (shooter.riverImmersion >= RIVER_CONFIG.PULL_UI_MIN_IMMERSION || shooter.everEnteredRiver) &&
      pullM >= RIVER_CONFIG.PULL_UI_MIN_METERS;
    if (!active) return;

    const scale = layout.scale;
    const sx = layout.worldToScreenX(shooter.x);
    const sy = layout.worldToScreenY(shooter.y);

    ctx.save();
    ctx.beginPath();
    ctx.rect(layout.sheetX, layout.sheetY, layout.sheetW, layout.sheetH);
    ctx.clip();

    const dryPath =
      (effects && effects.dryReferencePath) ||
      (shooter.dryRef && shooter.dryRef.path && shooter.dryRef.path.length > 2 ? shooter.dryRef.path : null);
    if (dryPath && dryPath.length >= 2) {
      ctx.strokeStyle = 'rgba(56, 82, 102, 0.56)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      for (let i = 0; i < dryPath.length; i++) {
        const px = layout.worldToScreenX(dryPath[i].x);
        const py = layout.worldToScreenY(dryPath[i].y);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      const refEnd = dryPath[dryPath.length - 1];
      const rx = layout.worldToScreenX(refEnd.x);
      const ry = layout.worldToScreenY(refEnd.y);
      if (Math.hypot(sx - rx, sy - ry) > 22) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(sx, sy);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Crisp, enlarged broadcast telemetry pill: "RIVER PULL +1.6m"
    const label = `RIVER PULL +${pullM.toFixed(1)}m`;
    ctx.font = '900 14px "Trebuchet MS", system-ui, sans-serif';
    const tw = ctx.measureText(label).width + 28;
    const th = 28;

    const placeBelow = sy < layout.sheetY + layout.sheetH * 0.34;
    const pillX = Math.min(
      layout.sheetX + layout.sheetW - tw * 0.5 - 14,
      Math.max(layout.sheetX + tw * 0.5 + 14, sx - scale * 1.4)
    );
    const pillY = placeBelow
      ? Math.min(layout.sheetY + layout.sheetH - 26, sy + scale * 4.4)
      : Math.max(layout.sheetY + 42, sy - scale * 4.0);

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(pillX, placeBelow ? pillY - th * 0.5 : pillY + th * 0.5);
    ctx.lineTo(sx, sy);
    ctx.stroke();

    ctx.shadowColor = 'rgba(4, 14, 24, 0.45)';
    ctx.shadowBlur = 8;
    ctx.fillStyle = 'rgba(7, 25, 42, 0.96)';
    roundRect(ctx, pillX - tw * 0.5, pillY - th * 0.5, tw, th, 7);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(pillX - tw * 0.5 + 11, pillY, 4.0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f2fcff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, pillX + 5, pillY + 0.5);

    ctx.restore();
  }

  // FIX #7: Larger, high-contrast motion labels ("ROLL TO PIN" / "FLYING OUT") + water splashes!
  function drawEffects(ctx, layout, effects) {
    if (!effects) return;
    const scale = layout.scale;

    ctx.save();
    ctx.beginPath();
    ctx.rect(layout.sheetX, layout.sheetY, layout.sheetW, layout.sheetH);
    ctx.clip();

    if (effects.motionArrows) {
      for (let i = 0; i < effects.motionArrows.length; i++) {
        const arr = effects.motionArrows[i];
        const x1 = layout.worldToScreenX(arr.x1);
        const y1 = layout.worldToScreenY(arr.y1);
        const x2 = layout.worldToScreenX(arr.x2);
        const y2 = layout.worldToScreenY(arr.y2);
        const ang = Math.atan2(y2 - y1, x2 - x1);

        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(8, 22, 36, 0.80)';
        ctx.lineWidth = (arr.width || 4.2) + 3.2;
        if (arr.dashed) ctx.setLineDash([9, 6]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        ctx.strokeStyle = arr.color || '#ffffff';
        ctx.lineWidth = arr.width || 4.2;
        ctx.stroke();
        ctx.setLineDash([]);

        const head = (arr.width || 4.2) * 3.1;
        ctx.translate(x2, y2);
        ctx.rotate(ang);
        ctx.fillStyle = arr.color || '#ffffff';
        ctx.strokeStyle = 'rgba(8, 22, 36, 0.82)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(head * 0.5, 0);
        ctx.lineTo(-head * 0.65, -head * 0.48);
        ctx.lineTo(-head * 0.35, 0);
        ctx.lineTo(-head * 0.65, head * 0.48);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        if (arr.label) {
          const lx = (x1 + x2) * 0.5 + (arr.labelOffsetX || 0);
          const ly = (y1 + y2) * 0.5 + (arr.labelOffsetY ?? -22);
          ctx.save();
          ctx.font = '900 13.5px "Trebuchet MS", system-ui, sans-serif';
          const tw = ctx.measureText(arr.label).width + 20;
          const th = 25;
          ctx.fillStyle = 'rgba(7, 20, 34, 0.96)';
          roundRect(ctx, lx - tw * 0.5, ly - th * 0.5, tw, th, 6);
          ctx.fill();
          ctx.strokeStyle = arr.color || '#ffffff';
          ctx.lineWidth = 2.0;
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(arr.label, lx, ly + 0.5);
          ctx.restore();
        }
      }
    }

    if (effects.impacts) {
      for (let i = 0; i < effects.impacts.length; i++) {
        const imp = effects.impacts[i];
        const ix = layout.worldToScreenX(imp.x);
        const iy = layout.worldToScreenY(imp.y);
        ctx.beginPath();
        ctx.arc(ix, iy, imp.radius * scale, 0, Math.PI * 2);
        ctx.strokeStyle = imp.color || 'rgba(130, 224, 255, 0.9)';
        ctx.globalAlpha = Math.max(0, Math.min(1, imp.alpha * 0.78));
        ctx.lineWidth = 2.8;
        ctx.stroke();
      }
    }

    if (effects.splashes) {
      for (let i = 0; i < effects.splashes.length; i++) {
        const sp = effects.splashes[i];
        const sx = layout.worldToScreenX(sp.x);
        const sy = layout.worldToScreenY(sp.y);
        const sz = sp.size * scale;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(sp.rot || 0);
        ctx.globalAlpha = Math.max(0, Math.min(1, sp.alpha));
        ctx.fillStyle = sp.color || '#dff6ff';
        ctx.strokeStyle = 'rgba(14, 72, 122, 0.55)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sz * 1.35, 0);
        ctx.quadraticCurveTo(sz * 0.1, sz * 0.75, -sz * 0.75, 0);
        ctx.quadraticCurveTo(sz * 0.1, -sz * 0.75, sz * 1.35, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  // Brass caliper measurement arcs & enlarged #1/#2/#3 callouts on scored ends!
  function drawCalipers(ctx, layout, houseResult) {
    if (!houseResult || !houseResult.ranked || houseResult.ranked.length === 0) return;
    const scale = layout.scale;
    const teeX = layout.worldToScreenX(SHEET.TEE_X);
    const teeY = layout.worldToScreenY(SHEET.CENTER_Y);

    ctx.save();
    ctx.beginPath();
    ctx.rect(layout.sheetX, layout.sheetY, layout.sheetW, layout.sheetH);
    ctx.clip();

    const showCount = Math.min(3, houseResult.ranked.length);
    for (let i = showCount - 1; i >= 0; i--) {
      const item = houseResult.ranked[i];
      const sx = layout.worldToScreenX(item.stone.x);
      const sy = layout.worldToScreenY(item.stone.y);
      const isScoring = i < houseResult.points;
      const meta = TEAM_META[item.team];
      const distPx = Math.hypot(sx - teeX, sy - teeY);

      ctx.beginPath();
      ctx.arc(teeX, teeY, distPx, 0, Math.PI * 2);
      ctx.strokeStyle = isScoring ? 'rgba(248, 212, 102, 0.92)' : 'rgba(225, 236, 245, 0.72)';
      ctx.lineWidth = isScoring ? 2.5 : 1.6;
      ctx.setLineDash([6, 5]);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = isScoring ? '#ffe48e' : '#d8e6f0';
      ctx.lineWidth = isScoring ? 2.8 : 2.0;
      ctx.beginPath();
      ctx.moveTo(teeX, teeY);
      ctx.lineTo(sx, sy);
      ctx.stroke();

      const ang = Math.atan2(sy - teeY, sx - teeX);
      const labelDist = distPx + item.stone.radius * scale + 34;
      const lx = Math.min(
        layout.sheetX + layout.sheetW - 64,
        Math.max(layout.sheetX + 64, teeX + Math.cos(ang) * labelDist)
      );
      const ly = Math.min(
        layout.sheetY + layout.sheetH - 20,
        Math.max(layout.sheetY + 28, teeY + Math.sin(ang) * labelDist)
      );

      const txt = `#${i + 1} · ${item.feet.toFixed(1)} ft`;
      ctx.font = '900 13.5px "Trebuchet MS", system-ui, sans-serif';
      const tw = ctx.measureText(txt).width + 20;
      const th = 25;

      ctx.fillStyle = isScoring ? 'rgba(8, 24, 38, 0.96)' : 'rgba(14, 32, 48, 0.92)';
      roundRect(ctx, lx - tw * 0.5, ly - th * 0.5, tw, th, 6);
      ctx.fill();
      ctx.strokeStyle = isScoring ? '#f2c14e' : meta.handleMain;
      ctx.lineWidth = isScoring ? 2.2 : 1.6;
      ctx.stroke();

      ctx.fillStyle = isScoring ? '#ffeaa6' : '#eaf2f8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, lx, ly + 0.5);
    }

    ctx.beginPath();
    ctx.arc(teeX, teeY, 6.0, 0, Math.PI * 2);
    ctx.fillStyle = '#f2c14e';
    ctx.fill();
    ctx.strokeStyle = '#0c2033';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();
  }

  function render({
    ctx,
    layout,
    match,
    aimState,
    preview,
    sweptPreview,
    dryPreview,
    shooter,
    sweeping,
    sweepPhase,
    effects,
    timeSec = 0,
    cheerPulse = 0,
  }) {
    ensureCache(layout, match.rink);

    drawArenaAndStands(ctx, layout, match, timeSec, cheerPulse);
    drawIceAndMarkings(ctx, layout, match);

    // Draw organic carved blue meltwater river (full intensity on ice, translucent glaze over house!)
    drawRiverChannels(ctx, layout, match.riverChannels, timeSec);

    // Reinforce crisp concentric house rings & bright white button pin OVER the translucent river glaze!
    drawHouseRings(ctx, layout, true);

    // Thick frothy brush trail inside/along the river
    drawBrushTrails(ctx, layout, match.brushTrails);

    // Follow-through thrower gliding near the delivery hog line during slides!
    if (match.phase === 'sliding' && shooter && shooter.inPlay) {
      drawFollowThroughThrower(ctx, layout, shooter);
    }

    const isLiveSlideArc = match.phase === 'sliding' && preview && preview.path;
    if ((match.phase === 'aiming' && match.currentTeam === TEAMS.PLAYER) || isLiveSlideArc) {
      drawAimPreview(ctx, layout, match, aimState, preview, sweptPreview, dryPreview, isLiveSlideArc);
    }

    const visibleStones = match.stones
      .filter((s) => s.inPlay)
      .sort((a, b) => (a.isShooter ? 1 : 0) - (b.isShooter ? 1 : 0));
    for (let i = 0; i < visibleStones.length; i++) {
      drawSingleStone(ctx, layout, visibleStones[i]);
    }

    if (match.phase === 'aiming' || match.phase === 'sliding') {
      drawShotRockIndicator(ctx, layout, match, effects);
    }

    if (match.phase === 'aiming' && match.currentTeam === TEAMS.PLAYER && preview) {
      drawAimRiverPlanBadge(ctx, layout, preview);
    }

    if (sweeping && shooter && shooter.inPlay) {
      drawSweepers(ctx, layout, shooter, sweepPhase);
    }

    if (match.phase === 'sliding' && shooter && shooter.inPlay) {
      drawRiverPullTelemetry(ctx, layout, shooter, effects);
    }

    if (effects) {
      drawEffects(ctx, layout, {
        impacts: effects.impacts,
        splashes: effects.splashes,
        motionArrows: effects.motionArrows,
      });
    }

    if (effects && effects.calipers) {
      drawCalipers(ctx, layout, effects.calipers);
    } else if (match.phase === 'end_scored' && match.lastEndResult) {
      drawCalipers(ctx, layout, {
        ranked: match.lastEndResult.ranked,
        points: match.lastEndResult.points,
      });
    }
  }

  return { render };
}

function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}
