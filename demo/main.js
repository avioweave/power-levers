// main.js - the power levers demo: shared lab parts (demo/lab.js) plus the controller's picture and pretend controls.
import { PowerLevers, createMockLevers } from '../src/levers.js';
import { startDemo } from './lab.js';
import { drawPicture, viewState, PICTURE_W, PICTURE_H } from './picture.js';

function pretendControls(mock) {
  const box = document.createElement('div');
  box.className = 'pretendControls';
  for (const [name, label] of [['throttle', 'Throttle'], ['prop', 'Prop'], ['mixture', 'Mixture'], ['trim', 'Trim']]) {
    const range = Object.assign(document.createElement('input'), { type: 'range', min: 0, max: 1000, className: `p-${name}` });
    range.value = String(Math.round(mock.leverValue(name) * 1000));         // the control's value, after any flip
    range.oninput = () => mock.setLever(name, Number(range.value) / 1000);
    const l = document.createElement('label');
    l.append(label, range);
    box.append(l);
  }
  for (const pos of ['up', 'down']) {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: `Flaps ${pos} (hold; hat ${pos})`, className: `p-flaps-${pos}` });
    b.onpointerdown = () => mock.flaps(pos);
    b.onpointerup = b.onpointerleave = () => { if (Object.values(mock.hats).some((d) => d !== 'center')) mock.flaps('center'); };
    box.append(b);
  }
  return box;
}

startDemo({
  name: 'power lever controller', Library: PowerLevers, createMock: createMockLevers, pictureSize: [PICTURE_W, PICTURE_H],
  drawPicture, viewState, pretendControls,
  mappingHint: 'The table starts with what the owner of a test unit reported from his device (axis 0 mixture, 1 prop, 2 throttle flipped, 3 trim flipped, flaps on the hat: not yet confirmed here; flaps uncertain). Click Teach and follow the prompt, or pick from the lists. Flip turns a lever around.',
  resetLabel: 'Back to the default',
});
