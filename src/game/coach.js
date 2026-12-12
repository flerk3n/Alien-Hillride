export class Telemetry {
  constructor(sample) {
    this.frames = [sample];
  }

  record(sample, force = false) {
    const last = this.frames[this.frames.length - 1];
    if (sample.time - last.time < .049 && !force) return;
    if (sample.time === last.time) this.frames.pop();
    this.frames.push(sample);
    while (this.frames[0].time < sample.time - 4.02) this.frames.shift();
  }
}
