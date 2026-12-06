import { Peer } from 'peerjs';
import { ROOM_PATTERN, peerId, clamp, setStatus, bindHold } from './shared.js';

const byId = (id) => document.getElementById(id);
const room = (new URLSearchParams(location.search).get('room') || '').toUpperCase();
const status = byId('remote-status');
const motionStatus = byId('motion-status');
const enable = byId('enable-motion');
const reconnect = byId('reconnect');
const button = byId('a-button');
let peer, connection;
let listening = false;
let motionReady = false;
let held = false;
let strength = 0, peak = 0, tilt = 0, neutral = 0;
let nextTransmission = 0;
let gravity;

function updateButton() {
  button.disabled = !connection?.open || !motionReady;
}

function connect() {
  const previous = peer;
  peer = null;
  previous?.destroy();
  const attempt = new Peer();
  peer = attempt;
  connection = null;
  updateButton();
  reconnect.hidden = true;
  setStatus(status, 'Connecting to console…');
  const timeout = setTimeout(() => failed('Connection timed out'), 12000);

  function failed(message) {
    if (peer !== attempt) return;
    clearTimeout(timeout);
    peer = null;
    cancel();
    connection = null;
    updateButton();
    attempt.destroy();
    setStatus(status, message, 'error');
    reconnect.hidden = false;
  }

  attempt.on('open', () => {
    const channel = attempt.connect(peerId(room), { reliable: true, serialization: 'json' });
    connection = channel;
    channel.on('data', (message) => {
      if (peer !== attempt) return;
      if (message?.type === 'busy') failed('Another controller is connected');
      if (message?.type !== 'welcome') return;
      clearTimeout(timeout);
      setStatus(status, 'Connected to SWING', 'connected');
      updateButton();
    });
    channel.on('close', () => failed('Controller disconnected'));
    channel.on('error', () => failed('Controller connection failed'));
  });
  attempt.on('error', (error) => {
    if (connection?.open && error.type === 'network') return;
    failed(error.type === 'peer-unavailable' ? 'Room unavailable. Check the console.' : 'Could not reach the console');
  });
}

function vector(data) {
  return data && [data.x, data.y, data.z].every(Number.isFinite) ? [data.x, data.y, data.z] : null;
}

function onMotion(event) {
  let acceleration = vector(event.acceleration);
  const raw = vector(event.accelerationIncludingGravity);
  if (!acceleration && raw) {
    gravity ??= raw;
    gravity = gravity.map((axis, i) => axis * .92 + raw[i] * .08);
    acceleration = raw.map((axis, i) => axis - gravity[i]);
  }
  const rotation = event.rotationRate;
  const rotationAxes = [rotation?.alpha, rotation?.beta, rotation?.gamma];
  if (!acceleration && !rotationAxes.some(Number.isFinite)) return;
  if (!motionReady) {
    motionReady = true;
    motionStatus.textContent = 'Motion is ready.';
    updateButton();
  }
  const linear = Math.hypot(...(acceleration || [])) / 23;
  const angular = Math.hypot(...rotationAxes.map((axis) => axis || 0)) / 420;
  strength = clamp(Math.max(linear, angular), 0, 1);
  if (held) peak = Math.max(peak, strength);
}

enable.addEventListener('click', async () => {
  if (!window.isSecureContext || !window.DeviceMotionEvent) {
    motionStatus.textContent = 'Open this controller over HTTPS in a phone browser with motion sensors.';
    return;
  }
  enable.disabled = true;
  try {
    const permissions = [window.DeviceMotionEvent, window.DeviceOrientationEvent]
      .filter((api) => typeof api?.requestPermission === 'function')
      .map((api) => api.requestPermission());
    if ((await Promise.all(permissions)).includes('denied')) throw new Error('Motion was denied');
    if (!listening) {
      listening = true;
      window.addEventListener('devicemotion', onMotion);
      window.addEventListener('deviceorientation', (event) => {
        if (!Number.isFinite(event.gamma)) return;
        const angle = (screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI / 180;
        tilt = event.gamma * Math.cos(angle) + (event.beta || 0) * Math.sin(angle);
      });
    }
    enable.hidden = true;
    motionStatus.textContent = motionReady ? 'Motion is ready.' : 'Move your phone to check the sensors.';
    setTimeout(() => {
      if (!motionReady) {
        motionStatus.textContent = 'No motion detected. Check your browser settings and try again.';
        enable.hidden = false;
      }
    }, 3000);
  } catch {
    motionStatus.textContent = 'Allow motion access in your browser settings, then try again.';
  } finally {
    enable.disabled = false;
  }
});

function currentSpin() {
  return clamp((tilt - neutral) / 42, -1, 1);
}

function send(message) {
  if (connection?.open) connection.send(message);
}

function stream(now) {
  if (motionReady && connection?.open && now >= nextTransmission - .5 &&
      !connection.bufferSize && (connection.dataChannel?.bufferedAmount ?? 0) < 4096) {
    nextTransmission = Math.max(now, nextTransmission + 1000 / 60);
    send({ type: 'motion', strength, peak, spin: currentSpin() });
  }
  requestAnimationFrame(stream);
}

function end(type) {
  if (!held) return;
  held = false;
  button.classList.remove('held');
  send({ type, power: peak, spin: currentSpin() });
}

function cancel() {
  end('cancel');
}

bindHold(button, () => {
  if (button.disabled || held) return false;
  held = true;
  peak = 0;
  neutral = tilt;
  button.classList.add('held');
  send({ type: 'hold' });
  return true;
}, () => end('release'), cancel);

document.addEventListener('visibilitychange', () => {
  if (document.hidden) cancel();
});

if (ROOM_PATTERN.test(room)) {
  byId('remote-room').textContent = 'ROOM ' + room;
  reconnect.addEventListener('click', connect);
  connect();
  requestAnimationFrame(stream);
} else {
  setStatus(status, 'Scan the QR code on the SWING console', 'error');
  enable.hidden = true;
  motionStatus.hidden = true;
}
