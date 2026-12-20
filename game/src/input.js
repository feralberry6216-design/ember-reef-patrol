// Keyboard and mouse input. Keys are tracked as a set; the game polls a
// shaped input each frame. One-shot actions queue up for the main loop.

export function createInput(canvas) {
  const keys = new Set();
  const actions = [];
  let mouseDown = false, mouseX = 0.5, mouseY = 0.5;

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!e.repeat) {
      if (k === ' ') actions.push('drop');
      if (k === 'f') actions.push('flaps');
      if (k === 'c') actions.push('camera');
      if (k === 'p') actions.push('pause');
      if (k === 'r') actions.push('restart');
      if (k === 'm') actions.push('mute');
      if (k === 'enter') actions.push('confirm');
    }
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (e) => {
    mouseDown = true; updateMouse(e); actions.push('confirm');
  });
  window.addEventListener('pointerup', () => { mouseDown = false; });
  canvas.addEventListener('pointermove', updateMouse);
  function updateMouse(e) {
    const r = canvas.getBoundingClientRect();
    mouseX = (e.clientX - r.left) / r.width;
    mouseY = (e.clientY - r.top) / r.height;
  }

  return {
    poll() {
      let throttle = 0, pitch = 0, roll = 0;
      if (keys.has('w')) throttle += 1;
      if (keys.has('s')) throttle -= 1;
      if (keys.has('arrowup')) pitch -= 1;    // stick forward: nose down
      if (keys.has('arrowdown')) pitch += 1;  // stick back: nose up
      if (keys.has('a') || keys.has('arrowleft')) roll -= 1;
      if (keys.has('d') || keys.has('arrowright')) roll += 1;
      if (mouseDown) {
        roll += (mouseX - 0.5) * 2.2;
        pitch += (mouseY - 0.5) * 1.8;
      }
      return { throttle, pitch, roll };
    },
    takeActions() { return actions.splice(0, actions.length); },
  };
}
