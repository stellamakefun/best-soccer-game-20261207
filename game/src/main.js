// The match itself: world state, the state machine (title, play, goal, end),
// passing, shooting, tackling, goalkeeping saves, the clock, and the frame
// loop. The simulation steps at a fixed rate; rendering reads the world.
import { BALL, FIELD, GOAL, MATCH_MINUTES, MINUTES_PER_SECOND, PLAYER, STEP } from './config.js';
import { Input } from './input.js';
import { canTrap, dribble, kick, makeBall, resetBall, stepBall } from './ball.js';
import { attackGoal, choosePassTarget, goalkeeperTarget, leadPosition, shootAngle, shouldPass, shouldShoot, tryTackle, updateOpponents, updateTeammates } from './ai.js';
import { SoundFX } from './audio.js';
import { drawWorld } from './render.js';
import { goalkeeper, integratePlayer, makeTeam, mulberry32, outfield, resetPositions, steerToward, updateStamina } from './teams.js';
import { stageShot } from './shots.js';

export function createWorld(seed = (Math.random() * 1e9) | 0) {
  const world = {
    random: mulberry32(seed),
    teams: [makeTeam(0), makeTeam(1)],
    ball: makeBall(),
    controlled: null,
    screen: 'title',
    score: { home: 0, away: 0 },
    minutes: 0,
    time: 0,
    animTime: 0,
    goalTimer: 0,
    lastGoalTeam: null,
    crowdExcitement: 0,
    confetti: [],
    stats: { shotsHome: 0, shotsAway: 0, passesHome: 0, passesAway: 0 },
    passTarget: null,
    passTimer: 0,
    gkTimer: 0,
    manualControlUntil: 0,
    sounds: new SoundFX(),
  };
  resetPositions(world.teams, 'home');
  resetBall(world.ball);
  world.controlled = world.teams[0].players.find((player) => player.role === 'FW');
  return world;
}

/** Fresh match state, keeping the teams: score, clock, stats and crowd reset. */
export function resetMatch(world, kickoffTeamId = 'home') {
  world.score = { home: 0, away: 0 };
  world.minutes = 0;
  world.stats = { shotsHome: 0, shotsAway: 0, passesHome: 0, passesAway: 0 };
  world.crowdExcitement = 0;
  world.confetti = [];
  world.passTarget = null;
  world.lastGoalTeam = null;
  kickoff(world, kickoffTeamId);
}

/** Line up for a kickoff and give the ball to the kicking team's forward. */
export function kickoff(world, teamId) {
  resetPositions(world.teams, teamId);
  resetBall(world.ball);
  const team = world.teams.find((t) => t.def.id === teamId);
  const forward = team.players.find((player) => player.role === 'FW');
  forward.x = FIELD.x + FIELD.width / 2 - 12;
  forward.y = FIELD.y + FIELD.height / 2;
  dribble(world.ball, forward);
  world.controlled = teamId === 'home' ? forward : nearestHomeOutfielder(world);
  world.passTarget = null;
}

function nearestHomeOutfielder(world) {
  const home = world.teams[0];
  let best = null;
  let bestDist = Infinity;
  for (const player of outfield(home)) {
    const dist = Math.hypot(player.x - world.ball.x, player.y - world.ball.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = player;
    }
  }
  return best;
}

/** Who the player controls: the carrier when home has it, else the nearest outfielder. */
function refreshControl(world) {
  const ball = world.ball;
  if (ball.owner && ball.owner.team === 'home') {
    world.controlled = ball.owner;
    return;
  }
  if (world.time < world.manualControlUntil) return;
  world.controlled = nearestHomeOutfielder(world);
}

/** Cycle control to the next-nearest home outfielder. */
function switchControl(world) {
  const home = world.teams[0];
  const players = outfield(home)
    .slice()
    .sort((a, b) => Math.hypot(a.x - world.ball.x, a.y - world.ball.y) - Math.hypot(b.x - world.ball.x, b.y - world.ball.y));
  const index = players.indexOf(world.controlled);
  world.controlled = players[(index + 1) % players.length];
  world.manualControlUntil = world.time + 2.5;
}

