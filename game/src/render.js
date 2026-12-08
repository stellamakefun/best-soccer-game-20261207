// Everything the eye sees: the stadium, the striped pitch, the goals, the
// players and the ball, the scoreboard, and the title, goal and full-time
// screens. All drawing is plain canvas 2D; nothing is loaded from a file.
import { BALL_RADIUS, CANVAS_HEIGHT, CANVAS_WIDTH, FIELD, GOAL, MATCH_MINUTES, PLAYER_RADIUS, TEAMS } from './config.js';
import { mulberry32 } from './teams.js';

const CROWD_COLORS = ['#f2f2f2', '#ffd23e', '#ff8a5c', '#7ec8ff', '#ff5c8a', '#9dff6e', '#e8e8e8'];
const CONFETTI_COLORS = ['#ffd23e', '#ff5c8a', '#7ec8ff', '#9dff6e', '#ffffff', '#ff8a5c'];

/** One crowd dot in the stands, placed once with a fixed seed. */
function buildCrowd() {
  const random = mulberry32(20261208);
  const dots = [];
  const bands = [
    { x0: 30, y0: 34, x1: CANVAS_WIDTH - 30, y1: 100, gap: 13 },
    { x0: 30, y0: CANVAS_HEIGHT - 46, x1: CANVAS_WIDTH - 30, y1: CANVAS_HEIGHT - 8, gap: 13 },
    { x0: 26, y0: 112, x1: 84, y1: CANVAS_HEIGHT - 56, gap: 14 },
    { x0: CANVAS_WIDTH - 84, y0: 112, x1: CANVAS_WIDTH - 26, y1: CANVAS_HEIGHT - 56, gap: 14 },
  ];
  for (const band of bands) {
    for (let y = band.y0 + 6; y < band.y1; y += band.gap) {
      for (let x = band.x0 + 6; x < band.x1; x += band.gap) {
        dots.push({
          x: x + (random() - 0.5) * 5,
          y: y + (random() - 0.5) * 4,
          color: CROWD_COLORS[Math.floor(random() * CROWD_COLORS.length)],
          phase: random() * Math.PI * 2,
          r: 2.4 + random() * 1.8,
        });
      }
    }
  }
  return dots;
}

const CROWD = buildCrowd();

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, font, color, align = 'center') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

/** The clock as a football minute: 67' or 90+2'. */
export function clockText(minutes) {
  const whole = Math.floor(minutes);
  if (whole >= MATCH_MINUTES) return "90'";
  return `${whole + 1}'`;
}

export function drawWorld(ctx, world, view) {
  const { time } = view;
  drawStands(ctx, world, time);
  drawPitch(ctx);
  drawGoals(ctx);
  drawPlayers(ctx, world, time);
  drawBall(ctx, world.ball);
  drawConfetti(ctx, world);
  drawScoreboard(ctx, world);
  drawCommentary(ctx, world);
  drawStamina(ctx, world);
  drawHint(ctx, world);
  if (view.screen === 'title') drawTitle(ctx, world);
  if (view.screen === 'half') drawHalftime(ctx, world);
  if (view.screen === 'goal') drawGoalBanner(ctx, world, time);
  if (view.screen === 'end') drawFullTime(ctx, world);
}

/** The live commentary feed: the last three moments, under the scoreboard. */
function drawCommentary(ctx, world) {
  if (!world.commentary || world.commentary.length === 0) return;
  const lines = world.commentary.slice(-3);
  const y0 = 88;
  lines.forEach((line, i) => {
    const alpha = 0.45 + 0.55 * ((i + 1) / lines.length);
    ctx.globalAlpha = alpha;
    ctx.font = 'bold 13px sans-serif';
    const width = ctx.measureText(`${line.min}' ${line.text}`).width;
    ctx.fillStyle = 'rgba(6, 12, 22, 0.72)';
    roundRect(ctx, 24, y0 + i * 22 - 10, width + 18, 19, 9);
    ctx.fill();
    text(ctx, `${line.min}' ${line.text}`, 33, y0 + i * 22, 'bold 13px sans-serif', '#ffe9a8', 'left');
    ctx.globalAlpha = 1;
  });
}

