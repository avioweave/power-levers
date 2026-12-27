// main.js - the power levers demo: shared lab parts (demo/lab.js) plus the controller's picture and pretend controls.
import { PowerLevers, createMockLevers } from '../src/levers.js';
import { startDemo } from './lab.js';
import { drawPicture, viewState, PICTURE_W, PICTURE_H } from './picture.js';

function pretendControls(mock) {
  const box = document.createElement('div');
  box.className = 'pretendControls';
  for (const [name, label] of [['trim', 'Trim wheel'], ['throttle', 'Black (throttle)'], ['prop', 'Blue (prop)'], ['mixture', 'Red (mixture)']]) {
    const range = Object.assign(document.createElement('input'), { type: 'range', min: 0, max: 1000, className: `p-${name}` });
    range.value = String(Math.round(mock.leverValue(name) * 1000));         // the control's value, after any flip
    range.oninput = () => mock.setLever(name, Number(range.value) / 1000);
    const l = document.createElement('label');
    l.append(label, range);
    box.append(l);
  }
  for (const [pos, n] of [['up', 2], ['down', 4]]) {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: `Flaps ${pos} (hold; button ${n})`, className: `p-flaps-${pos}` });
    b.onpointerdown = () => mock.flaps(pos);
    b.onpointerup = b.onpointerleave = () => { if (mock.pressed.size) mock.flaps('center'); };
    box.append(b);
  }
  return box;
}

// Trim direction picker: what wheel down (100%) means. Default 'down' = nose up (common light-aircraft trim wheel).
function cardOptions(device, redraw) {
  const select = document.createElement('select');
  select.className = 'trimSense';
  for (const [value, text] of [['down', 'nose up (common light-aircraft wheel)'], ['up', 'nose down']]) select.append(new Option(text, value));
  select.value = device.trimNoseUpAt || 'down';
  select.onchange = () => { device.trimNoseUpAt = select.value; redraw(); };
  const label = document.createElement('label');
  label.append('Trim: wheel down = ', select);
  const p = document.createElement('p');
  p.className = 'trimOption';
  p.append(label);
  return p;
}

startDemo({
  name: 'power lever controller', Library: PowerLevers, createMock: createMockLevers, pictureSize: [PICTURE_W, PICTURE_H],
  drawPicture, viewState, pretendControls, cardOptions,
  mappingHint: 'The table starts with what a real board reported: black handle Ry, blue handle Rx, red handle Rz, trim wheel on the first Slider, flaps up on button 2 and down on button 4, and each lever\'s raw travel (raw 78-83 pulled out, about 97-100% pushed forward). On the real board a handle pushed forward reads 100% and the trim wheel reads 0% slid up, 100% slid down. The names throttle, propeller and mixture come from the usual light-aircraft color code (black, blue, red), which matches this board\'s left-to-right order. If your unit reads backwards, tick Flip; if a control is on another axis, click Teach and follow the prompt.',
  resetLabel: 'Back to the default',
  pretendNote: 'the real board\'s description and ids, repeating its report every few ms',
});
