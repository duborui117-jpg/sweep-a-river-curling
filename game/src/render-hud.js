// Broadcast Curling Scoreboard, Consequence Banner, Bottom Control Dock & 12-Rink Drawer ("SWEEP A RIVER"):
// Deep navy broadcast console, cream typography, gold trim, vivid river-blue highlights,
// commanding Consequence Banner (largest text in frame), live "RIVER PULL +X.Xm" gauge telemetry,
// Weight Gauge (GUARD/DRAW/FREEZE/HIT/PEEL), Turn pills, and 3 crisp Decision Cards with zero truncation.

import {
  getWeightZone,
  PALETTE,
  RIVER_CONFIG,
  RULES_CONFIG,
  TEAM_META,
  TEAMS,
  WEIGHT_ZONES,
} from './config.js';
import { CAMPAIGN } from './campaign.js';

const SHORT_CARD_TITLES = {
  'RIDE RIVER': 'RIDE RIVER',
  'HIJACK RIVER': 'HIJACK RIVER',
  'CARVE RIVER': 'CARVE RIVER',
  'RIVER HIT': 'RIVER HIT',
  'RIVER HAMMER': 'RIVER HAMMER',
  'DRAW TO BUTTON': 'DRAW BUTTON',
  'DRAW BUTTON': 'DRAW BUTTON',
  'CENTER GUARD': 'CENTER GUARD',
  'CORNER GUARD': 'CORNER GUARD',
  'FREEZE PIN': 'FREEZE PIN',
  'FREEZE SHOT': 'FREEZE SHOT',
  'TAKEOUT': 'TAKEOUT',
  'ANGLE HIT': 'ANGLE HIT',
  'PEEL GUARD': 'PEEL GUARD',
  'START END 6': 'START END 6',
  'SWEEP RIVER': 'SWEEP RIVER',
};

function formatCardTitle(raw) {
  if (!raw) return 'SHOT CALL';
  if (SHORT_CARD_TITLES[raw]) return SHORT_CARD_TITLES[raw];
  if (raw.length <= 14) return raw;
  const words = raw.split(/\s+/);
  if (words.length >= 2) return `${words[0]} ${words[words.length - 1]}`.slice(0, 14);
  return raw.slice(0, 14);
}

function fitFontText(ctx, text, maxWidth, startPx, minPx, weight = '800') {
  let size = startPx;
  ctx.font = `${weight} ${size}px "Trebuchet MS", system-ui, sans-serif`;
  while (ctx.measureText(text).width > maxWidth && size > minPx) {
    size -= 0.5;
    ctx.font = `${weight} ${size}px "Trebuchet MS", system-ui, sans-serif`;
  }
  return size;
}

