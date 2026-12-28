f = 'src/lib/store.svelte.js'
s = open(f).read()
s = s.replace("  }, { coalesce: 'ease' + clipId + key + index });", "  });")
open(f, 'w').write(s)
t = open('_tests/t_edit.mjs').read()
t = t.replace("""  const num = await posInput.$('input.num');
  await num.click({ clickCount: 3 });
  await page.keyboard.type('120');""", """  const num = await posInput.$('input.num');
  await num.focus();
  await S(() => document.activeElement.select());
  await page.keyboard.type('120');""")
t = t.replace("""  const num2 = await (await page.$$('.prow'))[0].$('input.num');
  await num2.click({ clickCount: 3 });
  await page.keyboard.type('-200');""", """  const num2 = await (await page.$$('.prow'))[0].$('input.num');
  await num2.focus();
  await S(() => document.activeElement.select());
  await page.keyboard.type('-200');""")
t = t.replace("check('frame step +1', Math.abs(t1 - t0 - 1 / 30) < 0.002,", "check('frame step +1', Math.abs(t1 - (Math.round(t0 * 30) / 30 + 1 / 30)) < 0.002,")
t = t.replace("await page.keyboard.press('Shift+?');", "await page.keyboard.type('?');")
open('_tests/t_edit.mjs', 'w').write(t)
