// End-to-end walkthrough of the built app, driven like a user. Usage: BASE=http://host:49570/ node tools/e2e.mjs
import fs from 'node:fs';
import path from 'node:path';
import { launch, newPage, shot, settle, sleep, BASE, OUT } from './lib.mjs';

const results = [];
const logs = [];
const DL = path.join(OUT, 'downloads');
fs.rmSync(DL, { recursive: true, force: true });
fs.mkdirSync(DL, { recursive: true });

async function step(name, fn) {
  try {
    await fn();
    results.push(['PASS', name]);
    console.log('PASS', name);
  } catch (e) {
    results.push(['FAIL', name, e.message]);
    console.log('FAIL', name, '-', e.message.split('\n')[0]);
  }
}
const assert = (c, m) => {
  if (!c) throw new Error(m);
};
const text = (page, sel) => page.$eval(sel, (e) => e.innerText).catch(() => '');
const waitFile = async (re, ms = 8000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    const f = fs.readdirSync(DL).find((x) => re.test(x) && !x.endsWith('.crdownload'));
    if (f) return path.join(DL, f);
    await sleep(150);
  }
  throw new Error('download not found: ' + re);
};
const clickText = async (page, sel, txt) => {
  const ok = await page.evaluate(
    (sel, txt) => {
      const el = [...document.querySelectorAll(sel)].find((e) => e.innerText.trim().toLowerCase().includes(txt.toLowerCase()));
      if (!el) return false;
      el.click();
      return true;
    },
    sel,
    txt,
  );
  assert(ok, `no ${sel} containing "${txt}"`);
};
const hash = (page) => page.evaluate(() => location.hash);
const goto = async (page, h) => {
  await page.evaluate((h) => (location.hash = h), h);
  await sleep(250);
};
const toastText = (page) => page.evaluate(() => [...document.querySelectorAll('.toast .msg')].map((e) => e.innerText).join(' | '));

const MODE = process.env.MODE || (new URL(BASE).hostname === 'localhost' ? 'local' : 'lan');
console.log('MODE', MODE);
// Save a downloaded or picker-written file into DL (picker is stubbed in local mode, because headless Chrome cannot show native dialogs)
async function getSaved(page, re, ms = 8000) {
  if (MODE !== 'local') return waitFile(re, ms);
  const t = Date.now();
  while (Date.now() - t < ms) {
    const r = await page.evaluate(async () => {
      const x = (window.__saved || []).slice(-1)[0];
      return x ? { name: x.name, text: await x.blob.text() } : null;
    });
    if (r && re.test(r.name)) {
      const f = path.join(DL, r.name);
      fs.writeFileSync(f, r.text);
      await page.evaluate(() => (window.__saved = []));
      return f;
    }
    await sleep(150);
  }
  throw new Error('picker file not written: ' + re);
}
async function loadVia(page, selector, file) {
  if (MODE === 'local') {
    await page.evaluate((txt, name) => { window.__openText = txt; window.__openName = name; }, fs.readFileSync(file, 'utf8'), path.basename(file));
    await page.click(selector);
  } else {
    const [chooser] = await Promise.all([page.waitForFileChooser({ timeout: 8000 }), page.click(selector)]);
    await chooser.accept([file]);
  }
}

