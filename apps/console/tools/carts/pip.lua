-- pip's peak: a platformer
-- arrows: run   A: jump (hold = higher)
-- B: run faster   down on a ledge: drop
-- stomp crabs, collect fish, mind the ice.
--
-- levels are the map (map tab): level n is
-- the 128 x 16 cells from row (n - 1) * 16.
-- tile flags (sprites tab): 0 solid, 1 ice,
-- 2 ledge (solid from above), 3 spikes,
-- 4 spring, 5 crumbles. fish (tile 9), crabs
-- (10), flags (11), the igloo (12) and the
-- start (13) become objects when a level loads.

LEVELS, LW, LH = 3, 128, 16
GRAV, GRAV_HOLD, MAXFALL = 0.3, 0.16, 4
JUMP, SPRING = -3.3, -5.6
ACC, RUN, DASH = 0.16, 1.5, 2.3
FRICTION, ICE_ACC, ICE_FRICTION = 0.22, 0.04, 0.015
COYOTE, BUFFER = 6, 6
LOCK = 60                -- frames the end screens ignore A (so a held jump does not skip them)
NAMES = {"snowy start", "ice caves", "the summit"}

function init()
  hi = recall(0)
  mode = "title"
  flakes = {}
  for i = 1, 30 do flakes[i] = {x = rnd(160), y = rnd(120), s = 0.2 + rnd(0.4)} end
  parts = {}
  music(0)
end

function new_game()
  lives, fish_total, score = 3, 0, 0
  load_level(1)
end

-- ---------- level ----------

