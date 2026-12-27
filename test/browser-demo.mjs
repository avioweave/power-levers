// Browser test for the demo page (headless Chromium via Playwright).
//   python3 -m http.server 18742   then   node test/browser-demo.mjs http://127.0.0.1:18742/ [out-dir]
// Uses the pretend controller (on-screen sliders -> mock HID reports -> descriptor decoding -> mapping -> picture),
// the lab, Teach, calibration boxes, ?mock=1 (pretend controller behind Connect), chattiness (the pretend controller
// repeats its report every few ms like the real board: at most one draw per animation frame, log lines only for
// changes) and the Gamepad API fallback.
// Prints a pass/fail count and exits non-zero on any failure.
// require() honors NODE_PATH (ESM imports don't), so a shared Playwright install works: NODE_PATH=... node ...
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const base = (process.argv[2] || 'http://127.0.0.1:18742/').replace(/\/?$/, '/');
const out = process.argv[3] || '.';
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(base).origin });
const page = await context.newPage();
page.setDefaultTimeout(30000);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const wait = (ms = 150) => page.waitForTimeout(ms);
const values = () => page.evaluate(() => ({ ...window.demo.pretend?.device.values }));
const setRange = (sel, v) => page.$eval(sel, (el, v) => { el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); }, v);
// average color of a small box of the picture (picture coordinates)
const pixel = (x, y) => page.evaluate(([x, y]) => [...document.querySelector('.card canvas.picture').getContext('2d').getImageData(x, y, 1, 1).data], [x, y]);

// ---- 1. the page, and the pretend controller
await page.goto(base);
await page.waitForFunction(() => window.demo);
check('title', (await page.title()) === 'AvioWeave Power Levers demo');
await page.click('#pretend');
await page.waitForSelector('.card .p-throttle');
let v = await values();
check('starting positions from the first report (all pulled back, trim slid up)', v.throttle === 0 && v.prop === 0 && v.mixture === 0 && v.trim === 0 && v.flaps === 'center', JSON.stringify(v));
{ const first = await page.evaluate(() => [...window.demo.cards.keys()][0].rawLog[0].hex);
  check('first raw report is the logged real-board line (0x40 padding bit set)', first === '40 53 00 4e 00 50 00 00 00 00 00', first);
  check('padding bit is not a button: Buttons held: none', /Buttons held: none/.test(await page.textContent('.card .readout'))); }
// throttle pushed all the way in: its black knob sits high (near the face); pulled out: low
const knobAt = async (x) => { for (let y = 160; y < 350; y += 2) { const p = await pixel(x + 20, y); if (p[0] > 120 && p[1] > 120 && p[2] > 120 && p[0] < 150) return y; } return -1; };
await setRange('.card .p-throttle', 1000); await wait();
const yIn = await knobAt(250);
await setRange('.card .p-throttle', 0); await wait();
const yOut = await knobAt(250);
check('throttle knob moves in the picture', yIn > 0 && yOut > yIn + 100, `in ${yIn} out ${yOut}`);
await setRange('.card .p-mixture', 400); await setRange('.card .p-trim', 750); await wait();
v = await values();
check('mixture and trim follow the sliders', Math.abs(v.mixture - 0.4) < 0.01 && Math.abs(v.trim - 0.75) < 0.01, JSON.stringify(v));
const flapsBtn = await (await page.$('.p-flaps-down')).boundingBox();
await page.mouse.move(flapsBtn.x + 10, flapsBtn.y + 10); await page.mouse.down(); await wait();
check('flaps down while held', (await values()).flaps === 'down');
check('readout shows button 4 held (flaps down)', /Buttons held: 4/.test(await page.textContent('.card .readout')));
const paddle = await pixel(680, 105 + 18);
check('picture: flaps paddle drawn down', paddle[0] > 220 && paddle[1] > 220, `${paddle}`);
await page.mouse.up(); await wait();
check('flaps back to center', (await values()).flaps === 'center');
check('mapping table shows live values', /75%/.test(await page.textContent('.row-trim .value')));