/** Pass from the carrier to the best teammate in the aim direction. */
export function doPass(world, carrier, aim) {
  const team = world.teams.find((t) => t.def.id === carrier.team);
  const target = choosePassTarget(team, carrier, aim, world.random);
  if (!target) return false;
  const lead = leadPosition(target, BALL.passLead);
  const angle = Math.atan2(lead.y - carrier.y, lead.x - carrier.x);
  const dist = Math.hypot(lead.x - carrier.x, lead.y - carrier.y);
  const speed = Math.min(BALL.maxSpeed, BALL.passSpeed + dist * 0.35);
  kick(world.ball, angle, speed, 0, carrier.team);
  world.ball.gracePlayer = carrier;
  world.ball.graceTimer = 0.35;
  carrier.passCooldown = 0.8;
  world.passTarget = target;
  world.passTimer = 1.5;
  if (carrier.team === 'home') world.stats.passesHome += 1;
  else world.stats.passesAway += 1;
  world.sounds.kick(0.7);
  return true;
}

/** Shoot at the goal the carrier's team attacks. */
export function doShoot(world, carrier) {
  const team = world.teams.find((t) => t.def.id === carrier.team);
  const { angle } = shootAngle(team, carrier, world.random);
  const dist = Math.hypot(attackGoal(team).x - carrier.x, attackGoal(team).y - carrier.y);
  const speed = Math.min(BALL.maxSpeed, BALL.shootSpeed - dist * 0.25);
  kick(world.ball, angle, speed, BALL.shootLift, carrier.team);
  world.ball.gracePlayer = carrier;
  world.ball.graceTimer = 0.35;
  if (carrier.team === 'home') world.stats.shotsHome += 1;
  else world.stats.shotsAway += 1;
  world.sounds.kick(1);
}

/** A goalkeeper close to a fast incoming shot smothers it. */
function goalkeeperSaves(world, dt) {
  for (const team of world.teams) {
    const keeper = goalkeeper(team);
    keeper.saveTimer = Math.max(0, (keeper.saveTimer || 0) - dt);
    if (keeper.saveTimer > 0 || world.ball.owner || world.ball.z > 40) continue;
    const speed = Math.hypot(world.ball.vx, world.ball.vy);
    if (speed < 320) continue;
    const goal = team.def.attackRight ? FIELD.x : FIELD.x + FIELD.width;
    const towardGoal = team.def.attackRight ? world.ball.vx < 0 : world.ball.vx > 0;
    if (!towardGoal) continue;
    const nearGoal = team.def.attackRight
      ? world.ball.x < FIELD.x + 200
      : world.ball.x > FIELD.x + FIELD.width - 200;
    if (!nearGoal) continue;
    const dist = Math.hypot(world.ball.x - keeper.x, world.ball.y - keeper.y);
    if (dist < 28) {
      keeper.saveTimer = 0.6;
      const away = Math.atan2(world.ball.y - (FIELD.y + FIELD.height / 2), world.ball.x - goal);
      kick(world.ball, away + (world.random() - 0.5) * 0.7, 420, 60, team.def.id);
      world.sounds.kick(0.9);
      world.crowdExcitement = Math.max(world.crowdExcitement, 0.55);
    }
  }
}

function burstConfetti(world, x, y) {
  for (let i = 0; i < 130; i += 1) {
    world.confetti.push({
      x: x + (world.random() - 0.5) * 120,
      y: y + (world.random() - 0.5) * 60,
      vx: (world.random() - 0.5) * 260,
      vy: -80 - world.random() * 220,
      color: ['#ffd23e', '#ff5c8a', '#7ec8ff', '#9dff6e', '#ffffff', '#ff8a5c'][i % 6],
      life: 1,
    });
  }
}

function onGoal(world, which) {
  const scoringTeam = which === 'goal-home' ? 'home' : 'away';
  world.score[scoringTeam] += 1;
  world.lastGoalTeam = scoringTeam;
  world.screen = 'goal';
  world.goalTimer = 3.2;
  world.crowdExcitement = 1;
  const goal = scoringTeam === 'home'
    ? { x: FIELD.x + FIELD.width, y: FIELD.y + FIELD.height / 2 }
    : { x: FIELD.x, y: FIELD.y + FIELD.height / 2 };
  burstConfetti(world, goal.x, goal.y);
  world.sounds.cheer();
  world.sounds.whistle(false);
}

