const actionFor = new Map([
  ['ArrowRight', 'gas'], ['KeyD', 'gas'], ['Space', 'gas'],
  ['ArrowLeft', 'brake'], ['KeyA', 'brake'],
]);

export class Input {
  constructor(gas, brake) {
    this.keys = new Set();
    this.held = { gas: new Set(), brake: new Set() };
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
  }

  read() {
    const values = { gas: 0, brake: 0 };
    for (const action of ['gas', 'brake']) {
      if (this.held[action].size ||
        this.keys.has(action === 'gas' ? 'EnterGas' : 'EnterBrake')) values[action] = 1;
    }
    for (const code of this.keys) {
      const action = actionFor.get(code);
      if (action) values[action] = 1;
    }
    return values;
  }
}