// ---- 2. the lab
await page.click('.card .describe');
const described = await page.textContent('.card .described');
check('Ask the device: the real board ids', /FlightSimStuff Controller \(mock\) {2}vendor 0x04d8 product 0xe7e5/.test(described), described.split('\n')[0]);
check('Ask the device: buttons, padding, axes', /collection: usage page 0x0001, usage 0x0004/.test(described) && /bits 0-3: 4x1 bits, data, usages 0x00090001-0x00090004, logical 0\.\.1/.test(described)
  && /bits 4-7: 4x1 bits, PADDING \(constant\)/.test(described) && /bits 8-87: 5x16 bits, data, usages 0x00010033 0x00010034 0x00010035 0x00010036 0x00010036, logical 0\.\.1023/.test(described));
check('Ask the device: decoded summary', /report 0: 5 axes \(Rx Ry Rz Slider Slider2\), 4 buttons, 11 bytes/.test(described));
await page.waitForFunction(() => document.querySelector('.card .raw').textContent.includes('id 0'));
await wait(300);
{ const raw = await page.textContent('.card .raw'); check('raw log shows 11-byte reports, repeats counted', /id 0 {2}([0-9a-f]{2} ){10}[0-9a-f]{2} {2}x\d+$/m.test(raw), raw.split('\n').at(-1)); }
await page.click('.card .copy'); await wait();
const copied = await page.evaluate(() => window.demo.lastCopy);
const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
check('Copy report: descriptor, mapping, raw reports', /== Ask the device/.test(copied) && /throttle \(lever\): axis Ry \(raw 78\.\.1023\)/.test(copied) && /prop \(lever\): axis Rx \(raw 83\.\.992\)/.test(copied) && /mixture \(lever\): axis Rz \(raw 80\.\.992\)/.test(copied)
  && /trim \(lever\): axis Slider \(raw 0\.\.1023\)/.test(copied) && /flaps \(updown\): buttons 2 \(up\) \/ 4 \(down\)/.test(copied)
  && /Axis order \("axis N" in the mapping\): 0 Rx, 1 Ry, 2 Rz, 3 Slider, 4 Slider2/.test(copied) && /Reports: \d+ received/.test(copied) && /== Raw reports/.test(copied), copied.split('\n').filter((l) => /lever|updown|Axis order/.test(l)).join(' | '));
check('Copy report reached the clipboard', clip === copied);

// ---- 3. Teach: pretend the propeller is on the first Slider (the trim slider moves it)
await page.click('.row-prop .teach'); await wait();
check('Teach prompt names the handle by color', /Move the blue handle \(propeller\)/.test(await page.textContent('.card .prompt')));
await setRange('.card .p-trim', 50); await wait();
check('Teach learned axis 3 (Slider), kept the calibration', JSON.stringify(await page.evaluate(() => window.demo.pretend.device.mapping.prop)) === JSON.stringify({ type: 'axis', axis: 3, invert: false, min: 83, max: 992 }));
await page.check('.row-prop .flip'); await wait();
check('Flip box flips the lever', (await page.evaluate(() => window.demo.pretend.device.mapping.prop.invert)) === true);
await page.click('.resetMap'); await wait();
check('Back to the default', (await page.evaluate(() => window.demo.pretend.device.mapping.prop.axis)) === 'Rx');
check('mapping table shows named axes with their place', /axis 1 \(Ry\)/.test(await page.$eval('.row-throttle .f-axis', (s) => s.selectedOptions[0].textContent))
  && /axis 0 \(Rx\)/.test(await page.$eval('.row-prop .f-axis', (s) => s.selectedOptions[0].textContent)) && !(await page.isChecked('.row-throttle .flip')) && !(await page.isChecked('.row-trim .flip')));
