// SWING console: lobby -> game library -> how-to countdown -> game -> results -> library.
// Games are plugins loaded from games/index.js; see PLATFORM.md for the contract.

import { MAX_PLAYERS, PLAYER_SLOTS, onColor, setStatus } from './shared.js';
import { createSfx } from './sfx.js';
import { createRoom } from './net.js';
import { createInput } from './input.js';
import { loadGames } from './library.js';

const $ = (id) => document.getElementById(id);
const h = (tag, className, text) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
};

const HOWTO_SECONDS = 3;
const RESULTS_BEAT_MS = 900;      // let a game's final flourish land before the results cover it
const RESULTS_AUTO_RETURN = 10;   // seconds

const sfx = createSfx();
const room = createRoom();
const input = createInput(room);

let state = 'lobby';              // lobby | library | howto | playing | paused | results
let games = [];
let selected = 0;
let session = null;               // the game being set up, played or shown on the results screen
let roomState = { state: 'opening', text: 'Opening room…' };

// ---------- helpers ----------

function toast(text, color) {
  const el = h('div', 'sw-toast', text);
  if (color) el.style.setProperty('--pc', color);
  $('toasts').append(el);
  setTimeout(() => el.classList.add('out'), 3000);
  setTimeout(() => el.remove(), 3400);
}

const playerStyle = (el, record) => {
  el.style.setProperty('--pc', record.color);
  el.style.setProperty('--on-pc', onColor(record.color));
};

