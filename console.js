import { bindHold, clamp, peerId, setStatus } from './shared.js';
import { BowlingScore } from './scoring.js';
import { createView, LanePhysics } from './lane.js';

const byId = (id) => document.getElementById(id);
const callout = byId('callout');
const powerBar = byId('power');
const throwButton = byId('throw');
const aimButtons = [byId('aim-left'), byId('aim-right')];
const stage = byId('stage');
const physics = new LanePhysics();
let view;
let score;
let mode = 'home';
let aim = 0;
let hold = null;
let nextRack = null;
let settleUntil = 0;
let lastFrame = 0;

function renderScore() {
  const totals = score.totals();
  const cells = Array.from({ length: 10 }, (_, i) => {
    const frame = document.createElement('div');
    frame.className = 'frame';
    frame.classList.toggle('active', !score.complete && score.current === i + 1);
    const number = document.createElement('span');
    number.textContent = i + 1;
    const rolls = document.createElement('div');
    rolls.className = 'frame-rolls';
    for (const mark of score.marks(i)) {
      const roll = document.createElement('span');
      roll.textContent = mark;
      rolls.append(roll);
    }
    const total = document.createElement('div');
    total.className = 'frame-total';
    total.textContent = totals[i] ?? '';
    frame.append(number, rolls, total);
    return frame;
  });
  byId('scoreboard').replaceChildren(...cells);
}

function setMode(next) {
  mode = next;
  byId('cover').hidden = next !== 'home';
  byId('game-hud').hidden = next === 'home' || next === 'results';
  byId('results').hidden = next !== 'results';
  byId('scoreboard').hidden = next === 'home';
  byId('section-title').textContent = next === 'home' ? 'Game library' : 'Now playing';
  for (const button of [throwButton, ...aimButtons]) {
    // Keep a focused desktop hold control alive until it receives keyup.
    button.setAttribute('aria-disabled', String(next !== 'ready'));
  }
}

function showReady() {
  if (nextRack?.reset) physics.reset();
  nextRack = null;
  const roll = score.frames.at(-1).length + 1;
  callout.textContent = 'Frame ' + score.current + ' · Roll ' + roll;
  physics.place(aim);
  powerBar.value = 0;
  throwButton.textContent = 'Hold to bowl';
  setMode('ready');
}

function start() {
  hold = null;
  aim = 0;
  score = new BowlingScore();
  nextRack = { reset: true };
  renderScore();
  showReady();
}

function begin(source) {
  if (mode !== 'ready' || hold) return false;
  hold = { source, time: performance.now(), power: 0 };
  callout.textContent = source === 'phone' ? 'Swing and release A' : 'Release to bowl';
  throwButton.textContent = 'Release to bowl';
  return true;
}

function cancel(source) {
  if (hold?.source !== source) return;
  hold = null;
  showReady();
}

function desktopPower(now) {
  return clamp((now - hold.time) / 950, .08, 1);
}

function release(source, power, spin = 0) {
  if (mode !== 'ready' || hold?.source !== source) return;
  const strength = source === 'desktop' ? desktopPower(performance.now()) : clamp(power, 0, 1);
  hold = null;
  nextRack = null;
  physics.throw(aim, strength, spin);
  powerBar.value = strength;
  throwButton.textContent = 'Hold to bowl';
  callout.textContent = 'Ball in play';
  setMode('rolling');
}

function moveAim(direction) {
  if (mode !== 'ready' || hold?.source === 'phone') return;
  aim = clamp(aim + direction * .10, -.98, .98);
  physics.place(aim);
}

function finishRoll(pins, now) {
  const frameIndex = score.current - 1;
  nextRack = score.record(pins);
  renderScore();
  const mark = score.marks(frameIndex).at(-1);
  callout.textContent = mark === 'X' ? 'Strike!' : mark === '/' ? 'Spare!' :
    pins === 1 ? '1 pin down' : pins + ' pins down';
  settleUntil = now + 1150;
  setMode('settled');
}

function animate(now) {
  const dt = lastFrame ? Math.min((now - lastFrame) / 1000, .05) : 0;
  lastFrame = now;
  if (mode === 'rolling' && dt > 0) {
    const pins = physics.step(dt);
    if (pins !== null) finishRoll(pins, now);
  }
  if (mode === 'settled' && now >= settleUntil) {
    if (score.complete) {
      byId('final-score').textContent = score.totals().at(-1);
      setMode('results');
      byId('replay').focus({ preventScroll: true });
    } else showReady();
  }
  if (hold) powerBar.value = hold.source === 'desktop' ? desktopPower(now) : hold.power;
  view?.render(mode, physics, dt);
  requestAnimationFrame(animate);
}

try {
  view = createView(byId('scene'));
} catch (error) {
  console.error(error);
  stage.classList.add('no-webgl');
  callout.setAttribute('aria-label', 'Bowling status, 3D graphics unavailable');
}

