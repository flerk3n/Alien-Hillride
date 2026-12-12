const actionFor = new Map([
  ['ArrowRight', 'gas'], ['KeyD', 'gas'], ['Space', 'gas'],
  ['ArrowLeft', 'brake'], ['KeyA', 'brake'],
]);

export class Input {
  constructor(gas, brake) {
    this.keys = new Set();
    this.held = { gas: new Set(), brake: new Set() };
    this.previous = new Set();
    this.pad = null;
    this.allowed = false;
    this.bindPedal(gas, 'gas');
    this.bindPedal(brake, 'brake');
  }

  bindPedal(button, action) {
    button.addEventListener('pointerdown', event => {
      if (!this.allowed || event.button !== 0) return;
      event.preventDefault();
      this.held[action].add(event.pointerId);
      button.setPointerCapture(event.pointerId);
    });
    const release = event => this.held[action].delete(event.pointerId);
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
    button.addEventListener('keydown', event => {
      if (event.code !== 'Enter') return;
      event.preventDefault();
      this.keys.add(action === 'gas' ? 'EnterGas' : 'EnterBrake');
    });
  }

  keyDown(code) {
    if (!this.allowed || !actionFor.has(code)) return false;
    this.keys.add(code);
    return true;
  }

  keyUp(code) {
    this.keys.delete(code);
    if (code === 'Enter') {
      this.keys.delete('EnterGas');
      this.keys.delete('EnterBrake');
    }
  }

  clear() {
    this.keys.clear();
    this.held.gas.clear();
    this.held.brake.clear();
    this.pad = null;
  }

  poll() {
    try {
      this.pad = Array.from(navigator.getGamepads?.() || []).find(gamepad => gamepad?.connected && gamepad.mapping === 'standard');
    } catch {
      this.pad = null;
    }
    const pressed = new Set();
    const edges = new Set();
    for (const index of [0, 1, 9, 14, 15]) {
      if (this.pad?.buttons[index]?.pressed) {
        pressed.add(index);
        if (!this.previous.has(index)) edges.add(index);
      }
    }
    this.previous = pressed;
    return edges;
  }

  read() {
    const axes = { gas: Math.max(0, this.pad?.axes[0] || 0), brake: Math.max(0, -(this.pad?.axes[0] || 0)) };
    const values = { gas: 0, brake: 0 };
    for (const [action, trigger, digital] of [['gas', 7, 15], ['brake', 6, 14]]) {
      if (this.held[action].size || this.pad?.buttons[digital]?.pressed ||
        this.keys.has(action === 'gas' ? 'EnterGas' : 'EnterBrake')) values[action] = 1;
      const analog = Math.max(axes[action] > .24 ? axes[action] : 0, this.pad?.buttons[trigger]?.value || 0);
      if (analog > .08) values[action] = Math.max(values[action], analog);
    }
    for (const code of this.keys) {
      const action = actionFor.get(code);
      if (action) values[action] = 1;
    }
    return values;
  }
}
