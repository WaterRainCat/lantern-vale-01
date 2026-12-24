// Keyboard and mouse: held keys for movement, pressed keys for one-shot actions,
// and clicks for menus. The game loop asks; this module only listens.
export const keys = new Set();
export const pressed = new Set();
export const mouse = { x: 0, y: 0, clicked: false, down: false };

export function installInput(canvas, onAnyKey) {
  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    if (!keys.has(key)) pressed.add(key);
    keys.add(key);
    onAnyKey();
  });
  window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('mousemove', (event) => { mouse.x = event.clientX; mouse.y = event.clientY; });
  canvas.addEventListener('mousedown', (event) => {
    mouse.x = event.clientX; mouse.y = event.clientY;
    mouse.clicked = true; mouse.down = true; onAnyKey();
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });
}
export function moveAxis() {
  let x = 0, y = 0;
  if (keys.has('a') || keys.has('arrowleft')) x -= 1;
  if (keys.has('d') || keys.has('arrowright')) x += 1;
  if (keys.has('w') || keys.has('arrowup')) y -= 1;
  if (keys.has('s') || keys.has('arrowdown')) y += 1;
  const len = Math.hypot(x, y) || 1;
  return [x / len, y / len];
}
export function wasPressed(...names) { return names.some((n) => pressed.has(n)); }
export function endFrame() { pressed.clear(); mouse.clicked = false; }
