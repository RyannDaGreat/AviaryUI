import { CartBuilder } from '../lib/builder.js';

// mirror helper: rows are the left half; returns full-width rows
const sym = (rows) => rows.map((r) => r + [...r].reverse().join(''));

export function buildShmup() {
  const b = new CartBuilder({ title: 'Aurora Raid', author: 'Penguin Suite', description: 'Pilot an ice-sled through an aurora storm.' });
  b.code(String.raw`
-- AURORA RAID : vertical shoot-em-up.  Arrows move, A fires, B bombs, START pauses.
state = "title"
T = 0
hi = 0
shake = 0
flash = 0
sfxhold = 0
paused = false
stage = 1
wave = 1
score = 0
lives = 3
bombs = 2

---------------------------------------------------------------- helpers
bigc = {}
function bigprep(s)
  if bigc[s] then return end
  camera() clip()
  rectf(0, 0, 128, 8, 0)
  text(s, 0, 0, 9)
  local runs, w = {}, textw(s)
  for y = 0, 4 do
    local x = 0
    while x < w do
      if px(x, y) == 9 then
        local x0 = x
        while x < w and px(x, y) == 9 do x = x + 1 end
        runs[#runs + 1] = { x0, y, x - x0 }
      else x = x + 1 end
    end
  end
  bigc[s] = { runs = runs, w = w }
end
function big(s, x, y, c, sc, sh)
  local t = bigc[s]
  if not t then return end
  if sh then
    for _, r in ipairs(t.runs) do
      local rx, ry, rw = x + r[1] * sc, y + r[2] * sc + 1, r[3] * sc
      rectf(rx - 1, ry, rw, sc, sh) rectf(rx + 1, ry, rw, sc, sh)
      rectf(rx, ry - 1, rw, sc, sh) rectf(rx, ry + 1, rw, sc, sh) rectf(rx + 1, ry + 1, rw, sc, sh)
    end
  end
  for _, r in ipairs(t.runs) do
    local col = c
    if type(c) == "table" then col = c[r[2] + 1] end
    rectf(x + r[1] * sc, y + r[2] * sc, r[3] * sc, sc, col)
  end
end
function bigw(s, sc) return bigc[s].w * sc end
function shtext(s, x, y, c, sh)
  text(s, x + 1, y + 1, sh or 0)
  return text(s, x, y, c)
end
function ctext(s, y, c, sh)
  shtext(s, 64 - textw(s) // 2, y, c, sh)
end
function pad(n, d)
  local s = tostring(flr(n))
  while #s < d do s = "0" .. s end
  return s
end
function snd(n, hold)
  sfx(n, 3)
  if hold then sfxhold = frames() + hold end
end
function snd_lo(n)
  if frames() >= sfxhold then sfx(n, 3) end
end
function musguard(lo, hi2)
  local p = musicpos()
  if p < lo or p > hi2 then music(lo) end
end

---------------------------------------------------------------- background
function bg_init()
  stars = {}
  for i = 1, 56 do stars[i] = { x = rnd(128), y = rnd(128), l = 1 + i % 3 } end
  flakes = {}
  for i = 1, 14 do flakes[i] = { x = rnd(128), y = rnd(128), s = 2 + rnd(2) } end
  clouds = {}
  for i = 1, 5 do clouds[i] = { x = rnd(128), y = rnd(170) - 20, r = 9 + rnd(8), s = 0.45 + rnd(0.3) } end
end
function bg_update(spd)
  for _, s in ipairs(stars) do
    s.y = s.y + (0.12 * s.l * s.l) * spd
    if s.y > 128 then s.y = s.y - 128 s.x = rnd(128) end
  end
  for _, f in ipairs(flakes) do
    f.y = f.y + f.s * spd f.x = f.x - 0.4 * spd
    if f.y > 130 then f.y = -4 f.x = rnd(140) end
    if f.x < -4 then f.x = 130 end
  end
  for _, c in ipairs(clouds) do
    c.y = c.y + c.s * spd
    if c.y > 150 then c.y = -30 c.x = rnd(128) c.r = 9 + rnd(8) end
  end
end
AUR = { { 3, 4, 5 }, { 2, 6, 7 } }
function bg_draw(ox)
  local st = stage
  cls(0)
  -- raster sky gradient
  local c2 = st == 1 and 1 or 2
  for y = 36, 43 do if y % 2 == 0 then line(0, y, 127, y, 1) end end
  rectf(0, 44, 128, 84, 1)
  if st == 2 then
    for y = 100, 107 do if y % 2 == 0 then line(0, y, 127, y, 2) end end
    rectf(0, 108, 128, 20, 2)
  else
    for y = 84, 91 do if y % 2 == 0 then line(0, y, 127, y, 0) end end
  end
  -- stars
  for _, s in ipairs(stars) do
    local c = s.l == 1 and 15 or (s.l == 2 and 7 or 9)
    px(s.x - ox * 0.02 * s.l, s.y, c)
  end
  -- aurora curtains
  local t = T * 0.012
  local col = AUR[st]
  for k = 1, 3 do
    local base = 14 + k * 20 + sin(t * 0.7 + k) * 6
    local shift = ox * 0.15 * k
    for i = 0, 42 do
      local x = i * 3
      local xx = x + shift
      local wob = sin(xx * 0.045 + t * 5 + k * 2.1) * 9 + sin(xx * 0.11 - t * 3) * 4
      local y = base + wob
      local h = 14 + k * 3 + sin(xx * 0.07 + t * 6 + k) * 6 + ((i * 7) % 5) * 1.5
      rectf(x, y - h, 3, h * 0.5, col[1])
      rectf(x, y - h * 0.5, 3, h * 0.35, col[2])
      rectf(x, y - h * 0.08, 3, h * 0.08 + 2, col[3])
    end
  end
  -- storm clouds
  for _, c in ipairs(clouds) do
    local cx = c.x - ox * 0.3
    circf(cx, c.y, c.r, 1) circf(cx + c.r * 0.8, c.y + 3, c.r * 0.7, 1) circf(cx - c.r * 0.7, c.y + 4, c.r * 0.6, 1)
  end
  -- snow streaks
  for _, f in ipairs(flakes) do
    line(f.x, f.y, f.x + 1, f.y + f.s + 1, f.s > 3 and 9 or 15)
  end
end

---------------------------------------------------------------- particles
fx = {}
tx = {}
function spark(x, y, vx, vy, life, c)
  if #fx > 260 then return end
  fx[#fx + 1] = { k = 1, x = x, y = y, vx = vx, vy = vy, life = life, max = life, c = c }
end
function boom(x, y, sz)
  fx[#fx + 1] = { k = 3, x = x, y = y, life = 8 + sz * 4, max = 8 + sz * 4, r = sz * 4 }
  for i = 1, sz * 6 do
    local a, s = rnd(6.28), 0.5 + rnd(1.6) * (0.6 + sz * 0.3)
    spark(x, y, cos(a) * s, sin(a) * s, 14 + rndi(0, 14), ({ 9, 10, 11, 12, 11 })[rndi(1, 5)])
  end
  if sz >= 2 then
    fx[#fx + 1] = { k = 4, x = x, y = y, life = 16, max = 16, r = sz * 3 }
    for i = 1, sz * 2 do
      local a = rnd(6.28)
      fx[#fx + 1] = { k = 2, x = x, y = y, vx = cos(a) * 0.5, vy = sin(a) * 0.5 - 0.2, life = 26 + rndi(0, 14), max = 40, r = 2 }
    end
  end
  shake = max(shake, sz * 2)
end
function ptext(s, x, y, c)
  tx[#tx + 1] = { s = s, x = x - textw(s) / 2, y = y, c = c or 9, life = 50 }
end
function fx_update()
  for i = #fx, 1, -1 do
    local p = fx[i]
    p.life = p.life - 1
    if p.vx then p.x = p.x + p.vx p.y = p.y + p.vy end
    if p.k == 1 then p.vx = p.vx * 0.96 p.vy = p.vy * 0.96 end
    if p.life <= 0 then table.remove(fx, i) end
  end
  for i = #tx, 1, -1 do
    local p = tx[i]
    p.y = p.y - 0.4 p.life = p.life - 1
    if p.life <= 0 then table.remove(tx, i) end
  end
end
function fx_draw()
  for _, p in ipairs(fx) do
    local f = p.life / p.max
    if p.k == 1 then
      px(p.x, p.y, f > 0.5 and p.c or 12)
      if f > 0.7 then px(p.x + 1, p.y, p.c) end
    elseif p.k == 2 then
      circ(p.x, p.y, p.r + (1 - f) * 5, f > 0.5 and 15 or 1)
    elseif p.k == 3 then
      local g = 1 - f
      local r = p.r * (g < 0.5 and g * 2 or f * 1.4 + 0.3)
      circf(p.x, p.y, r, g < 0.25 and 9 or (g < 0.5 and 10 or (g < 0.75 and 11 or 12)))
    elseif p.k == 4 then
      circ(p.x, p.y, p.r + (1 - f) * 18, f > 0.4 and 9 or 15)
    end
  end
end

---------------------------------------------------------------- player
function newplayer()
  P = { x = 64, y = 140, vx = 0, vy = 0, wpn = 1, shield = 0, inv = 120, cd = 0, dead = 0, enter = true }
end
function fire()
  local w = P.wpn
  local function sh(dx, vx) pb[#pb + 1] = { x = P.x + dx, y = P.y - 8, vx = vx, vy = -5, dmg = 1 } end
  if w == 1 then sh(0, 0)
  elseif w == 2 then sh(-3, 0) sh(3, 0)
  elseif w == 3 then sh(0, 0) sh(-4, -0.9) sh(4, 0.9)
  else sh(-2, 0) sh(2, 0) sh(-5, -0.8) sh(5, 0.8) sh(0, 0) end
  P.cd = w >= 4 and 5 or 6
  P.nsh = (P.nsh or 0) + 1
  if P.nsh % 2 == 0 then snd_lo(0) end
end
function useBomb()
  bombs = bombs - 1
  snd(6, 60)
  fx[#fx + 1] = { k = 4, x = P.x, y = P.y, life = 30, max = 30, r = 8 }
  fx[#fx + 1] = { k = 4, x = P.x, y = P.y, life = 24, max = 24, r = 2 }
  for i = #eb, 1, -1 do
    local b = eb[i]
    spark(b.x, b.y, 0, -1, 12, 8)
    score = score + 5
    table.remove(eb, i)
  end
  for _, e in ipairs(en) do if e.y > -8 then damage(e, e.boss and 14 or 14) end end
  P.inv = max(P.inv, 110)
  shake = 10 flash = 3
end
function hurt()
  if P.inv > 0 or P.dead > 0 then return end
  if P.shield > 0 then
    P.shield = 0 P.inv = 70
    snd(5, 20)
    fx[#fx + 1] = { k = 4, x = P.x, y = P.y, life = 14, max = 14, r = 9 }
    shake = 4
    return
  end
  lives = lives - 1
  boom(P.x, P.y, 3)
  snd(5, 40)
  flash = 3 shake = 12
  P.dead = 70 P.wpn = max(1, P.wpn - 1) chain = 0
  for i = #eb, 1, -1 do
    if dist(eb[i].x, eb[i].y, P.x, P.y) < 40 then table.remove(eb, i) end
  end
end
function player_update()
  if P.dead > 0 then
    P.dead = P.dead - 1
    if P.dead == 0 then
      if lives < 0 then return end
      P.x = 64 P.y = 140 P.enter = true P.inv = 150 P.vx = 0
    end
    return
  end
  local dx = (btn(RIGHT) and 1 or 0) - (btn(LEFT) and 1 or 0)
  local dy = (btn(DOWN) and 1 or 0) - (btn(UP) and 1 or 0)
  if P.enter then dx = 0 dy = 0 P.y = P.y - 1.5 if P.y <= 104 then P.enter = false end end
  if dx ~= 0 and dy ~= 0 then dx = dx * 0.72 dy = dy * 0.72 end
  P.vx = P.vx + (dx * 1.7 - P.vx) * 0.3
  P.vy = P.vy + (dy * 1.7 - P.vy) * 0.3
  P.x = clamp(P.x + P.vx, 8, 120)
  if not P.enter then P.y = clamp(P.y + P.vy, 22, 118) end
  if P.inv > 0 then P.inv = P.inv - 1 end
  if P.cd > 0 then P.cd = P.cd - 1 end
  if btn(BTN_A) and P.cd == 0 and not P.enter then fire() end
  if btnp(BTN_B) and bombs > 0 and not P.enter then useBomb() end
  if T % 2 == 0 then
    spark(P.x - 2 + rnd(4), P.y + 8, rnd(0.6) - 0.3, 1.5 + rnd(1), 9, rndi(0, 1) == 0 and 11 or 10)
  end
end
function player_draw()
  if P.dead > 0 then return end
  if P.inv > 0 and (P.inv // 3) % 2 == 0 and P.shield == 0 then return end
  local flip = P.vx < -0.5
  local fr = math.abs(P.vx) > 0.5 and 2 or 0
  spr(6 + (T // 3) % 2, P.x - 4, P.y + 6)
  spr(fr, P.x - 8, P.y - 8, 2, 2, flip)
  if P.shield > 0 then
    if P.inv > 0 or T % 6 < 4 then circ(P.x, P.y, 11, 8) end
    if T % 12 < 6 then px(P.x + cos(T * 0.2) * 11, P.y + sin(T * 0.2) * 11, 9) end
  end
end

---------------------------------------------------------------- scoring
function addscore(n)
  score = score + n * mult()
  if score >= nextlife then
    nextlife = nextlife + 40000
    lives = min(lives + 1, 5)
    snd(13, 30)
    ptext("1UP", P.x, P.y - 14, 13)
  end
end
function mult() return min(5, 1 + chain // 6) end

---------------------------------------------------------------- bullets
function ebul(x, y, ang, spd, k)
  if #eb > 230 then return end
  local s = spd * (1 + (wave - 1) * 0.03)
  eb[#eb + 1] = { x = x, y = y, vx = cos(ang) * s, vy = sin(ang) * s, k = k or 0 }
end
function aim(x, y) return atan2(P.y - y, P.x - x) end
function pbullets_update()
  for i = #pb, 1, -1 do
    local b = pb[i]
    b.x = b.x + b.vx b.y = b.y + b.vy
    if b.y < -6 or b.dead or b.x < -6 or b.x > 134 then table.remove(pb, i) end
  end
  for i = #eb, 1, -1 do
    local b = eb[i]
    b.x = b.x + b.vx b.y = b.y + b.vy
    if b.y < -8 or b.y > 136 or b.x < -8 or b.x > 136 then table.remove(eb, i) end
  end
end
function bullets_draw()
  for _, b in ipairs(pb) do spr(8, b.x - 4, b.y - 4) end
  for _, b in ipairs(eb) do
    if b.k == 0 then spr(9, b.x - 4, b.y - 4) else spr(10 + (T // 5) % 2, b.x - 4, b.y - 4) end
  end
end

---------------------------------------------------------------- enemies
en = {} pb = {} eb = {} pu = {}
-- kind: 1 drone 2 gull 3 crystal 4 dart 5 cruiser 6 mine 10/11 boss
STAT = {
  [1] = { hp = 1, w = 8, h = 8, sc = 100 }, [2] = { hp = 2, w = 8, h = 8, sc = 150 },
  [3] = { hp = 8, w = 14, h = 14, sc = 400 }, [4] = { hp = 1, w = 8, h = 8, sc = 150 },
  [5] = { hp = 18, w = 14, h = 14, sc = 800 }, [6] = { hp = 4, w = 8, h = 8, sc = 250 },
  [10] = { hp = 200, w = 30, h = 20, sc = 10000 }, [11] = { hp = 280, w = 28, h = 22, sc = 20000 },
}
function spawn(k, x, y, o)
  local s = STAT[k]
  local e = { k = k, x = x, y = y, x0 = x, y0 = y, hp = s.hp, mhp = s.hp, w = s.w, h = s.h, age = 0, flash = 0, ph = 0, amp = 16, d = 1, stay = 220 }
  if o then for kk, v in pairs(o) do e[kk] = v end end
  e.boss = k >= 10
  e.fire = e.fire or (40 + rndi(0, 50))
  en[#en + 1] = e
  return e
end
function en_update(e)
  e.age = e.age + 1
  if e.flash > 0 then e.flash = e.flash - 1 end
  local k, a = e.k, e.age
  local rate = max(0.5, 1 - wave * 0.04)
  if k == 1 then
    e.y = e.y + 0.65 + wave * 0.02
    e.x = e.x0 + sin(a * 0.05 + e.ph) * e.amp
    if e.y > 6 and e.y < 90 and a % (flr(120 * rate) + e.fire % 30) == e.fire % 60 and wave > 1 then
      ebul(e.x, e.y + 4, aim(e.x, e.y), 1.1) snd_lo(11)
    end
    if e.y > 136 then e.gone = true end
  elseif k == 2 then
    e.x = e.x + e.d * 1.25
    e.y = e.y + cos(a * 0.045) * 1.4 + 0.25
    if a == 45 + e.fire % 20 and wave > 2 then ebul(e.x, e.y + 4, aim(e.x, e.y), 1.2) snd_lo(11) end
    if e.x < -12 or e.x > 140 or e.y > 136 then e.gone = true end
  elseif k == 3 then
    if a < 50 then e.y = e.y + 0.8
    elseif a < 50 + e.stay then
      e.x = e.x0 + sin(a * 0.03) * 8
      if (a - 50) % flr(70 * rate) == 20 then
        local b = aim(e.x, e.y)
        for i = -1, 1 do ebul(e.x, e.y + 6, b + i * 0.3, 1.2) end
        snd_lo(11)
      end
    else e.y = e.y + 0.9 end
    if e.y > 140 then e.gone = true end
  elseif k == 4 then
    if a < 40 then
      e.x = e.x0 + (a % 4 < 2 and 0.5 or -0.5)
    elseif a == 40 then
      local an = aim(e.x, e.y)
      e.vx = cos(an) * 1.6 e.vy = sin(an) * 1.6
      snd_lo(11)
    else
      e.vx = e.vx * 1.012 e.vy = e.vy * 1.012
      e.x = e.x + e.vx e.y = e.y + e.vy
    end
    if e.y > 136 or e.x < -12 or e.x > 140 then e.gone = true end
  elseif k == 5 then
    if e.y < 24 then e.y = e.y + 0.7
    else
      e.x = e.x0 + sin(a * 0.02) * 30
      if a % flr(110 * rate) == 0 then
        for i = 0, 9 do ebul(e.x, e.y + 4, i * 0.628 + a * 0.01, 0.9) end
        snd_lo(11)
      end
      if a % flr(50 * rate) == 25 then
        local b = aim(e.x, e.y)
        ebul(e.x - 5, e.y + 6, b, 1.4) ebul(e.x + 5, e.y + 6, b, 1.4) snd_lo(11)
      end
    end
    if a > 600 then e.y = e.y + 1 if e.y > 140 then e.gone = true end end
  elseif k == 6 then
    e.y = e.y + 0.5
    e.x = e.x0 + sin(a * 0.04 + e.ph) * 10
    if e.y > 140 then e.gone = true end
  elseif k == 10 then boss1_update(e)
  elseif k == 11 then boss2_update(e)
  end
end
function en_draw(e)
  local k, a = e.k, e.age
  if e.flash > 0 then for i = 1, 15 do pal(i, 9) end end
  if k == 1 then spr(32 + (a // 8) % 2, e.x - 4, e.y - 4)
  elseif k == 2 then spr(34 + (a // 6) % 2, e.x - 4, e.y - 4)
  elseif k == 3 then spr(48 + ((a // 10) % 2) * 2, e.x - 8, e.y - 8, 2, 2)
  elseif k == 4 then spr(36 + (a // 4) % 2, e.x - 4, e.y - 4)
  elseif k == 5 then spr(52 + ((a // 10) % 2) * 2, e.x - 8, e.y - 8, 2, 2)
  elseif k == 6 then spr(38 + (a // 10) % 2, e.x - 4, e.y - 4)
  elseif k == 10 then
    if e.phase == 3 then pal(7, 12) pal(8, 13) end
    spr(128, e.x - 16, e.y - 12, 4, 3)
  elseif k == 11 then
    if e.phase == 3 then pal(2, 12) end
    spr(132, e.x - 16, e.y - 12 + sin(a * 0.1) * 1, 4, 3)
  end
  pal()
end
function damage(e, n)
  if e.dead or e.invuln then return end
  e.hp = e.hp - n
  e.flash = 2
  if e.hp <= 0 then kill(e) else
    if e.boss then snd_lo(1) else snd_lo(1) end
  end
end
function kill(e)
  e.dead = true
  chain = chain + 1 chaint = 150
  addscore(STAT[e.k].sc)
  if e.boss then return end
  local sz = (e.k == 3 or e.k == 5) and 2 or 1
  boom(e.x, e.y, sz)
  snd(sz == 2 and 3 or 2, sz == 2 and 20 or 8)
  if e.k == 6 then
    for i = 0, 5 do ebul(e.x, e.y, i * 1.047, 1.0) end
  end
  local carrier = e.k == 3 or e.k == 5
  if carrier and chance(0.7) or chance(0.04) then dropit(e.x, e.y) end
end
function dropit(x, y)
  local r = rnd()
  local kk
  if r < (P.wpn < 4 and 0.55 or 0.12) then kk = 1
  elseif r < 0.75 then kk = 2
  elseif r < 0.95 then kk = 3
  else kk = 4 end
  if kk == 4 and lives >= 4 then kk = 3 end
  pu[#pu + 1] = { x = x, y = y, k = kk, age = 0, vx = rnd(0.8) - 0.4 }
end
function enemies_update()
  for i = #en, 1, -1 do
    local e = en[i]
    if not e.dead and not e.gone then en_update(e) end
    if e.dead or e.gone then table.remove(en, i) end
  end
end

---------------------------------------------------------------- pickups
function pickups_update()
  for i = #pu, 1, -1 do
    local p = pu[i]
    p.age = p.age + 1
    p.y = p.y + 0.55 p.x = p.x + p.vx
    if p.x < 6 or p.x > 122 then p.vx = -p.vx end
    local got = P.dead == 0 and abs(p.x - P.x) < 10 and abs(p.y - P.y) < 10
    if got then
      if p.k == 1 then
        if P.wpn < 4 then P.wpn = P.wpn + 1 ptext("POWER UP", P.x, P.y - 14, 5) else addscore(1000) ptext("1000", P.x, P.y - 14, 5) end
        snd(4, 25)
      elseif p.k == 2 then
        P.shield = 1 ptext("SHIELD", P.x, P.y - 14, 7) snd(12, 25)
      elseif p.k == 3 then
        bombs = min(bombs + 1, 5) ptext("BOMB", P.x, P.y - 14, 10) snd(4, 25)
      else
        lives = min(lives + 1, 5) ptext("1UP", P.x, P.y - 14, 13) snd(13, 30)
      end
      score = score + 200
      for j = 1, 8 do local a = rnd(6.28) spark(p.x, p.y, cos(a) * 1.5, sin(a) * 1.5, 14, 9) end
      table.remove(pu, i)
    elseif p.y > 136 then table.remove(pu, i) end
  end
end
function pickups_draw()
  for _, p in ipairs(pu) do
    local bob = sin(p.age * 0.12) * 1.5
    if p.age % 24 < 3 then pal(1, 9) end
    spr(11 + p.k, p.x - 4, p.y - 4 + bob)
    pal()
  end
end

---------------------------------------------------------------- collisions
function collisions()
  for _, b in ipairs(pb) do
    if not b.dead then
      for _, e in ipairs(en) do
        if not e.dead and e.y > -6 and abs(b.x - e.x) < e.w / 2 + 2 and abs(b.y - e.y) < e.h / 2 + 3 then
          b.dead = true
          damage(e, b.dmg)
          spark(b.x, b.y, rnd(2) - 1, rnd(1) - 2, 8, 8)
          break
        end
      end
    end
  end
  if P.dead == 0 and not P.enter then
    for i = #eb, 1, -1 do
      local b = eb[i]
      if abs(b.x - P.x) < 3 and abs(b.y - P.y) < 3 and (P.inv == 0) then
        table.remove(eb, i) hurt()
        if P.dead > 0 then break end
      end
    end
    for _, e in ipairs(en) do
      if not e.dead and abs(e.x - P.x) < e.w / 2 + 2 and abs(e.y - P.y) < e.h / 2 + 2 and P.inv == 0 then
        if not e.boss then damage(e, 6) end
        hurt()
        break
      end
    end
  end
end

---------------------------------------------------------------- bosses
function boss_common(e)
  local a = e.age
  if a < 90 then e.y = lerp(-20, 30, (a / 90) ^ 0.5) e.invuln = true return false end
  e.invuln = false
  local f = e.hp / e.mhp
  local ph = f > 0.66 and 1 or (f > 0.33 and 2 or 3)
  if ph ~= e.phase then
    e.phase = ph
    if ph > 1 then
      snd(3, 20) boom(e.x, e.y, 3) flash = 2
      for i = #eb, 1, -1 do spark(eb[i].x, eb[i].y, 0, 0, 8, 8) table.remove(eb, i) end
      ptext("PHASE " .. ph, 64, 60, 12)
    end
  end
  return true
end
function boss1_update(e)
  if not boss_common(e) then return end
  local a, ph = e.age, e.phase
  e.x = 64 + sin(a * (0.014 + ph * 0.004)) * 34
  e.y = 30 + sin(a * 0.03) * 4
  local t = a - 90
  if ph == 1 then
    if t % 60 == 0 then
      local b = aim(e.x, e.y)
      for i = -2, 2 do ebul(e.x, e.y + 8, b + i * 0.22, 1.3) end
      snd_lo(11)
    end
    if t % 100 > 60 and t % 6 == 0 then
      ebul(e.x - 12, e.y + 10, 1.5708, 1.4) ebul(e.x + 12, e.y + 10, 1.5708, 1.4)
    end
  elseif ph == 2 then
    if t % 70 == 0 then
      for i = 0, 13 do ebul(e.x, e.y + 6, i * 0.449 + t * 0.02, 1.0) end
      snd_lo(11)
    end
    if t % 45 == 20 then
      local b = aim(e.x, e.y)
      for i = -1, 1 do ebul(e.x, e.y + 8, b + i * 0.18, 1.7) end
    end
  else
    if t % 5 == 0 then
      ebul(e.x, e.y + 6, t * 0.31, 1.1) ebul(e.x, e.y + 6, t * 0.31 + 3.14, 1.1)
    end
    if t % 80 == 0 then
      local b = aim(e.x, e.y)
      for i = -3, 3 do ebul(e.x, e.y + 8, b + i * 0.2, 1.5, 1) end
      snd_lo(11)
    end
  end
end
function boss2_update(e)
  if not boss_common(e) then return end
  local a, ph = e.age, e.phase
  e.x = 64 + sin(a * 0.017) * 30
  e.y = 30 + sin(a * 0.04) * 6
  local t = a - 90
  if ph == 1 then
    if t % 55 == 0 then
      local gap = flr(1 + (t / 55) % 7)
      for i = 0, 8 do if abs(i - gap) > 1 then ebul(8 + i * 14, 6, 1.5708, 1.0) end end
      snd_lo(11)
    end
    if t % 40 == 15 then ebul(e.x, e.y + 8, aim(e.x, e.y), 1.5, 1) end
  elseif ph == 2 then
    if t % 4 == 0 then
      for i = 0, 3 do ebul(e.x, e.y + 4, t * 0.07 + i * 1.5708, 1.0) end
    end
    if t % 90 == 40 then snd_lo(11) local b = aim(e.x, e.y) for i = -2, 2 do ebul(e.x, e.y + 8, b + i * 0.25, 1.4, 1) end end
  else
    if t % 3 == 0 then
      ebul(e.x, e.y + 4, t * 0.09, 1.1) ebul(e.x, e.y + 4, -t * 0.09 + 3.14, 1.1)
    end
    if t % 70 == 0 then
      local gap = flr(1 + (t / 70) % 7)
      for i = 0, 8 do if abs(i - gap) > 1 then ebul(8 + i * 14, 6, 1.5708, 1.2) end end
      snd_lo(11)
    end
    if t % 100 == 50 then for i = 0, 15 do ebul(e.x, e.y + 4, i * 0.3927, 1.2, 1) end end
  end
end
function bossbar()
  local e = bossref
  if not e or e.dead then return end
  local w = 100 * max(0, e.hp) / e.mhp
  rectf(13, 10, 102, 4, 1)
  rectf(14, 11, w, 2, e.phase == 3 and 12 or 11)
  rect(13, 10, 102, 4, 15)
end

---------------------------------------------------------------- waves
sched = {}
wt = 0
function S(f, k, x, y, o) sched[#sched + 1] = { f = f, k = k, x = x, y = y, o = o } end
function lineof(n, k, f0, gap, x0, dx, y, o)
  for i = 0, n - 1 do S(f0 + i * gap, k, x0 + i * dx, y, o) end
end
WAVES = {}
WAVES[1] = function()
  for i = 0, 4 do S(i * 16, 1, 20 + i * 22, -8, { ph = i * 0.3, x0 = 20 + i * 22 }) end
  for i = 0, 4 do S(220 + i * 16, 1, 108 - i * 22, -8, { ph = 3 + i * 0.3, x0 = 108 - i * 22 }) end
  for i = 0, 5 do S(480 + i * 18, 1, 64 + (i % 2 == 0 and -1 or 1) * (6 + i * 7), -8, { x0 = 64 + (i % 2 == 0 and -1 or 1) * (6 + i * 7), amp = 6 }) end
end
WAVES[2] = function()
  lineof(4, 2, 0, 22, 4, 0, 20, { d = 1 })
  lineof(4, 2, 150, 22, 124, 0, 36, { d = -1 })
  lineof(6, 1, 330, 16, 16, 18, -8, { amp = 10 })
  lineof(4, 2, 520, 20, 4, 0, 26, { d = 1 })
  lineof(4, 2, 540, 20, 124, 0, 50, { d = -1 })
end
WAVES[3] = function()
  S(0, 3, 40, -10, { x0 = 40 }) S(120, 3, 88, -10, { x0 = 88 })
  lineof(5, 1, 200, 14, 14, 24, -8, { amp = 8 })
  lineof(4, 4, 400, 20, 20, 28, 14)
  lineof(6, 2, 520, 18, 4, 0, 24, { d = 1 })
end
WAVES[4] = function()
  S(0, 6, 30, -8, { x0 = 30 }) S(40, 6, 64, -8, { x0 = 64, ph = 2 }) S(80, 6, 98, -8, { x0 = 98, ph = 4 })
  lineof(4, 2, 140, 20, 124, 0, 30, { d = -1 })
  S(260, 3, 64, -10, { x0 = 64 })
  lineof(5, 4, 380, 14, 18, 22, 12)
  lineof(5, 1, 480, 14, 108, -22, -8, { amp = 12 })
  S(600, 3, 30, -10, { x0 = 30 }) S(620, 3, 98, -10, { x0 = 98 })
end
WAVES[6] = function()
  lineof(6, 4, 0, 12, 14, 20, 12)
  S(120, 5, 64, -14, { x0 = 64 })
  lineof(6, 2, 260, 16, 4, 0, 30, { d = 1 })
  lineof(6, 4, 420, 12, 114, -20, 12)
  lineof(5, 1, 520, 14, 16, 24, -8, { amp = 10 })
end
WAVES[7] = function()
  for i = 0, 3 do S(i * 50, 6, 20 + i * 30, -8, { x0 = 20 + i * 30, ph = i }) end
  S(120, 5, 40, -14, { x0 = 64 })
  lineof(6, 2, 240, 16, 124, 0, 24, { d = -1 })
  lineof(6, 2, 340, 16, 4, 0, 44, { d = 1 })
  lineof(4, 4, 480, 16, 20, 30, 14)
  S(560, 3, 30, -10, { x0 = 30 }) S(560, 3, 98, -10, { x0 = 98 })
end
WAVES[8] = function()
  S(0, 5, 34, -14, { x0 = 40 }) S(60, 5, 94, -14, { x0 = 90 })
  lineof(6, 4, 220, 10, 14, 20, 12)
  lineof(7, 1, 340, 14, 12, 17, -8, { amp = 8 })
  lineof(6, 4, 480, 10, 114, -20, 12)
  lineof(5, 2, 520, 16, 4, 0, 34, { d = 1 })
end
WAVES[9] = function()
  for i = 0, 2 do S(i * 120, 3, 26 + i * 38, -10, { x0 = 26 + i * 38 }) end
  lineof(6, 2, 60, 16, 4, 0, 24, { d = 1 }) lineof(6, 2, 220, 16, 124, 0, 40, { d = -1 })
  for i = 0, 3 do S(300 + i * 40, 6, 20 + i * 30, -8, { x0 = 20 + i * 30, ph = i }) end
  lineof(8, 4, 420, 10, 10, 15, 12)
  S(520, 5, 64, -14, { x0 = 64 })
  lineof(8, 1, 560, 12, 12, 14, -8, { amp = 6 })
end
function startwave()
  sched = {} wt = 0
  if wave % 5 == 0 then ph = "warn" bt = 150 snd(8, 100) music(-1) mus = "none" return end
  WAVES[wave]()
  table.sort(sched, function(a, b) return a.f < b.f end)
  ph = "fight"
end

---------------------------------------------------------------- game flow
function newgame()
  score = 0 lives = 3 bombs = 2 wave = 1 stage = 1
  nextlife = 30000 chain = 0 chaint = 0 shake = 0 flash = 0
  en = {} pb = {} eb = {} pu = {} fx = {} tx = {}
  sched = {} wt = 0
  newplayer()
  ph = "banner" bt = 110
  bigprep("WAVE 1")
  bossref = nil
  newhi = false
  paused = false
  mus = "main"
  music(10, 300)
end
function nextwave()
  wave = wave + 1
  if wave == 6 then stage = 2 flash = 3 mus = "main" music(6, 200) end
  bigprep("WAVE " .. wave)
  ph = "banner" bt = 110
  if stage == 1 and mus ~= "main" then mus = "main" music(10, 200) end
end
function gameover()
  state = "over"
  music(-1) snd(9, 100)
  newhi = score > hi
  if newhi then hi = score dset(0, hi) end
  ovt = 0
end
function winner()
  state = "win" ovt = 0
  music(-1) snd(10, 120)
  score = score + lives * 5000 + bombs * 1000
  newhi = score > hi
  if newhi then hi = score dset(0, hi) end
end
function play_update()
  if btnp(START) then paused = not paused end
  if paused then return end
  bg_update(ph == "warn" and 3 or 1)
  if chaint > 0 then chaint = chaint - 1 if chaint == 0 then chain = 0 end end
  player_update()
  pbullets_update()
  enemies_update()
  pickups_update()
  fx_update()
  collisions()
  if shake > 0 then shake = shake * 0.88 if shake < 0.3 then shake = 0 end end
  if flash > 0 then flash = flash - 1 end
  -- music guard
  if mus == "main" then if stage == 1 then musguard(10, 13) else musguard(6, 9) end
  elseif mus == "boss" then musguard(2, 5) end
  if lives < 0 and P.dead == 0 then gameover() return end
  if ph == "banner" then
    bt = bt - 1
    if bt <= 0 then startwave() end
  elseif ph == "fight" then
    wt = wt + 1
    while #sched > 0 and sched[1].f <= wt do
      local s = table.remove(sched, 1)
      spawn(s.k, s.x, s.y, s.o)
    end
    if #sched == 0 and #en == 0 then
      ph = "clear" bt = 100 snd(14, 40)
      addscore(500) ptext("WAVE CLEAR", 64, 56, 10)
    end
  elseif ph == "clear" then
    bt = bt - 1
    if bt <= 0 then nextwave() end
  elseif ph == "warn" then
    bt = bt - 1
    if bt == 120 then mus = "boss" music(2) end
    if bt <= 0 then
      bossref = spawn(wave == 5 and 10 or 11, 64, -20, { x0 = 64 })
      ph = "boss"
    end
  elseif ph == "boss" then
    if bossref.dead then
      ph = "bossdie" bt = 130
      mus = "none" music(-1)
      snd(15, 130)
      for i = #eb, 1, -1 do spark(eb[i].x, eb[i].y, 0, -1, 10, 8) table.remove(eb, i) end
    end
  elseif ph == "bossdie" then
    bt = bt - 1
    local e = bossref
    if bt % 6 == 0 then boom(e.x + rndi(-14, 14), e.y + rndi(-10, 10), 2) end
    shake = max(shake, 4)
    if bt == 0 then
      boom(e.x, e.y, 3) flash = 4 shake = 14
      for i = 1, 24 do local a = rnd(6.28) spark(e.x, e.y, cos(a) * 3, sin(a) * 3, 30, 9) end
      pu[#pu + 1] = { x = e.x - 10, y = e.y, k = 4, age = 0, vx = 0.3 }
      pu[#pu + 1] = { x = e.x + 10, y = e.y, k = 3, age = 0, vx = -0.3 }
      bossref = nil
      if wave == 10 then winner() else
        ph = "clear" bt = 160 ptext("STAGE CLEAR", 64, 56, 10)
      end
    end
  end
end

---------------------------------------------------------------- drawing
function hud()
  shtext(pad(score, 7), 2, 2, 9)
  local h = "HI " .. pad(hi, 7)
  shtext(h, 126 - textw(h), 2, 15)
  if chain >= 6 then shtext("X" .. mult(), 54, 2, 10) end
  for i = 1, max(0, lives) do spr(20, 2 + (i - 1) * 8, 119) end
  for i = 1, bombs do spr(21, 126 - i * 8, 119) end
  if P then
    for i = 1, 4 do
      rectf(58 + i * 5, 123, 4, 2, i <= P.wpn and 5 or 1)
    end
  end
end
function banner_draw()
  if ph == "banner" and bt > 20 then
    local s = "WAVE " .. wave
    local w = bigw(s, 2)
    local y = 46
    if bt > 90 then y = 46 - (bt - 90) * 2 end
    big(s, 64 - w // 2, y, { 9, 9, 8, 8, 7 }, 2, 1)
  end
  if ph == "warn" then
    if T % 20 < 12 then
      rectf(0, 44, 128, 26, 1)
      for x = -(T % 16), 128, 16 do line(x, 44, x + 8, 44, 12) line(x, 69, x + 8, 69, 12) end
      ctext("WARNING", 49, 12, 0)
      ctext(wave == 5 and "THE GLACIER MAW" or "THE AURORA MOTH", 59, 9, 0)
    end
  end
end
function play_draw()
  local ox = P.x - 64
  bg_draw(ox)
  local sx, sy = 0, 0
  if shake > 0 then sx = rnd(shake * 2) - shake sy = rnd(shake * 2) - shake end
  camera(sx, sy)
  pickups_draw()
  for _, e in ipairs(en) do en_draw(e) end
  player_draw()
  bullets_draw()
  fx_draw()
  for _, t in ipairs(tx) do shtext(t.s, t.x, t.y, t.c) end
  camera()
  if flash > 0 then
    for y = 0, 127, 2 do line(0, y, 127, y, 9) end
  end
  hud()
  bossbar()
  banner_draw()
  if paused then
    rectf(30, 50, 68, 24, 1) rect(30, 50, 68, 24, 8)
    ctext("PAUSED", 55, 9) ctext("START TO RESUME", 63, 15)
  end
end

---------------------------------------------------------------- title / over / win
function title_update()
  bg_update(1)
  tp = (tp or 0) + 1
  if tp == 1 then music(0) end
  musguard(0, 1)
  if btnp(BTN_A) or btnp(START) then
    snd(7, 30)
    state = "play" newgame()
  end
end
function title_draw()
  bg_draw(sin(T * 0.01) * 30)
  local cols1 = { 9, 9, 8, 8, 7 }
  local cols2 = { 8, 7, 7, 6, 6 }
  local bob = sin(T * 0.04) * 2
  big("AURORA", 64 - bigw("AURORA", 4) // 2, 14 + bob, cols1, 4, 0)
  big("RAID", 64 - bigw("RAID", 4) // 2, 38 + bob, cols2, 4, 0)
  local y = 82 + sin(T * 0.05) * 4
  spr(6 + (T // 3) % 2, 60, y + 14)
  spr(0, 56, y, 2, 2)
  if T % 60 < 40 then ctext("PRESS A OR START", 100, 10) end
  ctext("ARROWS MOVE  A FIRE  B BOMB", 111, 15)
  ctext("HI " .. pad(hi, 7), 120, 8)
end
function over_update()
  bg_update(0.5)
  ovt = ovt + 1
  fx_update()
  if ovt == 140 then music(0) end
  if ovt > 140 then musguard(0, 1) end
  if ovt > 50 and (btnp(BTN_A) or btnp(START)) then state = "title" tp = 0 snd(7, 20) end
end
function over_draw()
  bg_draw(0)
  big("GAME OVER", 64 - bigw("GAME OVER", 2) // 2, 30, { 12, 12, 13, 12, 11 }, 2, 1)
  ctext("SCORE " .. pad(score, 7), 56, 9)
  ctext("WAVE " .. wave, 66, 15)
  if newhi then if T % 30 < 20 then ctext("NEW HIGH SCORE!", 78, 10) end
  else ctext("BEST " .. pad(hi, 7), 78, 8) end
  if ovt > 50 and T % 60 < 40 then ctext("PRESS A OR START", 100, 7) end
end
function win_update()
  bg_update(1.5)
  ovt = ovt + 1
  if ovt == 150 then music(0) end
  if ovt > 150 then musguard(0, 1) end
  if ovt % 8 == 0 and ovt < 400 then
    local x, y = rnd(128), 20 + rnd(60)
    for i = 1, 14 do local a = rnd(6.28) spark(x, y, cos(a) * 1.4, sin(a) * 1.4, 28, ({ 9, 10, 8, 13, 5 })[rndi(1, 5)]) end
    sfx(2, 2)
  end
  fx_update()
  if ovt > 60 and (btnp(BTN_A) or btnp(START)) then state = "title" tp = 0 snd(7, 20) end
end
function win_draw()
  bg_draw(0)
  fx_draw()
  big("VICTORY", 64 - bigw("VICTORY", 3) // 2, 24, { 9, 10, 10, 11, 11 }, 3, 1)
  ctext("THE AURORA IS SAFE", 52, 8)
  ctext("SCORE " .. pad(score, 7), 66, 9)
  ctext("BONUS LIVES AND BOMBS", 76, 7)
  if newhi and T % 30 < 20 then ctext("NEW HIGH SCORE!", 88, 10) end
  if ovt > 60 and T % 60 < 40 then ctext("PRESS A OR START", 106, 7) end
end

---------------------------------------------------------------- main
function init()
  hi = dget(0)
  bg_init()
  for _, s in ipairs({ "AURORA", "RAID", "GAME OVER", "VICTORY" }) do bigprep(s) end
  for i = 1, 10 do bigprep("WAVE " .. i) end
  P = { x = 64, y = 100, vx = 0, vy = 0, wpn = 1, shield = 0, inv = 0, cd = 0, dead = 0 }
  tp = 0
end
function update()
  T = T + 1
  if state == "title" then title_update()
  elseif state == "play" then play_update()
  elseif state == "over" then over_update()
  elseif state == "win" then win_update() end
end
function draw()
  if state == "title" then title_draw()
  elseif state == "play" then play_draw()
  elseif state == "over" then over_draw()
  elseif state == "win" then win_draw() end
end

`);

  // ---- tiny canvas helper for procedurally drawn big sprites ----
  const canvas = (w, h) => {
    const g = Array.from({ length: h }, () => Array(w).fill('.'));
    const api = {
      g,
      set(x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < w && y < h) g[y][x] = c; return api; },
      get(x, y) { return x >= 0 && y >= 0 && x < w && y < h ? g[y][x] : '.'; },
      ell(cx, cy, rx, ry, c) { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry; if (dx * dx + dy * dy <= 1) g[y][x] = c; } return api; },
      rect(x0, y0, rw, rh, c) { for (let y = y0; y < y0 + rh; y++) for (let x = x0; x < x0 + rw; x++) api.set(x, y, c); return api; },
      // draw with mirror about the vertical centre axis
      both(fn) { fn((x, y, c) => { api.set(x, y, c); api.set(w - 1 - x, y, c); }, false); return api; },
      mirrorEll(cx, cy, rx, ry, c) { api.ell(cx, cy, rx, ry, c); api.ell(w - cx, cy, rx, ry, c); return api; },
      mirrorRect(x0, y0, rw, rh, c) { api.rect(x0, y0, rw, rh, c); api.rect(w - x0 - rw, y0, rw, rh, c); return api; },
      outline(c = '1') {
        const add = [];
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (g[y][x] === '.') {
          if (api.get(x - 1, y) !== '.' && api.get(x - 1, y) !== c || api.get(x + 1, y) !== '.' && api.get(x + 1, y) !== c || api.get(x, y - 1) !== '.' && api.get(x, y - 1) !== c || api.get(x, y + 1) !== '.' && api.get(x, y + 1) !== c) add.push([x, y]);
        }
        add.forEach(([x, y]) => (g[y][x] = c));
        return api;
      },
      rows() { return g.map((r) => r.join('')); },
    };
    return api;
  };

  // ---- player ship 16x16 (neutral, banked) ----
  b.sprite(0, sym([
    '.......1', '......18', '......18', '.....187', '.....187', '....1877', '1...1877', 'c1..187a',
    'c61.1811', 'c761.119', 'c7761.19', 'cc7761.1', '1cc7761.', '.1cc6661', '..1cc111', '...1111.',
  ]));
  b.sprite(2, sym([
    '........', '.......1', '......18', '.....187', '.....187', '....1877', '....1877', '1...187a',
    '61..1811', '761.1119', '7761.119', 'c7761.19', 'cc7761.1', '1cc6661.', '.1cc1111', '..1111..',
  ]));
  b.sprite(6, [ '........', '..1bb1..', '..1ba1..', '...1b1..', '...11...', '........', '........', '........' ]);
  b.sprite(7, [ '........', '..1aa1..', '..1bb1..', '...bb...', '...1b...', '....1...', '........', '........' ]);
  // ---- bullets ----
  b.sprite(8, ['........', '...11...', '..1991..', '..1881..', '..1881..', '...11...', '........', '........']);
  b.sprite(9, ['........', '........', '...11...', '..1bb1..', '..1bb1..', '...11...', '........', '........']);
  b.sprite(10, ['..1111..', '.1cbbc1.', '1cbb9bc1', '1cb99bc1', '1cbbbbc1', '.1cbbc1.', '..1111..', '........']);
  b.sprite(11, ['..1111..', '.1ddddc1', '1dd99ddc', '1d999ddc', '1dddddcc', '.1ddcc1.', '..1111..', '........']);

  // ---- power-up orbs: letter glyphs inside a round capsule ----
  const orb = (bg, glyph) => {
    const base = ['..1111..', '.1xxxx1.', '1xxxxxx1', '1xxxxxx1', '1xxxxxx1', '1xxxxxx1', '.1xxxx1.', '..1111..'].map((r) => r.replace(/x/g, bg));
    glyph.forEach((gr, j) => {
      const r = [...base[2 + j]];
      [...gr].forEach((ch, i) => { if (ch === '#') r[3 + i - 1] = '1'; });
      base[2 + j] = r.join('');
    });
    return base;
  };
  b.sprite(12, orb('5', ['#.#', '#.#', '###', '###', '#.#']));   // W  weapon
  b.sprite(13, orb('7', ['###', '#..', '###', '..#', '###']));   // S  shield
  b.sprite(14, orb('a', ['##.', '#.#', '##.', '#.#', '##.']));   // B  bomb
  b.sprite(15, orb('d', ['#.#', '###', '###', '.#.', '...']));   // heart (1up)
  // hud icons
  b.sprite(20, ['.cc..cc.', 'cdcccccc', 'cccccccc', 'cccccccc', '.cccccc.', '..cccc..', '...cc...', '........']);
  b.sprite(21, ['....ba..', '...1....', '..1ff1..', '.1f9ff1.', '.1ffff1.', '.1ffff1.', '..1111..', '........']);

  // ---- 8x8 enemies ----
  b.sprite(32, ['........', '..1111..', '.178871.', '17899871', '1c1cc1c1', '.111111.', '..c..c..', '........']);
  b.sprite(33, ['........', '..1111..', '.178871.', '17899871', '1c1cc1c1', '.111111.', '.c....c.', '........']);
  b.sprite(34, sym(['1...', '1d..', '.1d1', '.1d9', '..19', '...1', '....', '....']));
  b.sprite(35, sym(['....', '....', '..11', '.1d9', '1d89', '1d81', '.111', '....']));
  b.sprite(36, ['.1....1.', '1a1..1a1', '1a1551a1', '.155551.', '..1551..', '..1cc1..', '...11...', '........']);
  b.sprite(37, ['.1....1.', '1a1..1a1', '1a1551a1', '.155551.', '..1551..', '..1bb1..', '...bb...', '...1....']);
  b.sprite(38, ['...11...', '.1.ff.1.', '..ffff..', '1ffc9ff1', '1ffffff1', '..ffff..', '.1.ff.1.', '...11...']);
  b.sprite(39, ['...11...', '.1.ff.1.', '..ffff..', '1ff9cff1', '1ffffff1', '..ffff..', '.1.ff.1.', '...11...']);

  // ---- 16x16 enemies ----
  const crystal = (hi, lo) => {
    const top = ['.......1', '......18', '.....189', '....1897', '...18977', '..189777', '.18977' + hi + lo, '189777' + lo + hi];
    return sym([...top, ...top.slice().reverse()]);
  };
  b.sprite(48, crystal('b', 'c'));
  b.sprite(50, crystal('a', 'b'));
  const cruiser = (l) => sym([
    '......11', '.....1d2', '1...1d22', '21.1d222', '221d2222', '2f12cc22', 'ff1222' + l + 'b', 'f1122cc' + l,
    '1.1d2222', '..12ff22', '..1f1222', '..1c11d2', '..1cc1.1', '..1bb1..', '...11...', '........',
  ]);
  b.sprite(52, cruiser('c'));
  b.sprite(54, cruiser('a'));

  // ---- bosses (32x24), drawn procedurally ----
  const boss1 = (eye) => {
    const c = canvas(32, 24);
    c.mirrorRect(1, 12, 5, 10, 'f').mirrorRect(2, 13, 2, 8, '9');       // cannon pods
    c.mirrorRect(2, 20, 3, 3, 'b');
    c.ell(16, 11, 15, 10, '6').ell(16, 10, 14, 8, '7').ell(15, 8, 11, 5, '8').ell(13, 6, 6, 2, '9');
    c.ell(16, 15, 9, 6, '1').ell(16, 15, 8, 5, 'f').ell(16, 15, 6, 4, '1').ell(16, 15, 5, 3, eye).ell(15, 14, 2, 1, '9');
    for (const x of [6, 9, 23, 26]) c.rect(x, 4, 1, 3, '9');
    c.mirrorRect(7, 19, 2, 3, '8');
    return c.outline().rows();
  };
  b.sprite(128, boss1('c'));
  const boss2 = () => {
    const c = canvas(32, 24);
    c.mirrorEll(8, 8, 8, 7, '2').mirrorEll(8, 8, 6, 5, 'd').mirrorEll(10, 17, 6, 5, '2').mirrorEll(10, 17, 4, 3, 'd');
    c.mirrorEll(7, 7, 2, 2, '5').mirrorEll(11, 10, 1.5, 1.5, '4').mirrorEll(9, 16, 2, 1.5, '5').mirrorEll(5, 11, 1.5, 1.5, '8');
    c.ell(16, 12, 3.5, 10, '2').ell(16, 12, 2.5, 9, 'd').ell(16, 6, 4, 4, '2').ell(16, 6, 3, 3, 'd');
    c.rect(14, 5, 1, 2, 'c').rect(17, 5, 1, 2, 'c').rect(15, 11, 2, 7, '2').rect(15, 20, 2, 2, 'b');
    c.rect(12, 0, 1, 2, '2').rect(19, 0, 1, 2, '2').set(11, 0, 'a').set(20, 0, 'a');
    return c.outline().rows();
  };
  b.sprite(132, boss2());
  // ---- SFX ----
  const S = (n, o) => b.sfx(n, o);
  S(0, { speed: 1, notes: ['A-5,4,3', 'F-5,4,3', 'D-5,4,2', 'A-4,4,2', 'F-4,4,1'] });
  S(1, { speed: 1, notes: ['C-5,6,4', 'G-4,6,3', 'C-4,6,2'] });
  S(2, { speed: 3, notes: ['G-3,6,7', 'E-3,6,7', 'C-3,6,6', 'A-2,6,5', 'F-2,6,5', 'D-2,6,4', 'C-2,6,3', 'C-2,6,2', 'C-2,6,1'] });
  S(3, { speed: 4, notes: ['C-4,6,7', 'A-3,6,7', 'F-3,6,7', 'D-3,6,7', 'C-3,6,6', 'A-2,6,6', 'F-2,6,6', 'D-2,6,5', 'C-2,6,5', 'C-2,6,4', 'C-2,6,4', 'C-2,6,3', 'C-2,6,2', 'C-2,6,2', 'C-2,6,1'] });
  S(4, { speed: 3, wave: 3, vol: 4, notes: ['C-4', 'E-4', 'G-4', 'C-5', 'E-5', 'G-5', 'C-6,3,4,5'] });
  S(5, { speed: 3, notes: ['C-4,6,7', 'G-3,2,7,3', 'E-3,6,7', 'C-3,2,6,3', 'A-2,6,6', 'F-2,2,5,3', 'D-2,6,4', 'C-2,6,3', 'C-2,6,2', 'C-2,6,1'] });
  const bomb = [];
  for (let i = 0; i < 14; i++) bomb.push([i * 2, 2, 6, 1]);
  for (let i = 0; i < 16; i++) bomb.push([20 - i, 6, 7 - Math.floor(i / 3), 0]);
  S(6, { speed: 4, notes: bomb });
  S(7, { speed: 3, wave: 3, vol: 4, notes: ['C-4', 'G-4', 'C-5', 'E-5', 'G-5,3,5,5'] });
  S(8, { speed: 8, wave: 3, vol: 5, notes: ['A-3', '--', 'A-3', '--', 'E-3', '--', 'E-3', '--', 'A-3', '--', 'A-3', '--', 'E-3', '--', 'E-3', '--'] });
  S(9, { speed: 10, wave: 1, vol: 6, notes: ['G-3', 'G-3', 'E-3', 'E-3', 'C-3', 'C-3', 'G-2,1,6,5', 'G-2,1,5,5', 'C-2,1,4,5'] });
  S(10, { speed: 5, wave: 7, vol: 5, notes: ['C-4', 'E-4', 'G-4', 'C-5', '--', 'G-4', 'C-5', 'E-5', 'G-5', '--', 'E-5', 'G-5', 'C-6,7,5,5'] });
  S(11, { speed: 1, notes: ['E-5,5,3', 'C-5,5,2', 'A-4,5,2', 'F-4,5,1'] });
  S(12, { speed: 2, wave: 0, vol: 5, notes: ['C-4', 'G-4,0,5,1', 'C-5,0,5,1', 'G-5,0,5,1', 'C-6,0,4,5'] });
  S(13, { speed: 3, wave: 3, vol: 4, notes: ['C-5', 'E-5', 'G-5', 'C-6', '--', 'G-5', 'C-6', 'E-6', 'G-6,3,4,5'] });
  S(14, { speed: 4, wave: 3, vol: 4, notes: ['G-4', 'B-4', 'D-5', 'G-5', '--', 'D-5', 'G-5,3,4,5'] });
  const bx = [];
  for (let i = 0; i < 32; i++) bx.push(i % 2 ? ['C-2', 0, 7, 0] : [['C-3', 'G-2', 'E-3', 'C-2'][(i >> 1) % 4].length ? 12 - (i >> 2) : 0, 6, 7 - Math.floor(i / 5), 0]);
  S(15, { speed: 5, notes: bx });

  // ---- instruments ----
  b.instrument(0, { name: 'bass', wave: 2, vol: 14, a: 0, d: 4, s: 6, r: 3 });
  b.instrument(1, { name: 'arp', wave: 4, vol: 9, a: 0, d: 3, s: 2, r: 2 });
  b.instrument(2, { name: 'lead', wave: 4, vol: 11, a: 0, d: 5, s: 8, r: 4, vib: 3 });
  b.instrument(3, { name: 'kick', wave: 6, vol: 15, a: 0, d: 6, s: 0, r: 2 });
  b.instrument(4, { name: 'snare', wave: 6, vol: 13, a: 0, d: 7, s: 0, r: 3 });
  b.instrument(5, { name: 'hat', wave: 6, vol: 9, a: 0, d: 3, s: 0, r: 1 });
  b.instrument(6, { name: 'pad', wave: 1, vol: 12, a: 8, d: 8, s: 11, r: 9 });
  b.instrument(7, { name: 'bell', wave: 0, vol: 12, a: 0, d: 8, s: 0, r: 6 });
  b.instrument(8, { name: 'bossbass', wave: 2, vol: 15, a: 0, d: 3, s: 7, r: 2 });
  b.instrument(9, { name: 'stab', wave: 5, vol: 11, a: 0, d: 5, s: 5, r: 4, vib: 2 });

  // ---- music generation ----
  const NN = ['C-', 'C#', 'D-', 'D#', 'E-', 'F-', 'F#', 'G-', 'G#', 'A-', 'A#', 'B-'];
  const nn = (p) => NN[((p % 12) + 12) % 12] + (Math.floor(p / 12) + 2); // C-2 = 0
  const P = (name, oct) => ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[name[0]] + (name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0) + (oct - 2) * 12);
  const empty = () => Array(32).fill('...');
  const QUAL = { m: [0, 3, 7, 12], M: [0, 4, 7, 12] };
  // drums for one 16-row bar
  const drumBar = (kind) => {
    const r = Array(16).fill('...');
    const K = 'C-2 3 F', Sn = 'C-4 4 D', H = (v) => 'C-6 5 ' + v;
    if (kind === 'main') {
      [[0, K], [2, H('8')], [4, Sn], [6, H('8')], [8, K], [10, K], [12, Sn], [14, H('8')], [15, H('4')]].forEach(([i, c]) => (r[i] = c));
    } else if (kind === 'boss') {
      [[0, K], [2, H('9')], [3, H('5')], [4, Sn], [6, H('9')], [7, K], [8, K], [10, H('9')], [12, Sn], [13, H('6')], [14, Sn], [15, H('9')]].forEach(([i, c]) => (r[i] = c));
    } else {
      [[0, H('5')], [4, H('3')], [8, H('5')], [12, H('3')]].forEach(([i, c]) => (r[i] = c));
    }
    return r;
  };
  // lead melodies: [row, note, length] per pattern (rows 0-31)
  const lead = (events, tr) => {
    const r = empty();
    events.forEach(([row, name, len]) => {
      const m = /^([A-G]#?)-?(\d)$/.exec(name);
      const p = P(m[1], +m[2]) + tr;
      r[row] = nn(p) + ' 2 B';
      if (row + len < 32) r[row + len] = 'OFF';
    });
    return r;
  };
  const MEL = [
    [[0, 'A4', 3], [4, 'C5', 2], [6, 'E5', 2], [8, 'E5', 2], [10, 'D5', 2], [12, 'C5', 4], [16, 'A4', 3], [20, 'C5', 2], [22, 'F5', 2], [24, 'E5', 4], [28, 'C5', 2], [30, 'A4', 2]],
    [[0, 'G4', 3], [4, 'C5', 2], [6, 'E5', 2], [8, 'G5', 4], [12, 'E5', 2], [14, 'C5', 2], [16, 'B4', 3], [20, 'D5', 2], [22, 'G5', 2], [24, 'D5', 4], [28, 'B4', 2], [30, 'A4', 2]],
    [[0, 'A5', 6], [8, 'G5', 2], [10, 'E5', 2], [12, 'C5', 4], [16, 'C5', 2], [18, 'F5', 6], [24, 'E5', 2], [26, 'D5', 2], [28, 'C5', 4]],
    [[0, 'E5', 2], [2, 'G5', 4], [8, 'E5', 2], [10, 'C5', 2], [12, 'E5', 4], [16, 'D5', 2], [18, 'G5', 6], [24, 'F5', 2], [26, 'D5', 2], [28, 'B4', 4]],
  ];
  // main action patterns: 2 bars each, chords in A minor (transposed by tr)
  const PROG = [[['A', 'm'], ['F', 'M']], [['C', 'M'], ['G', 'M']], [['A', 'm'], ['F', 'M']], [['C', 'M'], ['G', 'M']]];
  const mainPat = (idx, tr, speed) => {
    const bass = [], arp = [], dr = [];
    PROG[idx].forEach(([root, q]) => {
      const rp = P(root, root === 'A' || root === 'F' ? 2 : 3) + tr; // bass root
      const root3 = rp >= 21 ? rp - 12 : rp;
      const rr = root3 < 7 ? root3 + 12 : root3;
      for (let i = 0; i < 16; i++) {
        if (i % 2) bass.push('...');
        else bass.push(nn(rr + ([0, 0, 12, 0, 0, 0, 12, 7][i / 2])) + (i === 0 ? ' 0 F' : ' 0 D'));
      }
      const ch = QUAL[q];
      const base = rr + 24;
      const seq = [0, 1, 2, 3, 2, 1, 2, 1];
      for (let i = 0; i < 16; i++) arp.push(nn(base + ch[seq[i % 8]]) + (i === 0 ? ' 1 9' : ' 1 7'));
      dr.push(...drumBar('main'));
    });
    const mel = idx >= 2 ? lead(MEL[idx], tr) : lead(idx === 0 && false ? [] : MEL[idx], tr);
    // first two patterns: sparse lead (only second bar)
    const l = idx < 2 ? mel.map((c, i) => (i < 16 && idx === 0 ? '...' : c)) : mel;
    return { speed, len: 32, ch: [bass, l, arp, dr] };
  };
  for (let i = 0; i < 4; i++) b.pattern(i, mainPat(i, 0, 13));
  for (let i = 0; i < 4; i++) b.pattern(8 + i, mainPat(i, 5, 12));
  // boss patterns: E minor gallop
  const bossPat = (chords, mel, speed) => {
    const bass = [], arp = [], dr = [], st = empty();
    chords.forEach(([root, q, oct], bi) => {
      const rp = P(root, oct);
      for (let i = 0; i < 16; i++) bass.push(nn(rp + (i % 4 === 2 ? 12 : 0)) + (i % 8 === 0 ? ' 8 F' : ' 8 C'));
      const ch = q === 'm' ? [0, 3, 7, 12] : [0, 4, 7, 12];
      for (let i = 0; i < 16; i++) arp.push(i % 2 ? '...' : nn(rp + 24 + ch[[0, 2, 1, 3, 2, 3, 1, 2][(i / 2) | 0]]) + ' 1 8');
      dr.push(...drumBar('boss'));
      mel[bi].forEach(([row, name, len]) => {
        const m = /^([A-G]#?)(\d)$/.exec(name);
        st[bi * 16 + row] = nn(P(m[1], +m[2])) + ' 9 B';
        if (row + len < 16) st[bi * 16 + row + len] = 'OFF';
      });
    });
    return { speed, len: 32, ch: [bass, st, arp, dr] };
  };
  b.pattern(4, bossPat([['E', 'm', 2], ['C', 'M', 3]], [[[0, 'E5', 3], [3, 'G5', 3], [6, 'B5', 2], [8, 'A5', 3], [11, 'G5', 2], [13, 'E5', 3]], [[0, 'G5', 3], [3, 'E5', 3], [6, 'C5', 2], [8, 'D5', 3], [11, 'E5', 2], [13, 'G5', 3]]], 11));
  b.pattern(5, bossPat([['A', 'm', 2], ['B', 'M', 2]], [[[0, 'A5', 3], [3, 'C5', 3], [6, 'E5', 2], [8, 'A5', 4], [12, 'G5', 2], [14, 'E5', 2]], [[0, 'B5', 3], [3, 'F#5', 3], [6, 'D#5', 2], [8, 'F#5', 4], [12, 'D#5', 2], [14, 'B4', 2]]], 11));
  // calm title / ending patterns
  const calm = (chords, mel) => {
    const pad1 = empty(), pad2 = empty(), bell = empty(), hat = empty();
    chords.forEach(([root, q], bi) => {
      const rp = P(root, 3), ch = QUAL[q];
      pad1[bi * 16] = nn(rp) + ' 6 B';
      pad2[bi * 16] = nn(rp + ch[1] + 12) + ' 6 8';
      pad2[bi * 16 + 8] = nn(rp + ch[2] + 12) + ' 6 8';
      for (let i = 0; i < 16; i += 2) bell[bi * 16 + i] = nn(rp + 24 + ch[[0, 1, 2, 3, 2, 1, 3, 2][(i / 2) | 0]]) + ' 7 8';
      for (let i = 0; i < 16; i += 4) hat[bi * 16 + i] = 'C-6 5 ' + (i % 8 ? '3' : '5');
    });
    const ld = empty();
    mel.forEach(([row, name, len]) => {
      const m = /^([A-G]#?)(\d)$/.exec(name);
      ld[row] = nn(P(m[1], +m[2])) + ' 7 F';
    });
    return { speed: 15, len: 32, ch: [pad1, ld, pad2.map((c, i) => (bell[i] !== '...' ? bell[i] : c)), hat] };
  };
  b.pattern(6, calm([['A', 'm'], ['F', 'M']], [[0, 'E5', 0], [8, 'C5', 0], [16, 'A4', 0], [24, 'C5', 0]]));
  b.pattern(7, calm([['C', 'M'], ['G', 'M']], [[0, 'G5', 0], [8, 'E5', 0], [16, 'D5', 0], [24, 'B4', 0]]));
  // order: calm(0-1) boss(2-5) main2(6-9) main1(10-13), loop back to main1
  b.order([6, 7, 4, 5, 4, 5, 8, 9, 10, 11, 0, 1, 2, 3], 10);
  // louder mix: boost every sfx step volume a little (max 7)
  b.cart.sfx.forEach((sx) => { for (let i = 0; i < 32; i++) { const v = sx.steps[i * 4 + 2]; if (v > 0) sx.steps[i * 4 + 2] = Math.min(7, Math.ceil(v * 1.4)); } });
  return b.build();
}
