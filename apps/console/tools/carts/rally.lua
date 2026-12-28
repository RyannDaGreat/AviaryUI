-- glacier rush: a night rally on frozen roads
-- up or A: throttle   down or B: brake
-- left / right: steer
-- three laps against the clock: each lap
-- adds time. stay on the road: snow is slow,
-- trees are hard. pass the other drivers.
--
-- the road is drawn "pseudo 3d": each road
-- segment is projected to the screen and
-- filled with triangles, near to far, with
-- clip() hiding what is behind a hill.
-- the mountains are the map (map tab),
-- scrolled slower than the road (parallax).

SEG = 200            -- world length of one road segment
ROAD = 1600          -- half the road width
CAM_H = 900          -- camera height
DEPTH = 0.84         -- camera depth: 1 / tan(fov / 2) for a 100 degree view
DRAW = 70            -- segments drawn ahead
MAXSPEED = SEG * 60 * 0.95
ACCEL, BRAKE, DECEL = MAXSPEED / 300, -MAXSPEED / 90, -MAXSPEED / 500
OFFROAD_DECEL, OFFROAD_LIMIT = -MAXSPEED / 70, MAXSPEED / 3
CENTRIFUGAL = 0.4         -- how hard curves push the car outwards
PLAYER_Z = CAM_H * DEPTH  -- the car sits this far ahead of the camera
LAPS = 3
START_TIME, LAP_BONUS = 40, 30   -- seconds: a clean race takes about 85 of the 100 available
LOCK = 60                 -- frames the result screens ignore A (A is also the throttle, usually still held)

-- ---------- the track ----------

