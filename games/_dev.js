import games from './index.js';

const $ = (id) => document.getElementById(id);
const root = $('root');
const picker = $('game');
const count = $('count');
const result = $('result');
const keys = $('keys');
const state = { game: null, players: [], listeners: new Map(), held: new Map(), finished: null, calls: [] };
const names = ['Avery', 'Blair', 'Casey', 'Drew'];
const colors = ['#008b9c', '#dc5e3e', '#7957ca', '#9d6600'];
const bindings = [
  { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', A: 'KeyZ', B: 'KeyX', swing: 'Space', text: '← / → aim · Z pitch · X block · Space swing' },
  { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', A: 'KeyF', B: 'KeyG', swing: 'KeyH', text: 'A / D aim · F pitch · G block · H swing' },
  { left: 'KeyJ', right: 'KeyL', up: 'KeyI', down: 'KeyK', A: 'KeyU', B: 'KeyO', swing: 'KeyP', text: 'J / L aim · P swing' },
  { left: 'Numpad4', right: 'Numpad6', up: 'Numpad8', down: 'Numpad5', A: 'Numpad1', B: 'Numpad3', swing: 'Numpad0', text: 'Numpad 4 / 6 aim · Numpad 0 swing' },
];
const skyBindings = [
  { A: 'Space', text: 'Mouse aim · Click or Space shoot' },
  { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', A: 'Enter', text: 'WASD aim · Enter shoot' },
  { left: 'KeyJ', right: 'KeyL', up: 'KeyI', down: 'KeyK', A: 'KeyP', text: 'IJKL aim · P shoot' },
  { left: 'Numpad4', right: 'Numpad6', up: 'Numpad8', down: 'Numpad5', A: 'Numpad0', text: 'Numpad 4 / 6 / 8 / 5 aim · Numpad 0 shoot' },
];
const special = {
  bowling: [
    { hookLeft: 'ArrowUp', hookRight: 'ArrowDown', help: '← / → aim · Space bowl · ↑ / ↓ hook left / right' },
    { hookLeft: 'KeyW', hookRight: 'KeyS', help: 'A / D aim · H bowl · W / S hook left / right' },
    { hookLeft: 'KeyI', hookRight: 'KeyK', help: 'J / L aim · P bowl · I / K hook left / right' },
    { hookLeft: 'Numpad8', hookRight: 'Numpad5', help: 'Numpad 4 / 6 aim · 0 bowl · 8 / 5 hook left / right' },
  ],
  tennis: [
    { feint: 'KeyQ', soft: 'KeyE', rising: 'KeyR', spin: 'KeyT', help: 'Space return · Q fake · E drop · R lob · T spin' },
    { feint: 'KeyJ', soft: 'KeyK', rising: 'KeyL', spin: 'KeyU', help: 'H return · J fake · K drop · L lob · U spin' },
  ],
  boxing: [
    { feint: 'KeyQ', rising: 'KeyR', help: 'Space punch · X block · ← / → dodge · Q feint · R uppercut' },
    { feint: 'KeyJ', rising: 'KeyL', help: 'H punch · G block · A / D dodge · J feint · L uppercut' },
  ],
  baseball: [
    { help: 'Z tap to pitch / hold to fake · Arrows select pitch · Space bat' },
    { help: 'F tap to pitch / hold to fake · WASD select pitch · H bat' },
  ],
};
const swingButtons = new Set(['swing', 'feint', 'soft', 'rising', 'spin', 'hookLeft', 'hookRight']);
const sounds = { click: 310, whoosh: 180, swing: 220, hit: 125, strike: 540, cheer: 480, countdown: 350, win: 660, fail: 105 };
let audio;
let paused = false;
let mouseReady = false;
const controls = () => picker.value === 'skyshot' ? skyBindings : bindings;

function sound(name) {
  state.calls.push(['sfx', name]);
  if (state.calls.length > 256) state.calls.shift();
  if (!audio || audio.state !== 'running' || paused) return;
  const oscillator = audio.createOscillator(), volume = audio.createGain();
  const now = audio.currentTime;
  oscillator.type = name === 'hit' ? 'triangle' : 'sine';
  oscillator.frequency.setValueAtTime(sounds[name] || 220, now);
  oscillator.frequency.exponentialRampToValueAtTime((sounds[name] || 220) * .71, now + .15);
  volume.gain.setValueAtTime(.08, now);
  volume.gain.exponentialRampToValueAtTime(.001, now + .17);
  oscillator.connect(volume).connect(audio.destination);
  oscillator.start(now);
  oscillator.stop(now + .18);
}

function enableAudio() {
  if (!window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === 'suspended') audio.resume().catch(() => {});
}
function emit(event, payload) {
  for (const listener of state.listeners.get(event) || []) listener(payload);
}

function start() {
  state.game?.destroy();
  state.game = null;
  state.listeners.clear();
  state.held.clear();
  state.finished = null;
  state.calls.length = 0;
  mouseReady = false;
  result.textContent = '';
  const definition = games.find((game) => game.id === picker.value);
  state.players = names.slice(0, Number(count.value)).map((name, index) => ({ id: 'p' + (index + 1), name, color: colors[index] }));
  keys.replaceChildren(...state.players.map(({ name }, index) => {
    const label = document.createElement('span');
    label.textContent = name + ' · ' + (special[picker.value]?.[index]?.help || controls()[index].text);
    return label;
  }));
  try {
    state.game = definition.create({
      root,
      players: state.players,
      input: {
        on(event, fn) {
          if (!state.listeners.has(event)) state.listeners.set(event, new Set());
          const listeners = state.listeners.get(event);
          listeners.add(fn);
          return () => listeners.delete(fn);
        },
      },
      sfx: { play: sound },
      vibrate(playerId, ms) { state.calls.push(['vibrate', playerId, ms]); },
      finish(data) {
        state.finished = data;
        const winner = state.players.find((player) => player.id === data.winnerId);
        const scores = state.players.map((player) => player.name + ' ' + data.scores[player.id]).join(' · ');
        result.textContent = (winner ? winner.name + ' wins' : 'No human winner') + ' · ' + scores;
      },
    });
  } catch (error) {
    result.textContent = 'Game could not start. ' + error.message;
    console.error(error);
  }
}
function chooseCounts() {
  const game = games.find(({ id }) => id === picker.value);
  count.replaceChildren(...Array.from({ length: game.maxPlayers - game.minPlayers + 1 }, (_, i) => {
    const value = game.minPlayers + i;
    return new Option(value === 1 && game.maxPlayers === 2 ? '1 vs CPU' : String(value), String(value));
  }));
}

function keyBinding(code) {
  for (let index = 0; index < state.players.length; index++) {
    const mapping = controls()[index], moves = special[picker.value]?.[index] || {};
    const find = (map) => Object.keys(map).find((key) => map[key] === code);
    const name = find(moves) || find(mapping);
    if (name) return { name, playerId: state.players[index].id };
  }
  return null;
}
function mouseAim(event) {
  if (picker.value !== 'skyshot' || state.finished || event.pointerType !== 'mouse') return false;
  const rect = root.getBoundingClientRect();
  if (!rect.width || !rect.height) return false;
  const playerId = state.players[0].id;
  const send = (alpha, beta) => emit('motion', { playerId, alpha, beta, gamma: 0, ax: 0, ay: 0, az: 0 });
  if (!mouseReady) {
    mouseReady = true;
    send(0, 0);
  }
  send((.5 - (event.clientX - rect.left) / rect.width) * 76, (.5 - (event.clientY - rect.top) / rect.height) * 60);
  return true;
}
root.addEventListener('pointermove', mouseAim);
root.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || !mouseAim(event)) return;
  event.preventDefault();
  enableAudio();
  const playerId = state.players[0].id;
  if (state.held.has('Space')) return;
  emit('button', { playerId, button: 'A', pressed: true });
  emit('button', { playerId, button: 'A', pressed: false });
});
window.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey ||
      (['SELECT', 'BUTTON'].includes(event.target.tagName) && ['Space', 'Enter'].includes(event.code))) return;
  const binding = keyBinding(event.code);
  if (!binding || state.finished) return;
  event.preventDefault();
  if (event.repeat || state.held.has(event.code)) return;
  enableAudio();
  state.held.set(event.code, { ...binding, time: performance.now() });
  if (!swingButtons.has(binding.name)) emit('button', { playerId: binding.playerId, button: binding.name, pressed: true });
});
window.addEventListener('keyup', (event) => {
  const held = state.held.get(event.code);
  if (!held) return;
  event.preventDefault();
  state.held.delete(event.code);
  if (swingButtons.has(held.name)) {
    const speed = held.name === 'feint' ? .12 : held.name === 'soft' ? .31 :
      Math.min(1, .76 + (performance.now() - held.time) / 1400);
    const hook = held.name === 'hookLeft' ? -23 : held.name === 'hookRight' || held.name === 'spin' ? 23 : 0;
    const motion = (gamma) => emit('motion', { playerId: held.playerId, alpha: 0, beta: 0, gamma, ax: 0, ay: 0, az: 0 });
    if (hook) { motion(0); motion(hook); }
    emit('swing', { playerId: held.playerId, speed, direction: { x: 0, y: held.name === 'rising' ? .9 : 0, z: -1 } });
    if (hook) motion(0);
  } else emit('button', { playerId: held.playerId, button: held.name, pressed: false });
});
window.addEventListener('blur', () => {
  for (const held of state.held.values()) {
    if (!swingButtons.has(held.name)) emit('button', { playerId: held.playerId, button: held.name, pressed: false });
  }
  state.held.clear();
});

picker.replaceChildren(...games.map(({ id, title }) => new Option(title, id)));
picker.addEventListener('change', () => { chooseCounts(); start(); picker.blur(); });
count.addEventListener('change', () => { start(); count.blur(); });
$('start').addEventListener('click', () => { enableAudio(); start(); $('start').blur(); });
$('fullscreen').addEventListener('click', () => {
  root.requestFullscreen?.().catch((error) => { result.textContent = error.message; });
  $('fullscreen').blur();
});
chooseCounts();
start();
let last = 0;
function animate(now) {
  const dt = last ? (now - last) / 1000 : 0;
  last = now;
  if (!paused && !state.finished) state.game?.update(dt);
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);

// The bench uses the same event emitter for keyboard play and repeatable browser checks.
window.swingDev = {
  start(id, players) { picker.value = id; chooseCounts(); count.value = String(players); start(); },
  pause() { paused = true; },
  step(dt) { if (!state.finished) state.game?.update(dt); },
  emit,
  get finished() { return state.finished; },
  get calls() { return state.calls.slice(); },
};