check('calibration boxes show the observed travel', (await page.inputValue('.row-prop .f-min')) === '83' && (await page.inputValue('.row-throttle .f-min')) === '78' && (await page.inputValue('.row-mixture .f-min')) === '80' && (await page.inputValue('.row-prop .f-max')) === '992' && (await page.inputValue('.row-throttle .f-max')) === '1023');
await page.fill('.row-mixture .f-max', '900'); await page.dispatchEvent('.row-mixture .f-max', 'change'); await wait();
check('raw max box changes the calibration', (await page.evaluate(() => window.demo.pretend.device.mapping.mixture.max)) === 900);
await page.click('.resetMap'); await wait();
check('flaps row reads buttons 2 (up) and 4 (down)', (await page.$eval('.row-flaps .f-type', (s) => s.value)) === 'buttons' && (await page.$eval('.row-flaps .f-up', (s) => s.value)) === '2' && (await page.$eval('.row-flaps .f-down', (s) => s.value)) === '4');
// switch flaps to a hat and back through the table
await page.selectOption('.row-flaps .f-type', 'hat'); await wait();
check('flaps switched to a hat in the table', (await page.evaluate(() => window.demo.pretend.device.mapping.flaps.type)) === 'hat');
await page.selectOption('.row-flaps .f-type', 'buttons'); await wait();
// Teach flaps on the buttons, reversed on purpose (so it can't pass by the default): hold Flaps down, let go, hold up
await page.click('.row-flaps .teach'); await wait();
for (const pos of ['down', 'up']) {
  await page.$eval(`.p-flaps-${pos}`, (e) => e.scrollIntoView({ block: 'center' }));
  const b = await (await page.$(`.p-flaps-${pos}`)).boundingBox();
  await page.mouse.move(b.x + 10, b.y + 10); await page.mouse.down(); await wait(); await page.mouse.up(); await wait();
}
check('Teach learned flaps on the buttons', JSON.stringify(await page.evaluate(() => window.demo.pretend.device.mapping.flaps)) === JSON.stringify({ type: 'buttons', up: 4, down: 2 }));
await page.click('.resetMap'); await wait();
await page.screenshot({ path: `${out}/power-levers-demo.png`, fullPage: true });

// ---- 4. ?mock=1: a pretend controller behind Connect (the real code path)
await page.goto(base + '?mock=1');
await page.waitForFunction(() => window.demo);
await page.click('#connect');
await page.waitForSelector('.card h3');
check('Connect opens levers 1', /levers 1/.test(await page.textContent('.card h3')));
await page.evaluate(() => window.demo.bus.devices[0].setLever('throttle', 0.5));
await wait();
check('mock controller moves the throttle', Math.abs((await page.evaluate(() => [...window.demo.cards.keys()][0].values.throttle)) - 0.5) < 0.01);
check('log line per lever move', /levers 1: throttle 50%/.test(await page.textContent('#log')));
const filters = await page.evaluate(() => window.demo.bus.requests[0].filters);
check('chooser filter: any game controller plus the board ids 04d8:e7e5', filters.length === 4 && filters.slice(0, 3).every((f) => f.usagePage === 1 && f.vendorId === undefined)
  && filters[0].usage === 4 && filters[3].vendorId === 0x04d8 && filters[3].productId === 0xe7e5, JSON.stringify(filters));
// chattiness: idle chatter changes nothing on screen; a lever moved every millisecond draws at most once a frame
{
  const idle = await page.evaluate(async () => {
    const d = [...window.demo.cards.keys()][0];
    const s0 = { ...window.demo.stats }, r0 = d.stats.reports, log0 = document.querySelectorAll('#log li').length;
    await new Promise((r) => setTimeout(r, 600));
    return { draws: window.demo.stats.draws - s0.draws, logs: document.querySelectorAll('#log li').length - log0, reports: d.stats.reports - r0 };
  });
  check('idle chatter: reports keep coming, no draws, no log lines', idle.reports >= 50 && idle.draws === 0 && idle.logs === 0, JSON.stringify(idle));
  const busy = await page.evaluate(async () => {
    const d = [...window.demo.cards.keys()][0], m = window.demo.bus.devices[0];
    const s0 = { ...window.demo.stats }, c0 = d.stats.changed;
    let frames = 0, run = true, i = 0;
    const count = () => { frames++; if (run) requestAnimationFrame(count); };
    requestAnimationFrame(count);
    const timer = setInterval(() => { for (let k = 0; k < 4; k++) m.setLever('mixture', (i++ % 100) / 100); }, 1);
    await new Promise((r) => setTimeout(r, 1000));
    clearInterval(timer); run = false;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return { frames, changed: d.stats.changed - c0, draws: window.demo.stats.draws - s0.draws, logLines: window.demo.stats.logLines - s0.logLines };
  });
  check('busy lever: at most one draw and one log batch per animation frame', busy.changed > busy.frames * 2 && busy.draws <= busy.frames + 2 && busy.logLines <= busy.frames + 2 && busy.draws > 0, JSON.stringify(busy));
  check('rate line shows reports a second', /Reports: \d+ a second/.test(await page.textContent('.card .rate')));
}
check('no feature reads or writes', await page.evaluate(() => window.demo.bus.devices.every((m) => m.counts.featureCalls === 0 && m.counts.outputCalls === 0)));

