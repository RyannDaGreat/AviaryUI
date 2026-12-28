import { CartBuilder } from '../lib/builder.js';

export function buildHello() {
  const b = new CartBuilder({ title: 'Hello Ice', author: 'Penguin Suite' });
  b.code(String.raw`
local x, y, t = 64, 64, 0
function init() print("hello\tworld") end
function update()
  t = t + 1
  if btn(LEFT) then x = x - 1 end
  if btn(RIGHT) then x = x + 1 end
  if btnp(BTN_A) then sfx(0) end
end
function draw()
  cls(1)
  circf(x, y, 6, BEAK)
  circ(64, 64, 20 + sin(t / 10) * 5, ICE)
  spr(1, x, y)
  text("HELLO\nICE", 4, 4, SNOW)
  music(0)
end
`);
  b.sprite(1, ['..0000..', '.000000.', '.090900.', '.00AA00.', '.099990.', '.099990.', '..9999..', '..A..A..']);
  b.sfx(0, { speed: 4, wave: 3, notes: ['C-4', 'E-4', 'G-4', 'C-5'] });
  b.instrument(0, { wave: 3, vol: 12 });
  b.pattern(0, { ch: [['C-3', '...', 'E-3', '...', 'G-3', '...', 'OFF']] });
  b.order([0], 0);
  return b.build();
}
