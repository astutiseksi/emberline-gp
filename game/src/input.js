// Emberline GP — input.js
// One job: keyboard and mouse input. Arrows or WASD drive, Space is
// the handbrake, P pauses, R restarts, M mutes, Enter confirms menus.

export class Input {
  constructor() {
    this.keys = new Set();
    this.pressed = new Set();
    this.onKey = (e) => {
      const gameKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '];
      if (gameKeys.includes(e.key)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.key);
      this.keys.add(e.key);
    };
    this.onKeyUp = (e) => this.keys.delete(e.key);
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('keyup', this.onKeyUp);
  }

  get up() { return this.keys.has('ArrowUp') || this.keys.has('w') || this.keys.has('W'); }
  get down() { return this.keys.has('ArrowDown') || this.keys.has('s') || this.keys.has('S'); }
  get left() { return this.keys.has('ArrowLeft') || this.keys.has('a') || this.keys.has('A'); }
  get right() { return this.keys.has('ArrowRight') || this.keys.has('d') || this.keys.has('D'); }
  get handbrake() { return this.keys.has(' '); }

  // True once, on the frame the key went down.
  wasPressed(key) { return this.pressed.has(key); }

  endFrame() { this.pressed.clear(); }
}