// ---- 5. Gamepad API fallback
await page.goto(base + '?mock=1&padreveal=1');
await page.waitForFunction(() => window.demo);
await page.click('#useGamepad');
await page.waitForSelector('.card h3');
check('game controller card', /game controller/.test(await page.textContent('.card h3')));
await page.evaluate(() => window.demo.bus.devices[0].hidDevice.opened = true);
await page.evaluate(() => window.demo.bus.devices[0].setLever('mixture', 0.3));
await page.waitForTimeout(200);
check('game controller path reads the mixture', Math.abs((await page.evaluate(() => [...window.demo.cards.keys()][0].values.mixture)) - 0.3) < 0.01);
await page.evaluate(() => window.demo.bus.devices[0].setLever('throttle', 0.9));
await page.waitForTimeout(200);
check('game controller path: throttle (Ry at axes[4])', Math.abs((await page.evaluate(() => [...window.demo.cards.keys()][0].values.throttle)) - 0.9) < 0.01);
await page.evaluate(() => window.demo.bus.devices[0].flaps('up'));
await page.waitForTimeout(200);
check('game controller path: flaps up from button 2', (await page.evaluate(() => [...window.demo.cards.keys()][0].values.flaps)) === 'up');

// ---- trim direction picker: the picture's NOSE UP / NOSE DOWN labels follow it
{
  await page.goto(base); await page.waitForFunction(() => window.demo);
  await page.click('#pretend'); await page.waitForSelector('.card .trimSense');
  await page.evaluate(() => {
    const orig = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...rest) { (window.__texts ||= []).push([String(text), y]); return orig.call(this, text, x, y, ...rest); };
  });
  const labels = async (action) => {
    await page.evaluate(() => { window.__texts = []; }); await action(); await wait();
    return page.evaluate(() => {
      const t = window.__texts.filter(([s]) => /^NOSE (UP|DOWN)$/.test(s)).sort((a, b) => a[1] - b[1]);
      return { top: t[0]?.[0], bottom: t[1]?.[0], pitch: window.__texts.map(([s]) => s).find((s) => /nose|neutral/.test(s)) };
    });
  };
  let l = await labels(() => setRange('.card .p-trim', 1000));  // wheel slid down
  check('trim picker defaults to wheel down = nose up', (await page.inputValue('.card .trimSense')) === 'down' && /Trim: wheel down =/.test(await page.textContent('.card .trimOption')));
  check('default labels: NOSE DOWN top, NOSE UP bottom; slid down reads nose up', l.top === 'NOSE DOWN' && l.bottom === 'NOSE UP' && l.pitch === '100% nose up', JSON.stringify(l));
  l = await labels(() => page.selectOption('.card .trimSense', 'up'));
  check('picker flips the labels: NOSE UP top, NOSE DOWN bottom', l.top === 'NOSE UP' && l.bottom === 'NOSE DOWN' && l.pitch === '100% nose down', JSON.stringify(l));
  check('picker sets the controller option', (await page.evaluate(() => window.demo.pretend.device.trimNoseUpAt)) === 'up');
}

// ---- 6. phone width
await page.setViewportSize({ width: 390, height: 800 });
await page.goto(base);
await page.waitForFunction(() => window.demo);
await page.click('#pretend');
await page.waitForSelector('.card canvas');
check('phone: picture fits', (await page.$eval('.card canvas', (c) => c.getBoundingClientRect().width)) <= 390);

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