/** Dark stadium bowl and the crowd around the pitch. */
function drawStands(ctx, world, time) {
  const gradient = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
  gradient.addColorStop(0, '#0d1b2e');
  gradient.addColorStop(1, '#0a1420');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Floodlight glow in the corners.
  ctx.fillStyle = 'rgba(255, 244, 200, 0.05)';
  ctx.beginPath();
  ctx.ellipse(70, 60, 180, 60, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(CANVAS_WIDTH - 70, 60, 180, 60, 0, 0, Math.PI * 2);
  ctx.fill();

  // Advertising boards between the stands and the pitch.
  ctx.fillStyle = '#101c2b';
  ctx.fillRect(FIELD.x - 14, FIELD.y - 14, FIELD.width + 28, 10);
  ctx.fillRect(FIELD.x - 14, FIELD.y + FIELD.height + 4, FIELD.width + 28, 10);
  text(ctx, '灯塔杯 · LIGHTHOUSE CUP', CANVAS_WIDTH / 2, FIELD.y - 9, 'bold 9px sans-serif', '#5f7fa3');
  text(ctx, '星帆体育 · STAR SAIL SPORTS', CANVAS_WIDTH / 2, FIELD.y + FIELD.height + 9, 'bold 9px sans-serif', '#5f7fa3');

  // The crowd: dots that bounce when the excitement is high.
  const excitement = world.crowdExcitement;
  for (const dot of CROWD) {
    const jump = excitement > 0.05 ? Math.abs(Math.sin(time * 9 + dot.phase)) * excitement * 7 : 0;
    ctx.fillStyle = dot.color;
    ctx.globalAlpha = 0.55 + excitement * 0.45;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y - jump, dot.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Mowing stripes, touchlines, boxes, spots and the centre circle. */
let pitchTexture = null;
function drawPitch(ctx) {
  const stripeCount = 12;
  for (let i = 0; i < stripeCount; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e4f' : '#2a8f47';
    ctx.fillRect(FIELD.x + (i * FIELD.width) / stripeCount, FIELD.y, FIELD.width / stripeCount, FIELD.height);
  }
  // A pre-rendered speckle of grass so the pitch is not flat plastic.
  if (typeof document !== 'undefined') {
    if (!pitchTexture) {
      pitchTexture = document.createElement('canvas');
      pitchTexture.width = FIELD.width;
      pitchTexture.height = FIELD.height;
      const pctx = pitchTexture.getContext('2d');
      const random = mulberry32(20261208);
      for (let i = 0; i < 900; i += 1) {
        pctx.fillStyle = random() < 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)';
        pctx.fillRect(random() * FIELD.width, random() * FIELD.height, 2 + random() * 3, 1 + random() * 2);
      }
    }
    ctx.drawImage(pitchTexture, FIELD.x, FIELD.y);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(FIELD.x, FIELD.y, FIELD.width, FIELD.height);

  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(FIELD.x + FIELD.width / 2, FIELD.y);
  ctx.lineTo(FIELD.x + FIELD.width / 2, FIELD.y + FIELD.height);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(FIELD.x + FIELD.width / 2, FIELD.y + FIELD.height / 2, 62, 0, Math.PI * 2);
  ctx.stroke();
  // A small lighthouse emblem at the centre spot.
  const cx = FIELD.x + FIELD.width / 2;
  const cy = FIELD.y + FIELD.height / 2;
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(cx - 5, cy - 16, 10, 26);
  ctx.beginPath();
  ctx.moveTo(cx - 7, cy - 16);
  ctx.lineTo(cx, cy - 26);
  ctx.lineTo(cx + 7, cy - 16);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,210,62,0.8)';
  ctx.beginPath();
  ctx.arc(cx, cy - 21, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,62,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 21);
  ctx.lineTo(cx + 26, cy - 30);
  ctx.moveTo(cx, cy - 21);
  ctx.lineTo(cx - 26, cy - 30);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(FIELD.x + FIELD.width / 2, FIELD.y + FIELD.height / 2, 4, 0, Math.PI * 2);
  ctx.fill();

  // Penalty areas, six-yard boxes and spots, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? FIELD.x : FIELD.x + FIELD.width;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(
      side === 0 ? x0 : x0 - 168,
      FIELD.y + (FIELD.height - 300) / 2,
      168,
      300,
    );
    ctx.strokeRect(
      side === 0 ? x0 : x0 - 72,
      FIELD.y + (FIELD.height - 190) / 2,
      72,
      190,
    );
    ctx.beginPath();
    ctx.arc(x0 + dir * 118, FIELD.y + FIELD.height / 2, 3.5, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs.
    ctx.beginPath();
    ctx.arc(side === 0 ? FIELD.x : FIELD.x + FIELD.width, FIELD.y, 14, side === 0 ? 0 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(side === 0 ? FIELD.x : FIELD.x + FIELD.width, FIELD.y + FIELD.height, 14, side === 0 ? -Math.PI / 2 : Math.PI, side === 0 ? 0 : Math.PI * 1.5);
    ctx.stroke();
  }
}

/** Goals with posts and nets, sticking out behind each goal line. */
function drawGoals(ctx) {
  const goalTop = FIELD.y + (FIELD.height - GOAL.width) / 2;
  for (const side of [0, 1]) {
    const x0 = side === 0 ? FIELD.x : FIELD.x + FIELD.width;
    const dir = side === 0 ? -1 : 1;
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(
      side === 0 ? x0 - GOAL.depth : x0,
      goalTop,
      GOAL.depth,
      GOAL.width,
    );
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x0 + dir * (i * GOAL.depth) / 4, goalTop);
      ctx.lineTo(x0 + dir * (i * GOAL.depth) / 4, goalTop + GOAL.width);
      ctx.stroke();
    }
    for (let i = 1; i < 5; i += 1) {
      ctx.beginPath();
      ctx.moveTo(side === 0 ? x0 - GOAL.depth : x0, goalTop + (i * GOAL.width) / 5);
      ctx.lineTo(side === 0 ? x0 : x0 + GOAL.depth, goalTop + (i * GOAL.width) / 5);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x0, goalTop);
    ctx.lineTo(x0 + dir * GOAL.depth, goalTop);
    ctx.lineTo(x0 + dir * GOAL.depth, goalTop + GOAL.width);
    ctx.lineTo(x0, goalTop + GOAL.width);
    ctx.stroke();
  }
}

