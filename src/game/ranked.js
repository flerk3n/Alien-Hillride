import { clamp } from './routes.js';

export const RULESET = 'hillride-1';
export const MAX_TICKS = 120 * 60 * 10;
const pedalMax = 255;

export function captureInput({ gas, brake }) {
  return [gas, brake].map(value => Math.round(clamp(value, 0, 1) * pedalMax));
}

export function playbackInput(gas, brake) {
  return { gas: gas / pedalMax, brake: brake / pedalMax };
}

export function recordInput(tape, gas, brake) {
  const end = tape.length;
  if (end && tape[end - 2] === gas && tape[end - 1] === brake) tape[end - 3]++;
  else tape.push(1, gas, brake);
}

export function tapeLength(tape) {
  if (!Array.isArray(tape) || !tape.length || tape.length % 3 || tape.length > 3 * MAX_TICKS) return 0;
  let total = 0;
  for (let i = 0; i < tape.length; i += 3) {
    const [count, gas, brake] = [tape[i], tape[i + 1], tape[i + 2]];
    if (!Number.isInteger(count) || count < 1 ||
        !Number.isInteger(gas) || gas < 0 || gas > pedalMax ||
        !Number.isInteger(brake) || brake < 0 || brake > pedalMax) return 0;
    total += count;
    if (total > MAX_TICKS) return 0;
  }
  return total;
}

export function formatTime(milliseconds) {
  const minutes = Math.floor(milliseconds / 60000);
  const seconds = ((milliseconds % 60000) / 1000).toFixed(3);
  return minutes ? minutes + ':' + seconds.padStart(6, '0') : seconds + ' s';
}
