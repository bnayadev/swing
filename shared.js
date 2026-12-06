export const ROOM_PATTERN = /^[A-F0-9]{8}$/;
export const peerId = (room) => 'swing-arcade-' + room;
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function setStatus(element, message, state = 'waiting') {
  element.textContent = message;
  element.dataset.state = state;
}

// Pointer capture keeps a release over the edge of a button from leaving A held.
export function bindHold(button, begin, release, cancel) {
  let pointer = null;
  let key = null;
  button.addEventListener('pointerdown', (event) => {
    if (pointer !== null || key || event.button !== 0 || !begin()) return;
    pointer = event.pointerId;
    button.setPointerCapture(pointer);
  });
  function finishPointer(event, finish) {
    if (event.pointerId !== pointer) return;
    pointer = null;
    finish();
  }
  button.addEventListener('pointerup', (event) => finishPointer(event, release));
  button.addEventListener('pointercancel', (event) => finishPointer(event, cancel));
  button.addEventListener('lostpointercapture', (event) => finishPointer(event, cancel));
  button.addEventListener('contextmenu', (event) => event.preventDefault());
  button.addEventListener('keydown', (event) => {
    if (!['Space', 'Enter'].includes(event.code)) return;
    event.preventDefault();
    if (!event.repeat && pointer === null && !key && begin()) key = event.code;
  });
  button.addEventListener('keyup', (event) => {
    if (event.code !== key) return;
    event.preventDefault();
    key = null;
    release();
  });
  button.addEventListener('blur', () => {
    if (key) cancel();
    key = null;
  });
  window.addEventListener('blur', () => {
    pointer = key = null;
    cancel();
  });
}
