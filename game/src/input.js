// Keyboard, mouse-drag and touch-drag input, normalised into one stick object
// the flight model reads: bank (-1..1), pitch (-1..1, positive climbs),
// throttleDelta, brake, and one-shot presses for the cockpit switches.

export function createInput(canvas, onPress) {
  const keys = new Set();
  const stick = { bank: 0, pitch: 0, throttleDelta: 0, brake: false };
  let drag = null;

  const GAME_KEYS = new Set([
    'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space',
    'KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyB',
  ]);

  window.addEventListener('keydown', (event) => {
    if (GAME_KEYS.has(event.code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.code);
    onPress(event.code);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => { keys.clear(); drag = null; });

  canvas.addEventListener('pointerdown', (event) => {
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, dy: 0 };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    drag.dx = Math.max(-1, Math.min(1, (event.clientX - drag.x) / 130));
    drag.dy = Math.max(-1, Math.min(1, (event.clientY - drag.y) / 110));
  });
  const endDrag = (event) => {
    if (drag && event.pointerId === drag.id) drag = null;
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  function read() {
    let bank = 0;
    let pitch = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) bank -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) bank += 1;
    if (keys.has('ArrowUp')) pitch += 1;
    if (keys.has('ArrowDown')) pitch -= 1;
    if (drag) {
      bank += drag.dx * 1.15;
      pitch += -drag.dy * 1.1;
    }
    stick.bank = Math.max(-1, Math.min(1, bank));
    stick.pitch = Math.max(-1, Math.min(1, pitch));
    stick.throttleDelta =
      (keys.has('KeyW') || keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1 : 0) -
      (keys.has('KeyS') || keys.has('ControlLeft') ? 1 : 0);
    stick.brake = keys.has('KeyB');
    return stick;
  }

  return { read, keys };
}
