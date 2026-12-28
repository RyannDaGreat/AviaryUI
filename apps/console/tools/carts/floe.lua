-- floe slide: an ice-sliding puzzle
-- slide the penguin: it only stops at rocks,
-- on snow, or at the edge of a block.
-- take every fish, then reach the igloo.
-- arrows: slide   B: undo   X: restart
-- A: start / next level
--
-- levels live in the map (open the map tab):
-- level i is the 20x14 cells at
-- ((i % 6) * 20, flr(i / 6) * 14).
-- tile flags (sprites tab) say what each tile
-- does: 0 solid, 1 stop, 2 water, 3 fish,
-- 4 exit, 5 crack, 6 block, 7 start.

ICE, SNOW, ROCK, WATER, FISH, EXIT, SPAWN, CRACK, BLOCK = 1, 2, 3, 4, 5, 6, 7, 8, 9
W, H, TOP = 20, 14, 8          -- level size in cells; the hud row on top
SPEED = 2                      -- pixels per frame while sliding
DIRS = {{-1, 0}, {1, 0}, {0, -1}, {0, 1}}
PAR = {6, 8, 9, 9, 13, 11, 13, 11, 15, 11, 15, 19}
NAMES = {"first slide", "two fish", "round trip", "soft snow", "drifts", "thin ice",
  "open water", "cracks", "brittle", "ice block", "bridges", "floe king"}
LEVELS = #PAR

function init()
  mode = "title"
  sel = 1
  t0 = 0
  flakes = {}
  for i = 1, 40 do flakes[i] = {x = rnd(160), y = rnd(120), s = 0.2 + rnd(0.5)} end
  parts = {}
  shake = 0
  music(0)
end

-- ---------- level state ----------

function load_level(n)
  lvl = n
  g = {}
  fish = 0
  local cx, cy = ((n - 1) % 6) * W, flr((n - 1) / 6) * H
  for y = 0, H - 1 do
    g[y] = {}
    for x = 0, W - 1 do
      local t = mget(cx + x, cy + y)
      if t == SPAWN then px, py, t = x, y, ICE end
      if t == FISH then fish = fish + 1 end
      g[y][x] = t
    end
  end
  facing, moves, hist = 4, 0, {}
  mover, block, dead, won = nil, nil, false, false
  wx, wy = px * 8, py * 8
  banner = 90                  -- frames the level name shows
  mode = "play"
end

function snapshot()
  local copy = {}
  for y = 0, H - 1 do
    copy[y] = {}
    for x = 0, W - 1 do copy[y][x] = g[y][x] end
  end
  return {g = copy, px = px, py = py, fish = fish, facing = facing}
end

function undo()
  if #hist == 0 then return end
  local s = table.remove(hist)
  g, px, py, fish, facing = s.g, s.px, s.py, s.fish, s.facing
  wx, wy, dead, mover, block = px * 8, py * 8, false, nil, nil
  moves = moves + 1
  sfx(8)
end

function at(x, y)
  if x < 0 or y < 0 or x >= W or y >= H then return ROCK end
  return g[y][x]
end

-- ---------- the rules (same as tools/carts/floe-rules.mjs) ----------

function stops(t)                -- can the penguin NOT enter this cell?
  return t == ROCK or t == BLOCK or (t == EXIT and fish > 0)
end