function chip(record) {
  const el = h('span', 'sw-chip');
  playerStyle(el, record);
  el.dataset.connected = String(record.connected !== false);
  el.append(h('i'), h('b', '', record.name));
  return el;
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const playerRange = (game) => (game.minPlayers === game.maxPlayers ? plural(game.minPlayers, 'player') : `${game.minPlayers}–${game.maxPlayers} players`);

// ---------- screens ----------

const PHASE_TEXT = {
  lobby: 'In the lobby. Press A when everyone is in.',
  library: 'Pick a game with the D-pad, then press A.',
  howto: () => `Get ready: ${session?.game.title ?? ''}`,
  playing: () => `Playing ${session?.game.title ?? ''}. Home pauses.`,
  paused: 'Paused. A resumes, Home quits.',
  results: 'Press A to continue.',
};

function enter(next) {
  state = next;
  document.body.dataset.screen = next;
  const screen = { lobby: 'lobby', library: 'library', howto: 'howto', results: 'results' }[next];
  for (const name of ['lobby', 'library', 'howto', 'results']) $('screen-' + name).hidden = name !== screen;
  const inGame = next === 'playing' || next === 'paused';
  $('ui').hidden = inGame;
  $('game-layer').hidden = !(inGame || next === 'results');
  $('pause').hidden = next !== 'paused';
  const text = PHASE_TEXT[next];
  room.setPhase(next, typeof text === 'function' ? text() : text);
  renderPlayers();
}

// ---------- players (bar, lobby slots, buttons) ----------

function renderPlayers() {
  const players = room.players();
  $('bar-players').replaceChildren(...players.map(chip));

  $('slots').replaceChildren(...PLAYER_SLOTS.map((slot, i) => {
    const record = room.record(i);
    const li = h('li', 'sw-slot');
    li.dataset.state = record ? (record.connected ? 'joined' : 'lost') : 'empty';
    playerStyle(li, record || slot);
    const text = h('span', 'sw-slot-text');
    text.append(
      h('b', '', record ? slot.colorName : 'Waiting…'),
      h('i', '', record ? (record.connected ? (record.source === 'phone' ? 'Phone connected' : 'Keyboard') : 'Reconnecting…') : 'Scan the code to join'),
    );
    li.append(h('span', 'sw-slot-badge', slot.name), text);
    return li;
  }));

  const go = $('lobby-go');
  go.disabled = players.length === 0;
  $('lobby-go-text').textContent = players.length ? `Press A to continue · ${plural(players.length, 'player')}` : 'Waiting for a player';

  refreshStatus();
  refreshTileStates();
}

function refreshStatus() {
  const players = room.players().length;
  const ready = roomState.state === 'ready';
  setStatus($('status'), ready && players ? `${plural(players, 'player')} connected` : roomState.text,
    roomState.state === 'error' ? 'error' : ready && players ? 'connected' : 'waiting');
  $('retry-room').hidden = roomState.state !== 'error';
}

room.on('status', (next) => {
  roomState = next;
  if (next.state === 'error') {
    $('qr-img').hidden = true;
    $('qr-text').hidden = false;
    $('qr-text').textContent = 'Pairing unavailable';
  }
  refreshStatus();
});

const groups = (code) => code.match(/.{1,5}/g).join(' ');

room.on('room', ({ code, url, qr }) => {
  $('room-link').textContent = groups(code);
  $('room-link').href = url;
  $('room-mini').textContent = groups(code);
  for (const id of ['qr-img', 'qr-mini']) {
    const img = $(id);
    if (!qr) continue;
    img.src = qr;
    img.hidden = false;
  }
  $('qr-text').hidden = Boolean(qr);
  if (!qr) $('qr-text').textContent = url;
});

room.on('join', (record) => {
  sfx.play('click');
  toast(`${record.name} joined · ${record.colorName}`, record.color);
  renderPlayers();
});
room.on('disconnect', (record) => {
  toast(`${record.name} disconnected`, record.color);
  renderPlayers();
});
room.on('reconnect', (record) => {
  toast(`${record.name} is back`, record.color);
  renderPlayers();
});
room.on('leave', renderPlayers);

$('retry-room').addEventListener('click', () => room.open());

// Locking turns away phones the room hasn't met yet. Use it before recording or streaming the QR code.
function syncLock() {
  const on = room.locked;
  $('lock-btn').textContent = on ? 'Room locked' : 'Lock room';
  $('lock-btn').setAttribute('aria-pressed', String(on));
  $('lock-btn').classList.toggle('on', on);
}
function toggleLock() {
  room.setLocked(!room.locked);
  syncLock();
  toast(room.locked ? 'Room locked. New phones are turned away.' : 'Room unlocked. New phones can join.');
}
$('lock-btn').addEventListener('click', toggleLock);
window.addEventListener('keydown', (event) => {
  if (event.code === 'KeyL' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) toggleLock();
});
$('lobby-go').addEventListener('click', () => goLibrary());

// ---------- library ----------

const ICONS = { bowling: '🎳', tennis: '🎾', boxing: '🥊', golf: '⛳', baseball: '⚾', archery: '🏹', skyshot: '🎯', 'swing-test': '🧪' };
const HUES = { bowling: 172, tennis: 84, boxing: 8, golf: 140, baseball: 215, archery: 32, 'swing-test': 262 };

function hueFor(id) {
  if (id in HUES) return HUES[id];
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return hash % 360;
}

function renderTiles() {
  $('tiles').replaceChildren(...games.map((game, i) => {
    const tile = h('button', 'sw-tile');
    tile.type = 'button';
    tile.setAttribute('role', 'option');
    tile.style.setProperty('--hue', hueFor(game.id));
    tile.style.setProperty('--i', i);
    const art = h('div', 'sw-tile-art');
    art.append(h('span', 'sw-tile-icon', game.icon || ICONS[game.id] || game.title.slice(0, 1).toUpperCase()), h('span', 'sw-tile-shine'));
    const meta = h('div', 'sw-tile-meta');
    const dots = h('span', 'sw-dots');
    for (let n = 0; n < game.maxPlayers; n++) dots.append(h('i', n < game.minPlayers ? 'on' : ''));
    meta.append(h('h3', '', game.title), h('div', 'sw-tile-players', ''), h('span', 'sw-tile-lock', ''));
    meta.children[1].append(dots, h('span', '', playerRange(game)));
    tile.append(art, meta);
    tile.addEventListener('click', () => {
      if (i === selected) tryStart();
      else { selected = i; updateSelection(); sfx.play('click'); }
    });
    return tile;
  }));
  refreshTileStates();
  updateSelection();
}

function refreshTileStates() {
  const count = room.players().length;
  [...$('tiles').children].forEach((tile, i) => {
    const game = games[i];
    const short = count < game.minPlayers;
    tile.classList.toggle('locked', short);
    tile.querySelector('.sw-tile-lock').textContent = short ? `Needs ${plural(game.minPlayers, 'player')}` : '';
  });
}

function updateSelection() {
  [...$('tiles').children].forEach((tile, i) => {
    tile.classList.toggle('selected', i === selected);
    tile.setAttribute('aria-selected', String(i === selected));
    if (i === selected) tile.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  });
}

const columns = () => Math.max(1, getComputedStyle($('tiles')).gridTemplateColumns.split(' ').filter(Boolean).length);

function moveSelection(button) {
  const cols = columns();
  let next = selected;
  if (button === 'left') next = Math.max(0, selected - 1);
  if (button === 'right') next = Math.min(games.length - 1, selected + 1);
  if (button === 'up' && selected - cols >= 0) next = selected - cols;
  if (button === 'down' && selected + cols < games.length) next = selected + cols;
  if (next === selected) return;
  selected = next;
  updateSelection();
  sfx.play('click');
}

function goLibrary() {
  if (!room.players().length) return;
  sfx.play('whoosh');
  enter('library');
}

function tryStart() {
  const game = games[selected];
  if (!game) return;
  const players = room.players();
  const tile = $('tiles').children[selected];
  if (players.length < game.minPlayers) {
    sfx.play('fail');
    tile.classList.remove('shake');
    void tile.offsetWidth;
    tile.classList.add('shake');
    toast(`${game.title} needs ${plural(game.minPlayers, 'player')}. Scan the code to add a player.`);
    return;
  }
  const roster = players.slice(0, game.maxPlayers);
  if (players.length > roster.length) {
    toast(`${game.title} takes up to ${game.maxPlayers}. ${roster.map((r) => r.name).join(', ')} will play.`);
  }
  beginHowTo(game, roster);
}

// ---------- how to play ----------

function beginHowTo(game, roster) {
  session = { game, roster, finished: false, paused: false, instance: null, scoped: null, raf: 0 };
  $('howto-title').textContent = game.title;
  $('howto-lines').replaceChildren(...(game.howTo.length ? game.howTo : ['Have fun!']).map((line, i) => {
    const li = h('li', '', line);
    li.style.setProperty('--i', i);
    return li;
  }));
  $('howto-players').replaceChildren(...roster.map(chip));
  $('screen-howto').style.setProperty('--hue', hueFor(game.id));
  enter('howto');
  sfx.play('whoosh');

  const ring = $('count-ring');
  ring.style.animation = 'none';
  void ring.getBoundingClientRect();
  ring.style.animation = '';

  const startedAt = performance.now();
  let shown = 0;
  const tick = () => {
    const elapsed = (performance.now() - startedAt) / 1000;
    if (elapsed >= HOWTO_SECONDS) {
      clearInterval(session?.timer);
      sfx.play('countdown', { go: true });
      launch();
      return;
    }
    const left = HOWTO_SECONDS - Math.floor(elapsed);
    if (left !== shown) {
      shown = left;
      const num = $('count-num');
      num.textContent = left;
      num.classList.remove('tick');
      void num.offsetWidth;
      num.classList.add('tick');
      sfx.play('countdown');
    }
  };
  session.timer = setInterval(tick, 50);
  tick();
}

// ---------- running a game ----------

function launch() {
  const { game, roster } = session;
  enter('playing');
  const root = h('div', 'sw-game-root');
  $('game-layer').replaceChildren(root);
  const scoped = input.scoped(roster.map((r) => r.id), crash);
  session.scoped = scoped;
  const ctx = {
    root,
    players: roster.map((r) => r.pub),
    input: scoped.api,
    sfx: { play: (name) => sfx.play(name) },
    vibrate: (playerId, ms) => room.vibrate(playerId, ms),
    finish: (result) => finish(result),
  };
  try {
    session.instance = game.create(ctx);
  } catch (error) {
    crash(error);
    return;
  }
  if (!session) return; // the game ended itself during create()
  session.last = performance.now();
  session.raf = requestAnimationFrame(frame);
}

function frame(now) {
  if (!session) return;
  const dt = Math.min(Math.max((now - session.last) / 1000, 0), 0.05);
  session.last = now;
  if (!session.paused) {
    try {
      session.instance?.update?.(dt);
    } catch (error) {
      crash(error);
      return;
    }
  }
  if (session) session.raf = requestAnimationFrame(frame);
}

function crash(error) {
  console.error('Game error:', error);
  if (!session) return;
  sfx.play('fail');
  toast('That game hit a problem and was closed.');
  leave();
}

function pause() {
  if (state !== 'playing' || !session || session.finished) return;
  input.releaseAll();      // game sees every held button let go before it goes quiet
  session.scoped.mute();
  session.paused = true;
  sfx.play('click');
  enter('paused');
}

function resume() {
  if (state !== 'paused' || !session) return;
  session.scoped.unmute();
  session.paused = false;
  session.last = performance.now();
  sfx.play('click');
  enter('playing');
}

function finish(result) {
  if (!session || session.finished || (state !== 'playing' && state !== 'paused')) return;
  const current = session;
  current.finished = true;
  current.scoped?.close();
  const roster = current.roster;
  const given = result && typeof result === 'object' ? result.scores || {} : {};
  const scores = Object.fromEntries(roster.map((r) => [r.id, Number.isFinite(Number(given[r.id])) ? Number(given[r.id]) : 0]));
  const best = Math.max(...Object.values(scores));
  const leaders = roster.filter((r) => scores[r.id] === best);
  let winner = null;
  if (result && roster.some((r) => r.id === result.winnerId)) winner = roster.find((r) => r.id === result.winnerId);
  else if (!result || result.winnerId === undefined) winner = leaders.length === 1 ? leaders[0] : null;
  const tie = !winner && roster.length > 1 && leaders.length > 1;
  current.beat = setTimeout(() => { if (session === current) showResults(current, scores, winner, tie); }, RESULTS_BEAT_MS);
}

function showResults(current, scores, winner, tie) {
  const { game, roster } = current;
  $('results-game').textContent = game.title.toUpperCase();
  const line = $('winner-line');
  line.textContent = winner ? `${winner.name} wins!` : tie ? 'It’s a tie!' : 'No winner this time';
  line.style.setProperty('--pc', winner ? winner.color : '#d9f55c');
  line.dataset.winner = winner ? 'yes' : 'no';
  const sorted = [...roster].sort((a, b) => scores[b.id] - scores[a.id]);
  const top = Math.max(...sorted.map((r) => scores[r.id]), 0);
  $('score-rows').replaceChildren(...sorted.map((r, i) => {
    const li = h('li', 'sw-score-row');
    playerStyle(li, r);
    li.dataset.winner = String(winner?.id === r.id);
    li.style.setProperty('--i', i);
    li.style.setProperty('--w', top > 0 ? Math.max(0.04, Math.min(1, scores[r.id] / top)) : 0.04);
    const value = scores[r.id];
    li.append(h('span', 'sw-slot-badge', r.name), h('span', 'sw-score-bar'), h('b', '', Number.isInteger(value) ? String(value) : value.toFixed(1)));
    return li;
  }));
  confetti(winner ? [winner.color, '#d9f55c', '#ffffff'] : []);
  enter('results');
  if (winner) sfx.play('cheer');

  let left = RESULTS_AUTO_RETURN;
  $('auto-return').textContent = `· returning in ${left}s`;
  current.auto = setInterval(() => {
    left--;
    $('auto-return').textContent = `· returning in ${left}s`;
    if (left <= 0) leave();
  }, 1000);
}

function confetti(colors) {
  const box = $('confetti');
  box.replaceChildren();
  if (!colors.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (let i = 0; i < 44; i++) {
    const bit = h('i');
    bit.style.setProperty('--x', Math.random() * 100 + 'vw');
    bit.style.setProperty('--d', (Math.random() * 0.8).toFixed(2) + 's');
    bit.style.setProperty('--t', (2.2 + Math.random() * 1.6).toFixed(2) + 's');
    bit.style.setProperty('--r', Math.round(Math.random() * 720 - 360) + 'deg');
    bit.style.background = colors[i % colors.length];
    box.append(bit);
  }
}

// Ends whatever is in progress (howto, playing, paused, results) and returns to the library.
function leave() {
  const current = session;
  session = null;
  if (current) {
    clearInterval(current.timer);
    clearTimeout(current.beat);
    clearInterval(current.auto);
    cancelAnimationFrame(current.raf);
    current.scoped?.close();
    try { current.instance?.destroy?.(); } catch (error) { console.error('Game destroy failed:', error); }
  }
  $('game-layer').replaceChildren();
  $('confetti').replaceChildren();
  input.releaseAll();
  enter('library');
}

// ---------- routing controller input to the platform ----------

input.on('button', ({ button, pressed }) => {
  if (!pressed) return;
  if (state === 'lobby') { if (button === 'A') goLibrary(); }
  else if (state === 'library') {
    if (button === 'A') tryStart();
    else if (button === 'B') { sfx.play('whoosh'); enter('lobby'); }
    else moveSelection(button);
  } else if (state === 'paused') { if (button === 'A') resume(); }
  else if (state === 'results') { if (button === 'A') leave(); }
});

input.on('home', () => {
  if (state === 'playing') { if (session?.finished) leave(); else pause(); }
  else if (state === 'paused' || state === 'howto' || state === 'results') leave();
});

// ---------- sound, fullscreen ----------

function syncSoundUi() {
  const running = sfx.state === 'running';
  $('sound-gate').hidden = running || sfx.muted;
  $('sound-btn').textContent = sfx.muted ? 'Sound off' : 'Sound on';
  $('sound-btn').setAttribute('aria-pressed', String(!sfx.muted));
}
const unlock = () => { sfx.unlock(); syncSoundUi(); };
for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, unlock, { capture: true });
$('sound-btn').addEventListener('click', () => { sfx.setMuted(!sfx.muted); syncSoundUi(); });
window.addEventListener('keydown', (event) => {
  if (event.code === 'KeyM' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) { sfx.setMuted(!sfx.muted); syncSoundUi(); }
});
setInterval(syncSoundUi, 500);

$('fullscreen').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    $('fullscreen').textContent = 'Fullscreen unavailable';
  }
});
document.addEventListener('fullscreenchange', () => {
  $('fullscreen').textContent = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen';
});
$('logo').addEventListener('click', () => { if (state === 'library') { sfx.play('whoosh'); enter('lobby'); } });

// ---------- boot ----------

enter('lobby');
syncSoundUi();
room.open();
loadGames().then(({ games: loaded, warnings, notes }) => {
  games = loaded;
  selected = 0;
  renderTiles();
  const messages = [...notes];
  if (warnings.length) messages.push(`${plural(warnings.length, 'game')} could not be loaded. See the browser console.`);
  if (!games.length) messages.push('No games installed.');
  $('lib-note').textContent = messages.join(' ');
});

// Small hook for debugging and automated tests.
window.swing = { room, input, sfx, get state() { return state; }, get games() { return games; }, get session() { return session; } };
