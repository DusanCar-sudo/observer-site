import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: process.env.HOME + '/.local/bin/google-chrome', args: ['--no-sandbox'] });
const errs = [];
const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
await p.goto('http://127.0.0.1:8791/index.html', { waitUntil: 'networkidle' });
await p.waitForTimeout(1200);
const info = await p.evaluate(() => ({
  h: document.documentElement.scrollHeight,
  w: document.documentElement.scrollWidth,
  vw: innerWidth,
  overflow: [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > innerWidth + 2).slice(0,8).map(e => e.tagName + '.' + e.className + ' r=' + Math.round(e.getBoundingClientRect().right)),
  imgs: [...document.images].map(i => ({ src: i.currentSrc.split('/').pop(), ok: i.complete && i.naturalWidth > 0, w: i.naturalWidth })),
  canvas: (() => { const c = document.querySelector('#scope'); return c ? [c.width, c.height] : null; })(),
  ledger: document.querySelector('[data-ledger-count]')?.textContent,
  fonts: document.fonts.status
}));
console.log(JSON.stringify(info, null, 1));
console.log('ERRORS:', errs.length ? errs.join('\n') : 'none');
await p.screenshot({ path: '_gen/desk-hero.png' });
await p.evaluate(() => document.querySelector('#loop').scrollIntoView());
await p.waitForTimeout(600);
await p.click('#btnRun');
await p.waitForTimeout(9000);
const loop = await p.evaluate(() => ({ lamp: document.querySelector('#lamp').textContent, rows: document.querySelectorAll('#log .log__row').length, alarm: !!document.querySelector('#log .is-alarm'), note: document.querySelector('#loopNote').textContent.slice(0,80), ledger: document.querySelector('[data-ledger-count]').textContent }));
console.log('LOOP:', JSON.stringify(loop));
await p.screenshot({ path: '_gen/desk-loop.png' });
await p.evaluate(() => document.querySelector('#decision').scrollIntoView());
await p.waitForTimeout(500);
await p.screenshot({ path: '_gen/desk-decision.png' });
const m = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
m.on('pageerror', e => errs.push('M-PAGEERROR ' + e.message));
await m.goto('http://127.0.0.1:8791/index.html', { waitUntil: 'networkidle' });
await m.waitForTimeout(900);
console.log('MOBILE:', JSON.stringify(await m.evaluate(() => ({ w: document.documentElement.scrollWidth, vw: innerWidth, over: [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > innerWidth + 2).slice(0,6).map(e => e.tagName + '.' + e.className) }))));
await m.screenshot({ path: '_gen/mob-hero.png' });
await m.evaluate(() => document.querySelector('#loop').scrollIntoView()); await m.waitForTimeout(500);
await m.screenshot({ path: '_gen/mob-loop.png' });
console.log('ERRORS2:', errs.length ? errs.join('\n') : 'none');
await b.close();
