import { CartBuilder } from '../lib/builder.js';

// Levels were generated/validated with a BFS solver (scratch/puzzle_solver.mjs); par = optimal move count.
// Legend: # rock, ~ water, . ice, o snow drift (stops you), f fish, x cracked ice (breaks after you leave), P start, E exit.
const LEVELS = [
  { par: 3, rows: ["#######", "#P...f#", "#.###.#", "#E....#", "#######"] },
  { par: 4, rows: ["~#~~#~~#", "#..f#..#", "#P...#.~", "~.#....#", "#E..#..~", "#..#...~", "~#~#~~#~"] },
  { par: 6, rows: ["##~~###~#", "#..#....~", "~...#...#", "~..#....~", "~.##...##", "#f..P.#f#", "~....E..#", "######~~~"] },
  { par: 7, rows: ["~~~#~###~", "#...P.f.#", "~o#.....~", "~#....f.#", "##..#...#", "~......##", "#.#.....#", "#..#E...~", "#~#~~####"] },
  { par: 8, rows: ["~~~~~~~~~~", "~#......#~", "~.f..#..f~", "~..#...#.~", "~.#...E..~", "~...#..#.~", "~P.....f.~", "~#......#~", "~~~~~~~~~~"] },
  { par: 10, rows: ["#~~~#####~", "~.o##.##.#", "##.....f.#", "#..o...f.#", "~.E#.....~", "~......#.#", "~.....#.P~", "#........~", "~#~###~~#~"] },
  { par: 12, rows: ["~~~~~~###~", "~#..P.#.f#", "###....E.#", "#...#...#~", "#.#......#", "~...f.o#.~", "~..#.....~", "~....f.o.~", "#~~###~#~#"] },
  { par: 14, rows: ["~~~#~~~#~~~", "#o..###.o.~", "~...#.....~", "#....f#...~", "##....#E##~", "~ff.......~", "#....#....#", "#...#P....#", "###~~~#~~~#"] },
  { par: 8, rows: ["####~#~~~~", "~.P..f...#", "~......#.~", "#.....#x.#", "#.E...##.~", "~x##f....#", "#.......##", "~.......##", "~#~####~~#"] },
  { par: 9, rows: ["~#~~#~~~~~", "~..x..#.f~", "~.x#x.#..#", "#.......##", "#.....P.E~", "~f.....o.#", "~..#..##.~", "#.....#..#", "#....##..~", "#####~~###"] },
  { par: 14, rows: ["~###~~~~~##", "##........~", "#.x.#..#..#", "#.o#.#.##.~", "~.#...x...~", "~..o....f.~", "~.f.f.....~", "~...#..PE#~", "#...#x...##", "#~~#####~#~"] },
  { par: 13, rows: ["~##~##~##~~", "#..#..x.#.~", "~.o#......#", "~..#.#....#", "~E.x...#.##", "~..P.f#...~", "#......#.##", "#.f...#..f~", "#x.o....#.#", "~~~##~#~#~~"] },
  { par: 17, rows: ["#~#~#~~~#~##", "~..f#.#x.xf~", "~.....#f...~", "#..#....#..#", "#.o..##....~", "#....#.#.#.~", "###.fo.....~", "~..#x.P....#", "~##E..#..o.~", "~####~~####~"] },
  { par: 18, rows: ["###~~#~#~~#~", "~.f#E##....#", "~......#.#.~", "#..#f##o.P.~", "~.##.##....~", "#...f......~", "#..x..#....#", "#.x#.o....##", "~x...#....f~", "~....o.x#.#~", "~###~~######"] },
  { par: 22, rows: ["~#~##~~#~#~~#", "~......#.#..~", "~.....#.#.P.#", "~...#..#....~", "#.##.#..f#x.#", "~....f..#.##~", "~.#..f.oE#..~", "~.##...#....~", "~of..#o..x.f~", "#......xx...#", "~#~#~###~~###"] },
];

