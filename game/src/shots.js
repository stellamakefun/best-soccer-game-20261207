// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the
// real rules forward from a fresh match for a fixed number of steps, steered by
// the autopilot in ai.js, so the frame is what a short game really looks like
// and the same seed always gives the same frame. The world is then frozen:
// main.js keeps rendering it (the crowd still breathes) but steps it no more.
import { FIELD, MATCH_MINUTES, MINUTES_PER_SECOND, STEP } from './config.js';
import { autopilotInput } from './ai.js';
import { kickoff, resetMatch, stepWorld } from './main.js';

/** Step the world with the autopilot until `stop` says so, or `maxSeconds` pass. */
function simulate(world, maxSeconds, stop) {
  const steps = Math.floor(maxSeconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepWorld(world, autopilotInput(world), STEP);
    if (stop && stop(world)) return true;
  }
  return Boolean(stop && stop(world));
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: the title screen over the lined-up kickoff.
 * play: mid-match, the home side building an attack.
 * goal: frozen just after a goal, the banner up and the crowd wild.
 * end: full time, the final score on the screen.
 */
export function stageShot(name, world) {
  if (name === 'play') {
    resetMatch(world, 'home');
    world.screen = 'play';
    world.sounds.whistle(false);
    // Let the attack develop: stop once the home side carries the ball into
    // shooting range, after the shape has had time to form.
    const goalX = FIELD.x + FIELD.width;
    const goalY = FIELD.y + FIELD.height / 2;
    simulate(world, 40, (w) => w.time > 8 && w.ball.owner && w.ball.owner.team === 'home'
      && Math.hypot(goalX - w.ball.x, goalY - w.ball.y) < 320);
    world.screen = 'play';
    // Show the charged-shot meter: the carrier is winding up a shot.
    if (world.ball.owner) world.ball.owner.charge = 0.7;
    return { screen: 'play' };
  }

  if (name === 'goal') {
    resetMatch(world, 'home');
    world.screen = 'play';
    // Let the autopilot play until someone scores; if no goal comes in two
    // minutes of play, set up a real shot from close range instead and let
    // the game's own physics and goal check finish it.
    const scored = simulate(world, 120, (w) => w.screen === 'goal');
    if (!scored) {
      // Rewind the clock so the set-up shot below has a match to play in:
      // the hunt above may have run the clock to full time.
      world.minutes = 30;
      kickoff(world, 'home');
      world.screen = 'play';
      const carrier = world.ball.owner;
      carrier.x = 880;
      carrier.y = 380;
      carrier.facing = 0;
      world.ball.x = carrier.x + 22;
      world.ball.y = carrier.y;
      // The away keeper is pulled out of position, as a beaten keeper is.
      const keeper = world.teams[1].players[0];
      keeper.x = 240;
      keeper.y = 240;
      simulate(world, 6, (w) => w.screen === 'goal');
    }
    if (world.screen !== 'goal') {
      // Last resort, still through the real goal path: a tap-in.
      world.minutes = 30;
      world.screen = 'play';
      world.ball.owner = null;
      world.ball.x = 1120;
      world.ball.y = 380;
      world.ball.vx = 500;
      world.ball.vy = 0;
      simulate(world, 3, (w) => w.screen === 'goal');
    }
    return { screen: 'goal' };
  }

  if (name === 'end') {
    resetMatch(world, 'home');
    world.screen = 'play';
    // A whole match at full speed: 90 game-minutes at one minute a second.
    // Goal celebrations pause the clock, so allow well past 90 sim-seconds
    // for the final whistle to actually blow.
    simulate(world, 180, (w) => w.screen === 'end');
    world.screen = 'end';
    return { screen: 'end' };
  }

  // start (and any unknown name): the title screen over the kickoff.
  resetMatch(world, 'home');
  world.screen = 'title';
  return { screen: 'title' };
}

export { kickoff };
