export const routes = [
  { id: 'moss', name: 'Moss Basin', difficulty: 'Easy', distance: 100, seed: 14,
    description: 'Wide hills and forgiving landings. A good route to learn the pedals.',
    surface: 'Tacky soil', grip: 1.12, gravity: 14.5, scale: 1.10, rhythm: 1.03,
    colors: ['#24284d', '#625085', '#9c86b4', '#39345d', '#22233e', '#9eddba', '#405955', '#1a292d'] },
  { id: 'rust', name: 'Rust Ridge', difficulty: 'Moderate', distance: 150, seed: 49,
    description: 'Loose shale and sharp crests. Set your speed before the ridge drops away.',
    surface: 'Loose shale', grip: .85, gravity: 15.5, scale: 1.18, rhythm: 1.10,
    colors: ['#36223f', '#965c73', '#eab195', '#754450', '#462b43', '#eca67b', '#755052', '#342736'] },
  { id: 'frost', name: 'Frostline', difficulty: 'Hard', distance: 180, seed: 105,
    description: 'Low grip on long descents. Start braking while both tyres are planted.',
    surface: 'Ice crust', grip: .49, gravity: 14, scale: 1.38, rhythm: .87,
    colors: ['#182b4b', '#395978', '#aac9d7', '#3e5a77', '#213b58', '#a6e0ec', '#527485', '#20384a'] },
  { id: 'mesa', name: 'Broken Mesa', difficulty: 'Hard', distance: 200, seed: 84,
    description: 'Short ledges lead into deep bowls. Line up the rover before each landing.',
    surface: 'Basalt', grip: 1.03, gravity: 16.2, scale: .80, rhythm: 1.22,
    colors: ['#2e2341', '#75536e', '#cfaaab', '#58405d', '#382942', '#f3bf8e', '#775668', '#372938'] },
  { id: 'dunes', name: 'Violet Dunes', difficulty: 'Expert', distance: 250, seed: 221,
    description: 'Soft dunes eat momentum and hide steep slip faces.',
    surface: 'Soft sand', grip: .76, drag: .23, gravity: 15, scale: 1.14, rhythm: .93,
    colors: ['#251f47', '#70509c', '#d9acd9', '#66508d', '#382b5b', '#e0a9f1', '#744d89', '#352745'] },
  { id: 'orbit', name: 'Low Orbit', difficulty: 'Expert', distance: 280, seed: 67,
    description: 'Lunar gravity makes every crest a jump. Use short taps to trim the rover.',
    surface: 'Moon dust', grip: .78, gravity: 7.8, scale: 1.04, rhythm: 1.07,
    colors: ['#151f38', '#485780', '#b8b9de', '#52577f', '#303855', '#c7bfee', '#67678d', '#2d314b'] },
];

export const pilots = [
  { id: 'pip', name: 'Pip', color: '#c7eb9e', shell: '#415c4d', style: 'antenna' },
  { id: 'nova', name: 'Nova', color: '#f0bb8d', shell: '#84514f', style: 'crest' },
  { id: 'bolt', name: 'Bolt', color: '#a8d5ed', shell: '#465e8a', style: 'earmuffs' },
  { id: 'mote', name: 'Mote', color: '#d4b6ef', shell: '#665185', style: 'horns' },
  { id: 'echo', name: 'Echo', color: '#aee5d2', shell: '#39706b', style: 'visor' },
  { id: 'sol', name: 'Sol', color: '#efdc90', shell: '#7d6543', style: 'cap' },
];

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export const ease = (value) => {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};
export const wrapAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

export function createTerrain(route) {
  function height(x) {
    const start = ease((x - 7) / 10);
    const w = (x - 8) * route.rhythm;
    const phase = route.seed * .618;
    const rolls = -1.25 * Math.sin(w * .205) + .64 * Math.sin(w * .37 + phase) +
      .21 * Math.sin(w * .65 - phase) + .6 * Math.cos(w * .11 + phase);
    const texture = route.id === 'mesa' ? .067 * Math.sin(w * 1.15) : .035 * Math.cos(w * 1.4);
    const finish = 1 - ease((x - route.distance + 5) / 12);
    return (rolls + texture) * route.scale * start * finish;
  }

  function slope(x) {
    return (height(x + .04) - height(x - .04)) / .08;
  }

  function section(x) {
    if (x < 9) return 'Launch shelf';
    if (x > route.distance - 6) return 'Finish shelf';
    const grade = slope(x);
    const bend = slope(x + 1) - slope(x - 1);
    if (bend > .34) return 'Crest';
    if (bend < -.34) return 'Compression';
    if (grade < -.26) return 'Climb';
    if (grade > .26) return 'Descent';
    return 'Traverse';
  }

  return { height, slope, section };
}