/** Players: kit-coloured discs with numbers, a facing tick, and a ring on the one you control. */
function drawPlayers(ctx, world, time) {
  const players = [...world.teams[0].players, ...world.teams[1].players]
    .sort((a, b) => a.y - b.y);
  for (const player of players) {
    const team = world.teams.find((t) => t.def.id === player.team).def;
    const isControlled = player === world.controlled;
    // A running bob: the disc breathes with the player's speed.
    const speed = Math.hypot(player.vx, player.vy);
    const bob = speed > 60 ? Math.sin(time * 14 + player.x * 0.05) * 1.2 : 0;
    const sliding = player.slideTimer > 0;
    const stumbled = player.stumbleTimer > 0;

    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(player.x + 2, player.y + PLAYER_RADIUS - 2, sliding ? PLAYER_RADIUS + 8 : PLAYER_RADIUS, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Control ring, pulsing gently.
    if (isControlled) {
      const pulse = 3 + Math.sin(time * 5) * 1.5;
      ctx.strokeStyle = '#ffd23e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER_RADIUS + 6 + pulse * 0.3, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (sliding) {
      // A slide is a stretched lunge along the facing, with motion lines.
      ctx.save();
      ctx.translate(player.x, player.y + bob);
      ctx.rotate(player.facing);
      ctx.fillStyle = team.primary;
      ctx.beginPath();
      ctx.ellipse(0, 0, PLAYER_RADIUS + 9, PLAYER_RADIUS - 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = team.trim;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath();
        ctx.moveTo(player.x - Math.cos(player.facing) * (PLAYER_RADIUS + 16 + i * 8), player.y - Math.sin(player.facing) * (PLAYER_RADIUS + 16 + i * 8) + (i - 1) * 7);
        ctx.lineTo(player.x - Math.cos(player.facing) * (PLAYER_RADIUS + 4 + i * 8), player.y - Math.sin(player.facing) * (PLAYER_RADIUS + 4 + i * 8) + (i - 1) * 7);
        ctx.stroke();
      }
      text(ctx, String(player.number), player.x, player.y + bob + 0.5, 'bold 13px sans-serif', '#ffffff');
      continue;
    }

    // Kit disc with a darker trim ring.
    ctx.fillStyle = team.primary;
    ctx.beginPath();
    ctx.arc(player.x, player.y + bob, PLAYER_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.stroke();

    // A white band across the shirt so the two kits read apart at a glance.
    ctx.save();
    ctx.beginPath();
    ctx.arc(player.x, player.y + bob, PLAYER_RADIUS - 1, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = team.secondary;
    ctx.fillRect(player.x - PLAYER_RADIUS, player.y + bob - 4, PLAYER_RADIUS * 2, 8);
    ctx.restore();

    // Facing tick.
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(player.x + Math.cos(player.facing) * (PLAYER_RADIUS - 3), player.y + bob + Math.sin(player.facing) * (PLAYER_RADIUS - 3));
    ctx.lineTo(player.x + Math.cos(player.facing) * (PLAYER_RADIUS + 4), player.y + bob + Math.sin(player.facing) * (PLAYER_RADIUS + 4));
    ctx.stroke();

    // Shirt number.
    text(ctx, String(player.number), player.x, player.y + bob + 0.5, 'bold 13px sans-serif', '#ffffff');
    if (player.role === 'GK') {
      text(ctx, 'GK', player.x, player.y - PLAYER_RADIUS - 10, 'bold 10px sans-serif', '#ffd23e');
    }
    if (stumbled) {
      // Dizzy stars over a tackler who missed.
      text(ctx, '✦ ✦', player.x, player.y - PLAYER_RADIUS - 12, 'bold 12px sans-serif', '#ffd23e');
    }

    // Shot-charge bar over the carrier while a shot winds up.
    if (isControlled && player.hasBall && (player.charge || 0) > 0) {
      const bw = 52;
      const bx = player.x - bw / 2;
      const by = player.y - PLAYER_RADIUS - 24;
      ctx.fillStyle = 'rgba(6, 12, 22, 0.8)';
      roundRect(ctx, bx - 3, by - 3, bw + 6, 12, 6);
      ctx.fill();
      const ratio = player.charge;
      ctx.fillStyle = ratio < 0.5 ? '#37d67a' : ratio < 0.85 ? '#ffd23e' : '#ff5c5c';
      roundRect(ctx, bx, by, Math.max(4, bw * ratio), 6, 3);
      ctx.fill();
      text(ctx, '力量', bx + bw / 2, by - 10, 'bold 10px sans-serif', '#ffffff');
    }
  }
}

/** The ball, with a shadow that stays on the grass while the ball rises. */
function drawBall(ctx, ball) {
  const lift = ball.z;
  // Shadow shrinks and fades as the ball climbs.
  const shadowScale = Math.max(0.45, 1 - lift / 220);
  ctx.fillStyle = `rgba(0,0,0,${0.35 * shadowScale})`;
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + BALL_RADIUS - 1, BALL_RADIUS * shadowScale, 4 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  const bx = ball.x;
  const by = ball.y - lift;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(bx, by, BALL_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1c2733';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Pentagon spots, so the ball reads even at speed.
  ctx.fillStyle = '#1c2733';
  ctx.beginPath();
  ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
  ctx.fill();
  for (const [dx, dy] of [[-6, -4], [6, -4], [-6, 5], [6, 5]]) {
    ctx.beginPath();
    ctx.arc(bx + dx, by + dy, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  // Motion streak when it flies.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 420) {
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(bx - (ball.vx / speed) * 26, by - (ball.vy / speed) * 26);
    ctx.lineTo(bx - (ball.vx / speed) * 6, by - (ball.vy / speed) * 6);
    ctx.stroke();
  }
}

function drawConfetti(ctx, world) {
  for (const piece of world.confetti) {
    ctx.fillStyle = piece.color;
    ctx.globalAlpha = Math.max(0, piece.life);
    ctx.fillRect(piece.x, piece.y, 6, 4);
  }
  ctx.globalAlpha = 1;
}

/** The scoreboard: names, score and clock, big and centred at the top. */
function drawScoreboard(ctx, world) {
  const w = 560;
  const h = 62;
  const x = (CANVAS_WIDTH - w) / 2;
  const y = 14;
  ctx.fillStyle = 'rgba(8, 16, 28, 0.92)';
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 2;
  ctx.stroke();

  const [home, away] = TEAMS;
  text(ctx, home.name, x + 118, y + h / 2 - 1, 'bold 26px sans-serif', '#ffffff');
  text(ctx, away.name, x + w - 118, y + h / 2 - 1, 'bold 26px sans-serif', '#ffffff');
  // Kit chips beside each name.
  ctx.fillStyle = home.primary;
  ctx.beginPath();
  ctx.arc(x + 34, y + h / 2, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = away.primary;
  ctx.beginPath();
  ctx.arc(x + w - 34, y + h / 2, 11, 0, Math.PI * 2);
  ctx.fill();

  text(ctx, `${world.score.home}  -  ${world.score.away}`, x + w / 2, y + h / 2 - 8, 'bold 30px sans-serif', '#ffd23e');
  const half = world.screen === 'title'
    ? '灯塔杯决赛'
    : world.minutes < 45 ? '上半场' : world.minutes < MATCH_MINUTES ? '下半场' : '全场结束';
  const clock = world.screen === 'title' ? '待开球' : clockText(world.minutes);
  text(ctx, `${clock}  ${half}`, x + w / 2, y + h - 15, 'bold 13px sans-serif', '#9fb8d4');
}

/** Stamina bar for the player you control, bottom left, on a dark pill. */
function drawStamina(ctx, world) {
  const player = world.controlled;
  if (!player) return;
  const x = 24;
  const y = CANVAS_HEIGHT - 34;
  const w = 210;
  const h = 12;
  ctx.fillStyle = 'rgba(6, 12, 22, 0.75)';
  roundRect(ctx, x - 10, y - 24, w + 118, 40, 10);
  ctx.fill();
  text(ctx, `体力 ${player.number}号`, x, y - 12, 'bold 13px sans-serif', '#ffffff', 'left');
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x, y, w, h, 6);
  ctx.fill();
  const ratio = player.stamina / 100;
  ctx.fillStyle = ratio > 0.35 ? '#37d67a' : ratio > 0.12 ? '#ffd23e' : '#ff5c5c';
  if (ratio > 0) {
    roundRect(ctx, x, y, Math.max(8, w * ratio), h, 6);
    ctx.fill();
  }
  text(ctx, 'Shift 冲刺', x + w + 12, y + h / 2, 'bold 12px sans-serif', '#9fb8d4', 'left');
}

function drawHint(ctx, world) {
  const hint = world.screen === 'play'
    ? 'WASD/方向键 移动 · Space 传球 · J 直塞 · K 按住蓄力射门 · L 滑铲 · Tab 换人 · 点击队友传球，点击球门方向射门'
    : '';
  if (!hint) return;
  ctx.font = '12px sans-serif';
  const width = ctx.measureText(hint).width;
  ctx.fillStyle = 'rgba(6, 12, 22, 0.75)';
  roundRect(ctx, CANVAS_WIDTH / 2 - width / 2 - 14, CANVAS_HEIGHT - 26, width + 28, 20, 10);
  ctx.fill();
  text(ctx, hint, CANVAS_WIDTH / 2, CANVAS_HEIGHT - 15, '12px sans-serif', 'rgba(255,255,255,0.85)');
}

/** Title screen over the lined-up pitch. */
function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(6, 12, 22, 0.72)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  text(ctx, '灯 塔 杯', CANVAS_WIDTH / 2, 168, 'bold 92px "Noto Serif CJK SC", serif', '#ffd23e');
  text(ctx, 'LIGHTHOUSE CUP · 五人制足球决赛', CANVAS_WIDTH / 2, 238, 'bold 24px sans-serif', '#ffffff');
  text(ctx, '灯塔港  vs  星帆联', CANVAS_WIDTH / 2, 296, 'bold 30px sans-serif', '#ffffff');
  ctx.fillStyle = TEAMS[0].primary;
  ctx.beginPath();
  ctx.arc(CANVAS_WIDTH / 2 - 150, 296, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = TEAMS[1].primary;
  ctx.beginPath();
  ctx.arc(CANVAS_WIDTH / 2 + 150, 296, 14, 0, Math.PI * 2);
  ctx.fill();

  const lines = [
    'WASD / 方向键 — 带球跑动',
    'Space — 传球给跑位最好的队友（也可点击队友传球）',
    'J — 直塞球，送到前插队友身前空当',
    'K 或 Enter — 按住蓄力，松手射门（力量越大越快、弧线越高，也越容易打偏）',
    'L — 滑铲抢断（铲空会倒地，留给对手空当）',
    'Shift — 冲刺（消耗体力） · Tab — 换人 · M — 静音',
    '中场休息会换上两名生力军，体力见底的球员下场',
  ];
  lines.forEach((line, i) => {
    text(ctx, line, CANVAS_WIDTH / 2, 352 + i * 29, '17px sans-serif', '#dbe7f3');
  });
  const blink = 0.6 + 0.4 * Math.sin(world.animTime * 4);
  ctx.globalAlpha = blink;
  text(ctx, '按 Enter 或点击开始比赛', CANVAS_WIDTH / 2, 574, 'bold 26px sans-serif', '#ffd23e');
  ctx.globalAlpha = 1;
  text(ctx, '90 分钟 · 中场休息换人 · 先到终场哨为准', CANVAS_WIDTH / 2, 616, '15px sans-serif', '#9fb8d4');
}

/** The goal banner: scorer, new score, and the crowd going wild behind it. */
function drawGoalBanner(ctx, world, time) {
  const team = world.lastGoalTeam === 'home' ? TEAMS[0] : TEAMS[1];
  const pop = Math.min(1, world.goalTimer * 3);
  ctx.save();
  ctx.translate(CANVAS_WIDTH / 2, 250);
  ctx.scale(0.8 + 0.2 * pop, 0.8 + 0.2 * pop);
  ctx.fillStyle = 'rgba(6, 12, 22, 0.78)';
  roundRect(ctx, -330, -78, 660, 156, 18);
  ctx.fill();
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 3;
  ctx.stroke();
  text(ctx, '进 球 ！', 0, -34, 'bold 64px "Noto Serif CJK SC", serif', '#ffd23e');
  text(ctx, `${team.name}  ${world.score.home} - ${world.score.away}`, 0, 34, 'bold 30px sans-serif', '#ffffff');
  ctx.restore();
  void time;
}

/** Halftime: the score, the subs that just came on, and the way back in. */
function drawHalftime(ctx, world) {
  ctx.fillStyle = 'rgba(6, 12, 22, 0.72)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  text(ctx, '中 场 休 息', CANVAS_WIDTH / 2, 168, 'bold 72px "Noto Serif CJK SC", serif', '#ffffff');
  text(ctx, 'HALF TIME', CANVAS_WIDTH / 2, 222, 'bold 20px sans-serif', '#9fb8d4');
  const [home, away] = TEAMS;
  text(ctx, `${home.name}  ${world.score.home}  -  ${world.score.away}  ${away.name}`, CANVAS_WIDTH / 2, 300, 'bold 44px sans-serif', '#ffd23e');
  const subsLine = (nums) => (nums && nums.length > 0 ? `${nums.join('号、')}号上场` : '暂无换人');
  text(ctx, `灯塔港：${subsLine(world.halfSubs.home)}   ·   星帆联：${subsLine(world.halfSubs.away)}`, CANVAS_WIDTH / 2, 372, '20px sans-serif', '#dbe7f3');
  text(ctx, `射门 ${world.stats.shotsHome} - ${world.stats.shotsAway}   射正 ${world.stats.onTargetHome} - ${world.stats.onTargetAway}`, CANVAS_WIDTH / 2, 420, '20px sans-serif', '#dbe7f3');
  const blink = 0.6 + 0.4 * Math.sin(world.animTime * 4);
  ctx.globalAlpha = blink;
  text(ctx, '按 Enter 开始下半场', CANVAS_WIDTH / 2, 520, 'bold 26px sans-serif', '#ffd23e');
  ctx.globalAlpha = 1;
}

/** Full-time screen: the result, the scorer's line, and restart. */
function drawFullTime(ctx, world) {
  ctx.fillStyle = 'rgba(6, 12, 22, 0.78)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  text(ctx, '全 场 结 束', CANVAS_WIDTH / 2, 140, 'bold 72px "Noto Serif CJK SC", serif', '#ffffff');
  text(ctx, 'FULL TIME', CANVAS_WIDTH / 2, 194, 'bold 20px sans-serif', '#9fb8d4');
  const [home, away] = TEAMS;
  text(ctx, `${home.name}  ${world.score.home}  -  ${world.score.away}  ${away.name}`, CANVAS_WIDTH / 2, 272, 'bold 44px sans-serif', '#ffd23e');
  let verdict;
  if (world.score.home > world.score.away) verdict = '灯塔港捧起灯塔杯！';
  else if (world.score.away > world.score.home) verdict = '星帆联客场夺冠！';
  else verdict = '平局——两队共享灯塔杯之夜！';
  text(ctx, verdict, CANVAS_WIDTH / 2, 338, 'bold 30px sans-serif', '#ffffff');
  const totalPoss = world.possession.home + world.possession.away;
  const possHome = totalPoss > 0 ? Math.round((world.possession.home / totalPoss) * 100) : 50;
  text(ctx, `射门 ${world.stats.shotsHome} - ${world.stats.shotsAway}   射正 ${world.stats.onTargetHome} - ${world.stats.onTargetAway}   扑救 ${world.stats.savesHome} - ${world.stats.savesAway}`, CANVAS_WIDTH / 2, 398, '20px sans-serif', '#dbe7f3');
  text(ctx, `控球 ${possHome}% - ${100 - possHome}%   传球 ${world.stats.passesHome} - ${world.stats.passesAway}`, CANVAS_WIDTH / 2, 436, '20px sans-serif', '#dbe7f3');
  if (world.motm) {
    const teamName = world.motm.team === 'home' ? '灯塔港' : '星帆联';
    text(ctx, `全场最佳：${teamName} ${world.motm.number}号（${world.motm.goals} 球，${world.motm.shots} 脚射门）`, CANVAS_WIDTH / 2, 482, 'bold 22px sans-serif', '#ffd23e');
  }
  const blink = 0.6 + 0.4 * Math.sin(world.animTime * 4);
  ctx.globalAlpha = blink;
  text(ctx, '按 R 再来一场', CANVAS_WIDTH / 2, 556, 'bold 26px sans-serif', '#ffd23e');
  ctx.globalAlpha = 1;
}

export { CONFETTI_COLORS };