export function buildPuzzle() {
  const b = new CartBuilder({ title: 'Glacier Glide', author: 'Penguin Suite', description: 'Slide across the ice, gather fish, find the exit hole.' });
  const luaLevels = 'LEVELS = {\n' + LEVELS.map((l) => '  { par = ' + l.par + ', rows = { ' + l.rows.map((r) => JSON.stringify(r)).join(', ') + ' } },').join('\n') + '\n}\n';
  b.code(String.raw`
-- GLACIER GLIDE : sliding-ice puzzle.  Arrows slide, B undo, START restart, A confirm.
--LEVELS--

state = "title"
T = 0
DX = { [0] = 0, 1, 0, -1 }  -- 0 up, 1 right, 2 down, 3 left
DY = { [0] = -1, 0, 1, 0 }
NL = #LEVELS
unlocked = 1
shake = 0
fx = {}
sel = 1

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
  text(s, x + 1, y + 1, sh or 1)
  return text(s, x, y, c)
end
function ctext(s, y, c, sh) shtext(s, 64 - textw(s) // 2, y, c, sh) end
function snd(n, ch) sfx(n, ch or 3) end

function savedata()
  local st = 0
  for i = 1, NL do
    local b = dget(10 + i)
    b = flr(b) best[i] = b
    if b > 0 then st = st + starsfor(i, b) end
  end
  totalstars = st
  unlocked = max(1, flr(dget(0)))
end
function starsfor(i, moves)
  if moves <= 0 then return 0 end
  local p = LEVELS[i].par
  if moves <= p then return 3 elseif moves <= p + 3 then return 2 end
  return 1
end

---------------------------------------------------------------- particles
function spark(x, y, vx, vy, life, c, g)
  if #fx > 200 then return end
  fx[#fx + 1] = { x = x, y = y, vx = vx, vy = vy, life = life, max = life, c = c, g = g or 0 }
end
function puff(x, y, n, c)
  for i = 1, n do
    local a = rnd(6.28)
    spark(x, y, cos(a) * (0.3 + rnd(0.8)), sin(a) * (0.3 + rnd(0.8)) - 0.2, 14 + rndi(0, 12), c or 9, 0.02)
  end
end
function fx_update()
  for i = #fx, 1, -1 do
    local p = fx[i]
    p.life = p.life - 1
    p.x = p.x + p.vx p.y = p.y + p.vy p.vy = p.vy + p.g
    p.vx = p.vx * 0.97
    if p.life <= 0 then table.remove(fx, i) end
  end
end
function fx_draw()
  for _, p in ipairs(fx) do
    local f = p.life / p.max
    if p.ring then circ(p.x, p.y, p.ring * (1 - f) + 1, f > 0.5 and 9 or 8)
    else
      px(p.x, p.y, f > 0.4 and p.c or 8)
      if f > 0.7 then px(p.x + 1, p.y, p.c) end
    end
  end
end
function ring(x, y, r, life)
  fx[#fx + 1] = { x = x, y = y, vx = 0, vy = 0, g = 0, life = life or 16, max = life or 16, ring = r or 8, c = 9 }
end

---------------------------------------------------------------- level logic
function cell(x, y)
  if x < 1 or y < 1 or x > W or y > H then return "#" end
  return G[y][x]
end
function loadlevel(n)
  lv = n
  local L = LEVELS[n]
  H = #L.rows W = #L.rows[1]
  G = {}
  fishleft = 0 fishtotal = 0
  for y = 1, H do
    G[y] = {}
    for x = 1, W do
      local c = L.rows[y]:sub(x, x)
      if c == "P" then sx, sy = x, y c = "."
      elseif c == "E" then ex, ey = x, y c = "."
      elseif c == "f" then fishtotal = fishtotal + 1 end
      G[y][x] = c
    end
  end
  fishleft = fishtotal
  gx, gy = sx, sy
  moves = 0 undo = {} mv = nil buf = nil winanim = nil
  ox = (128 - W * 8) // 2
  oy = 14 + (102 - H * 8) // 2
  face = 0 idle = 0 fx = {}
  state = "play"
  ct = 0
end
function snapshot()
  local g = {}
  for y = 1, H do g[y] = {} for x = 1, W do g[y][x] = G[y][x] end end
  return { g = g, x = gx, y = gy, moves = moves, fl = fishleft }
end
function restore(s)
  for y = 1, H do for x = 1, W do G[y][x] = s.g[y][x] end end
  gx, gy, moves, fishleft = s.x, s.y, s.moves, s.fl
end
-- plan a slide in direction d; returns list of steps (empty if blocked)
function plan(d)
  local dx, dy = DX[d], DY[d]
  local x, y = gx, gy
  local path = {}
  local fl = fishleft
  while true do
    local nx, ny = x + dx, y + dy
    local c = cell(nx, ny)
    if c == "#" or c == "~" then break end
    local st = { x = nx, y = ny }
    if cell(x, y) == "x" then st.leave = { x, y } end
    path[#path + 1] = st
    x, y = nx, ny
    if c == "f" then st.fish = true fl = fl - 1 end
    if x == ex and y == ey and fl == 0 then st.win = true break end
    if c == "o" then break end
  end
  return path
end
function trymove(d)
  if mv or winanim or state ~= "play" then return false end
  local path = plan(d)
  face = d
  if #path == 0 then
    snd(7) shake = 1
    bump = 6 bumpd = d
    return false
  end
  undo[#undo + 1] = snapshot()
  moves = moves + 1
  mv = { path = path, i = 1, prog = 0, spd = 0.9, d = d }
  snd(0)
  return true
end
function doundo()
  if mv or winanim or #undo == 0 then return end
  restore(table.remove(undo))
  snd(5, 2) puff(ox + gx * 8 - 4, oy + gy * 8 - 4, 8, 7)
  face = 0
end
function arrive(st)
  gx, gy = st.x, st.y
  local px_, py_ = ox + gx * 8 - 4, oy + gy * 8 - 4
  if st.leave then
    local lx, ly = st.leave[1], st.leave[2]
    G[ly][lx] = "~"
    snd(4, 2) shake = max(shake, 1.5)
    for i = 1, 10 do spark(ox + lx * 8 - 4, oy + ly * 8 - 4, rnd(2) - 1, rnd(2) - 1.5, 20, 8, 0.1) end
    puff(ox + lx * 8 - 4, oy + ly * 8 - 4, 4, 7)
  end
  if st.fish then
    G[gy][gx] = "."
    fishleft = fishleft - 1
    snd(1, 2)
    for i = 1, 10 do local a = rnd(6.28) spark(px_, py_, cos(a) * 1.3, sin(a) * 1.3, 18, ({ 10, 9, 11 })[rndi(1, 3)]) end
    ring(px_, py_, 9, 14)
    if fishleft == 0 then ptext = 90 end
  end
  if st.win then
    winanim = { t = 0, x = px_, y = py_ }
    snd(10, 2) shake = 1
    ring(px_, py_, 12, 20)
  end
end
function finish_move()
  local d = mv.d
  local nx, ny = gx + DX[d], gy + DY[d]
  local c = cell(nx, ny)
  local px_, py_ = ox + gx * 8 - 4, oy + gy * 8 - 4
  if c == "#" or c == "~" then
    snd(2) shake = 2.5
    for i = 1, 8 do spark(px_ + DX[d] * 4, py_ + DY[d] * 4, rnd(1.2) - 0.6 + DX[d] * -0.3, rnd(1.2) - 0.9, 16, 9, 0.05) end
  else
    snd(3)
    puff(px_, py_, 10, 9)
  end
  mv = nil
  if buf then local b = buf buf = nil trymove(b) end
end
function level_update()
  if mv then
    local m = mv
    m.spd = min(m.spd + 0.18, 3.3)
    m.prog = m.prog + m.spd
    local d = m.d
    if T % 2 == 0 then
      local cx = ox + gx * 8 - 4 + DX[d] * m.prog
      local cy = oy + gy * 8 - 4 + DY[d] * m.prog
      spark(cx - DX[d] * 3 + rnd(2) - 1, cy - DY[d] * 3 + rnd(2) - 1, -DX[d] * 0.3, -DY[d] * 0.3 - 0.1, 12, rndi(0, 1) == 0 and 9 or 8, 0.01)
    end
    while mv and m.prog >= 8 do
      m.prog = m.prog - 8
      arrive(m.path[m.i])
      m.i = m.i + 1
      if winanim then mv = nil break end
      if m.i > #m.path then
        m.prog = 0
        finish_move()
        break
      end
    end
    if btnp(LEFT) then buf = 3 elseif btnp(RIGHT) then buf = 1 elseif btnp(UP) then buf = 0 elseif btnp(DOWN) then buf = 2 end
  elseif winanim then
    winanim.t = winanim.t + 1
    if winanim.t == 24 then
      snd(11, 1)
      puff(winanim.x, winanim.y, 14, 8) ring(winanim.x, winanim.y, 14, 24)
    end
    if winanim.t > 70 then levelclear() end
  else
    idle = idle + 1
    if btnp(LEFT) then trymove(3) elseif btnp(RIGHT) then trymove(1) elseif btnp(UP) then trymove(0) elseif btnp(DOWN) then trymove(2) end
    if btnp(BTN_B) then doundo() end
    if btnp(BTN_A) then state = "select" sel = lv snd(5, 2) end
  end
  if btnp(START) and not winanim then
    local keep = lv
    loadlevel(keep) snd(6, 2)
  end
  if bump and bump > 0 then bump = bump - 1 end
  if ptext and ptext > 0 then ptext = ptext - 1 end
end
function levelclear()
  state = "clear" ct = 0
  local prev = best[lv]
  newbest = (prev == 0 or moves < prev)
  if newbest then best[lv] = moves dset(10 + lv, moves) end
  local st = 0
  totalstars = 0
  for i = 1, NL do totalstars = totalstars + starsfor(i, best[i]) end
  earned = starsfor(lv, moves)
  if lv + 1 > unlocked and lv < NL then unlocked = lv + 1 dset(0, unlocked) end
  if lv == NL then dset(0, max(unlocked, NL)) end
  shownstars = 0
end

---------------------------------------------------------------- drawing
function water_bg()
  rectf(0, 0, 128, 128, 6)
  for i = 0, 23 do
    local x = (i * 37 + T * 0.15 * (1 + i % 3)) % 140 - 6
    local y = (i * 29) % 128
    local w = 3 + i % 4
    line(x, y, x + w, y, 7)
  end
end
function tile(c, x, y, gxx, gyy)
  if c == "~" then spr(19 + (T // 30 + gxx + gyy) % 2, x, y)
  elseif c == "#" then spr(18, x, y)
  else
    spr(16 + (gxx * 7 + gyy * 3) % 2, x, y)
    if c == "o" then spr(21, x, y)
    elseif c == "x" then spr(26, x, y)
    end
  end
end
function draw_level(ghost)
  water_bg()
  -- soft island shadow
  for y = 1, H do for x = 1, W do
    local c = G[y][x]
    local sx, sy = ox + (x - 1) * 8, oy + (y - 1) * 8
    tile(c, sx, sy, x, y)
  end end
  -- exit
  local exx, exy = ox + (ex - 1) * 8, oy + (ey - 1) * 8
  if fishleft == 0 then
    spr(24, exx, exy)
    circ(exx + 3.5, exy + 3.5, 5 + sin(T * 0.1) * 1, 9)
  else
    spr(25, exx, exy)
  end
  -- fish
  for y = 1, H do for x = 1, W do
    if G[y][x] == "f" then
      local sx, sy = ox + (x - 1) * 8, oy + (y - 1) * 8 + sin(T * 0.08 + x * 1.3 + y) * 1.2
      spr(22, sx, sy)
      if (T + x * 7 + y * 13) % 90 < 4 then px(sx + 5, sy + 1, 9) px(sx + 4, sy + 2, 9) end
    end
  end end
end
function penguin_draw()
  local x = ox + (gx - 1) * 8
  local y = oy + (gy - 1) * 8
  if winanim then
    local t = winanim.t
    local s = max(0, 1 - t / 24)
    if t < 24 then
      local sz = 8 * s
      sspr(0, 0, 8, 8, x + 4 - sz / 2, y + 4 - sz / 2 + t * 0.2, sz, sz)
    elseif t < 28 then
      -- splash
    end
    return
  end
  if mv then
    local d = mv.d
    x = x + DX[d] * mv.prog y = y + DY[d] * mv.prog
    if d == 1 then spr(2, x, y)
    elseif d == 3 then spr(2, x, y, 1, 1, true)
    elseif d == 2 then spr(3, x, y)
    else spr(4, x, y) end
  else
    local bx, by = 0, 0
    if bump and bump > 0 then bx = DX[bumpd] * (bump > 3 and 1 or 0) by = DY[bumpd] * (bump > 3 and 1 or 0) end
    local bob = (idle // 20) % 2
    local f = (idle % 150 > 144) and 1 or 0
    if idle % 150 > 144 then f = 1 end
    -- shadow
    spr(f, x + bx, y + by - bob * 0 + 0)
  end
end
function hud()
  rectf(0, 0, 128, 11, 1)
  line(0, 11, 127, 11, 7)
  shtext("LV" .. lv, 2, 3, 9, 0)
  local par = LEVELS[lv].par
  local ms = "MOVES " .. moves .. "/" .. par
  shtext(ms, 64 - textw(ms) // 2, 3, moves > par and 11 or 10, 0)
  spr(22, 105, 2)
  local fs = (fishtotal - fishleft) .. "/" .. fishtotal
  shtext(fs, 114, 3, fishleft == 0 and 10 or 9, 0)
  rectf(0, 118, 128, 10, 1)
  line(0, 118, 127, 118, 7)
  if fishleft == 0 and not winanim and ptext and ptext > 0 and T % 16 < 11 then ctext("EXIT OPEN! GO GO GO", 121, 10, 1)
  else ctext((T // 200) % 2 == 0 and "ARROWS SLIDE   B UNDO" or "START RESTART   A MENU", 121, 15, 1) end
end
function play_draw()
  local sx, sy = 0, 0
  if shake > 0 then sx = rnd(shake * 2) - shake sy = rnd(shake * 2) - shake end
  camera(sx, sy)
  draw_level()
  penguin_draw()
  fx_draw()
  camera()
  hud()
end

---------------------------------------------------------------- screens
function title_update()
  tt = (tt or 0) + 1
  if tt == 1 then music(0) end
  if tt % 6 == 0 then spark(rnd(130), -2, -0.3, 0.5 + rnd(0.5), 200, 9, 0) end
  if btnp(BTN_A) or btnp(START) then snd(9, 2) state = "select" savedata() end
end
function title_draw()
  water_bg()
  -- ice floor with sliding penguin
  for x = 0, 15 do spr(16 + x % 2, x * 8, 92) spr(16 + (x + 1) % 2, x * 8, 100) end
  for x = 0, 15 do spr(19 + (T // 30 + x) % 2, x * 8, 108) spr(19 + (T // 30 + x + 1) % 2, x * 8, 116) end
  local cyc = (T % 240) / 240
  local px_ = -10 + cyc * 150
  spr(2, px_, 95)
  if T % 2 == 0 then puff(px_ - 2, 99, 1, 9) end
  spr(22, 70 + sin(T * 0.08) * 1, 94 + sin(T * 0.08) * 1)
  spr(22, 100, 102 + sin(T * 0.08 + 1))
  spr(18, 26, 92) spr(21, 110, 92)
  fx_update() fx_draw()
  local bob = sin(T * 0.04) * 2
  big("GLACIER", 64 - bigw("GLACIER", 3) // 2, 14 + bob, { 9, 9, 8, 8, 7 }, 3, 1)
  big("GLIDE", 64 - bigw("GLIDE", 3) // 2, 36 + bob, { 8, 7, 7, 6, 6 }, 3, 1)
  spr(0, 60, 62 + sin(T * 0.1) * 1.5)
  if T % 60 < 40 then ctext("PRESS A OR START", 78, 10) end
  ctext("SLIDE TO THE EXIT HOLE", 119, 15, 1)
end
function select_update()
  local c = (sel - 1) % 5
  local r = (sel - 1) // 5
  local old = sel
  if btnp(LEFT) then c = (c + 4) % 5 elseif btnp(RIGHT) then c = (c + 1) % 5 end
  if btnp(UP) then r = (r + 2) % 3 elseif btnp(DOWN) then r = (r + 1) % 3 end
  sel = r * 5 + c + 1
  if sel ~= old then snd(8, 2) end
  if btnp(BTN_A) or btnp(START) then
    if sel <= unlocked then snd(9, 2) loadlevel(sel) else snd(16, 2) shake = 1 end
  end
  if btnp(BTN_B) then state = "title" snd(5, 2) end
  if shake > 0 then shake = shake * 0.8 end
end
function select_draw()
  water_bg()
  shtext("SELECT LEVEL", 64 - textw("SELECT LEVEL") // 2, 6, 9)
  local s = "\129 " .. totalstars .. "/" .. NL * 3
  shtext(s, 64 - textw(s) // 2, 15, 10)
  for i = 1, NL do
    local c, r = (i - 1) % 5, (i - 1) // 5
    local x, y = 7 + c * 23, 28 + r * 30
    local locked = i > unlocked
    local bx = x + (sel == i and 0 or 0)
    rectf(x, y, 21, 26, locked and 1 or 8)
    rect(x, y, 21, 26, locked and 15 or 9)
    if sel == i then
      local o = 1 + sin(T * 0.2) * 1
      rect(x - o, y - o, 21 + o * 2, 26 + o * 2, 10)
    end
    local n = tostring(i)
    shtext(n, x + 10 - textw(n) // 2, y + 4, locked and 15 or 1, locked and 1 or 9)
    if locked then
      rectf(x + 7, y + 13, 7, 5, 15) rect(x + 8, y + 10, 5, 4, 15) rectf(x + 10, y + 15, 1, 2, 1)
    else
      local st = starsfor(i, best[i])
      for k = 1, 3 do sspr(k <= st and 96 or 104, 8, 8, 8, x + 2 + (k - 1) * 6, y + 17, 6, 6) end
      if best[i] > 0 then text("" .. best[i], x + 10 - textw("" .. best[i]) // 2, y + 11, 6) else text("PAR" .. LEVELS[i].par, x + 10 - textw("PAR" .. LEVELS[i].par) // 2, y + 11, 6) end
    end
  end
  ctext("A PLAY   B BACK", 118, 15)
end
function clear_update()
  ct = ct + 1
  fx_update()
  if ct % 14 == 0 and ct < 140 then
    local x, y = 20 + rnd(88), 24 + rnd(30)
    for i = 1, 8 do local a = rnd(6.28) spark(x, y, cos(a) * 1.2, sin(a) * 1.2, 24, ({ 9, 10, 8, 13 })[rndi(1, 4)], 0.02) end
  end
  if shownstars < earned and ct > 30 and (ct - 30) % 22 == 0 then
    shownstars = shownstars + 1
    snd(11 + shownstars, 1)
    ring(64 + (shownstars - 2) * 16, 62, 10, 16)
  end
  if ct > 50 + earned * 22 then
    if btnp(BTN_A) then
      if lv < NL then loadlevel(lv + 1) snd(9, 2) else state = "end" ct = 0 music(0) snd(15, 1) end
    elseif btnp(BTN_B) then loadlevel(lv) snd(6, 2)
    elseif btnp(START) then state = "select" sel = lv snd(9, 2) end
  end
end
function clear_draw()
  camera()
  draw_level()
  penguin_draw()
  fx_draw()
  rectf(14, 22, 100, 76, 1) rect(14, 22, 100, 76, 9) rect(16, 24, 96, 72, 7)
  big("LEVEL", 64 - bigw("LEVEL", 2) // 2, 28, { 9, 9, 8, 8, 7 }, 2, 0)
  ctext("CLEAR", 42, 10, 0)
  ctext("MOVES " .. moves .. "   PAR " .. LEVELS[lv].par, 52, 9, 0)
  for k = 1, 3 do
    local x = 64 + (k - 2) * 16 - 4
    if k <= shownstars then
      local pop = (ct - 30 - k * 22 > -22 and ct < 30 + k * 22 - 14) and 4 or 0
      sspr(96, 8, 8, 8, x - 4 - pop / 2, 57 - pop / 2, 16 + pop, 16 + pop)
    else sspr(104, 8, 8, 8, x - 4, 57, 16, 16) end
  end
  if newbest and ct > 40 and T % 30 < 20 then ctext("NEW BEST!", 72, 13, 0) end
  if ct > 50 + earned * 22 then
    ctext(lv < NL and "A NEXT  B RETRY" or "A FINISH  B RETRY", 82, 10, 0)
    ctext("START LEVELS", 89, 15, 0)
  end
end
function end_update()
  ct = ct + 1
  fx_update()
  if ct % 8 == 0 then
    local x, y = rnd(128), 10 + rnd(70)
    for i = 1, 10 do local a = rnd(6.28) spark(x, y, cos(a) * 1.4, sin(a) * 1.4, 28, ({ 9, 10, 8, 13, 5 })[rndi(1, 5)], 0.02) end
  end
  if ct > 60 and (btnp(BTN_A) or btnp(START)) then state = "select" sel = 1 snd(9, 2) end
end
function end_draw()
  water_bg()
  for x = 0, 15 do spr(16 + x % 2, x * 8, 96) spr(17 - x % 2, x * 8, 104) end
  fx_draw()
  big("ALL", 64 - bigw("ALL", 3) // 2, 14, { 9, 9, 8, 8, 7 }, 3, 1)
  big("CLEAR", 64 - bigw("CLEAR", 3) // 2, 34, { 10, 10, 11, 11, 12 }, 3, 1)
  local x = (T * 0.7) % 150 - 10
  spr(5, 60, 62 + sin(T * 0.2) * 2)
  ctext("STARS " .. totalstars .. "/" .. NL * 3, 78, 10)
  ctext(totalstars >= NL * 3 and "PERFECT GLIDE!" or "TRY FOR 3 STARS EACH", 88, 9)
  spr(22, 24, 98 + sin(T * 0.1)) spr(22, 96, 98 + sin(T * 0.1 + 1))
  if ct > 60 and T % 60 < 40 then ctext("PRESS A", 118, 10) end
end

---------------------------------------------------------------- main
function init()
  best = {}
  for i = 1, NL do best[i] = 0 end
  savedata()
  for _, s in ipairs({ "GLACIER", "GLIDE", "LEVEL", "ALL", "CLEAR" }) do bigprep(s) end
end
function update()
  T = T + 1
  if shake > 0 then shake = shake * 0.85 if shake < 0.2 then shake = 0 end end
  if state == "title" then title_update()
  elseif state == "select" then select_update() fx_update()
  elseif state == "play" then level_update() fx_update()
  elseif state == "clear" then clear_update()
  elseif state == "end" then end_update() end
end
function draw()
  if state == "title" then title_draw()
  elseif state == "select" then
    if shake > 0 then camera(rnd(shake * 2) - shake, 0) end
    select_draw() camera()
  elseif state == "play" then play_draw()
  elseif state == "clear" then clear_draw()
  elseif state == "end" then end_draw() end
end

`.replace('--LEVELS--', luaLevels));
    // ---- penguin (8x8) ----
  b.sprite(0, ['..1111..', '.111111.', '.191191.', '.11aa11.', '.199991.', '11999911', '.199991.', '.bb..bb.']);
  b.sprite(1, ['..1111..', '.111111.', '.111111.', '.11aa11.', '.199991.', '11999911', '.199991.', '.bb..bb.']);
  b.sprite(2, ['........', '..11111.', '.1111111', '1111119a', '1999991a', '.1999991', '..11111.', '........']);
  b.sprite(3, ['..1111..', '.111111.', '11199111', '19999991', '19999991', '.199991.', '..1991..', '..b..b..']);
  b.sprite(4, ['..b..b..', '.111111.', '11111111', '12111121', '11111111', '11111111', '.111111.', '..1111..']);
  b.sprite(5, ['1.1111.1', '11111111', '11911911', '.11aa11.', '.199991.', '.199991.', '.199991.', '.bb..bb.']);
  // ---- tiles ----
  b.sprite(16, ['88888888', '89888878', '88888888', '88878888', '88888898', '88988888', '88888878', '78888888']);
  b.sprite(17, ['88888888', '88878888', '88888898', '88888888', '98888878', '88888888', '88898888', '88888888']);
  b.sprite(18, ['88111188', '81999918', '19ff9ff1', '19ffffd1', '1fffff71', '1f7fff71', '81f77718', '88111188']);
  b.sprite(19, ['66666666', '67766676', '66666666', '66667766', '66666666', '77666676', '66666666', '66776666']);
  b.sprite(20, ['66666666', '66677666', '66666666', '77666677', '66666666', '66667766', '67766666', '66666666']);
  b.sprite(21, ['88888888', '88899888', '88999988', '89999998', '99999999', '79999997', '87777778', '88888888']);
  b.sprite(22, ['........', '...11...', '.111c1.1', '1ddcc911', '1ddccc11', '.111c1.1', '...11...', '........']);
  b.sprite(24, ['88999988', '89911998', '99166199', '91677619', '91677619', '99166199', '89911998', '88999988']);
  b.sprite(25, ['88777788', '87788778', '77899877', '78988987', '78988987', '77899877', '87788778', '88777788']);
  b.sprite(26, ['88888888', '88871888', '88871788', '87718888', '88178888', '88871888', '88887188', '88888888']);
  b.sprite(28, ['...11...', '..1aa1..', '1111aa11', '1aaaaaa1', '.1aabb1.', '.1abba1.', '1aa11aa1', '.11..11.']);
  b.sprite(29, ['...11...', '..1ff1..', '1111ff11', '1ffffff1', '.1ffff1.', '.1ffff1.', '1ff11ff1', '.11..11.']);
  b.sprite(27, ['..1111..', '.188881.', '18999981', '18999981', '.188881.', '..1111..', '........', '........']);

    // ---- SFX ----
  const S = (n, o) => b.sfx(n, o);
  S(0, { speed: 3, notes: ['C-4,6,2', 'E-4,6,3', 'G-4,6,3', 'C-5,6,3', 'C-5,6,3', 'A-4,6,2', 'F-4,6,2', 'D-4,6,1'] });
  S(1, { speed: 2, notes: ['E-5,3,4', 'A-5,3,4', 'E-6,3,4', 'A-6,3,3,5'] });
  S(2, { speed: 2, notes: ['G-2,2,7', 'C-2,6,6', 'C-2,6,4', 'C-2,6,2'] });
  S(3, { speed: 2, notes: ['C-4,6,4', 'A-3,6,3', 'F-3,6,2', 'C-3,6,1'] });
  S(4, { speed: 1, notes: ['C-6,6,5', 'G-5,6,3', 'C-6,6,4', 'E-5,6,2', 'C-6,6,3', 'C-5,6,1'] });
  S(5, { speed: 2, notes: ['A-4,1,5', 'F-4,1,5', 'D-4,1,5', 'A-3,1,4'] });
  S(6, { speed: 2, notes: ['C-5,3,4', 'G-4,3,4', 'C-4,3,4'] });
  S(7, { speed: 1, notes: ['C-3,3,4', 'C-3,6,3'] });
  S(8, { speed: 1, notes: ['E-5,4,3'] });
  S(9, { speed: 2, notes: ['C-4,3,4', 'G-4,3,4', 'C-5,3,5', 'E-5,3,5', 'G-5,3,5,5'] });
  S(10, { speed: 3, notes: ['C-5,0,6,1', 'G-4,0,6,1', 'C-4,0,6,1', 'G-3,0,6,1', 'C-3,0,5', '--', 'E-5,3,4', 'C-6,3,3,5'] });
  S(11, { speed: 5, wave: 7, vol: 5, notes: ['C-4', 'E-4', 'G-4', 'C-5', '--', 'G-4', 'C-5', 'E-5', 'G-5', '--', 'E-5', 'G-5', 'C-6,7,5,5'] });
  S(12, { speed: 2, notes: ['C-6,3,4', 'E-6,3,4'] });
  S(13, { speed: 2, notes: ['E-6,3,4', 'G-6,3,4'] });
  S(14, { speed: 2, notes: ['G-6,3,4', 'C-7,3,4,5'] });
  S(15, { speed: 6, wave: 7, vol: 5, notes: ['F-4', 'A-4', 'C-5', 'F-5', '--', 'C-5', 'F-5', 'A-5', 'C-6', '--', 'A-5', 'C-6', 'F-6,7,5,5'] });
  S(16, { speed: 3, notes: ['C-3,3,4', '--', 'C-3,3,4'] });

  // ---- instruments ----
  b.instrument(0, { name: 'padlow', wave: 1, vol: 14, a: 8, d: 8, s: 11, r: 9 });
  b.instrument(1, { name: 'bell', wave: 0, vol: 15, a: 0, d: 8, s: 0, r: 6 });
  b.instrument(2, { name: 'lead', wave: 4, vol: 11, a: 1, d: 6, s: 8, r: 5, vib: 3 });
  b.instrument(3, { name: 'hat', wave: 6, vol: 7, a: 0, d: 3, s: 0, r: 1 });
  b.instrument(4, { name: 'padhi', wave: 0, vol: 12, a: 9, d: 8, s: 11, r: 10 });
  b.instrument(5, { name: 'pluckbass', wave: 1, vol: 12, a: 0, d: 6, s: 4, r: 4 });

  // ---- music: relaxed F major, 5 patterns ----
  const NN = ['C-', 'C#', 'D-', 'D#', 'E-', 'F-', 'F#', 'G-', 'G#', 'A-', 'A#', 'B-'];
  const nn = (p) => NN[((p % 12) + 12) % 12] + (Math.floor(p / 12) + 2);
  const Pn = (name, oct) => ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[name[0]] + (name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0) + (oct - 2) * 12);
  const Q = { M: [0, 4, 7, 12], m: [0, 3, 7, 12] };
  const empty = () => Array(32).fill('...');
  const calm = (chords, mel, hats) => {
    const padA = empty(), padB = empty(), arp = empty(), hat = empty(), ld = empty();
    chords.forEach(([root, q], bi) => {
      const rp = Pn(root, 3), ch = Q[q];
      padA[bi * 16] = nn(rp - 12 + (rp - 12 < 0 ? 12 : 0)) + ' 5 C';
      padA[bi * 16 + 8] = nn(rp - 12 + (rp - 12 < 0 ? 12 : 0) + 7) + ' 5 9';
      padB[bi * 16] = nn(rp + ch[1] + 12) + ' 4 8';
      for (let i = 0; i < 16; i += 2) arp[bi * 16 + i] = nn(rp + 12 + ch[[0, 1, 2, 3, 2, 1, 2, 1][i / 2]]) + ' 1 ' + (i % 8 === 0 ? 'B' : '8');
      if (hats) for (let i = 2; i < 16; i += 4) hat[bi * 16 + i] = 'C-6 3 ' + (i % 8 === 2 ? '8' : '4');
    });
    mel.forEach(([row, name, len]) => {
      const m = /^([A-G]#?)(\d)$/.exec(name);
      ld[row] = nn(Pn(m[1], +m[2])) + ' 2 B';
      if (row + len < 32 && ld[row + len] === '...') ld[row + len] = 'OFF';
    });
    // pad channel 0 carries bass notes, channel 2 merges arp (padB used as sustained fill)
    return { speed: 16, len: 32, ch: [padA, ld, arp.map((c, i) => (c !== '...' ? c : padB[i])), hat] };
  };
  const F = ['F', 'M'], D = ['D', 'm'], Bb = ['A#', 'M'], C = ['C', 'M'];
  b.pattern(0, calm([F, D], [], false));
  b.pattern(1, calm([F, D], [[0, 'A4', 4], [4, 'C5', 2], [6, 'D5', 2], [8, 'C5', 4], [12, 'A4', 4], [16, 'D5', 4], [20, 'F5', 2], [22, 'E5', 2], [24, 'D5', 4], [28, 'A4', 4]], true));
  b.pattern(2, calm([Bb, C], [[0, 'D5', 4], [4, 'F5', 4], [8, 'D5', 2], [10, 'C5', 2], [12, 'A#4', 4], [16, 'C5', 4], [20, 'E5', 4], [24, 'G5', 6], [30, 'E5', 2]], true));
  b.pattern(3, calm([F, D], [[0, 'F5', 4], [4, 'E5', 2], [6, 'C5', 2], [8, 'A4', 4], [12, 'C5', 4], [16, 'D5', 2], [18, 'F5', 2], [20, 'A5', 4], [24, 'G5', 4], [28, 'F5', 4]], true));
  b.pattern(4, calm([Bb, C], [[0, 'D5', 4], [4, 'C5', 4], [8, 'A#4', 4], [12, 'A4', 4], [16, 'G4', 4], [20, 'C5', 4], [24, 'E5', 4], [28, 'C5', 4]], true));
  b.order([0, 1, 2, 3, 4], 1);

  b.cart.sfx.forEach((sx) => { for (let i = 0; i < 32; i++) { const v = sx.steps[i * 4 + 2]; if (v > 0) sx.steps[i * 4 + 2] = Math.min(7, Math.ceil(v * 1.4)); } });
  return b.build();
}
