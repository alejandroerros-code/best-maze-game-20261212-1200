// Keyboard, mouse and touch. Held keys give a direction; dash/flare/chalk and
// the menu keys are edge-triggered latches the main loop drains each step.
// Clicking a corridor asks the world for a path; swiping steers on touch.

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};

export class Input {
  constructor(canvas, hooks) {
    this.held = new Set();
    this.edges = new Set();
    this.hooks = hooks; // { onClickTile(px, py), onAnyGesture() }
    this.touchStart = null;
    this.touchDir = { dx: 0, dy: 0 };

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      this.hooks.onAnyGesture();
      const dir = KEYMAP[e.code];
      if (dir) this.held.add(dir);
      if (!e.repeat) this.edges.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      const dir = KEYMAP[e.code];
      if (dir) this.held.delete(dir);
    });
    window.addEventListener('blur', () => { this.held.clear(); this.touchDir = { dx: 0, dy: 0 }; });

    canvas.addEventListener('pointerdown', (e) => {
      this.hooks.onAnyGesture();
      const rect = canvas.getBoundingClientRect();
      const px = ((e.clientX - rect.left) / rect.width) * canvas.width;
      const py = ((e.clientY - rect.top) / rect.height) * canvas.height;
      if (e.pointerType === 'touch') this.touchStart = { px, py };
      else this.hooks.onClick(px, py);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.touchStart || e.pointerType !== 'touch') return;
      const rect = canvas.getBoundingClientRect();
      const px = ((e.clientX - rect.left) / rect.width) * canvas.width;
      const py = ((e.clientY - rect.top) / rect.height) * canvas.height;
      const dx = px - this.touchStart.px;
      const dy = py - this.touchStart.py;
      if (Math.hypot(dx, dy) > 24) {
        this.touchDir = Math.abs(dx) > Math.abs(dy)
          ? { dx: Math.sign(dx), dy: 0 }
          : { dx: 0, dy: Math.sign(dy) };
      }
    });
    const endTouch = (e) => {
      if (e.pointerType === 'touch') { this.touchStart = null; this.touchDir = { dx: 0, dy: 0 }; }
    };
    canvas.addEventListener('pointerup', endTouch);
    canvas.addEventListener('pointercancel', endTouch);
  }

  /** Current steering + latched actions for one simulation step. */
  sample() {
    let dx = (this.held.has('right') ? 1 : 0) - (this.held.has('left') ? 1 : 0);
    let dy = (this.held.has('down') ? 1 : 0) - (this.held.has('up') ? 1 : 0);
    if (dx === 0 && dy === 0) { dx = this.touchDir.dx; dy = this.touchDir.dy; }
    const take = (...codes) => codes.some((c) => this.edges.delete(c));
    return {
      dx, dy,
      dash: take('ShiftLeft', 'ShiftRight', 'Space'),
      flare: take('KeyF', 'KeyE'),
      chalk: take('KeyQ', 'KeyC'),
    };
  }

  /** Drain a menu edge (Enter, Escape, KeyP, KeyM, KeyR, ...) if it fired. */
  takeEdge(...codes) {
    return codes.some((c) => this.edges.delete(c));
  }

  clearEdges() {
    this.edges.clear();
  }
}