function stepConfetti(world, dt) {
  for (const piece of world.confetti) {
    piece.x += piece.vx * dt;
    piece.y += piece.vy * dt;
    piece.vy += 320 * dt;
    piece.life -= dt * 0.45;
  }
  world.confetti = world.confetti.filter((piece) => piece.life > 0 && piece.y < 760);
}

/** One fixed simulation step. `input` is an Input, or an autopilot object. */
export function stepWorld(world, input, dt) {
  world.time += dt;
  world.animTime += dt;
  world.crowdExcitement = Math.max(0, world.crowdExcitement - 0.25 * dt);
  stepConfetti(world, dt);
  if (world.passTimer > 0) {
    world.passTimer -= dt;
    if (world.passTimer <= 0) world.passTarget = null;
  }
  if (world.ball.graceTimer > 0) world.ball.graceTimer -= dt;
  for (const team of world.teams) {
    for (const player of team.players) {
      if (player.passCooldown > 0) player.passCooldown -= dt;
    }
  }

  if (world.screen === 'goal') {
    world.goalTimer -= dt;
    if (world.goalTimer <= 0) {
      kickoff(world, world.lastGoalTeam === 'home' ? 'away' : 'home');
      world.screen = 'play';
    }
    return;
  }
  if (world.screen !== 'play') return;

  // The clock runs only while the ball is in play.
  world.minutes += dt * MINUTES_PER_SECOND;
  if (world.minutes >= MATCH_MINUTES) {
    world.minutes = MATCH_MINUTES;
    world.screen = 'end';
    world.sounds.whistle(true);
    return;
  }

  const controlled = world.controlled;
  const isAutopilot = input && typeof input.x === 'number';

  // --- The player you control ---
  if (controlled) {
    let move;
    let sprint = false;
    let pass = false;
    let shoot = false;
    if (isAutopilot) {
      move = { x: input.x, y: input.y };
      sprint = input.sprint;
      pass = input.pass;
      shoot = input.shoot;
    } else {
      move = input.moveVector();
      sprint = input.sprinting;
      pass = input.passPressed;
      shoot = input.shootPressed;
      if (input.switchPressed) switchControl(world);
      if (input.mutePressed) world.sounds.toggleMute();
      const click = input.takeClick();
      if (click) handleClick(world, controlled, click);
    }
    const hasBall = world.ball.owner === controlled;
    const speed = hasBall
      ? PLAYER.dribbleSpeed
      : sprint
        ? PLAYER.sprintSpeed
        : PLAYER.walkSpeed;
    // Sprinting drains stamina (the return is the speed ratio, already in
    // `speed` above, so it is not applied again).
    updateStamina(controlled, sprint && !hasBall, dt);
    const finalSpeed = speed;
    if (move.x !== 0 || move.y !== 0) {
      controlled.vx += (move.x * finalSpeed - controlled.vx) * Math.min(1, 12 * dt);
      controlled.vy += (move.y * finalSpeed - controlled.vy) * Math.min(1, 12 * dt);
      controlled.facing = Math.atan2(move.y, move.x);
    } else {
      controlled.vx *= Math.max(0, 1 - 10 * dt);
      controlled.vy *= Math.max(0, 1 - 10 * dt);
    }
    integratePlayer(controlled, dt);
    if (hasBall) {
      if (pass) doPass(world, controlled, null);
      else if (shoot) doShoot(world, controlled);
    }
  }

  // --- Everyone else ---
  updateTeammates(world, dt);
  const awayEvent = updateOpponents(world, dt);
  if (awayEvent) {
    const carrier = world.ball.owner;
    if (carrier && carrier.team === 'away') {
      if (awayEvent === 'pass') doPass(world, carrier, null);
      if (awayEvent === 'shoot') doShoot(world, carrier);
    }
  }

  // A goalkeeper who collects the ball plays it out.
  if (world.ball.owner && world.ball.owner.role === 'GK') {
    world.gkTimer += dt;
    if (world.gkTimer > 0.6) {
      world.gkTimer = 0;
      doPass(world, world.ball.owner, null);
    }
  } else {
    world.gkTimer = 0;
  }

  // --- The ball ---
  if (world.ball.owner) {
    dribble(world.ball, world.ball.owner);
    // Tackles: a defender close to the carrier may win it.
    const thief = tryTackle(world, world.ball.owner, dt);
    if (thief) {
      const old = world.ball.owner;
      world.ball.owner = null;
      dribble(world.ball, thief);
      world.sounds.kick(0.6);
      void old;
    }
  } else {
    const goal = stepBall(world.ball, dt);
    if (goal) {
      onGoal(world, goal);
      return;
    }
    // Trap a loose ball: the nearest player who can reach it takes it.
    // A fresh kick is untrappable for a beat (see ball.js).
    let trapper = null;
    let trapDist = Infinity;
    for (const team of world.teams) {
      for (const player of team.players) {
        if (world.ball.trapGrace > 0) continue;
        if (world.ball.gracePlayer === player && world.ball.graceTimer > 0) continue;
        if (!canTrap(world.ball, player)) continue;
        const dist = Math.hypot(player.x - world.ball.x, player.y - world.ball.y);
        if (dist < trapDist) {
          trapDist = dist;
          trapper = player;
        }
      }
    }
    if (trapper) dribble(world.ball, trapper);
  }
  goalkeeperSaves(world, dt);
  refreshControl(world);
}

