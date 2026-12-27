// Browser test for the demo page (headless Chromium via Playwright).
//   python3 -m http.server 18742   then   node test/browser-demo.mjs http://127.0.0.1:18742/ [out-dir]
// Uses the pretend controller (on-screen sliders -> mock HID reports -> descriptor decoding -> mapping -> picture),
// the lab, Teach, ?mock=1 (pretend controller behind Connect) and the Gamepad API fallback.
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
check('starting positions from the first report', v.throttle === 0 && v.prop === 1 && v.flaps === 'center', JSON.stringify(v));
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
check('readout shows the hat pushed down', /Hat: down/.test(await page.textContent('.card .readout')));
const paddle = await pixel(680, 105 + 18);
check('picture: flaps paddle drawn down', paddle[0] > 220 && paddle[1] > 220, `${paddle}`);
await page.mouse.up(); await wait();
check('flaps back to center', (await values()).flaps === 'center');
check('mapping table shows live values', /75%/.test(await page.textContent('.row-trim .value')));

// ---- 2. the lab
await page.click('.card .describe');
const described = await page.textContent('.card .described');
check('Ask the device: vendor/product (BU0836-like mock)', /BU0836X Interface \(mock\) {2}vendor 0x1dd2 product 0x1001/.test(described), described.split('\n')[0]);
check('Ask the device: items', /collection: usage page 0x0001, usage 0x0004/.test(described) && /bits 0-63: 4x16 bits, data, usages 0x00010030 0x00010031 0x00010032 0x00010033, logical 0\.\.4095/.test(described));
check('Ask the device: hat switch item', /bits 64-67: 1x4 bits, data, usages 0x00010039, logical 0\.\.7, physical 0\.\.315, null state/.test(described) && /4 axes \(X Y Z Rx\), 1 hat, 32 buttons, 13 bytes/.test(described));
await page.waitForFunction(() => document.querySelector('.card .raw').textContent.includes('id 1'));
{ const raw = await page.textContent('.card .raw'); check('raw log shows 13-byte reports', /id 1 {2}([0-9a-f]{2} ){12}[0-9a-f]{2}$/m.test(raw), raw.split('\n').at(-1)); }
await page.click('.card .copy'); await wait();
const copied = await page.evaluate(() => window.demo.lastCopy);
const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
check('Copy report: descriptor, mapping, raw reports', /== Ask the device/.test(copied) && /throttle \(lever\): axis 2 \(flipped\)/.test(copied) && /trim \(lever\): axis 3 \(flipped\)/.test(copied) && /flaps \(updown\): Hat up \(up\) \/ Hat down \(down\)/.test(copied) && /Axis order \("axis N" in the mapping\): 0 X, 1 Y, 2 Z, 3 Rx/.test(copied) && /== Raw reports/.test(copied));
check('Copy report reached the clipboard', clip === copied);

// ---- 3. Teach: the propeller is really on Rx (the trim slider moves Rx)
await page.click('.row-prop .teach'); await wait();
check('Teach prompt', /Move the propeller/.test(await page.textContent('.card .prompt')));
await setRange('.card .p-trim', 50); await wait();
check('Teach learned axis 3 (Rx)', (await page.evaluate(() => window.demo.pretend.device.mapping.prop.axis)) === 3);
await page.check('.row-prop .flip'); await wait();
check('Flip box flips the lever', (await page.evaluate(() => window.demo.pretend.device.mapping.prop.invert)) === true);
await page.click('.resetMap'); await wait();
check('Back to the default', (await page.evaluate(() => window.demo.pretend.device.mapping.prop.axis)) === 1);
check('mapping table lists axes by place', /axis 2 \(Z\)/.test(await page.$eval('.row-throttle .f-axis', (s) => s.selectedOptions[0].textContent)) && await page.isChecked('.row-throttle .flip') && await page.isChecked('.row-trim .flip') && !(await page.isChecked('.row-prop .flip')));
check('flaps row reads the hat switch', (await page.$eval('.row-flaps .f-type', (s) => s.value)) === 'hat' && (await page.$eval('.row-flaps .f-up', (s) => s.value)) === 'up');
// switch flaps to buttons and back through the table
await page.selectOption('.row-flaps .f-type', 'buttons'); await wait();
check('flaps switched to buttons in the table', (await page.evaluate(() => window.demo.pretend.device.mapping.flaps.type)) === 'buttons');
await page.selectOption('.row-flaps .f-type', 'hat'); await wait();
// Teach flaps on the hat, reversed on purpose (so it can't pass by the default): hold Flaps down, let go, hold up
await page.click('.row-flaps .teach'); await wait();
for (const pos of ['down', 'up']) {
  await page.$eval(`.p-flaps-${pos}`, (e) => e.scrollIntoView({ block: 'center' }));
  const b = await (await page.$(`.p-flaps-${pos}`)).boundingBox();
  await page.mouse.move(b.x + 10, b.y + 10); await page.mouse.down(); await wait(); await page.mouse.up(); await wait();
}
check('Teach learned flaps on the hat', JSON.stringify(await page.evaluate(() => window.demo.pretend.device.mapping.flaps)) === JSON.stringify({ type: 'hat', hat: 'Hat', up: 'down', down: 'up' }));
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
check('chooser filter: any game controller plus BU0836 vendor ids', filters.length === 5 && filters.slice(0, 3).every((f) => f.usagePage === 1 && f.vendorId === undefined)
  && filters[3].vendorId === 0x1dd2 && filters[4].vendorId === 0x16c0 && filters[4].productId === 0x05b5, JSON.stringify(filters));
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
check('game controller path: throttle flipped', Math.abs((await page.evaluate(() => [...window.demo.cards.keys()][0].values.throttle)) - 0.9) < 0.01);
await page.evaluate(() => window.demo.bus.devices[0].flaps('up'));
await page.waitForTimeout(200);
check('game controller path: flaps from the hat axis (axes[9])', (await page.evaluate(() => [...window.demo.cards.keys()][0].values.flaps)) === 'up');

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
