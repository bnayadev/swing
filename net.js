// The room: PeerJS signaling + WebRTC data channels, and the four player slots.
//
// Phone -> console messages (all JSON):
//   { type: 'hello', clientId }                          first message; claims or reclaims a slot
//   { type: 'button', button, pressed }                  A B up down left right plus minus home
//   { type: 'swing', speed, direction: {x,y,z} }         discrete swing, detected on the phone
//   { type: 'motion', alpha, beta, gamma, ax, ay, az }   orientation + linear acceleration, ~30 Hz
//   { type: 'ping' }                                     keep-alive
// Console -> phone:
//   { type: 'welcome', player: { id, name, color, colorName, index }, clientId? }   clientId only if the phone must switch to a new one
//   { type: 'replaced' }                                 another page took over this seat
//   { type: 'full' }                                     all four slots are taken
//   { type: 'phase', phase, text }                       what the console is doing, for the phone's status line
//   { type: 'vibrate', ms }
//
// Events: 'status' {state, text}, 'room' {code, url, qr}, 'join' record, 'leave' record,
//         'disconnect' record, 'reconnect' record, 'message' {record, msg}

import { MAX_PLAYERS, PLAYER_SLOTS, clamp, createEmitter, peerId } from './shared.js';

const HELLO_TIMEOUT = 2500;
const SILENCE_LIMIT = 9000;
const LIVE_WINDOW = 2500; // a connection heard from this recently is considered alive

const randomHex = (bytes) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('');

