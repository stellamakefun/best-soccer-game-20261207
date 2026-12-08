// Keyboard and mouse input. The game is played with WASD or arrows to move,
// Shift to sprint, Space to pass, J for a through ball into space, K (hold to
// charge, release to shoot), L to slide tackle, Tab to switch the player you
// control, and the mouse: click a teammate to pass to them, click toward the
// goal to shoot. R restarts after full time, M mutes.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressedKeys = new Set(); // edge-triggered: cleared each frame by consume()
    this.releasedKeys = new Set(); // edge-triggered on keyup: cleared by consume()
    this.mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };
    this.canvas = canvas;

    window.addEventListener('keydown', (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(event.code)) {
        event.preventDefault();
      }
      if (!event.repeat) this.pressedKeys.add(event.code);
      this.keys.add(event.code);
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
      this.releasedKeys.add(event.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
    });
    canvas.addEventListener('mousemove', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
      this.mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
    });
    canvas.addEventListener('mousedown', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.clickX = (event.clientX - rect.left) * (canvas.width / rect.width);
      this.mouse.clickY = (event.clientY - rect.top) * (canvas.height / rect.height);
      this.mouse.clicked = true;
    });
  }

  down(code) {
    return this.keys.has(code);
  }

  /** True only on the frame the key went down. */
  pressed(code) {
    return this.pressedKeys.has(code);
  }

  /** True only on the frame the key came up. */
  released(code) {
    return this.releasedKeys.has(code);
  }

  /** Movement vector from WASD or the arrow keys, normalised. */
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.down('KeyA') || this.down('ArrowLeft')) x -= 1;
    if (this.down('KeyD') || this.down('ArrowRight')) x += 1;
    if (this.down('KeyW') || this.down('ArrowUp')) y -= 1;
    if (this.down('KeyS') || this.down('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) {
      const inv = 1 / Math.hypot(x, y);
      x *= inv;
      y *= inv;
    }
    return { x, y };
  }

  get sprinting() {
    return this.down('ShiftLeft') || this.down('ShiftRight');
  }

  get passPressed() {
    return this.pressed('Space');
  }

  /** J: a through ball into space ahead of a runner. */
  get throughPressed() {
    return this.pressed('KeyJ');
  }

  /** L: slide tackle while defending. */
  get slidePressed() {
    return this.pressed('KeyL');
  }

  /** K / Enter held: the shot is charging. */
  get shootHeld() {
    return this.down('KeyK') || this.down('Enter');
  }

  /** K / Enter released: let the charged shot fly. */
  get shootReleased() {
    return this.released('KeyK') || this.released('Enter');
  }

  get shootPressed() {
    return this.pressed('KeyK') || this.pressed('Enter');
  }

  get switchPressed() {
    return this.pressed('Tab');
  }

  get restartPressed() {
    return this.pressed('KeyR');
  }

  get mutePressed() {
    return this.pressed('KeyM');
  }

  get startPressed() {
    return this.pressed('Enter') || this.pressed('Space') || this.mouse.clicked;
  }

  /** A mouse click this frame, in canvas coordinates; null when there was none. */
  takeClick() {
    if (!this.mouse.clicked) return null;
    this.mouse.clicked = false;
    return { x: this.mouse.clickX, y: this.mouse.clickY };
  }

  /** Clear edge-triggered keys at the end of a frame. */
  consume() {
    this.pressedKeys.clear();
    this.releasedKeys.clear();
    this.mouse.clicked = false;
  }
}
