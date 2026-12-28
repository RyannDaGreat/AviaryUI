// Hover every bar control in each state and save a 1x clip of it with its hovered border colour; also save every bar at
// rest with its seams. hover_check.py then tests four-edge hover outlines, single-line seams and whole-square widths.
// node hover_capture.cjs <base url> <states.json> <out dir>    (run from the project, which has puppeteer installed)
// states.json: [{"id": "main", "url": "/page?x=1", "open": "<selector to click first>", "scope": "<CSS prefix>"}];
// a state with "open" defaults to scope "dialog[open]".
const fs = require('fs');
const path = require('path');
const puppeteer = require(require.resolve('puppeteer', {paths: [process.cwd()]}));  // the project's puppeteer

const SETTLE_MS = 1500;  // fetches and fonts settle after load
const HOVER_MS = 250;  // theme hover styles are instant; one frame plus margin
const APPROACH_PX = 24;  // the pointer comes from this far above the bar, as a real pointer does
const CONTROL = '.theme-toolbar :is(button.theme-control, .joined-control, .dd-trigger)';

(async () => {
  const [base, statesFile, out] = process.argv.slice(2);
  const STATES = JSON.parse(fs.readFileSync(statesFile, 'utf8'));
  fs.mkdirSync(out, {recursive: true});
  const browser = await puppeteer.launch({args: ['--no-sandbox']});
  const page = await browser.newPage();
  await page.setViewport({width: 1600, height: 1000});
  const records = [];
  const allBars = [];
  for (const state of STATES) {
    await page.goto(base + state.url, {waitUntil: 'networkidle2', timeout: 90000});
    await new Promise(r => setTimeout(r, SETTLE_MS));
    if (state.open) {
      const opener = await page.$(state.open);
      if (!opener) { console.log(`${state.id}: opener ${state.open} not found, skipped`); continue; }
      await opener.click(); await new Promise(r => setTimeout(r, SETTLE_MS));
    }
    const scope = state.scope ? `${state.scope} ` : state.open ? 'dialog[open] ' : '';
    // Rest: every bar of the state, with the x of each seam between neighbouring items, for the single-stroke check.
    await page.mouse.move(2, 999);
    await page.evaluate(() => document.activeElement?.blur());  // rest: nothing hovered or focused (a dialog focuses its first button)
    await new Promise(r => setTimeout(r, HOVER_MS));
    const bars = await page.$$eval(scope + '.theme-toolbar', list => list.map(bar => {
      const r = bar.getBoundingClientRect();
      const lineColor = getComputedStyle(bar).getPropertyValue('--line');  // the theme's resting line; a focused control's border is darker
      const framed = el => el && el.matches(':is(button.theme-control, .joined-control, .dd, :has(> .dd, > .searchable-dropdown, > button.theme-control:only-child))');  // items drawn with a border
      const kids = [...bar.children].filter(child => child.getBoundingClientRect().width > 0);
      const seams = kids.slice(1).filter((child, i) => framed(child) && framed(kids[i])).map(child => Math.round(child.getBoundingClientRect().left)).filter(x => x > r.left && x < r.right - 1);  // a seam between two bordered items must be one line
      return {x: r.x, y: r.y, w: r.width, h: r.height, lineColor, seams, visible: r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < innerHeight};
    }));
    for (const [n, bar] of bars.entries()) {
      if (!bar.visible) continue;
      const file = `${out}/${state.id}_bar${n}.png`;
      await page.screenshot({path: file, clip: {x: Math.floor(bar.x), y: Math.floor(bar.y), width: Math.ceil(bar.w), height: Math.ceil(bar.h)}});
      bars[n].file = file; bars[n].clipX = Math.floor(bar.x); bars[n].state = state.id;
    }
    allBars.push(...bars.filter(bar => bar.file));
    const count = await page.$$eval(scope + CONTROL, list => list.length);
    for (let index = 0; index < count; index++) {
      const info = await page.evaluate((selector, i) => {
        const el = document.querySelectorAll(selector)[i];
        const r = el.getBoundingClientRect(), bar = el.closest('.theme-toolbar').getBoundingClientRect();
        const style = getComputedStyle(document.documentElement);
        const unit = parseFloat(style.getPropertyValue('--toolbar-height')), line = parseFloat(style.getPropertyValue('--line-width'));
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        const squares = (r.width - line) / (unit - line);
        return {label: (el.getAttribute('aria-label') || el.textContent).replace(/\s+/g, ' ').trim().slice(0, 40), x: r.x, y: r.y, w: r.width, h: r.height, barTop: bar.top,
          visible: r.width > 1 && r.height > 1 && r.right > 0 && r.left < innerWidth && Boolean(hit && (el.contains(hit) || hit.contains(el))), disabled: el.disabled || el.matches(':has(:disabled)'),
          squares: Math.round(squares * 100) / 100, active: el.matches('.active, [aria-pressed=true], [aria-selected=true]'), accent: getComputedStyle(el).getPropertyValue('--accent'), whole: Math.abs(squares - Math.round(squares)) < 0.02, fills: parseFloat(getComputedStyle(el.closest('.theme-toolbar > *')).flexGrow) > 0};
      }, scope + CONTROL, index);
      if (!info.visible || info.disabled) continue;
      await page.mouse.move(info.x + info.w / 2, info.barTop - APPROACH_PX);
      await page.mouse.move(info.x + info.w / 2, info.y + info.h / 2, {steps: 6});
      await new Promise(r => setTimeout(r, HOVER_MS));
      const color = await page.evaluate((selector, i) => getComputedStyle(document.querySelectorAll(selector)[i]).borderTopColor, scope + CONTROL, index);  // the hovered border colour
      const file = `${out}/${state.id}_${String(index).padStart(2, '0')}.png`;
      const x = Math.floor(info.x) - 2, y = Math.floor(info.y) - 2;
      await page.screenshot({path: file, clip: {x: Math.max(0, x), y: Math.max(0, y), width: Math.ceil(info.w) + 4, height: Math.ceil(info.h) + 4}});
      records.push({state: state.id, index, ...info, color, file, clipX: Math.max(0, x), clipY: Math.max(0, y)});
    }
    console.log(`${state.id}: ${records.filter(r => r.state === state.id).length} controls`);
  }
  fs.writeFileSync(`${out}/records.json`, JSON.stringify(records, null, 1));
  fs.writeFileSync(`${out}/bars.json`, JSON.stringify(allBars, null, 1));
  await browser.close();
})();