/** A mouse click: on a teammate it passes to them; toward goal it shoots. */
function handleClick(world, controlled, click) {
  if (world.ball.owner !== controlled) return;
  const home = world.teams[0];
  for (const mate of home.players) {
    if (mate === controlled || mate.role === 'GK') continue;
    if (Math.hypot(mate.x - click.x, mate.y - click.y) < 42) {
      doPass(world, controlled, { x: mate.x, y: mate.y });
      return;
    }
  }
  const goal = attackGoal(home);
  const towardGoal = (goal.x - controlled.x) * (click.x - controlled.x) > 0
    && Math.abs(click.y - (FIELD.y + FIELD.height / 2)) < 220;
  if (towardGoal) {
    doShoot(world, controlled);
    return;
  }
  doPass(world, controlled, click);
}

// ---- Boot: wire the canvas, the loop and the ?shot= scenes ----

export function start() {
  const canvas = document.getElementById('game');
  const params = new URLSearchParams(window.location.search);
  const shotName = params.get('shot');
  const seed = Number(params.get('seed') || '1') || 1;
  const world = createWorld(seed);
  const input = new Input(canvas);
  const ctx = canvas.getContext('2d');

  function fitCanvas() {
    const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
    canvas.width = 1280;
    canvas.height = 720;
    canvas.style.width = `${Math.floor(1280 * scale)}px`;
    canvas.style.height = `${Math.floor(720 * scale)}px`;
  }
  fitCanvas();
  window.addEventListener('resize', fitCanvas);

  let staged = null;
  if (shotName) {
    staged = stageShot(shotName, world);
  }

  // First gesture unlocks sound.
  window.addEventListener('pointerdown', () => world.sounds.ensure(), { once: true });
  window.addEventListener('keydown', () => world.sounds.ensure(), { once: true });

  let last = performance.now();
  let accumulator = 0;
  function frame(now) {
    const elapsed = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (staged) {
      // A screenshot scene: the world is frozen, the crowd still breathes.
      world.animTime += elapsed;
      drawWorld(ctx, world, { screen: staged.screen, time: world.animTime });
      requestAnimationFrame(frame);
      return;
    }
    accumulator += elapsed;
    while (accumulator >= STEP) {
      if (world.screen === 'title' && input.startPressed) {
        world.sounds.ensure();
        world.sounds.click();
        resetMatch(world, 'home');
        world.screen = 'play';
        world.sounds.whistle(false);
      } else if (world.screen === 'end' && input.restartPressed) {
        resetMatch(world, 'home');
        world.screen = 'play';
        world.sounds.whistle(false);
      } else {
        stepWorld(world, input, STEP);
      }
      input.consume();
      accumulator -= STEP;
    }
    drawWorld(ctx, world, { screen: world.screen, time: world.animTime });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

start();