function try_move(d)
  local dx, dy = DIRS[d][1], DIRS[d][2]
  facing = d
  local first = at(px + dx, py + dy)
  if first == BLOCK then
    local nt = at(px + dx * 2, py + dy * 2)
    if nt == ICE or nt == WATER then
      hist[#hist + 1] = snapshot()
      moves = moves + 1
      g[py + dy][px + dx] = ICE
      block = {x = px + dx, y = py + dy, dx = dx, dy = dy, ox = 0}
      sfx(5)
    else
      sfx(1) shake = 3
    end
    return
  end
  if stops(first) then sfx(1) shake = 2 return end
  hist[#hist + 1] = snapshot()
  moves = moves + 1
  mover = {dx = dx, dy = dy, ox = 0}
  sfx(0)
end

-- called each time the penguin arrives in a new cell while sliding
function arrive(dx, dy)
  local lx, ly = px, py
  px, py = px + dx, py + dy
  if g[ly][lx] == CRACK then g[ly][lx] = WATER sfx(7) burst(lx * 8 + 4, ly * 8 + TOP + 4, 12, 5) end
  local t = g[py][px]
  if t == FISH then
    g[py][px] = ICE
    fish = fish - 1
    sfx(2)
    burst(px * 8 + 4, py * 8 + TOP + 4, 9, 8)
    if fish == 0 then burst_exit() end
  elseif t == WATER then
    dead = true
    mover = nil
    sfx(3)
    shake = 6
    burst(px * 8 + 4, py * 8 + TOP + 4, 12, 14)
    return
  elseif t == EXIT then
    won = true
    mover = nil
    sfx(4)
    finish_level()
    return
  end
  local nt = at(px + dx, py + dy)
  if t == SNOW or stops(nt) then mover = nil end
end

function block_arrive()
  local b = block
  b.x, b.y = b.x + b.dx, b.y + b.dy
  local nt = at(b.x + b.dx, b.y + b.dy)
  if g[b.y][b.x] == WATER then
    g[b.y][b.x] = ICE           -- sinks and fills the hole
    sfx(3)
    burst(b.x * 8 + 4, b.y * 8 + TOP + 4, 12, 10)
    block = nil
  elseif not (nt == ICE or nt == WATER) then
    g[b.y][b.x] = BLOCK
    sfx(1) shake = 2
    block = nil
  end
end

function finish_level()
  local stars = 1
  if moves <= PAR[lvl] then stars = 3 elseif moves <= PAR[lvl] + 4 then stars = 2 end
  result = stars
  if stars > recall(lvl) then store(lvl, stars) end
  if lvl + 1 > recall(0) then store(0, lvl + 1) end
  for i = 1, 30 do
    local a = rnd()
    parts[#parts + 1] = {x = px * 8 + 4, y = py * 8 + TOP, dx = cos(a) * rnd(2), dy = sin(a) * rnd(2) - 1, life = 40 + rnd(30), c = rnd({7, 10, 12, 14})}
  end
  wait = 0
end

-- ---------- effects ----------

function burst(x, y, c, n)
  for i = 1, n do
    local a = rnd()
    parts[#parts + 1] = {x = x, y = y, dx = cos(a) * rnd(1.5), dy = sin(a) * rnd(1.5) - 0.5, life = 15 + rnd(20), c = c}
  end
end

function burst_exit()
  for y = 0, H - 1 do
    for x = 0, W - 1 do
      if g[y][x] == EXIT then burst(x * 8 + 4, y * 8 + TOP + 4, 10, 16) end
    end
  end
end

function update_effects()
  for i = #parts, 1, -1 do
    local p = parts[i]
    p.x, p.y, p.dy, p.life = p.x + p.dx, p.y + p.dy, p.dy + 0.05, p.life - 1
    if p.life <= 0 then table.remove(parts, i) end
  end
  for _, f in ipairs(flakes) do
    f.y = f.y + f.s
    f.x = f.x + sin(time() * 0.3 + f.s * 7) * 0.2
    if f.y > 120 then f.y, f.x = -2, rnd(160) end
  end
  if shake > 0 then shake = shake - 1 end
end

-- ---------- update ----------

-- menus react to a fresh press only (btnp repeats while held, which would race through several screens)
now, last = {}, {}
function read_pad() for b = 0, 7 do last[b], now[b] = now[b], btn(b) end end
function pressed(b) return now[b] and not last[b] end

function update()
  read_pad()
  update_effects()
  if mode == "title" then
    if pressed(4) or pressed(5) then mode = "select" sel = mid(1, recall(0) + 1, LEVELS) sfx(6) end
  elseif mode == "select" then update_select()
  elseif mode == "play" then update_play()
  elseif mode == "end" then
    if pressed(4) then mode = "select" sfx(6) end
  end
end

function update_select()
  local open = min(recall(0) + 1, LEVELS)
  if btnp(0) then sel = max(1, sel - 1) sfx(6) end
  if btnp(1) then sel = min(open, sel + 1) sfx(6) end
  if btnp(2) then sel = max(1, sel - 4) sfx(6) end
  if btnp(3) then sel = min(open, sel + 4) sfx(6) end
  if pressed(4) then load_level(sel) end
  if pressed(5) then mode = "title" end
end

function update_play()
  if banner > 0 then banner = banner - 1 end
  if won then
    wait = wait + 1
    if wait > 30 and pressed(4) then
      if lvl < LEVELS then load_level(lvl + 1) else mode = "end" sfx(4) end
    end
    if wait > 30 and pressed(6) then load_level(lvl) end
    return
  end
  if btnp(6) then load_level(lvl) sfx(8) return end
  if btnp(5) and not mover and not block then undo() return end
  if dead then return end
  if mover then
    mover.ox = mover.ox + SPEED
    if mover.ox >= 8 then
      mover.ox = 0
      arrive(mover.dx, mover.dy)
    end
  elseif block then
    block.ox = block.ox + SPEED * 1.5
    if block.ox >= 8 then block.ox = 0 block_arrive() end
  else
    for d = 1, 4 do
      if btnp(d - 1) then try_move(d) break end
    end
  end
  if mover then wx, wy = px * 8 + mover.dx * mover.ox, py * 8 + mover.dy * mover.ox
  else wx, wy = px * 8, py * 8 end
end

-- ---------- draw ----------

function draw_level()
  local wave = flr(time() * 2)
  for y = 0, H - 1 do
    for x = 0, W - 1 do
      local t = g[y][x]
      local sx, sy = x * 8, y * 8 + TOP
      if t == WATER then spr((wave + x + y) % 2 == 0 and 4 or 10, sx, sy)
      elseif t == EXIT and fish > 0 then spr(11, sx, sy)
      elseif t == ICE then spr(((x * 7 + y * 13) % 5 == 0) and ICE or 12, sx, sy)
      elseif t == FISH then spr(12, sx, sy) spr(FISH, sx, sy + (((frame() / 8 + x) % 4 < 2) and 0 or -1))
      else spr(t, sx, sy) end
    end
  end
  if block then spr(BLOCK, block.x * 8 + block.dx * block.ox, block.y * 8 + block.dy * block.ox + TOP) end
end

function draw_penguin()
  local x, y = wx, wy + TOP
  if dead then
    spr(22, x, y)
    return
  end
  if won then spr(23, x, y - (flr(frame() / 6) % 2)) return end
  local step = mover and 1 or 0
  if facing == 1 then spr(18 + step, x, y, 1, 1, true)
  elseif facing == 2 then spr(18 + step, x, y)
  elseif facing == 3 then spr(20 + (flr(frame() / 8) % 2) * step, x, y)
  else spr(16 + (flr(frame() / 8) % 2) * step, x, y) end
end

function draw_hud()
  rectf(0, 0, 160, 8, 1)
  text(lvl .. " " .. NAMES[lvl], 2, 2, 7)
  local s = "moves " .. moves .. "/" .. PAR[lvl]
  text(s, 120 - textw(s) / 2, 2, moves <= PAR[lvl] and 6 or 9)
  spr(27, 142, 0)
  text(fish, 152, 2, fish == 0 and 11 or 10)
end

function draw_particles()
  for _, p in ipairs(parts) do pix(p.x, p.y, p.c) end
end

function draw_snow(c)
  for _, f in ipairs(flakes) do pix(f.x, f.y, c) end
end

function centred(s, y, c, scale)
  scale = scale or 1
  text(s, 80 - textw(s, scale) / 2, y, c, scale)
end

-- a stretched sprite with a one-pixel outline in colour c, so the navy penguin shows against the navy sky
function outlined_sspr(sx, sy, sw, sh, dx, dy, dw, dh, c)
  for k = 1, 15 do pal(k, c) end
  for _, o in ipairs({{-1, 0}, {1, 0}, {0, -1}, {0, 1}}) do sspr(sx, sy, sw, sh, dx + o[1], dy + o[2], dw, dh) end
  pal()
  sspr(sx, sy, sw, sh, dx, dy, dw, dh)
end

function draw_stars(n, x, y)
  for i = 1, 3 do text("\137", x + (i - 1) * 7, y, i <= n and 10 or 5) end
end

function draw_title()
  cls(1)
  -- aurora-ish sky bands
  for i = 0, 5 do
    dither(i % 2 == 0 and 0x5a5a or 0xa5a5, -1)
    ovalf(80 + sin(time() / 8 + i / 6) * 30, 34 + i * 5, 70 - i * 8, 6, i < 3 and 3 or 13)
  end
  dither()
  -- ice floor
  rectf(0, 86, 160, 34, 6)
  for x = 0, 160, 16 do line(x, 86, x - 20, 120, 7) end
  draw_snow(7)
  outlined_sspr(0, 16, 16, 16, 56, 38 + sin(time() / 2) * 2, 48, 48, 13)
  centred("FLOE SLIDE", 12, 0, 2)
  centred("FLOE SLIDE", 11, 7, 2)
  if flr(time() * 2) % 2 == 0 then centred("press \132 to start", 96, 1) end
  centred("a puzzle on thin ice", 106, 5)
end

function draw_select()
  cls(1)
  draw_snow(5)
  centred("choose a level", 6, 7)
  local open = min(recall(0) + 1, LEVELS)
  for i = 1, LEVELS do
    local col, row = (i - 1) % 4, flr((i - 1) / 4)
    local x, y = 12 + col * 36, 18 + row * 30
    local locked = i > open
    rectf(x, y, 32, 24, i == sel and 12 or (locked and 0 or 2))
    if i == sel then rect(x - 1, y - 1, 34, 26, 7) end
    if locked then text(i, x + 16 - textw(i) / 2, y + 9, 1)
    else
      text(i, x + 16 - textw(i) / 2, y + 4, i == sel and 0 or 7)
      draw_stars(recall(i), x + 6, y + 14)
    end
  end
  local name = sel <= open and NAMES[sel] or "locked"
  centred(name .. "  par " .. PAR[sel], 110, 6)
end

function draw_play()
  cls(1)
  local sx, sy = 0, 0
  if shake > 0 then sx, sy = rndi(-1, 1), rndi(-1, 1) end
  camera(sx, sy)
  draw_level()
  draw_penguin()
  draw_particles()
  camera()
  draw_hud()
  if banner > 0 and not won then
    local y = 52
    rectf(0, y - 4, 160, 18, 0) line(0, y - 5, 159, y - 5, 12) line(0, y + 14, 159, y + 14, 12)
    centred("LEVEL " .. lvl, y, 10)
    centred(NAMES[lvl], y + 7, 7)
  end
  if dead then
    rectf(20, 50, 120, 22, 0) rect(20, 50, 120, 22, 12)
    centred("splash!", 54, 12)
    centred("\133 undo   \134 restart", 62, 6)
  end
  if won and wait > 10 then
    rectf(24, 40, 112, 42, 0) rect(24, 40, 112, 42, 10)
    centred("fish feast!", 45, 10)
    draw_stars(result, 70, 56)
    centred(moves .. " moves  par " .. PAR[lvl], 65, 6)
    if wait > 30 then centred(lvl < LEVELS and "\132 next  \134 again" or "\132 finish", 73, 7) end
  end
end

function draw_end()
  cls(1)
  draw_snow(7)
  draw_particles()
  outlined_sspr(0, 16, 16, 16, 64, 30 + sin(time()) * 3, 32, 32, 13)
  centred("you are the floe king!", 70, 10)
  local total = 0
  for i = 1, LEVELS do total = total + recall(i) end
  centred("stars " .. total .. " / " .. LEVELS * 3, 82, 7)
  centred("\132 levels", 100, 6)
  if frame() % 20 == 0 then burst(rnd(160), rnd(60), rnd({7, 10, 12, 14}), 10) end
end

function draw()
  if mode == "title" then draw_title()
  elseif mode == "select" then draw_select()
  elseif mode == "play" then draw_play()
  else draw_end() end
end