export function createHudRenderer() {
  let interactiveRegions = [];

  function registerRegion(region) {
    interactiveRegions.push(region);
  }

  function drawHammerIcon(ctx, cx, cy, size, color = '#f2c14e') {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.62);
    ctx.fillStyle = '#c89b4b';
    roundRect(ctx, -size * 0.11, -size * 0.1, size * 0.22, size * 0.85, 1.5);
    ctx.fill();
    ctx.fillStyle = color;
    roundRect(ctx, -size * 0.52, -size * 0.52, size * 1.04, size * 0.44, 2.5);
    ctx.fill();
    ctx.strokeStyle = '#332208';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  // 1. TOP BROADCAST SCOREBOARD BAR
  function drawTopBar(ctx, layout, match, hovered) {
    const W = layout.width;
    const H = layout.topBarH;

    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#071522');
    bgGrad.addColorStop(1, '#0e2438');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = PALETTE.goldTrim;
    ctx.fillRect(0, H - 2, W, 2);

    const padX = 16;

    // --- LEFT: RINK BADGE ---
    const leftW = Math.min(295, W * 0.24);
    const leftH = H - 16;
    const leftX = padX;
    const leftY = 8;
    const isRinkHover = hovered && hovered.type === 'toggle_rinks';

    ctx.fillStyle = isRinkHover ? PALETTE.hudPanelHover : PALETTE.hudPanel;
    roundRect(ctx, leftX, leftY, leftW, leftH, 8);
    ctx.fill();
    ctx.strokeStyle = isRinkHover ? PALETTE.goldTrim : PALETTE.hudBorder;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    registerRegion({ type: 'toggle_rinks', x: leftX, y: leftY, w: leftW, h: leftH });

    ctx.fillStyle = '#38bdf8';
    roundRect(ctx, leftX + 6, leftY + 8, 5, leftH - 16, 2.5);
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = PALETTE.goldTrim;
    const subTop = `RINK ${match.rink.number}/12 · ${match.rink.city.toUpperCase()}  [L]`;
    fitFontText(ctx, subTop, leftW - 26, 10.5, 9, '800');
    ctx.fillText(subTop, leftX + 18, leftY + 8);

    ctx.fillStyle = PALETTE.creamText;
    fitFontText(ctx, match.rink.name, leftW - 26, 15, 11.5, '800');
    ctx.fillText(match.rink.name, leftX + 18, leftY + 24);

    ctx.fillStyle = '#9fd8f5';
    const riverCount = (match.riverChannels || []).filter((c) => c.strength >= RIVER_CONFIG.MIN_ACTIVE_STRENGTH).length;
    const iceLine = `${match.rink.iceTag} · Melt ${match.rink.meltRate.toFixed(2)}x${riverCount > 0 ? ` · ${riverCount} River${riverCount > 1 ? 's' : ''}` : ''}`;
    fitFontText(ctx, iceLine, leftW - 26, 10.8, 9, '700');
    ctx.fillText(iceLine, leftX + 18, leftY + 46);

    // --- RIGHT: END + HAMMER + SCORE + REMAINING STONE PIPS ---
    const rightW = Math.min(355, W * 0.295);
    const rightX = W - padX - rightW;
    const rightY = 8;
    const rightH = H - 16;

    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(ctx, rightX, rightY, rightW, rightH, 8);
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    const endLabel = match.isExtraEnd
      ? 'EXTRA END'
      : `END ${match.endNumber} / ${RULES_CONFIG.ENDS_PER_MATCH}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = PALETTE.creamText;
    ctx.font = '800 18px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillText(endLabel, rightX + 14, rightY + 9);

    const hammerIsPlayer = match.hammerTeam === TEAMS.PLAYER;
    const hPillY = rightY + 35;
    const hPillW = 148;
    const hPillH = 24;
    ctx.fillStyle = hammerIsPlayer ? 'rgba(220, 38, 38, 0.26)' : 'rgba(229, 164, 16, 0.24)';
    roundRect(ctx, rightX + 12, hPillY, hPillW, hPillH, 5);
    ctx.fill();
    ctx.strokeStyle = hammerIsPlayer ? '#e85d68' : '#e5a410';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    drawHammerIcon(ctx, rightX + 27, hPillY + 12, 13, '#ffd86b');
    ctx.fillStyle = '#fff3d6';
    ctx.font = '800 11.5px "Trebuchet MS", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      hammerIsPlayer ? 'HAMMER: YOU' : 'HAMMER: RIVAL',
      rightX + 41,
      hPillY + 12.5
    );

    const scoreCenterX = rightX + rightW - 92;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = '800 32px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillStyle = TEAM_META.scarlet.handleHighlight;
    ctx.fillText(String(match.scores[TEAMS.PLAYER]), scoreCenterX - 36, rightY + 6);
    ctx.fillStyle = PALETTE.mutedText;
    ctx.font = '700 22px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillText('–', scoreCenterX, rightY + 11);
    ctx.font = '800 32px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillStyle = TEAM_META.gold.handleHighlight;
    ctx.fillText(String(match.scores[TEAMS.RIVAL]), scoreCenterX + 36, rightY + 6);

    const drawPips = (team, px, py) => {
      const rem = match.stonesRemaining[team];
      const meta = TEAM_META[team];
      for (let i = 0; i < RULES_CONFIG.STONES_PER_TEAM; i++) {
        const cx = px + i * 9.5;
        ctx.beginPath();
        ctx.arc(cx, py, 3.4, 0, Math.PI * 2);
        ctx.fillStyle = i < rem ? meta.handleMain : 'rgba(255, 255, 255, 0.12)';
        ctx.fill();
        if (i < rem) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
      }
    };
    drawPips(TEAMS.PLAYER, scoreCenterX - 74, rightY + 46);
    drawPips(TEAMS.RIVAL, scoreCenterX - 74, rightY + 58);

    // --- CENTER: AUTHENTIC END-BY-END CURLING SCOREBOARD ---
    const gridX = leftX + leftW + 14;
    const gridW = rightX - gridX - 14;
    const gridY = 8;
    const gridH = H - 16;

    if (gridW > 220) {
      ctx.fillStyle = '#0a1f30';
      roundRect(ctx, gridX, gridY, gridW, gridH, 8);
      ctx.fill();
      ctx.strokeStyle = PALETTE.hudBorder;
      ctx.lineWidth = 1.3;
      ctx.stroke();

      const cols = Math.max(RULES_CONFIG.ENDS_PER_MATCH, match.endNumber);
      const teamColW = Math.min(116, gridW * 0.28);
      const totColW = 42;
      const endColW = (gridW - teamColW - totColW - 8) / cols;

      const row0H = 20;
      const rowH = (gridH - row0H) / 2;

      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.fillRect(gridX + 1, gridY + 1, gridW - 2, row0H);

      ctx.font = '800 10.5px "Trebuchet MS", system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = PALETTE.mutedText;
      ctx.textAlign = 'left';
      ctx.fillText('TEAM', gridX + 10, gridY + row0H * 0.5 + 0.5);

      ctx.textAlign = 'center';
      for (let e = 1; e <= cols; e++) {
        const cx = gridX + teamColW + (e - 0.5) * endColW;
        const isCurrent = e === match.endNumber;
        if (isCurrent) {
          ctx.fillStyle = 'rgba(224, 171, 67, 0.18)';
          ctx.fillRect(gridX + teamColW + (e - 1) * endColW, gridY + 1, endColW, gridH - 2);
        }
        ctx.fillStyle = isCurrent ? PALETTE.goldTrim : PALETTE.mutedText;
        ctx.fillText(
          e > RULES_CONFIG.ENDS_PER_MATCH ? 'EE' : String(e),
          cx,
          gridY + row0H * 0.5 + 0.5
        );
      }
      ctx.fillStyle = PALETTE.goldTrim;
      ctx.fillText('TOT', gridX + gridW - totColW * 0.5 - 3, gridY + row0H * 0.5 + 0.5);

      ctx.strokeStyle = 'rgba(130, 175, 205, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gridX, gridY + row0H);
      ctx.lineTo(gridX + gridW, gridY + row0H);
      ctx.moveTo(gridX, gridY + row0H + rowH);
      ctx.lineTo(gridX + gridW, gridY + row0H + rowH);
      ctx.stroke();

      const rows = [
        { team: TEAMS.PLAYER, label: 'SCARLET', y: gridY + row0H },
        { team: TEAMS.RIVAL, label: 'GOLD', y: gridY + row0H + rowH },
      ];
      for (const r of rows) {
        const meta = TEAM_META[r.team];
        const midY = r.y + rowH * 0.5;
        const isTurn =
          match.currentTeam === r.team &&
          match.phase !== 'end_scored' &&
          match.phase !== 'match_over';

        ctx.beginPath();
        ctx.arc(gridX + 13, midY, 5, 0, Math.PI * 2);
        ctx.fillStyle = meta.handleMain;
        ctx.fill();
        if (isTurn) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }

        ctx.textAlign = 'left';
        ctx.fillStyle = PALETTE.creamText;
        ctx.font = '800 11.5px "Trebuchet MS", system-ui, sans-serif';
        ctx.fillText(r.label, gridX + 24, midY + 0.5);

        if (match.hammerTeam === r.team) {
          drawHammerIcon(ctx, gridX + teamColW - 14, midY, 11, '#ffd86b');
        }

        ctx.textAlign = 'center';
        ctx.font = '700 12.5px "Trebuchet MS", system-ui, sans-serif';
        for (let e = 1; e <= cols; e++) {
          const cx = gridX + teamColW + (e - 0.5) * endColW;
          const rec = match.endScores.find((es) => es.endNumber === e);
          if (rec) {
            const val = r.team === TEAMS.PLAYER ? rec.scarlet : rec.gold;
            ctx.fillStyle = val > 0 ? meta.handleHighlight : PALETTE.dimText;
            ctx.fillText(String(val), cx, midY + 0.5);
          } else if (e === match.endNumber) {
            ctx.fillStyle = 'rgba(243, 239, 228, 0.35)';
            ctx.fillText('·', cx, midY + 0.5);
          }
        }

        ctx.fillStyle = meta.handleHighlight;
        ctx.font = '800 14.5px "Trebuchet MS", system-ui, sans-serif';
        ctx.fillText(
          String(match.scores[r.team]),
          gridX + gridW - totColW * 0.5 - 3,
          midY + 0.5
        );
      }
    }
  }

  // 2. CONSEQUENCE BANNER — LARGEST TEXT ELEMENT IN THE FRAME!
  function drawConsequenceBanner(ctx, layout, match) {
    if (!match.banner || !match.banner.text) return;

    const text = match.banner.text;
    const subtext = match.banner.subtext || '';
    const tone = match.banner.tone || 'normal';

    const maxW = Math.min(layout.width - 450, 825);
    let fontSize = Math.round(Math.max(27, Math.min(34, layout.width * 0.0265)));
    ctx.font = `900 ${fontSize}px "Trebuchet MS", "Arial Black", system-ui, sans-serif`;
    while (ctx.measureText(text).width > maxW - 44 && fontSize > 22) {
      fontSize -= 1.2;
      ctx.font = `900 ${fontSize}px "Trebuchet MS", "Arial Black", system-ui, sans-serif`;
    }

    const textW = ctx.measureText(text).width;
    const hasSub = subtext.length > 0;
    const bannerW = Math.min(maxW, Math.max(textW + 48, 460));
    const bannerH = hasSub ? fontSize + 24 : fontSize + 14;
    const bx = (layout.width - bannerW) * 0.5;
    const by = layout.topBarH + 4;

    let accent = PALETTE.goldTrim;
    let bgFill = 'rgba(8, 22, 36, 0.94)';
    if (tone === 'river') {
      accent = '#38bdf8';
      bgFill = 'rgba(7, 24, 42, 0.95)';
    } else if (tone === 'action') {
      accent = '#f06449';
      bgFill = 'rgba(26, 16, 24, 0.95)';
    } else if (tone === 'victory') {
      accent = '#f2c14e';
      bgFill = 'rgba(10, 30, 38, 0.95)';
    } else if (tone === 'warn') {
      accent = '#e04f5f';
      bgFill = 'rgba(34, 14, 22, 0.95)';
    } else if (tone === 'hammer') {
      accent = '#f5c64f';
      bgFill = 'rgba(10, 26, 42, 0.95)';
    }

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 3;

    ctx.fillStyle = bgFill;
    roundRect(ctx, bx, by, bannerW, bannerH, 9);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.fillStyle = accent;
    roundRect(ctx, bx + 4, by + 5, 6, bannerH - 10, 3);
    ctx.fill();
    roundRect(ctx, bx + bannerW - 10, by + 5, 6, bannerH - 10, 3);
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${fontSize}px "Trebuchet MS", "Arial Black", system-ui, sans-serif`;
    const mainY = by + (hasSub ? fontSize * 0.56 + 3 : bannerH * 0.5);
    ctx.fillStyle = '#05101a';
    ctx.fillText(text, bx + bannerW * 0.5 + 1.5, mainY + 1.5);
    ctx.fillStyle = '#faf7ee';
    ctx.fillText(text, bx + bannerW * 0.5, mainY);

    if (hasSub) {
      fitFontText(ctx, subtext, bannerW - 36, 12.5, 9.5, '700');
      ctx.fillStyle = tone === 'river' ? '#b3e9ff' : '#ebd9b2';
      ctx.fillText(subtext, bx + bannerW * 0.5, by + bannerH - 10);
    }

    ctx.restore();
  }

  // 3. BOTTOM TACTICAL DOCK — ZERO TRUNCATION!
  function drawBottomDock(ctx, layout, state, hovered) {
    const { match, aimState, shooter, preview, cards, selectedCard, sweeping, audioMuted } = state;
    const W = layout.width;
    const H = layout.bottomBarH;
    const topY = layout.arenaBottom;

    const grad = ctx.createLinearGradient(0, topY, 0, layout.height);
    grad.addColorStop(0, '#0e2438');
    grad.addColorStop(1, '#06121d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, topY, W, H);

    ctx.fillStyle = PALETTE.goldTrim;
    ctx.fillRect(0, topY, W, 2);

    const padX = 16;
    const contentY = topY + 10;
    const contentH = H - 30;

    // --- LEFT PANEL: WEIGHT GAUGE + TURN SELECTOR ---
    const gaugePanelW = Math.min(358, W * 0.285);
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(ctx, padX, contentY, gaugePanelW, contentH, 8);
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.lineWidth = 1.3;
    ctx.stroke();

    const zone = getWeightZone(aimState.weight);
    const pct = Math.round(aimState.weight * 100);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.mutedText;
    ctx.font = '800 10.5px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillText('WEIGHT', padX + 12, contentY + 15);

    ctx.fillStyle = zone.color;
    ctx.font = '900 13px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillText(`${zone.label} · ${pct}%`, padX + 62, contentY + 15);

    const pillW = 68;
    const pillH = 22;
    const pillY = contentY + 5;
    const outX = padX + gaugePanelW - pillW * 2 - 12;
    const inX = padX + gaugePanelW - pillW - 7;

    const drawTurnPill = (px, label, active, type) => {
      const isHov = hovered && hovered.type === type;
      ctx.fillStyle = active ? '#1b4f72' : isHov ? '#143852' : '#0a1c2b';
      roundRect(ctx, px, pillY, pillW, pillH, 5);
      ctx.fill();
      ctx.strokeStyle = active ? PALETTE.goldTrim : PALETTE.hudBorder;
      ctx.lineWidth = active ? 1.6 : 1;
      ctx.stroke();
      ctx.fillStyle = active ? '#fff4d6' : PALETTE.mutedText;
      ctx.font = '800 10px "Trebuchet MS", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, px + pillW * 0.5, pillY + pillH * 0.5 + 0.5);
      registerRegion({ type, x: px, y: pillY, w: pillW, h: pillH });
    };
    drawTurnPill(outX, '[A] OUT ↺', aimState.turn < 0, 'turn_out');
    drawTurnPill(inX, '[D] IN ↻', aimState.turn > 0, 'turn_in');

    const barX = padX + 12;
    const barY = contentY + 34;
    const barW = gaugePanelW - 24;
    const barH = 26;

    registerRegion({ type: 'weight_gauge', x: barX, y: barY - 4, w: barW, h: barH + 14 });

    for (let i = 0; i < WEIGHT_ZONES.length; i++) {
      const z = WEIGHT_ZONES[i];
      const zx = barX + z.min * barW;
      const zw = (z.max - z.min) * barW;
      const isActiveZone = z.id === zone.id;

      ctx.fillStyle = z.color;
      ctx.globalAlpha = isActiveZone ? 0.96 : 0.42;
      ctx.fillRect(zx + (i > 0 ? 1 : 0), barY, zw - (i > 0 ? 1 : 0), barH);
      ctx.globalAlpha = 1;

      ctx.fillStyle = isActiveZone ? '#ffffff' : 'rgba(240, 244, 248, 0.82)';
      ctx.font = '800 9.5px "Trebuchet MS", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(z.label, zx + zw * 0.5, barY + barH * 0.5 + 0.5);
    }

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(barX, barY, barW, barH);

    const needleX = barX + Math.max(0, Math.min(1, aimState.weight)) * barW;
    ctx.fillStyle = 'rgba(255, 248, 226, 0.52)';
    ctx.fillRect(needleX - 0.85, barY, 1.7, barH);
    ctx.fillStyle = '#fff4cf';
    ctx.strokeStyle = '#071724';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(needleX, barY + 1);
    ctx.lineTo(needleX - 5.5, barY - 6.5);
    ctx.lineTo(needleX + 5.5, barY - 6.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(needleX, barY + barH - 1);
    ctx.lineTo(needleX - 4.5, barY + barH + 5.5);
    ctx.lineTo(needleX + 4.5, barY + barH + 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Live physics river-pull / sweeping telemetry line under weight gauge
    ctx.textAlign = 'left';
    let statusLine = zone.desc;
    let statusColor = PALETTE.mutedText;
    if (match.phase === 'sliding' && shooter && shooter.inPlay) {
      const pullM = shooter.riverPullMeters || 0;
      if (sweeping && pullM >= 0.25) {
        statusLine = `SWEEPING RIVER — PULL +${pullM.toFixed(1)}m · CARVING CHANNEL!`;
        statusColor = '#7ee0ff';
      } else if (sweeping) {
        statusLine = 'SWEEPING — CARVING MELTWATER RIVER AHEAD!';
        statusColor = '#7ee0ff';
      } else if (pullM >= 0.25) {
        statusLine = `IN MELTWATER CURRENT — RIVER PULL +${pullM.toFixed(1)}m`;
        statusColor = '#7ee0ff';
      } else if (match.currentTeam === TEAMS.PLAYER) {
        statusLine = 'HOLD SPACE OR CLICK TO SWEEP & CARVE RIVER!';
        statusColor = '#ffd875';
      } else {
        statusLine = `RIVAL SKIP ${match.rink.skip.name.toUpperCase()} SLIDING`;
        statusColor = TEAM_META.gold.handleHighlight;
      }
    } else if (match.phase === 'aiming' && preview && preview.everEnteredRiver && (preview.riverPullMeters || 0) >= 0.4) {
      statusLine = `TARGETING RIVER CHANNEL — PREDICTED PULL +${preview.riverPullMeters.toFixed(1)}m`;
      statusColor = '#7ee0ff';
    }
    fitFontText(ctx, statusLine, barW, 10.5, 8.5, '700');
    ctx.fillStyle = statusColor;
    ctx.fillText(statusLine, barX, barY + barH + 14);

    // --- RIGHT UTILITY COLUMN ---
    const utilW = 144;
    const utilX = W - padX - utilW;

    const ctaH = 38;
    const isCtaHover = hovered && (hovered.type === 'throw_btn' || hovered.type === 'next_end');
    let ctaLabel = 'THROW ROCK';
    let ctaType = 'throw_btn';
    let ctaFill = '#c42b3a';

    if (match.phase === 'end_scored') {
      ctaLabel = match.isExtraEnd ? 'EXTRA END ▶' : `END ${match.endNumber + 1} ▶`;
      ctaType = 'next_end';
      ctaFill = '#228268';
    } else if (match.phase === 'match_over') {
      ctaLabel = 'NEXT / REMATCH';
      ctaType = 'next_end';
      ctaFill = '#c78c1e';
    } else if (match.phase === 'sliding') {
      ctaLabel = sweeping ? 'CARVING RIVER!' : 'HOLD SWEEP';
      ctaType = 'none';
      ctaFill = sweeping ? '#157ec4' : '#163d58';
    } else if (match.currentTeam === TEAMS.RIVAL) {
      ctaLabel = 'RIVAL TURN';
      ctaType = 'none';
      ctaFill = '#4b3b18';
    }

    ctx.fillStyle = isCtaHover && ctaType !== 'none' ? '#df3b4b' : ctaFill;
    roundRect(ctx, utilX, contentY, utilW, ctaH, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 240, 200, 0.48)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = '#faf6eb';
    fitFontText(ctx, ctaLabel, utilW - 14, 13.5, 10.5, '900');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ctaLabel, utilX + utilW * 0.5, contentY + ctaH * 0.5 + 0.5);
    if (ctaType !== 'none') {
      registerRegion({ type: ctaType, x: utilX, y: contentY, w: utilW, h: ctaH });
    }

    const subY = contentY + ctaH + 8;
    const subH = contentH - ctaH - 8;
    const btnGap = 5;
    const btnW = (utilW - btnGap * 2) / 3;

    const drawMicroBtn = (idx, label, type, active = false) => {
      const bx = utilX + idx * (btnW + btnGap);
      const isHov = hovered && hovered.type === type;
      ctx.fillStyle = active ? '#1a4c6e' : isHov ? PALETTE.hudPanelHover : PALETTE.hudPanel;
      roundRect(ctx, bx, subY, btnW, subH, 6);
      ctx.fill();
      ctx.strokeStyle = isHov ? PALETTE.goldTrim : PALETTE.hudBorder;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.fillStyle = PALETTE.creamText;
      ctx.font = '800 9.5px "Trebuchet MS", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, bx + btnW * 0.5, subY + subH * 0.5 + 0.5);
      registerRegion({ type, x: bx, y: subY, w: btnW, h: subH });
    };
    drawMicroBtn(0, '[L] RINK', 'toggle_rinks', state.drawerOpen);
    drawMicroBtn(1, audioMuted ? '[M] OFF' : '[M] SFX', 'toggle_mute', audioMuted);
    drawMicroBtn(2, '[R] END', 'restart', false);

    // --- CENTER: 3 DECISION CARDS (ZERO TRUNCATION!) ---
    const cardsLeft = padX + gaugePanelW + 12;
    const cardsRight = utilX - 12;
    const cardsAvailW = cardsRight - cardsLeft;
    const cardGap = 9;
    const cardW = (cardsAvailW - cardGap * 2) / 3;

    const displayCards = cards && cards.length > 0 ? cards : [];
    for (let i = 0; i < 3; i++) {
      const card = displayCards[i];
      const cx = cardsLeft + i * (cardW + cardGap);
      const isSel = selectedCard === i + 1;
      const isHov = hovered && hovered.type === 'card' && hovered.slot === i + 1;

      ctx.fillStyle = isSel
        ? PALETTE.hudPanelActive
        : isHov
          ? PALETTE.hudPanelHover
          : PALETTE.hudPanel;
      roundRect(ctx, cx, contentY, cardW, contentH, 8);
      ctx.fill();
      ctx.strokeStyle = isSel
        ? PALETTE.goldTrim
        : isHov
          ? PALETTE.hudBorderBright
          : PALETTE.hudBorder;
      ctx.lineWidth = isSel ? 2.0 : 1.2;
      ctx.stroke();

      if (card) {
        registerRegion({ type: 'card', slot: i + 1, x: cx, y: contentY, w: cardW, h: contentH });

        ctx.fillStyle = isSel ? PALETTE.goldTrim : '#163b54';
        roundRect(ctx, cx + 8, contentY + 9, 20, 20, 4);
        ctx.fill();
        ctx.fillStyle = isSel ? '#081826' : PALETTE.creamText;
        ctx.font = '900 11.5px "Trebuchet MS", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(i + 1), cx + 18, contentY + 19.5);

        const tag = card.tag || 'CALL';
        const tagColor =
          tag === 'RIVER'
            ? '#1385d6'
            : tag === 'HIT'
              ? '#d95d39'
              : tag === 'GUARD'
                ? '#2c7da8'
                : tag === 'FREEZE'
                  ? '#d99a26'
                  : '#249477';
        const tagW = 48;
        ctx.fillStyle = tagColor;
        roundRect(ctx, cx + cardW - tagW - 8, contentY + 10, tagW, 18, 4);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 10.5px "Trebuchet MS", system-ui, sans-serif';
        ctx.fillText(tag, cx + cardW - tagW * 0.5 - 8, contentY + 19.5);

        const shortTitle = formatCardTitle(card.title);
        const titleMaxW = Math.max(50, cardW - 94);
        fitFontText(ctx, shortTitle, titleMaxW, 15, 11, '900');
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = PALETTE.creamText;
        ctx.fillText(shortTitle, cx + 34, contentY + 19.5);

        ctx.textBaseline = 'top';
        ctx.fillStyle = isSel ? '#dceef7' : '#b7cfde';
        drawCleanTwoLineText(ctx, card.desc, cx + 10, contentY + 37, cardW - 20, 14.5);
      }
    }

    // --- BOTTOM SINGLE-LINE HINT BAR ---
    ctx.fillStyle = PALETTE.dimText;
    const hintText =
      'AIM: Mouse / ↑↓ · WEIGHT: Scroll / W-S · TURN: A/D · THROW: Click / Space · SWEEP RIVER: Hold Space · 1-3: Calls · L: Rinks · M: Mute · R: Reset';
    fitFontText(ctx, hintText, W - 24, 10.5, 8.5, '600');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(hintText, W * 0.5, layout.height - 9.5);
  }

  // 4. 12-RINK CAMPAIGN DRAWER OVERLAY
  function drawRinkDrawer(ctx, layout, state, hovered) {
    if (!state.drawerOpen) return;
    const W = layout.width;

    ctx.save();
    ctx.fillStyle = 'rgba(4, 12, 22, 0.78)';
    ctx.fillRect(0, layout.topBarH, W, layout.arenaH);

    const panelW = Math.min(980, W - 64);
    const panelH = Math.min(460, layout.arenaH - 36);
    const px = (W - panelW) * 0.5;
    const py = layout.topBarH + (layout.arenaH - panelH) * 0.5;

    ctx.fillStyle = '#0a1e30';
    roundRect(ctx, px, py, panelW, panelH, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.goldTrim;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.creamText;
    ctx.font = '900 20px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillText('12-RINK MELTWATER TOUR', px + 22, py + 28);

    ctx.fillStyle = '#7ed9ff';
    ctx.font = '700 12px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillText(
      `${CAMPAIGN.stats.rinkCount} RINKS · ${CAMPAIGN.stats.endCount} ENDS · ${CAMPAIGN.stats.riverBendCount.toLocaleString()} RIVER BENDS`,
      px + 22,
      py + 48
    );

    const closeX = px + panelW - 92;
    const closeY = py + 16;
    const isCloseHov = hovered && hovered.type === 'close_rinks';
    ctx.fillStyle = isCloseHov ? '#1e4a6a' : '#133148';
    roundRect(ctx, closeX, closeY, 72, 28, 6);
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudBorderBright;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = PALETTE.creamText;
    ctx.font = '800 11.5px "Trebuchet MS", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CLOSE [L]', closeX + 36, closeY + 14.5);
    registerRegion({ type: 'close_rinks', x: closeX, y: closeY, w: 72, h: 28 });

    const cols = 4;
    const rows = 3;
    const pad = 16;
    const gap = 10;
    const gridY = py + 66;
    const gridW = panelW - pad * 2;
    const gridH = panelH - 82;
    const cellW = (gridW - gap * (cols - 1)) / cols;
    const cellH = (gridH - gap * (rows - 1)) / rows;

    for (let i = 0; i < CAMPAIGN.rinks.length; i++) {
      const r = CAMPAIGN.rinks[i];
      const col = i % cols;
      const row = Math.floor(i / cols);
      const cx = px + pad + col * (cellW + gap);
      const cy = gridY + row * (cellH + gap);
      const isCurrent = state.match.rinkIndex === i;
      const isWon = state.completedRinks && state.completedRinks.has(i);
      const isHov = hovered && hovered.type === 'select_rink' && hovered.rinkIndex === i;

      ctx.fillStyle = isCurrent ? '#17405d' : isHov ? '#13354d' : '#0d2538';
      roundRect(ctx, cx, cy, cellW, cellH, 8);
      ctx.fill();
      ctx.strokeStyle = isCurrent ? PALETTE.goldTrim : isWon ? '#3eb489' : PALETTE.hudBorder;
      ctx.lineWidth = isCurrent ? 2 : 1.1;
      ctx.stroke();

      registerRegion({ type: 'select_rink', rinkIndex: i, x: cx, y: cy, w: cellW, h: cellH });

      ctx.fillStyle = '#38bdf8';
      roundRect(ctx, cx + 6, cy + 8, 4, cellH - 16, 2);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = isWon ? '#6ce0b3' : PALETTE.goldTrim;
      ctx.font = '800 10px "Trebuchet MS", system-ui, sans-serif';
      ctx.fillText(`#${r.number} · ${r.city.toUpperCase()}${isWon ? ' · WON ★' : ''}`, cx + 16, cy + 8);

      ctx.fillStyle = PALETTE.creamText;
      fitFontText(ctx, r.name, cellW - 22, 12.5, 10, '800');
      ctx.fillText(r.name, cx + 16, cy + 23);

      ctx.fillStyle = PALETTE.mutedText;
      ctx.font = '600 10.5px "Trebuchet MS", system-ui, sans-serif';
      ctx.fillText(`Skip: ${r.skip.name}`, cx + 16, cy + 43);
      const statLine = `${r.iceTag} · Curl ${r.curlStrength.toFixed(2)} · Melt ${r.meltRate.toFixed(2)}x`;
      fitFontText(ctx, statLine, cellW - 22, 10.5, 9, '600');
      ctx.fillText(statLine, cx + 16, cy + 58);
    }

    ctx.restore();
  }

  function render(ctx, layout, state, hovered) {
    interactiveRegions = [];
    drawTopBar(ctx, layout, state.match, hovered);
    drawBottomDock(ctx, layout, state, hovered);
    drawConsequenceBanner(ctx, layout, state.match);
    drawRinkDrawer(ctx, layout, state, hovered);
  }

  return {
    render,
    getInteractiveRegions() {
      return interactiveRegions;
    },
  };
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

function drawCleanTwoLineText(ctx, text, x, y, maxW, lineH) {
  if (!text) return;
  for (let size = 11.2; size >= 8.8; size -= 0.6) {
    ctx.font = `600 ${size}px "Trebuchet MS", system-ui, sans-serif`;
    const words = text.split(' ');
    const lines = [];
    let current = '';
    for (let i = 0; i < words.length; i++) {
      const test = current ? `${current} ${words[i]}` : words[i];
      if (ctx.measureText(test).width <= maxW || !current) {
        current = test;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    if (current) lines.push(current);
    if (lines.length <= 2 && lines.every((l) => ctx.measureText(l).width <= maxW + 1)) {
      for (let k = 0; k < lines.length; k++) {
        ctx.fillText(lines[k], x, y + k * lineH);
      }
      return;
    }
  }
  ctx.font = '600 8.5px "Trebuchet MS", system-ui, sans-serif';
  const words = text.split(' ');
  const mid = Math.ceil(words.length / 2);
  ctx.fillText(words.slice(0, mid).join(' '), x, y);
  ctx.fillText(words.slice(mid).join(' '), x, y + lineH);
}