function add(enter, hold, leave, curve, hill)
  local start_y = #ys > 0 and ys[#ys] or 0
  local end_y = start_y + hill * SEG
  local total = enter + hold + leave
  for i = 1, total do
    local c
    if i <= enter then c = curve * (i / enter) ^ 2
    elseif i <= enter + hold then c = curve
    else c = curve * (1 - (i - enter - hold) / leave) ^ 2 end
    local t = i / total
    curves[#curves + 1] = c
    ys[#ys + 1] = start_y + (end_y - start_y) * ((-cos(t / 2) + 1) / 2)
    things[#things + 1] = false
  end
end

function build_track()
  curves, ys, things = {}, {}, {}
  local L, M, S = 50, 25, 12
  add(S, S, S, 0, 0)
  add(M, M, M, 0, 10)
  add(M, L, M, 3, 0)
  add(S, M, S, 0, -15)
  add(M, M, M, -4, 5)
  add(S, S, S, 0, 0)
  add(M, L, M, 2, 20)
  add(S, S, S, -3, -10)
  add(S, S, S, 3, -10)
  add(L, L, L, 0, 0)
  add(M, M, M, -2, 25)
  add(M, L, M, 5, -20)
  add(S, M, S, 0, -5)
  add(M, M, M, -5, 10)
  add(S, M, S, 3, -15)
  add(M, M, M, 0, -10)
  add(L, M, L, -2, 5)
  add(M, M, M, 0, 0)
  -- end level with the start
  local last = ys[#ys]
  add(L, 0, L, 0, -last / SEG)
  N = #curves
  LENGTH = N * SEG
  -- roadside things: pines, snowmen, curve signs
  seed(4)
  for i = 10, N - 5 do
    if i % 3 == 0 and rnd() < 0.7 then things[i] = {kind = rnd() < 0.85 and "pine" or "rock", x = (rnd() < 0.5 and -1 or 1) * (1.4 + rnd(2.5))} end
    if i % 60 == 0 then things[i] = {kind = "man", x = -1.35} end
    if abs(curves[i]) > 2 and abs(curves[i - 1]) <= 2 then things[i] = {kind = "sign", x = curves[i] > 0 and -1.3 or 1.3, flip = curves[i] < 0} end
  end
  things[N - 2] = {kind = "gate", x = 0}
end

-- ---------- game state ----------

function init()
  build_track()
  best = recall(0)
  mode = "title"
  reset_race()
  music(0)
end

function reset_race()
  pos, speed, px = 0, 0, 0
  lap, time_left, race_time = 1, START_TIME, 0
  passed, count = 0, 3.99
  cars = {}
  for i = 1, 18 do
    cars[i] = {z = (i * 0.055 * N + 40) * SEG, x = rnd({-0.5, 0, 0.5}), speed = MAXSPEED * (0.32 + rnd(0.25)), sprite = rnd({72, 74, 76}), ahead = true}
  end
  shake, flash, lap_msg, smoke = 0, 0, 0, {}
end

function seg_at(z) return flr(z / SEG) % N + 1 end

-- ---------- update ----------

-- menus react to a fresh press only: btnp repeats while held, and A is held all race long as the throttle
now, last = {}, {}
function read_pad() for b = 0, 7 do last[b], now[b] = now[b], btn(b) end end
function pressed(b) return now[b] and not last[b] end

function update()
  read_pad()
  if mode == "title" then
    if pressed(4) then mode = "count" reset_race() sfx(3) end
    return
  end
  if mode == "over" or mode == "done" then
    end_t = end_t + 1
    if end_t > LOCK and pressed(4) then mode = "count" reset_race() sfx(3) end
    update_smoke()
    return
  end
  if mode == "count" then
    local before = flr(count)
    count = count - 1 / 60
    if flr(count) ~= before and count > 0 then sfx(3) end
    if count <= 0 then mode = "race" sfx(4) end
  end
  local dt = 1 / 60
  local throttle = mode == "race" and (btn(4) or btn(2))
  local brake = btn(5) or btn(3)
  local s = seg_at(pos + PLAYER_Z)
  local ratio = speed / MAXSPEED
  local dx = dt * 2 * ratio
  if btn(0) then px = px - dx elseif btn(1) then px = px + dx end
  px = px - dx * ratio * curves[s] * CENTRIFUGAL
  if throttle then speed = speed + ACCEL elseif brake then speed = speed + BRAKE else speed = speed + DECEL end
  if abs(px) > 1 then
    if speed > OFFROAD_LIMIT then speed = speed + OFFROAD_DECEL end
    if frame() % 4 == 0 and speed > 100 then
      smoke[#smoke + 1] = {x = 80 + rndi(-12, 12), y = 108, r = 2, life = 20}
    end
    -- hit a roadside thing?
    local t = things[s]
    if t and t.kind ~= "gate" and abs(px - t.x) < 0.5 then
      speed = speed / 4 px = px - sgn(t.x) * 0.15 shake = 10 sfx(1)
    end
  end
  px = mid(-2.6, px, 2.6)
  speed = mid(0, speed, MAXSPEED)
  -- traffic
  for _, c in ipairs(cars) do
    c.z = (c.z + c.speed * dt) % LENGTH
    local cs = seg_at(c.z)
    -- drift away from the player when close behind them
    local gap = (c.z - pos - PLAYER_Z + 2 * LENGTH) % LENGTH
    if gap < 20 * SEG and abs(c.x - px) < 0.4 then c.x = c.x + (c.x > px and 0.01 or -0.01) end
    c.x = mid(-0.8, c.x, 0.8)
    if gap < SEG * 1.2 and gap > SEG * 0.2 and abs(c.x - px) < 0.35 and speed > c.speed then
      speed = c.speed * 0.6 shake = 8 sfx(1) flash = 2
    end
    local ahead = gap < LENGTH / 2
    if c.ahead and not ahead and gap > LENGTH / 2 and speed > c.speed then passed = passed + 1 sfx(5) end
    c.ahead = ahead
  end
  local before = pos
  pos = (pos + speed * dt) % LENGTH
  if mode == "race" then
    race_time = race_time + dt
    time_left = time_left - dt
    if pos < before then
      lap = lap + 1
      if lap > LAPS then
        mode, end_t = "done", 0
        if best == 0 or race_time < best then best = race_time store(0, best) new_best = true else new_best = false end
        sfx(4)
      else
        time_left = time_left + LAP_BONUS
        flash, lap_msg = 6, 120 sfx(2)
      end
    end
    if time_left <= 0 then time_left, mode, end_t = 0, "over", 0 sfx(6) end
  end
  engine()
  update_smoke()
  if shake > 0 then shake = shake - 1 end
  if flash > 0 then flash = flash - 1 end
  if lap_msg > 0 then lap_msg = lap_msg - 1 end
end

function engine()
  if frame() % 5 == 0 then
    local ratio = speed / MAXSPEED
    note(36 + ratio * 26 + (btn(4) and 2 or 0), 3, 7, 2)  -- channel 2: the song keeps its drums (channel 3)
  end
end

function update_smoke()
  for i = #smoke, 1, -1 do
    local p = smoke[i]
    p.y, p.r, p.life = p.y - 0.4, p.r + 0.15, p.life - 1
    if p.life <= 0 then table.remove(smoke, i) end
  end
end

-- ---------- draw ----------

function quad(x1, y1, w1, x2, y2, w2, c)
  trif(x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, c)
  trif(x1 - w1, y1, x2 + w2, y2, x2 - w2, y2, c)
end

function draw_sky()
  cls(1)
  -- aurora
  local t = time()
  for i = 0, 3 do
    dither(i % 2 == 0 and 0x5a5a or 0xa5a5, -1)
    ovalf(80 + sin(t / 9 + i / 4) * 40 - sky_x * 0.05 % 40, 14 + i * 4, 90, 3 + i, i < 2 and 11 or 3)
  end
  dither()
  for i = 1, 24 do pix((i * 37 - sky_x * 0.1) % 160, (i * 23) % 40, i % 3 == 0 and 7 or 13) end
  -- mountains: map cells (0,0)-(64,8), 512 pixels wide, scrolled with the road's curves
  local mx = -(sky_x * 0.3) % 512
  local my = 12
  map(0, 0, mx - 512, my, 64, 8)
  map(0, 0, mx, my, 64, 8)
end

function project_y(world_y, camy, s) return 60 - s * (world_y - camy) * 60 end

function draw_road()
  local base = seg_at(pos)
  local percent = (pos % SEG) / SEG
  local ps = seg_at(pos + PLAYER_Z)
  local pf = ((pos + PLAYER_Z) % SEG) / SEG
  local camy = CAM_H + ys[ps] + (ys[ps % N + 1] - ys[ps]) * pf
  local camx = px * ROAD
  local x, dx = 0, -curves[base] * percent
  local maxy = 120
  sky_x = sky_x + curves[ps] * speed / MAXSPEED * 1.2
  draw_sky()
  for n = 0, DRAW - 1 do
    local idx = base + n
    local i = (idx - 1) % N + 1
    local j = i % N + 1
    local z1 = (idx - 1) * SEG - pos
    local x1, x2 = x, x + dx
    x, dx = x + dx, dx + curves[i]
    seg_screen[n] = nil
    if z1 > 1 then
      local s1, s2 = DEPTH / z1, DEPTH / (z1 + SEG)
      local sx1, sy1, w1 = 80 + s1 * (x1 - camx) * 80, project_y(ys[i], camy, s1), s1 * ROAD * 80
      local sx2, sy2, w2 = 80 + s2 * (x2 - camx) * 80, project_y(ys[j], camy, s2), s2 * ROAD * 80
      seg_screen[n] = {x = sx1, y = sy1, w = w1, s = s1, i = i, clip = maxy}
      if sy2 < maxy then
        -- rows below round(maxy) belong to the nearer segment (triangles fill pixel centres), so clip there
        clip(0, 0, 160, flr(maxy + 0.5))
        local band = flr((i - 1) / 3) % 2
        local top = max(0, flr(sy2))
        rectf(0, top, 160, maxy - top, band == 0 and 7 or 6)
        quad(sx1, sy1, w1 * 1.15, sx2, sy2, w2 * 1.15, band == 0 and 8 or 7)
        quad(sx1, sy1, w1, sx2, sy2, w2, 5)
        if band == 0 then
          quad(sx1 - w1 * 0.5, sy1, w1 * 0.02, sx2 - w2 * 0.5, sy2, w2 * 0.02, 6)
          quad(sx1 + w1 * 0.5, sy1, w1 * 0.02, sx2 + w2 * 0.5, sy2, w2 * 0.02, 6)
        end
        maxy = sy2
      end
    end
  end
  clip()
end

seg_screen = {}
sky_x = 0

THING = {pine = {sx = 0, sy = 32, w = 16, h = 24, size = 2.4}, rock = {sx = 16, sy = 40, w = 16, h = 16, size = 1.1},
  man = {sx = 32, sy = 32, w = 8, h = 16, size = 1.2}, sign = {sx = 40, sy = 32, w = 16, h = 16, size = 1.3}}

-- a world object standing on the road at screen (x, y), size in road half-widths
function draw_billboard(sx, sy, w, h, x, y, scale, size, flip)
  local dh = scale * 80 * size * ROAD * 0.6
  local dw = dh * w / h
  if dw < 1 then return end
  sspr(sx, sy, w, h, x - dw / 2, y - dh, dw, dh, flip)
end

function draw_things()
  for n = DRAW - 1, 0, -1 do
    local s = seg_screen[n]
    if s and s.y < 130 then
      clip(0, 0, 160, s.clip)
      local t = things[s.i]
      if t then
        if t.kind == "gate" then
          local w, h = s.w * 1.3, s.w * 0.9
          rectf(s.x - w, s.y - h, max(1, w * 0.06), h, 8)
          rectf(s.x + w - max(1, w * 0.06), s.y - h, max(1, w * 0.06), h, 8)
          rectf(s.x - w, s.y - h, w * 2, max(1, h * 0.2), 0)
          if w > 50 then text("finish", s.x - 11, s.y - h + 1, 10) end
        else
          local d = THING[t.kind]
          draw_billboard(d.sx, d.sy, d.w, d.h, s.x + t.x * s.w, s.y, s.s, d.size, t.flip)
        end
      end
      for _, c in ipairs(cars) do
        if seg_at(c.z) == s.i then
          draw_billboard((c.sprite % 16) * 8, flr(c.sprite / 16) * 8, 16, 16, s.x + c.x * s.w, s.y, s.s, 0.9, false)
        end
      end
    end
  end
  clip()
end

function draw_player()
  local bounce = speed > 0 and (frame() % 4 < 2 and 1 or 0) or 0
  local lean = 0
  if btn(0) and speed > 0 then lean = 1 elseif btn(1) and speed > 0 then lean = 2 end
  local sx = ({0, 32, 64})[lean + 1]
  sspr(sx, 64, 32, 16, 64, 100 - bounce, 32, 16)
  for _, p in ipairs(smoke) do circf(p.x, p.y, p.r, p.life > 10 and 7 or 6) end
end

function hud()
  rectf(0, 0, 160, 9, 0)
  local kmh = flr(speed / MAXSPEED * 240)
  text(kmh .. " km/h", 3, 2, 7)
  text("lap " .. min(lap, LAPS) .. "/" .. LAPS, 52, 2, 6)
  local t = string.format("%.1f", time_left)
  text(t, 104 - textw(t) / 2, 2, time_left < 10 and (frame() % 20 < 10 and 8 or 7) or 10)
  text("\137" .. passed, 132, 2, 12)
  -- speed bar
  rectf(0, 9, kmh / 240 * 160, 1, kmh > 200 and 8 or 12)
end

function fmt(t) return string.format("%d:%04.1f", flr(t / 60), t % 60) end

-- text with a one-pixel dark outline, readable over the road and the snow
function outlined(s, x, y, c, scale)
  for oy = -1, 1 do for ox = -1, 1 do text(s, x + ox, y + oy, 0, scale) end end
  text(s, x, y, c, scale)
end

function centred(s, y, c, scale) scale = scale or 1 outlined(s, 80 - textw(s, scale) / 2, y, c, scale) end

function draw()
  local ox = shake > 0 and rndi(-2, 2) or 0
  camera(ox, 0)
  draw_road()
  draw_things()
  camera()
  if mode ~= "title" then draw_player() end
  if flash > 0 then swap(1, 7) swap(5, 6) else swap() end
  if mode == "title" then
    rectf(0, 30, 160, 52, 0) rect(-1, 30, 162, 52, 12)
    centred("GLACIER RUSH", 36, 12, 2)
    centred("a night rally on frozen roads", 52, 6)
    centred(best > 0 and ("best " .. fmt(best)) or "3 laps against the clock", 61, 10)
    if flr(time() * 2) % 2 == 0 then centred("press \132 to race", 71, 7) end
    return
  end
  hud()
  if mode == "count" then
    local n = flr(count)
    centred(n > 0 and tostring(n) or "go!", 40, n > 0 and 10 or 11, 3)
  elseif mode == "race" and lap_msg > 0 then
    centred((lap == LAPS and "FINAL LAP" or ("LAP " .. lap)), 30, 11, 2)
    centred("+" .. LAP_BONUS .. " seconds", 44, 10)
  elseif mode == "over" then
    rectf(20, 36, 120, 34, 0) rect(20, 36, 120, 34, 8)
    centred("OUT OF TIME", 42, 8, 2)
    if end_t > LOCK then centred("\132 try again", 60, 7) end
  elseif mode == "done" then
    rectf(16, 30, 128, 50, 0) rect(16, 30, 128, 50, 10)
    centred("FINISHED!", 35, 10, 2)
    centred("time " .. fmt(race_time), 51, 7)
    centred(new_best and "new best time!" or ("best " .. fmt(best)), 59, new_best and 11 or 6)
    centred("passed " .. passed .. (end_t > LOCK and "   \132 race again" or ""), 69, 6)
  end
end