byId('start').addEventListener('click', start);
byId('replay').addEventListener('click', start);
byId('home').addEventListener('click', () => {
  hold = null;
  setMode('home');
});
byId('fullscreen').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    byId('fullscreen').textContent = 'Fullscreen unavailable';
  }
});
document.addEventListener('fullscreenchange', () => {
  byId('fullscreen').textContent = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen';
});
aimButtons.forEach((button, i) => button.addEventListener('click', () => moveAim(i ? 1 : -1)));
bindHold(throwButton, () => begin('desktop'), () => release('desktop'), () => cancel('desktop'));
let globalSpace = false;
window.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || mode !== 'ready') return;
  if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
    event.preventDefault();
    moveAim(event.code === 'ArrowLeft' ? -1 : 1);
  }
  if (event.code === 'Space' && !event.target.closest('button, a')) {
    event.preventDefault();
    if (!event.repeat) globalSpace = begin('desktop');
  }
});
window.addEventListener('keyup', (event) => {
  if (event.code === 'Space' && globalSpace) {
    globalSpace = false;
    release('desktop');
  }
});
window.addEventListener('blur', () => { globalSpace = false; });
byId('start').addEventListener('click', () => throwButton.focus({ preventScroll: true }));
byId('replay').addEventListener('click', () => throwButton.focus({ preventScroll: true }));
requestAnimationFrame(animate);

const status = byId('status');
const retry = byId('retry-room');
const qr = byId('qr');
const placeholder = byId('qr-placeholder');
const roomLink = byId('room-link');
let peer;
let controller;

function handleController(channel) {
  channel.on('open', () => {
    if (controller?.open) {
      channel.send({ type: 'busy' });
      setTimeout(() => channel.close(), 500);
      return;
    }
    controller = channel;
    channel.send({ type: 'welcome' });
    setStatus(status, 'Controller connected', 'connected');
    retry.hidden = true;
  });
  channel.on('data', (message) => {
    if (channel !== controller || !message || typeof message !== 'object') return;
    if (message.type === 'hold') begin('phone');
    if (message.type === 'cancel') cancel('phone');
    if (message.type === 'motion' && hold?.source === 'phone' && Number.isFinite(message.peak)) {
      hold.power = clamp(message.peak, 0, 1);
    }
    if (message.type === 'release' && Number.isFinite(message.power) && Number.isFinite(message.spin)) {
      release('phone', message.power, clamp(message.spin, -1, 1));
    }
  });
  function disconnected() {
    if (controller !== channel) return;
    controller = null;
    cancel('phone');
    if (peer?.open) setStatus(status, 'Scan to reconnect');
    else {
      setStatus(status, 'Pairing disconnected', 'error');
      retry.hidden = false;
    }
  }
  channel.on('close', disconnected);
  channel.on('error', () => {
    disconnected();
    channel.close();
  });
}

async function openRoom() {
  retry.hidden = true;
  controller = null;
  cancel('phone');
  peer?.destroy();
  peer = null;
  qr.hidden = true;
  placeholder.hidden = false;
  placeholder.textContent = 'Opening room…';
  roomLink.removeAttribute('href');
  roomLink.textContent = '—';
  setStatus(status, 'Opening room…');
  let timeout;
  let attempt;
  let closed = false;

  function failed() {
    clearTimeout(timeout);
    if (closed || controller?.open) return;
    closed = true;
    peer = null;
    attempt?.destroy();
    qr.hidden = true;
    placeholder.hidden = false;
    placeholder.textContent = 'Pairing unavailable';
    roomLink.removeAttribute('href');
    roomLink.textContent = '—';
    setStatus(status, 'Could not open a room', 'error');
    retry.hidden = false;
  }

  try {
    const [{ Peer }, { default: QRCode }] = await Promise.all([import('peerjs'), import('qrcode')]);
    const room = Array.from(crypto.getRandomValues(new Uint8Array(4)), (byte) => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
    const url = new URL('./remote.html', location.href);
    url.searchParams.set('room', room);
    await QRCode.toCanvas(qr, url.href, { width: 260, margin: 3, color: { dark: '#132725', light: '#ffffff' } });
    attempt = new Peer(peerId(room));
    peer = attempt;
    timeout = setTimeout(failed, 12000);
    attempt.on('open', () => {
      clearTimeout(timeout);
      placeholder.hidden = true;
      qr.hidden = false;
      roomLink.href = url.href;
      roomLink.target = '_blank';
      roomLink.rel = 'noopener';
      roomLink.textContent = room;
      if (!controller) setStatus(status, 'Waiting for controller');
    });
    attempt.on('connection', handleController);
    attempt.on('error', failed);
    attempt.on('disconnected', failed);
  } catch {
    failed();
  }
}

retry.addEventListener('click', openRoom);
openRoom();