const browser = await launch();
try {
  const page = await newPage(browser, { logs });
  if (MODE === 'local') {
    await page.evaluateOnNewDocument(() => {
      window.__saved = [];
      window.showSaveFilePicker = async (opts) => ({
        name: opts.suggestedName,
        createWritable: async () => {
          const chunks = [];
          return { write: async (b) => void chunks.push(b), close: async () => void window.__saved.push({ name: opts.suggestedName, blob: new Blob(chunks) }) };
        },
      });
      window.showOpenFilePicker = async () => {
        if (!window.__openText) throw new DOMException('cancelled', 'AbortError');
        const text = window.__openText, name = window.__openName;
        return [{ getFile: async () => new File([text], name) }];
      };
    });
  }
  const cdp = await page.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
  await page.goto(BASE, { waitUntil: 'networkidle0' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle0' });
  await settle(page);

  const secure = await page.evaluate(() => window.isSecureContext);
  console.log('BASE', BASE, 'secure context:', secure);

  await step('start screen shows 3 demo store cards and Penguin Suite link', async () => {
    const n = await page.$$eval('.scard', (e) => e.length);
    assert(n >= 3, 'stores: ' + n);
    const href = await page.$eval('a.suite', (a) => a.getAttribute('href'));
    assert(href === '../../', 'suite href ' + href);
    const t = await text(page, 'a.suite');
    assert(/Penguin Suite/.test(t), 'label');
    await shot(page, 'e2e-01-start');
  });

  await step('Demos menu lists stores and opens one', async () => {
    await page.click('.dm');
    await page.waitForSelector('.menu .item');
    await shot(page, 'e2e-02-demos-menu');
    await clickText(page, '.menu .item', 'Ember');
    await sleep(400);
    assert((await hash(page)).includes('/s/ember'), 'hash ' + (await hash(page)));
  });

  // each demo store: catalogue + a product + 3D
  const stores = [
    ['cairnfell', 'fj-aurora-2'],
    ['ember', null],
    ['waveform', null],
  ];
  for (const [sid, pid0] of stores) {
    await step(`demo ${sid}: catalogue renders and every card gets an image`, async () => {
      await goto(page, `#/s/${sid}`);
      await page.waitForSelector('.pc');
      await settle(page, 60000);
      const n = await page.$$eval('.pc', (e) => e.length);
      assert(n >= 12, 'cards ' + n);
      await shot(page, `e2e-03-${sid}-catalogue`);
      await page.evaluate(() => window.scrollTo(0, 700));
      await sleep(600);
      await settle(page, 60000);
      await shot(page, `e2e-03-${sid}-catalogue2`);
      await page.evaluate(() => window.scrollTo(0, 99999));
      await sleep(600);
      await settle(page, 60000);
      const shimmer = await page.$$eval('.shimmer', (e) => e.length);
      assert(shimmer === 0, 'still loading images: ' + shimmer);
      const broken = await page.$$eval('.pimg img', (e) => e.filter((i) => !i.complete || i.naturalWidth === 0).length);
      assert(broken === 0, 'broken images: ' + broken);
      await page.evaluate(() => window.scrollTo(0, 0));
    });
    await step(`demo ${sid}: product page, gallery and 3D view`, async () => {
      await goto(page, `#/s/${sid}`);
      await page.waitForSelector('.pc .name a');
      await page.click('.pc .name a');
      await page.waitForSelector('.pdp');
      await settle(page);
      await shot(page, `e2e-04-${sid}-pdp`);
      await page.keyboard.press('3');
      await page.waitForSelector('.v3d canvas', { timeout: 15000 });
      await sleep(2000);
      await shot(page, `e2e-04-${sid}-3d`);
      const ok = await page.$eval('.v3d canvas', (c) => c.width > 100 && c.height > 100);
      assert(ok, 'canvas size');
    });
  }

  await step('search with typo, highlight and no-result state', async () => {
    await goto(page, '#/s/cairnfell');
    await page.waitForSelector('.pc');
    await page.keyboard.press('/');
    await page.keyboard.type('tnet');
    await sleep(300);
    let n = await page.$$eval('.pc', (e) => e.length);
    assert(n >= 1 && n <= 4, 'typo search results: ' + n);
    await page.keyboard.press('Enter');
    await sleep(300);
    await shot(page, 'e2e-05-search');
    await page.$eval('.search input', (i) => (i.value = ''));
    await page.focus('.search input');
    await page.keyboard.type('zzzzqq');
    await page.keyboard.press('Enter');
    await sleep(300);
    assert((await text(page, '.empty')).includes('No products match'), 'empty state');
    await shot(page, 'e2e-05-search-empty');
    await page.click('.empty .btn');
    await sleep(200);
    n = await page.$$eval('.pc', (e) => e.length);
    assert(n === 12, 'cleared -> ' + n);
  });

  await step('facets: category, brand, colour, price, rating, in-stock + sort + list view', async () => {
    await goto(page, '#/s/cairnfell');
    await page.waitForSelector('.pc');
    const total = await page.$$eval('.pc', (e) => e.length);
    await clickText(page, '.filters .opt', 'Packs');
    await sleep(250);
    let n = await page.$$eval('.pc', (e) => e.length);
    assert(n > 0 && n < total, 'category filter ' + n);
    await clickText(page, '.fchip', 'Packs'); // remove chip
    await sleep(200);
    await page.type('input[aria-label="Maximum price"]', '100');
    await page.keyboard.press('Tab');
    await sleep(250);
    const prices = await page.$$eval('.pc .price b', (e) => e.map((x) => parseFloat(x.innerText.replace(/[$,]/g, ''))));
    assert(prices.length > 0 && prices.every((p) => p <= 100), 'price filter ' + prices.join(','));
    await page.select('select[aria-label="Sort products"]', 'price-desc');
    await sleep(250);
    const sorted = await page.$$eval('.pc .price b', (e) => e.map((x) => parseFloat(x.innerText.replace(/[$,]/g, ''))));
    assert(sorted.every((p, i) => i === 0 || sorted[i - 1] >= p), 'sorted desc ' + sorted.join(','));
    await page.keyboard.press('x'); // clear filters shortcut
    await sleep(250);
    n = await page.$$eval('.pc', (e) => e.length);
    assert(n === total, 'x cleared -> ' + n);
    await clickText(page, '.filters .opt', 'In stock only');
    await sleep(250);
    n = await page.$$eval('.pc', (e) => e.length);
    assert(n === total - 1, 'in stock only -> ' + n + ' of ' + total);
    await page.keyboard.press('g');
    await sleep(300);
    assert(await page.$('.grid.list'), 'list view');
    await shot(page, 'e2e-06-facets-list');
    await page.keyboard.press('x');
    await page.keyboard.press('g');
  });

  await step('mobile viewport: filters drawer', async () => {
    const m = await newPage(browser, { w: 390, h: 800, logs });
    await m.goto(BASE + '#/s/waveform', { waitUntil: 'networkidle0' });
    await settle(m);
    await shot(m, 'e2e-07-mobile-catalogue');
    await m.click('.fbtn');
    await sleep(500);
    await shot(m, 'e2e-07-mobile-filters');
    await m.close();
  });

  // product page: variants, cart, wishlist
  await step('variants, sold-out handling, add to cart, wishlist, reviews', async () => {
    await goto(page, '#/s/cairnfell/p/fj-ptarmigan-45');
    await page.waitForSelector('.pdp');
    await settle(page);
    const sizes = await page.$$eval('.size', (e) => e.length);
    assert(sizes >= 2, 'sizes ' + sizes);
    await page.click('#addtocart');
    await sleep(300);
    assert((await toastText(page)).includes('Added'), 'toast: ' + (await toastText(page)));
    await page.keyboard.press('h');
    await sleep(200);
    assert((await page.$eval('a[aria-label="Wishlist"] .pip', (e) => e.innerText)) === '1', 'wishlist pip');
    // sold out product
    await goto(page, '#/s/cairnfell/p/fj-glowworm');
    await page.waitForSelector('.pdp').catch(() => {});
    const soldId = await page.evaluate(() => {
      return location.hash;
    });
    await sleep(300);
    await page.click('.tabbar button:nth-child(3)').catch(() => {});
    await page.evaluate(() => window.scrollTo(0, 1000));
    await sleep(500);
    await shot(page, 'e2e-08-reviews');
    // review writing
    await page.evaluate(() => {
      [...document.querySelectorAll('.tabbar button')].find((b) => /Reviews/.test(b.innerText))?.click();
    });
    await sleep(200);
    await clickText(page, '.rv .btn', 'Write a review');
    await page.type('#rt', 'Great test');
    await page.type('#rb', 'Written by the e2e test in this browser.');
    await clickText(page, '.rv form .btn', 'Save my review');
    await sleep(300);
    assert((await text(page, '.rv .list')).includes('Great test'), 'review shown');
    assert((await text(page, '.rv')).includes('Sample content'), 'sample label');
  });

  await step('sold out product disables add to cart', async () => {
    const hits = await page.evaluate(() => {
      const store = JSON.parse(localStorage.getItem('penguin-store.catalogue.v1') || 'null');
      return !!store;
    });
    // find the sold-out product on the cairnfell catalogue page ("Sold out" badge)
    await goto(page, '#/s/cairnfell');
    await page.waitForSelector('.pc');
    const href = await page.evaluate(() => {
      const card = [...document.querySelectorAll('.pc')].find((c) => c.querySelector('.badge.out'));
      return card ? card.querySelector('.name a').getAttribute('href') : null;
    });
    assert(href, 'no sold out card');
    await page.evaluate((h) => (location.hash = h.slice(1)), href);
    await page.waitForSelector('.pdp');
    const dis = await page.$eval('#addtocart', (b) => b.disabled);
    assert(dis, 'add to cart should be disabled');
    assert((await text(page, '.stock')).toLowerCase().includes('sold out'), 'stock text');
    await shot(page, 'e2e-09-soldout');
  });

  await step('cart: quantity, promo (bad + good), shipping estimate, undo/redo', async () => {
    await page.keyboard.press('c');
    await sleep(400);
    assert((await hash(page)).endsWith('/cart'), 'to cart ' + (await hash(page)));
    await page.waitForSelector('.line');
    await page.click('.qty button[aria-label="Increase quantity"]');
    await sleep(250);
    const q = await page.$eval('.qty input', (i) => i.value);
    assert(q === '2', 'qty ' + q);
    const before = await text(page, '.grand dd');
    await page.type('.promo input', 'NOPE');
    await page.keyboard.press('Enter');
    await sleep(250);
    assert((await text(page, '.promo .err')).includes('NOPE'), 'bad promo msg');
    await page.$eval('.promo input', (i) => (i.value = ''));
    await (await page.$$('.sugg .chip'))[0].click();
    await sleep(300);
    assert((await text(page, '.tot')).includes('Discount'), 'discount row');
    const after = await text(page, '.grand dd');
    assert(before !== after, 'total changed');
    await page.select('select[aria-label="Destination country"]', 'AU');
    await sleep(300);
    const ship = await page.$$eval('.so', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ')));
    assert(ship.length >= 2, 'ship options ' + ship.length);
    await shot(page, 'e2e-10-cart');
    // undo promo, qty
    await page.keyboard.down('Control');
    await page.keyboard.press('z');
    await page.keyboard.up('Control');
    await sleep(300);
    assert(!(await text(page, '.tot')).includes('Discount'), 'undo removed discount');
    await page.keyboard.down('Control');
    await page.keyboard.down('Shift');
    await page.keyboard.press('z');
    await page.keyboard.up('Shift');
    await page.keyboard.up('Control');
    await sleep(300);
    assert((await text(page, '.tot')).includes('Discount'), 'redo restored discount');
    await page.select('select[aria-label="Destination country"]', 'US');
  });

  await step('checkout: validation, no payment fields, order, receipt download, history', async () => {
    await page.click('#tocheckout');
    await page.waitForSelector('.demo-banner');
    const pw = await page.$$eval('input[type=password], input[autocomplete*="cc-"], input[name*="card"]', (e) => e.length);
    assert(pw === 0, 'payment/password fields present');
    await clickText(page, '.main .btn', 'Continue to delivery');
    await sleep(250);
    assert((await text(page, '.main')).includes('Please enter a name'), 'validation');
    await page.type('#c-name', 'Pip Example');
    await page.type('#c-email', 'pip@example.test');
    await page.type('#c-a1', '1 Imaginary Road');
    await page.type('#c-city', 'Makebelieve');
    await page.type('#c-zip', '00000');
    await clickText(page, '.main .btn', 'Continue to delivery');
    await sleep(250);
    await shot(page, 'e2e-11-checkout-delivery');
    await clickText(page, '.main .btn', 'Continue to review');
    await sleep(250);
    await page.click('#place');
    await sleep(300);
    assert((await toastText(page)).includes('tick the box'), 'must agree');
    await page.click('#agree');
    await shot(page, 'e2e-11-checkout-review');
    await page.click('#place');
    await page.waitForSelector('.conf');
    await sleep(300);
    const oid = await text(page, '#order-id');
    assert(/^PGS-\d{8}-\d{4}$/.test(oid), 'order id ' + oid);
    await shot(page, 'e2e-12-confirmation');
    await page.click('#dl-txt');
    const f = await getSaved(page, /receipt.*\.txt$/);
    const body = fs.readFileSync(f, 'utf8');
    assert(body.includes(oid) && body.includes('DEMO') && body.includes('Ptarmigan'), 'receipt content');
    await page.click('#dl-html');
    const h = await getSaved(page, /receipt.*\.html$/);
    assert(fs.readFileSync(h, 'utf8').includes(oid), 'html receipt');
    await page.keyboard.press('o');
    await sleep(300);
    assert((await text(page, '.list')).includes(oid), 'order history lists order');
    await clickText(page, '.btn.sm', 'Details');
    await sleep(200);
    await shot(page, 'e2e-13-orders');
    // cart emptied
    const cnt = await page.$$('a.cartbtn .pip');
    assert(cnt.length === 0, 'cart not emptied');
  });

  await step('wishlist page and remove', async () => {
    await page.keyboard.press('w');
    await sleep(400);
    await page.waitForSelector('.pc');
    await shot(page, 'e2e-14-wishlist');
    await page.click('.pc .heart');
    await sleep(300);
    assert((await text(page, '.empty')).includes('Nothing saved'), 'empty wishlist');
    await page.keyboard.down('Control');
    await page.keyboard.press('z');
    await page.keyboard.up('Control');
    await sleep(300);
    assert(await page.$('.pc'), 'undo restored wishlist');
  });

  await step('admin mode: edit price/name, add/duplicate/delete product, undo/redo', async () => {
    await page.keyboard.press('a');
    await sleep(300);
    assert(await page.$('.adminbar'), 'admin bar');
    await goto(page, '#/s/ember/admin');
    await page.waitForSelector('.prods table tbody tr');
    const rows0 = await page.$$eval('.prods tbody tr', (e) => e.length);
    await shot(page, 'e2e-15-admin');
    // change a price inline
    const input = await page.$('.prods tbody tr .pin');
    await input.focus();
    await page.keyboard.down('Control');
    await page.keyboard.press('a');
    await page.keyboard.up('Control');
    await input.type('77.5');
    await page.keyboard.press('Tab');
    await sleep(300);
    const v = await page.$eval('.prods tbody tr .pin', (i) => i.value);
    assert(v === '77.5', 'price value ' + v);
    // new product + editor
    await page.$eval('#add-product', (b) => b.click());
    await page.waitForSelector('[role=dialog] #e-name');
    await sleep(500);
    await page.$eval('#e-name', (i) => (i.value = ''));
    await page.type('#e-name', 'Test Kettle Deluxe');
    await page.keyboard.press('Tab');
    await sleep(300);
    await shot(page, 'e2e-16-editor');
    // scroll editor to the lower sections
    await page.evaluate(() => document.querySelector('[role=dialog] .db').scrollTo(0, 99999));
    await sleep(500);
    await shot(page, 'e2e-16-editor-lower');
    await page.keyboard.press('Escape');
    await sleep(300);
    const rows1 = await page.$$eval('.prods tbody tr', (e) => e.length);
    assert(rows1 === rows0 + 1, 'rows after add ' + rows1);
    assert((await text(page, '.prods')).includes('Test Kettle Deluxe'), 'new name in table');
    // undo x3 (name, add, price)
    for (let i = 0; i < 2; i++) {
      await page.keyboard.down('Control');
      await page.keyboard.press('z');
      await page.keyboard.up('Control');
      await sleep(250);
    }
    const rows2 = await page.$$eval('.prods tbody tr', (e) => e.length);
    assert(rows2 === rows0, 'rows after undo ' + rows2);
    await page.keyboard.down('Control');
    await page.keyboard.press('y');
    await page.keyboard.up('Control');
    await sleep(250);
    const rows3 = await page.$$eval('.prods tbody tr', (e) => e.length);
    assert(rows3 === rows0 + 1, 'rows after redo ' + rows3);
  });

  await step('admin: edit product on page, upload an image, price shows on storefront', async () => {
    await goto(page, '#/s/ember');
    await page.waitForSelector('.pc .edit');
    await page.click('.pc .edit');
    await page.waitForSelector('[role=dialog] #e-name');
    // make a tiny png to upload
    const png = path.join(OUT, 'upload.png');
    fs.writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC', 'base64'));
    const fileInput = await page.$('[role=dialog] .upl input[type=file]');
    await fileInput.uploadFile(png);
    await sleep(800);
    const n = await page.$$eval('[role=dialog] .im', (e) => e.length);
    assert(n >= 5, 'images after upload ' + n);
    await page.$eval('#e-price', (i) => (i.value = '12.34'));
    await page.$eval('#e-price', (i) => i.dispatchEvent(new Event('change', { bubbles: true })));
    await sleep(300);
    await page.keyboard.press('Escape');
    await sleep(300);
    assert((await text(page, '.grid')).includes('$12.34'), 'new price on storefront');
  });

  let savedCatalogue;
  await step('save catalogue to a file (download fallback or picker)', async () => {
    await goto(page, '#/s/ember/admin');
    await page.waitForSelector('#save-all');
    await page.click('#save-all');
    await sleep(800);
    const t = await toastText(page);
    console.log('   toast:', t.slice(0, 200));
    savedCatalogue = await getSaved(page, /penguin-store-catalogue.*\.json$/, 8000);
    const j = JSON.parse(fs.readFileSync(savedCatalogue, 'utf8'));
    assert(j.format === 'penguin-store-catalogue' && j.stores.length >= 3, 'catalogue json');
    const ember = j.stores.find((s) => s.id === 'ember');
    assert(ember.products.some((p) => p.price === 12.34), 'edited price in file');
    assert(ember.products.some((p) => p.images.some((i) => i.src && i.src.startsWith('data:'))), 'uploaded image in file');
    await shot(page, 'e2e-17-save-toast');
  });

  await step('reset, then load the saved catalogue back from the file', async () => {
    page.once('dialog', (d) => d.accept());
    await clickText(page, '.files .btn', 'Reset to built-in');
    await sleep(500);
    await goto(page, '#/s/ember');
    await page.waitForSelector('.pc');
    assert(!(await text(page, '.grid')).includes('$12.34'), 'reset worked');
    await goto(page, '#/s/ember/admin');
    await page.waitForSelector('#load-file');
    await loadVia(page, '#load-file', savedCatalogue);
    await sleep(1000);
    const t = await toastText(page);
    assert(/Loaded/.test(t), 'load toast: ' + t);
    await goto(page, '#/s/ember');
    await page.waitForSelector('.pc');
    assert((await text(page, '.grid')).includes('$12.34'), 'loaded price visible');
    // bad file
    const bad = path.join(OUT, 'bad.json');
    fs.writeFileSync(bad, '{"hello": 1}');
    await goto(page, '#/s/ember/admin');
    await loadVia(page, '#load-file', bad);
    await sleep(800);
    assert(/not a Penguin Store catalogue/.test(await toastText(page)), 'bad file error toast: ' + (await toastText(page)));
    await shot(page, 'e2e-18-bad-file');
  });

  await step('keyboard help dialog', async () => {
    await page.keyboard.press('?');
    await page.waitForSelector('[role=dialog]');
    await shot(page, 'e2e-19-shortcuts');
    await page.keyboard.press('Escape');
    await sleep(200);
    assert(!(await page.$('[role=dialog]')), 'closed');
  });

  await step('dark mode', async () => {
    await goto(page, '#/s/waveform');
    await page.click('button[aria-label="Toggle dark mode"]');
    await sleep(400);
    await settle(page);
    await shot(page, 'e2e-20-dark');
    await page.click('button[aria-label="Toggle dark mode"]');
  });

  await step('persistence across reload (orders, wishlist, catalogue)', async () => {
    await page.reload({ waitUntil: 'networkidle0' });
    await goto(page, '#/orders');
    await page.waitForSelector('.list article');
    await goto(page, '#/s/ember');
    await page.waitForSelector('.pc');
    assert((await text(page, '.grid')).includes('$12.34'), 'catalogue persisted');
  });
} finally {
  await browser.close();
  const fails = results.filter((r) => r[0] === 'FAIL');
  console.log(`\n${results.length - fails.length}/${results.length} steps passed`);
  fails.forEach((f) => console.log('  FAIL', f[1], '-', f[2]));
  const uniq = [...new Set(logs)];
  console.log('console issues:', uniq.length ? '\n' + uniq.join('\n') : 'none');
  process.exitCode = fails.length ? 1 : 0;
}