function load_level(n)
  lvl, oy = n, (n - 1) * LH
  tiles = {}
  fishes, crabs, flags, crumble = {}, {}, {}, {}
  for y = 0, LH - 1 do
    tiles[y] = {}
    for x = 0, LW - 1 do
      local t = mget(x, oy + y)
      if t == 9 then fishes[#fishes + 1] = {x = x * 8, y = y * 8} t = 0
      elseif t == 10 then crabs[#crabs + 1] = {x = x * 8, y = y * 8, dx = -0.4, alive = true} t = 0
      elseif t == 11 then flags[#flags + 1] = {x = x * 8, y = y * 8, up = false} t = 0
      elseif t == 12 then goal = {x = x * 8, y = y * 8} t = 0
      elseif t == 13 then sx, sy = x * 8, y * 8 t = 0 end
      tiles[y][x] = t
    end
  end
  respawn()
  timer, banner = 0, 100
  mode = "play"
end

function respawn()
  p = {x = sx, y = sy, dx = 0, dy = 0, face = 1, ground = false, coyote = 0, buffer = 0, dead = 0, win = 0}
  camx = mid(0, p.x - 76, LW * 8 - 160)
end

function tile(x, y)
  x, y = flr(x / 8), flr(y / 8)
  if x < 0 or x >= LW then return 4 end   -- walls at the level ends
  if y < 0 or y >= LH then return 0 end
  return tiles[y][x]
end

function solid_at(x, y, falling, top)
  local t = tile(x, y)
  if fget(t, 0) then return true end
  if fget(t, 2) and falling and top % 8 <= MAXFALL then return true end   -- ledges hold only from above (feet within one fall step of the top)
  return false
end

-- ---------- player ----------

function update_player()
  if p.dead > 0 then
    p.dead = p.dead - 1
    p.dy = p.dy + GRAV
    p.y = p.y + p.dy
    if p.dead == 0 then
      lives = lives - 1
      if lives < 0 then game_end("over") else respawn() end
    end
    return
  end
  if p.win > 0 then
    p.win = p.win - 1
    if p.win == 0 then
      if lvl < LEVELS then load_level(lvl + 1) else game_end("done") end
    end
    return
  end
  local under = tile(p.x + 4, p.y + 9)
  local ice = p.ground and fget(under, 1)
  local acc, fric = ice and ICE_ACC or ACC, ice and ICE_FRICTION or FRICTION
  local top = btn(5) and DASH or RUN
  if btn(0) then p.dx = max(p.dx - acc, -top) p.face = -1
  elseif btn(1) then p.dx = min(p.dx + acc, top) p.face = 1
  elseif p.dx > 0 then p.dx = max(0, p.dx - fric)
  elseif p.dx < 0 then p.dx = min(0, p.dx + fric) end
  -- jump with a little forgiveness: coyote time after leaving a ledge, a buffer before landing
  p.coyote = p.ground and COYOTE or max(0, p.coyote - 1)
  p.buffer = btnp(4) and BUFFER or max(0, p.buffer - 1)
  if p.buffer > 0 and p.coyote > 0 then
    p.dy, p.buffer, p.coyote = JUMP, 0, 0
    sfx(0)
    dust(p.x + 4, p.y + 8)
  end
  p.dy = min(p.dy + ((btn(4) and p.dy < 0) and GRAV_HOLD or GRAV), MAXFALL)
  -- move x, then y, against the tiles
  p.x = p.x + p.dx
  if solid_at(p.x + 1, p.y + 1, false) or solid_at(p.x + 1, p.y + 7, false) then p.x = flr(p.x / 8) * 8 + 7 p.dx = 0
  elseif solid_at(p.x + 6, p.y + 1, false) or solid_at(p.x + 6, p.y + 7, false) then p.x = flr((p.x + 6) / 8) * 8 - 7 p.dx = 0 end
  local was = p.ground
  p.y = p.y + p.dy
  p.ground = false
  if p.dy >= 0 then
    local drop = btn(3) and fget(tile(p.x + 4, p.y + 8), 2)
    if not drop and (solid_at(p.x + 1, p.y + 8, true, p.y + 8) or solid_at(p.x + 6, p.y + 8, true, p.y + 8)) then
      p.y = flr((p.y + 8) / 8) * 8 - 8
      if p.dy > 2 then dust(p.x + 4, p.y + 8) sfx(5) end
      p.dy, p.ground = 0, true
    end
  elseif solid_at(p.x + 1, p.y, false) or solid_at(p.x + 6, p.y, false) then
    p.y = flr(p.y / 8) * 8 + 8
    p.dy = 0
    bump_head()
  end
  -- what is under and around the feet
  local feet = tile(p.x + 4, p.y + 8)
  if p.ground and fget(feet, 4) then p.dy, p.ground = SPRING, false sfx(4) end
  if p.ground then
    for _, cx in ipairs({p.x + 1, p.x + 6}) do
      if fget(tile(cx, p.y + 8), 5) then
        local key = flr(cx / 8) .. "," .. flr((p.y + 8) / 8)
        crumble[key] = (crumble[key] or 0) + 1
      end
    end
  end
  if fget(tile(p.x + 4, p.y + 5), 3) then die() end
  if p.y > LH * 8 + 8 then die() end
end

function game_end(how)
  mode, end_t = how, 0
  new_hi = score > hi
  if new_hi then hi = score store(0, hi) end
  music(-1)
  if how == "done" then sfx(7) end
end

function bump_head()
  sfx(5)
end

function die()
  if p.dead > 0 then return end
  p.dead, p.dy = 60, -3
  sfx(3)
  for i = 1, 16 do spark(p.x + 4, p.y + 4, rnd({7, 6, 1})) end
end

-- ---------- world ----------

function update_world()
  for key, n in pairs(crumble) do
    if n > 18 then
      local x, y = key:match("(%d+),(%d+)")
      x, y = tonumber(x), tonumber(y)
      tiles[y][x] = 0
      crumble[key] = nil
      for i = 1, 6 do spark(x * 8 + 4, y * 8 + 4, 4) end
      sfx(5)
    end
  end
  for i = #fishes, 1, -1 do
    local f = fishes[i]
    if abs(f.x - p.x) < 7 and abs(f.y - p.y) < 8 and p.dead == 0 then
      table.remove(fishes, i)
      fish_total, score = fish_total + 1, score + 50
      sfx(1)
      for j = 1, 5 do spark(f.x + 4, f.y + 4, 10) end
      if fish_total % 50 == 0 then lives = lives + 1 sfx(6) end
    end
  end
  for _, c in ipairs(crabs) do
    if c.alive then
      c.x = c.x + c.dx
      local ahead = c.dx < 0 and c.x or c.x + 7
      if solid_at(ahead, c.y + 4, false) or not solid_at(ahead, c.y + 9, true, c.y + 9) then c.dx = -c.dx end
      if p.dead == 0 and abs(c.x - p.x) < 6 and abs(c.y - p.y) < 7 then
        if p.dy > 0 and p.y < c.y - 2 then
          c.alive, p.dy = false, JUMP * 0.8
          score = score + 100
          sfx(2)
          for j = 1, 8 do spark(c.x + 4, c.y + 4, 8) end
        else die() end
      end
    end
  end
  for _, f in ipairs(flags) do
    if not f.up and abs(f.x - p.x) < 8 and abs(f.y - p.y) < 10 then f.up, sx, sy = true, f.x, f.y sfx(6) end
  end
  if goal and p.win == 0 and p.dead == 0 and abs(goal.x - p.x) < 6 and abs(goal.y - p.y) < 8 then
    p.win = 120
    score = score + 1000 + max(0, 300 - flr(timer / 60)) * 5
    sfx(7)
    music(-1)
    for j = 1, 30 do spark(goal.x + 4, goal.y, rnd({10, 12, 14, 7})) end
  end
end

-- ---------- effects ----------

function spark(x, y, c)
  local a, v = rnd(), rnd(1.5)
  parts[#parts + 1] = {x = x, y = y, dx = cos(a) * v, dy = sin(a) * v - 1, life = 20 + rnd(15), c = c}
end

function dust(x, y)
  for i = 1, 4 do parts[#parts + 1] = {x = x + rnd(6) - 3, y = y, dx = rnd(1) - 0.5, dy = -rnd(0.5), life = 12, c = 6} end
end

function update_parts()
  for i = #parts, 1, -1 do
    local q = parts[i]
    q.x, q.y, q.dy, q.life = q.x + q.dx, q.y + q.dy, q.dy + 0.08, q.life - 1
    if q.life <= 0 then table.remove(parts, i) end
  end
  for _, f in ipairs(flakes) do
    f.y, f.x = f.y + f.s, f.x + sin(time() / 3 + f.s * 9) * 0.2
    if f.y > 120 then f.y, f.x = -2, rnd(160) end
  end
end

-- ---------- update ----------

-- menus react to a fresh press only (btnp repeats while a button is held)
now, last = {}, {}
function read_pad() for b = 0, 7 do last[b], now[b] = now[b], btn(b) end end
function pressed(b) return now[b] and not last[b] end

function update()
  read_pad()
  update_parts()
  if mode == "title" then if pressed(4) then new_game() sfx(6) end return end
  if mode == "over" or mode == "done" then
    end_t = end_t + 1
    if end_t > LOCK and pressed(4) then mode = "title" music(0) end
    return
  end
  timer = timer + 1
  if banner > 0 then banner = banner - 1 end
  update_player()
  update_world()
  if mode == "play" then camx = lerp(camx, mid(0, p.x - 76 + p.face * 10, LW * 8 - 160), 0.12) end
end

-- ---------- draw ----------

function draw_sky()
  cls(1)   -- navy, never black: pip himself is black
  local par = camx * 0.2
  if lvl ~= 2 then
    for i = 0, 6 do
      local mx = i * 48 - par % 48
      local peak = 40 + (i * 13) % 20
      local cap = 9 * 48 / (96 - peak)          -- the snow cap's half width 9 rows down the slope
      trif(mx - 30, 96, mx + 18, peak, mx + 66, 96, 2)
      trif(mx + 18 - cap, peak + 9, mx + 18, peak, mx + 18 + cap, peak + 9, 13)
    end
    rectf(0, 96, 160, 24, 2)
    for _, f in ipairs(flakes) do pix(f.x, f.y, 6) end
  else
    for i = 0, 10 do
      local x = i * 24 - (camx * 0.4) % 24
      line(x, 0, x + 6, 120, 0)
    end
  end
end

function draw_tiles()
  local c0 = flr(camx / 8)
  for y = 0, LH - 1 do
    for x = c0, c0 + 20 do
      local t = x < LW and tiles[y][x] or 0
      if t ~= 0 then
        local shakeoff = 0
        if fget(t, 5) and (crumble[x .. "," .. y] or 0) > 0 then shakeoff = rndi(-1, 1) end
        spr(t, x * 8 + shakeoff, y * 8)
      end
    end
  end
end

function draw_actors()
  for _, f in ipairs(fishes) do spr(9, f.x, f.y + sin(time() + f.x / 40) * 1.5) end
  for _, f in ipairs(flags) do spr(f.up and 27 or 26, f.x, f.y) end
  if goal then spr(28, goal.x, goal.y) end
  for _, c in ipairs(crabs) do if c.alive then spr(24 + flr(timer / 10) % 2, c.x, c.y, 1, 1, c.dx > 0) end end
  local n = 16
  if p.dead > 0 then n = 22
  elseif p.win > 0 then n = 23
  elseif not p.ground then n = p.dy < 0 and 19 or 20
  elseif abs(p.dx) > 0.2 then
    n = (abs(p.dx) > RUN + 0.1 and fget(tile(p.x + 4, p.y + 9), 1)) and 21 or 17 + flr(timer / 6) % 2
  end
  pip_colours() spr(n, p.x, p.y, 1, 1, p.face < 0) palt()
  for _, q in ipairs(parts) do pix(q.x, q.y, q.c) end
end

-- pip's sprites (16-23) use colour 0 for his black feathers and peach (15) as the see-through background
function pip_colours() palt(0, false) palt(15, true) end

function hud()
  rectf(0, 0, 160, 8, 0)
  text(lvl .. " " .. NAMES[lvl], 2, 2, 7)
  spr(9, 86, 0) text(fish_total, 95, 2, 10)
  text("\136" .. max(0, lives), 112, 2, 8)
  text(string.format("%06d", score), 134, 2, 6)
end

function centred(s, y, c, scale) scale = scale or 1 text(s, 80 - textw(s, scale) / 2, y, c, scale) end

-- centred text with a one-pixel dark outline, readable over the mountains
function outlined_c(s, y, c, scale)
  scale = scale or 1
  local x = 80 - textw(s, scale) / 2
  for oy = -1, 1 do for ox = -1, 1 do text(s, x + ox, y + oy, 1, scale) end end
  text(s, x, y, c, scale)
end

function draw()
  if mode == "title" then
    lvl, camx = 1, time() * 20
    draw_sky()
    rectf(0, 100, 160, 20, 7)
    outlined_c("PIP'S PEAK", 22, 7, 2)
    pip_colours() sspr(0, 8, 8, 8, 64, 44 + sin(time()) * 2, 32, 32) palt()   -- tile 16 (pip) at 4x
    if flr(time() * 2) % 2 == 0 then outlined_c("press \132 to start", 86, 10) end
    centred("hi " .. hi, 107, 1)
    return
  end
  if mode == "over" or mode == "done" then
    cls(1)
    for _, f in ipairs(flakes) do pix(f.x, f.y, 6) end
    if mode == "done" then
      pip_colours() sspr(56, 8, 8, 8, 72, 20 - abs(sin(time())) * 4, 16, 16) palt()   -- tile 23 (pip cheering) at 2x
      centred("you reached the peak!", 42, 10)
    else
      centred("GAME OVER", 38, 8, 2)
    end
    centred("fish " .. fish_total .. "   score " .. score, 60, 7)
    centred(new_hi and "new high score!" or ("hi " .. hi), 70, new_hi and 11 or 6)
    if end_t > LOCK then centred("\132 title", 90, 6) end
    return
  end
  draw_sky()
  camera(flr(camx), 0)
  draw_tiles()
  draw_actors()
  camera()
  hud()
  if banner > 0 then
    dither(0x5a5a, -1) rectf(0, 50, 160, 18, 0) dither()
    centred("LEVEL " .. lvl, 53, 10)
    centred(NAMES[lvl], 60, 7)
  end
  if p.win > 0 then outlined_c(lvl < LEVELS and "IGLOO!" or "THE PEAK!", 44, 10, 2) end
end