export function createRoom() {
  const bus = createEmitter();
  const slots = Array(MAX_PLAYERS).fill(null);
  let peer = null;
  let generation = 0;
  let sweeper = null;
  let phase = 'lobby';
  let phaseText = '';
  const info = { code: '', url: '', qr: '' };

  function makeRecord(index, source, clientId) {
    const slot = PLAYER_SLOTS[index];
    return {
      index,
      id: slot.id,
      name: slot.name,
      color: slot.color,
      colorName: slot.colorName,
      source,                 // 'phone' | 'keyboard'
      clientId,
      conn: null,
      connected: true,
      lastSeen: performance.now(),
      // The object games receive in ctx.players. It stays the same object for the whole session.
      pub: { id: slot.id, name: slot.name, color: slot.color },
    };
  }

  const identity = (record) => ({ id: record.id, name: record.name, color: record.color, colorName: record.colorName, index: record.index });

  function send(record, message) {
    const conn = record?.conn;
    if (!conn?.open) return false;
    try { conn.send(message); return true; } catch { return false; }
  }

  function freeSlotIndex() {
    const empty = slots.findIndex((record) => !record);
    if (empty !== -1) return empty;
    // A phone that dropped mid-game keeps its slot for reconnecting; once the game is over it's fair game.
    if (phase === 'lobby' || phase === 'library') return slots.findIndex((record) => record && !record.connected);
    return -1;
  }

  function accept(conn, hello) {
    let clientId = String(hello?.clientId || '').slice(0, 80) || 'anon-' + randomHex(6);
    let existing = slots.find((record) => record?.source === 'phone' && record.clientId === clientId);
    // Same id but the first connection is still talking: that's a duplicated browser tab (it copies
    // sessionStorage), not a reconnect. Seat it as a new player and hand it its own id.
    let issuedId = null;
    if (existing?.conn && existing.conn !== conn && existing.conn.open && performance.now() - existing.lastSeen < LIVE_WINDOW) {
      clientId = issuedId = 'dup-' + randomHex(6);
      existing = null;
    }
    if (existing) {
      const old = existing.conn;
      if (old && old !== conn) {
        // Tell the old page it was replaced so it doesn't fight to get the seat back.
        try { old.send({ type: 'replaced' }); } catch { /* already closed */ }
        setTimeout(() => { try { old.close(); } catch { /* already closed */ } }, 300);
      }
      existing.conn = conn;
      existing.connected = true;
      existing.lastSeen = performance.now();
      send(existing, { type: 'welcome', player: identity(existing) });
      send(existing, { type: 'phase', phase, text: phaseText });
      bus.emit('reconnect', existing);
      return existing;
    }
    const index = freeSlotIndex();
    if (index === -1) {
      try { conn.send({ type: 'full' }); } catch { /* ignore */ }
      setTimeout(() => { try { conn.close(); } catch { /* ignore */ } }, 600);
      return null;
    }
    if (slots[index]) bus.emit('leave', slots[index]);
    const record = makeRecord(index, 'phone', clientId);
    record.conn = conn;
    slots[index] = record;
    send(record, { type: 'welcome', player: identity(record), ...(issuedId ? { clientId: issuedId } : {}) });
    send(record, { type: 'phase', phase, text: phaseText });
    bus.emit('join', record);
    return record;
  }

  function dropped(record) {
    if (!record || !record.connected) return;
    record.connected = false;
    record.conn = null;
    bus.emit('disconnect', record);
    // Keep the slot while a game is running so the phone can come back to the same player.
    if (phase === 'lobby' || phase === 'library') release(record);
  }

  function release(record) {
    const index = slots.indexOf(record);
    if (index === -1) return;
    slots[index] = null;
    bus.emit('leave', record);
  }

  function onConnection(conn) {
    let record = null;
    let closed = false;
    const helloTimer = setTimeout(() => { if (!record && !closed && conn.open) record = accept(conn, null); }, HELLO_TIMEOUT);
    conn.on('data', (msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (!record) {
        if (msg.type !== 'hello') return;
        clearTimeout(helloTimer);
        record = accept(conn, msg);
        return;
      }
      if (record.conn !== conn) return; // a newer connection replaced this one
      record.lastSeen = performance.now();
      if (msg.type === 'bye') {
        // The phone page is closing. Free the seat now, and close the channel so a page that
        // survives (back/forward cache) notices and reconnects instead of talking to nobody.
        dropped(record);
        try { conn.close(); } catch { /* already closed */ }
        return;
      }
      if (msg.type !== 'ping' && msg.type !== 'hello') bus.emit('message', { record, msg });
    });
    const gone = () => {
      closed = true;
      clearTimeout(helloTimer);
      if (record && record.conn === conn) dropped(record);
    };
    conn.on('close', gone);
    conn.on('error', gone);
  }

  function emitStatus(state, text) { bus.emit('status', { state, text }); }

  async function open() {
    const mine = ++generation;
    clearInterval(sweeper);
    try { peer?.destroy(); } catch { /* ignore */ }
    peer = null;
    emitStatus('opening', 'Opening room…');
    let PeerClass;
    let QRCode;
    try {
      [{ Peer: PeerClass }, { default: QRCode }] = await Promise.all([import('peerjs'), import('qrcode')]);
    } catch {
      if (mine === generation) emitStatus('error', 'Could not load pairing. Check your internet connection.');
      return;
    }
    if (mine !== generation) return;

    info.code = randomHex(4).toUpperCase();
    const url = new URL('./remote.html', location.href);
    url.searchParams.set('room', info.code);
    info.url = url.href;
    try {
      info.qr = await QRCode.toDataURL(info.url, { width: 360, margin: 2, color: { dark: '#0d2b29', light: '#ffffff' } });
    } catch {
      info.qr = '';
    }
    if (mine !== generation) return;

    let opened = false;
    const attempt = new PeerClass(peerId(info.code));
    peer = attempt;
    const fail = (text) => {
      if (mine !== generation || opened) return;
      clearTimeout(timeout);
      emitStatus('error', text);
      try { attempt.destroy(); } catch { /* ignore */ }
    };
    const timeout = setTimeout(() => fail('Could not open a room. Check your internet connection.'), 12000);
    attempt.on('open', () => {
      if (mine !== generation) return;
      opened = true;
      clearTimeout(timeout);
      bus.emit('room', { ...info });
      emitStatus('ready', 'Waiting for players');
    });
    attempt.on('connection', onConnection);
    // Existing phone connections survive a signaling drop; just ask the broker to take us back.
    attempt.on('disconnected', () => {
      if (mine !== generation || attempt.destroyed) return;
      if (!opened) return fail('Could not open a room. Check your internet connection.');
      setTimeout(() => { try { if (mine === generation) attempt.reconnect(); } catch { /* ignore */ } }, 1500);
    });
    attempt.on('error', (error) => {
      if (!opened) fail(error?.type === 'unavailable-id' ? 'Room code clash. Retry pairing.' : 'Could not open a room. Check your internet connection.');
      else console.warn('peer error', error);
    });

    // Phones that vanish (battery died, walked out of Wi-Fi) don't always close their channel.
    sweeper = setInterval(() => {
      const now = performance.now();
      for (const record of slots) {
        if (record?.source === 'phone' && record.connected && now - record.lastSeen > SILENCE_LIMIT) {
          const conn = record.conn;
          dropped(record);
          try { conn?.close(); } catch { /* ignore */ }
        }
      }
    }, 2000);
  }

  return {
    on: bus.on,
    open,
    get info() { return info; },
    get phase() { return phase; },
    get slots() { return slots; },
    // Connected players in slot order.
    players() { return slots.filter((record) => record?.connected); },
    record(index) { return slots[index] || null; },
    // In the lobby and library anyone can still join; once a game starts the roster is fixed.
    canJoin() { return phase === 'lobby' || phase === 'library'; },
    claimKeyboard(index) {
      if (slots[index]) return slots[index];
      const record = makeRecord(index, 'keyboard', 'keyboard-' + index);
      slots[index] = record;
      bus.emit('join', record);
      return record;
    },
    setPhase(next, text = '') {
      phase = next;
      phaseText = text;
      if (phase === 'lobby' || phase === 'library') {
        for (const record of [...slots]) if (record && !record.connected) release(record);
      }
      for (const record of slots) send(record, { type: 'phase', phase, text });
    },
    vibrate(playerId, ms) {
      const record = slots.find((r) => r?.id === playerId);
      if (!record || record.source !== 'phone') return;
      send(record, { type: 'vibrate', ms: clamp(Math.round(Number(ms) || 0), 0, 2000) });
    },
    close() {
      generation++;
      clearInterval(sweeper);
      try { peer?.destroy(); } catch { /* ignore */ }
    },
  };
}
