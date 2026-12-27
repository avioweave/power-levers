// main.js - the power levers demo: shared lab parts (demo/lab.js) plus the controller's picture and pretend controls.
import { PowerLevers, createMockLevers, DEFAULT_LEVER_MAPPING } from '../src/levers.js';
import { startDemo } from './lab.js';
import { drawPicture, viewState, PICTURE_W, PICTURE_H } from './picture.js';

function pretendControls(mock) {
  const box = document.createElement('div');
  box.className = 'pretendControls';
  for (const [name, label] of [['throttle', 'Throttle'], ['prop', 'Prop'], ['mixture', 'Mixture'], ['trim', 'Trim']]) {
    const range = Object.assign(document.createElement('input'), { type: 'range', min: 0, max: 1000, className: `p-${name}` });
    range.value = String(Math.round((mock.axes[DEFAULT_LEVER_MAPPING[name].axis] ?? 0) * 1000));
    range.oninput = () => mock.setLever(name, Number(range.value) / 1000);
    const l = document.createElement('label');
    l.append(label, range);
    box.append(l);
  }
  for (const pos of ['up', 'down']) {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: `Flaps ${pos} (hold)`, className: `p-flaps-${pos}` });
    b.onpointerdown = () => mock.flaps(pos);
    b.onpointerup = b.onpointerleave = () => { if (mock.pressed.size) mock.flaps('center'); };
    box.append(b);
  }
  return box;
}

startDemo({
  name: 'power lever controller', Library: PowerLevers, createMock: createMockLevers, pictureSize: [PICTURE_W, PICTURE_H],
  drawPicture, viewState, pretendControls,
});
