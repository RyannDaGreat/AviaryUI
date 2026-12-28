// Try to exercise the WebGPU path (needs a software Vulkan adapter; skipped when none exists).
import { launch, newPage, shot, sleep, check, failCount, waitFor } from './lib.mjs';

const browser = await launch(['--enable-unsafe-webgpu', '--enable-features=Vulkan,WebGPU', '--use-vulkan=swiftshader', '--disable-vulkan-surface', '--enable-webgpu-developer-features']);
try {
  const page = await newPage(browser, { init: `localStorage.setItem('penguin-transcribe:settings:v1', JSON.stringify({model:'tiny', devicePref:'auto'}));` });
  const gpu = await page.evaluate(async () => {
    if (!navigator.gpu) return { gpu: false };
    const a = await navigator.gpu.requestAdapter();
    return { gpu: true, adapter: !!a, f16: !!a && a.features.has('shader-f16'), info: a ? (a.info ? a.info.description || a.info.vendor : '') : '' };
  });
  console.log('webgpu probe:', JSON.stringify(gpu));
  await page.click('[data-testid="demo-card"][data-demo="penguin-lecture"]');
  await waitFor(page, () => document.querySelectorAll('.w').length > 50, 20000);
  await page.click('[data-testid="rerun-btn"]');
  await waitFor(page, () => document.querySelector('[data-testid="job-banner"]'), 10000);
  await waitFor(page, () => !document.querySelector('[data-testid="job-banner"]'), 280000);
  await sleep(500);
  const eng = await page.$eval('[data-testid="engine-status"]', (e) => e.textContent.replace(/\s+/g, ' ').trim());
  console.log('engine:', eng);
  const txt = await page.$eval('[data-testid="transcript"]', (e) => e.textContent);
  check('recognition completes with auto engine selection', /penguin|Emperor|toughest/i.test(txt), txt.slice(0, 80));
  check('engine report present', /WebGPU|WASM/.test(eng));
  console.log(page.logs.filter((l) => !/vite/.test(l)).slice(0, 8).join('\n'));
} catch (e) {
  console.log('TEST CRASH', e.stack);
  process.exitCode = 1;
} finally {
  await browser.close();
}
console.log(failCount() ? `${failCount()} FAILED` : 'DONE');
process.exit(failCount() || process.exitCode ? 1 : 0);
