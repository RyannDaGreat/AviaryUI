-- comet floe: a vertical shoot-'em-up
-- arrows: fly   A (hold): fire   B: bomb
-- shoot the frost raiders, grab power-ups:
--   P spread shot   S shield   B extra bomb
-- every stage ends with a guardian that
-- changes its attack as it weakens.
-- extra ships at 30000, 90000, 270000... points.
--
-- the ice planet below is the map (map tab):
-- 20 cells wide, 64 tall, scrolled downwards
-- and wrapped, under the starfield. its
-- floes are "marching squares" tiles 32-47.

LIVES, BOMBS = 3, 2
EXTRA_LIFE = 30000      -- points for the first extra ship; each next one needs three times as many
WAVE_FRAMES = 200       -- each wave lasts this long
WAVES_PER_STAGE = 6     -- then the guardian comes
LOCK = 60               -- frames a game-over screen ignores A (so a held fire button does not skip it)

function init()
  hi = recall(0)
  mode = "title"
  stars = {}
  for i = 1, 50 do stars[i] = {x = rnd(160), y = rnd(120), s = 0.3 + rnd(1.5)} end
  parts, texts = {}, {}
  scroll, shake, flash = 0, 0, 0
  music(0)
end

function new_game()
  ship = {x = 76, y = 100, cool = 0, power = 1, shield = 0, inv = 120, bank = 0, muzzle = 0}
  lives, bombs, score, next_life = LIVES, BOMBS, 0, EXTRA_LIFE
  shots, foes, bullets, items = {}, {}, {}, {}
  stage, wave_t, waves_done, boss = 1, 0, 0, nil
  bomb_flash, warn = 0, 0
  mode = "play"
  banner = 120
end

-- ---------- spawning ----------

WAVES = {
  function(t) if t % 12 == 0 and t < 96 then spawn("swoop", 20 + (t / 12) * 2, -8, {phase = t / 96}) end end,
  function(t) if t % 10 == 0 and t < 80 then spawn("swoop", 140 - (t / 10) * 3, -8, {phase = 0.5, dir = -1}) end end,
  function(t) if t % 30 == 0 and t < 150 then for i = 0, 2 do spawn("diver", 30 + i * 50, -8 - i * 10) end end end,
  function(t) if t % 40 == 0 and t < 160 then spawn("turret", 20 + rndi(0, 120), -8) end end,
  function(t) if t % 8 == 0 and t < 120 then spawn("swoop", 80 + sin(t / 60) * 60, -8, {phase = t / 40}) end end,
  function(t)
    if t == 0 then spawn("turret", 30, -8) spawn("turret", 122, -8) end
    if t % 24 == 12 and t < 140 then spawn("diver", t % 48 == 12 and 10 or 142, -8) end
  end,
}

FOE = {
  swoop = {hp = 2, spr = 16, score = 100},
  diver = {hp = 3, spr = 18, score = 150},
  turret = {hp = 6, spr = 20, score = 300},
}

function spawn(kind, x, y, extra)
  local f = {kind = kind, x = x, y = y, t = 0, hp = FOE[kind].hp + flr(stage / 2), hit = 0}
  for k, v in pairs(extra or {}) do f[k] = v end
  foes[#foes + 1] = f
end

function spawn_boss()
  local hp = 100 + stage * 50
  boss = {x = 64, y = -40, hp = hp, max = hp, t = 0, hit = 0, phase = 1, dying = 0}
  warn = 120
  sfx(7)
  music(1)
end

-- how hard the foes shoot: faster bullets each stage
function bullet_speed(base) return base * (1 + (stage - 1) * 0.12) end

-- ---------- update ----------

-- menus react to a fresh press only (btnp repeats while held, so holding fire would skip them)
now, last = {}, {}
function read_pad() for b = 0, 7 do last[b], now[b] = now[b], btn(b) end end
function pressed(b) return now[b] and not last[b] end

function update()
  read_pad()
  scroll = scroll + 0.5
  for _, s in ipairs(stars) do
    s.y = s.y + s.s
    if s.y > 120 then s.y, s.x = 0, rnd(160) end
  end
  update_parts()
  if shake > 0 then shake = shake - 1 end
  if flash > 0 then flash = flash - 1 end
  if mode == "title" then
    if pressed(4) then new_game() sfx(5) end
    return
  end
  if mode == "over" then
    over_t = over_t + 1
    if over_t > LOCK and pressed(4) then mode = "title" music(0) end
    return
  end
  if banner > 0 then banner = banner - 1 end
  if warn > 0 then warn = warn - 1 end
  update_ship()
  update_waves()
  update_shots()
  update_foes()
  update_boss()
  update_bullets()
  update_items()
  if bomb_flash > 0 then bomb_flash = bomb_flash - 1 end
  if score >= next_life then
    next_life = next_life * 3
    lives = lives + 1
    float(ship.x - 4, ship.y - 8, "1up!")
    sfx(1)
  end
end

function update_ship()
  local s = ship
  local speed = 1.6
  local dx, dy = 0, 0
  if btn(0) then dx = -speed end
  if btn(1) then dx = speed end
  if btn(2) then dy = -speed end
  if btn(3) then dy = speed end
  s.x, s.y = mid(0, s.x + dx, 152), mid(10, s.y + dy, 112)
  s.bank = dx
  if s.inv > 0 then s.inv = s.inv - 1 end
  if s.shield > 0 then s.shield = s.shield - 1 end
  if s.muzzle > 0 then s.muzzle = s.muzzle - 1 end
  s.cool = s.cool - 1
  if btn(4) and s.cool <= 0 then
    s.cool, s.muzzle = 6, 2
    shots[#shots + 1] = {x = s.x + 3, y = s.y - 4, dx = 0}
    if s.power >= 2 then
      shots[#shots + 1] = {x = s.x, y = s.y, dx = -0.6}
      shots[#shots + 1] = {x = s.x + 6, y = s.y, dx = 0.6}
    end
    if s.power >= 3 then
      shots[#shots + 1] = {x = s.x - 2, y = s.y + 2, dx = -1.3}
      shots[#shots + 1] = {x = s.x + 8, y = s.y + 2, dx = 1.3}
    end
    sfx(0)
  end
  if pressed(5) and bombs > 0 then   -- one bomb per press, even if B is held
    bombs = bombs - 1
    bomb_flash = 20
    shake = 12
    sfx(3)
    for _, b in ipairs(bullets) do spark(b.x, b.y, 14) end
    bullets = {}
    for _, f in ipairs(foes) do f.hp = f.hp - 10 end
    if boss and boss.dying == 0 then boss.hp = boss.hp - 30 boss.hit = 6 end
    parts[#parts + 1] = {x = s.x + 4, y = s.y + 4, ring = 2, life = 24, c = 7, grow = 5}
  end
end

function update_waves()
  if boss then return end
  wave_t = wave_t + 1
  local wave = WAVES[(waves_done + stage - 1) % #WAVES + 1]
  wave(wave_t)
  if wave_t > WAVE_FRAMES then
    wave_t = 0
    waves_done = waves_done + 1
    if waves_done % WAVES_PER_STAGE == 0 then spawn_boss() end
  end
end

function update_shots()
  for i = #shots, 1, -1 do
    local b = shots[i]
    b.y, b.x = b.y - 4, b.x + b.dx
    local gone = b.y < -6
    for _, f in ipairs(foes) do
      if not gone and abs(b.x + 1 - (f.x + 4)) < 5 and abs(b.y - (f.y + 4)) < 6 then
        f.hp, f.hit, gone = f.hp - 1, 3, true
        spark(b.x, b.y, 10)
      end
    end
    local g = boss
    if not gone and g and g.dying == 0 and g.y > -20 and b.x > g.x and b.x < g.x + 32 and b.y < g.y + 26 and b.y > g.y then
      g.hp, g.hit, gone = g.hp - 1, 3, true
      spark(b.x, b.y, 10)
      score = score + 5
    end
    if gone then table.remove(shots, i) end
  end
end

function update_foes()
  for i = #foes, 1, -1 do
    local f = foes[i]
    f.t = f.t + 1
    if f.hit > 0 then f.hit = f.hit - 1 end
    if f.kind == "swoop" then
      f.y = f.y + 1.1
      f.x = f.x + cos(f.t / 70 + (f.phase or 0)) * 1.2 * (f.dir or 1)
      if f.t % 70 == 35 then fire_at(f, bullet_speed(1.2)) end
    elseif f.kind == "diver" then
      if f.t < 40 then f.y = f.y + 1.5
      elseif f.t == 40 then f.dx, f.dy = (ship.x - f.x) / 50, 2.4 sfx(6)
      else f.x, f.y = f.x + f.dx, f.y + f.dy end
    elseif f.kind == "turret" then
      f.y = f.y + 0.5   -- the same speed as the ground: turrets sit on the floes
      if f.t % 50 == 25 then for a = -1, 1 do fire(f.x + 4, f.y + 6, 0.25 + a * 0.08, bullet_speed(1)) end end
    end
    if f.hp <= 0 then
      score = score + FOE[f.kind].score * stage
      boom(f.x + 4, f.y + 4, 14)
      sfx(2)
      float(f.x, f.y, FOE[f.kind].score * stage)
      if rnd() < 0.1 then items[#items + 1] = {x = f.x, y = f.y, kind = rnd({"p", "p", "s", "b"})} end
      table.remove(foes, i)
    elseif f.y > 128 or f.x < -16 or f.x > 176 then
      table.remove(foes, i)
    elseif touch_ship(f.x + 4, f.y + 4, 6) then
      f.hp = 0
    end
  end
end

-- the guardian has three phases; each third of its health lost changes the attack
function update_boss()
  local b = boss
  if not b then return end
  b.t = b.t + 1
  if b.hit > 0 then b.hit = b.hit - 1 end
  if b.dying > 0 then boss_dying(b) return end
  if b.y < 14 then b.y = b.y + 0.5 return end
  local phase = b.hp > b.max * 2 / 3 and 1 or (b.hp > b.max / 3 and 2 or 3)
  if phase ~= b.phase then
    b.phase, shake, flash = phase, 10, 4
    sfx(4)
    for i = 1, 3 do boom(b.x + rnd(32), b.y + rnd(24), 8) end
  end
  local cx, cy = b.x + 16, b.y + 20
  local rate = max(0.6, 1 - (stage - 1) * 0.1)   -- later guardians fire more often
  if phase == 1 then
    b.x = 64 + sin(b.t / 300) * 50
    if b.t % flr(70 * rate) == 0 then ring(cx, cy, 12, b.t / 500, 0.9) sfx(6) end
    if b.t % flr(40 * rate) == 0 then fire_at({x = b.x + 12, y = b.y + 14}, bullet_speed(1.5)) end
  elseif phase == 2 then
    -- a slow double spiral while drifting
    b.x = 64 + sin(b.t / 220) * 40
    if b.t % max(3, flr(6 * rate)) == 0 then
      local a = b.t / 90
      fire(cx, cy, a, 0.9) fire(cx, cy, a + 0.5, 0.9)
      if b.t % 24 == 0 then sfx(6) end
    end
  else
    -- angry: fast weave, aimed fans and rings
    b.x = 64 + sin(b.t / 120) * 56
    if b.t % flr(45 * rate) == 0 then
      local a = atan2(ship.x + 4 - cx, ship.y + 4 - cy)
      for k = -2, 2 do fire(cx, cy, a + k * 0.04, bullet_speed(1.4)) end
      sfx(6)
    end
    if b.t % flr(90 * rate) == 45 then ring(cx, cy, 16, b.t / 300, 0.8) end
  end
  if b.hp <= 0 then
    b.dying, b.hp = 100, 0
    bullets = {}
    shake = 20
    sfx(4)
  end
end

-- the guardian breaks apart in a chain of explosions, then the next stage starts
function boss_dying(b)
  b.dying = b.dying - 1
  b.y = b.y + 0.15
  if b.dying % 8 == 0 then
    boom(b.x + rnd(32), b.y + rnd(26), 12)
    sfx(2)
  end
  if b.dying == 0 then
    for i = 1, 6 do boom(b.x + rnd(32), b.y + rnd(28), 20) end
    shake, flash = 30, 6
    sfx(4)
    score = score + 5000 * stage
    float(b.x + 8, b.y + 10, 5000 * stage)
    boss = nil
    stage = stage + 1
    banner = 150
    music(0)
    items[#items + 1] = {x = 76, y = 30, kind = "p"}
  end
end

function fire(x, y, angle, speed)
  bullets[#bullets + 1] = {x = x, y = y, dx = cos(angle) * speed, dy = sin(angle) * speed}
end

function ring(x, y, n, turn, speed)
  for a = 0, n - 1 do fire(x, y, a / n + turn, speed) end
end

function fire_at(f, speed)
  fire(f.x + 4, f.y + 6, atan2(ship.x + 4 - f.x - 4, ship.y + 4 - f.y - 6), speed)
end

function update_bullets()
  for i = #bullets, 1, -1 do
    local b = bullets[i]
    b.x, b.y = b.x + b.dx, b.y + b.dy
    if b.x < -4 or b.x > 164 or b.y < -4 or b.y > 124 then table.remove(bullets, i)
    elseif touch_ship(b.x, b.y, 2) then
      if bullets[i] ~= b then return end  -- the hit cleared every bullet
      table.remove(bullets, i)
    end
  end
end

function update_items()
  for i = #items, 1, -1 do
    local it = items[i]
    it.y = it.y + 0.6
    if abs(it.x - ship.x) < 8 and abs(it.y - ship.y) < 8 then
      if it.kind == "p" then ship.power = min(3, ship.power + 1)
      elseif it.kind == "s" then ship.shield = 600
      else bombs = bombs + 1 end
      score = score + 500
      float(it.x, it.y, ({p = "power!", s = "shield!", b = "bomb!"})[it.kind])
      sfx(1)
      parts[#parts + 1] = {x = it.x + 4, y = it.y + 4, ring = 1, life = 10, c = 10}
      table.remove(items, i)
    elseif it.y > 124 then table.remove(items, i) end
  end
end

-- is (x, y) within r of the ship? if so the ship is hit (unless blinking after a hit)
function touch_ship(x, y, r)
  local s = ship
  if abs(x - (s.x + 4)) > r or abs(y - (s.y + 4)) > r then return false end
  if s.inv > 0 then return false end
  if s.shield > 0 then s.shield = 0 s.inv = 60 sfx(1) return true end
  lives = lives - 1
  boom(s.x + 4, s.y + 4, 30)
  shake, flash = 20, 3
  sfx(4)
  s.inv, s.power = 150, max(1, s.power - 1)
  bullets = {}
  if lives <= 0 then
    mode, over_t = "over", 0
    new_hi = score > hi
    if new_hi then hi = score store(0, hi) end
    music(-1)
  end
  return true
end

-- ---------- effects ----------

function spark(x, y, c)
  for i = 1, 3 do parts[#parts + 1] = {x = x, y = y, dx = rnd(2) - 1, dy = rnd(2) - 1.5, life = 8, c = c} end
end

function boom(x, y, n)
  for i = 1, n do
    local a, v = rnd(), rnd(2)
    parts[#parts + 1] = {x = x, y = y, dx = cos(a) * v, dy = sin(a) * v, life = 14 + rnd(16), c = rnd({7, 10, 9, 8})}
  end
  parts[#parts + 1] = {x = x, y = y, ring = 1, life = 12, c = 7}
  parts[#parts + 1] = {x = x, y = y, ball = 2 + n / 6, life = 6, c = 7}
  shake = max(shake, 4)
end

function float(x, y, what)
  texts[#texts + 1] = {x = mid(0, x, 160 - textw(tostring(what))), y = y, s = tostring(what), life = 40}
end

function update_parts()
  for i = #parts, 1, -1 do
    local p = parts[i]
    p.life = p.life - 1
    if p.ring then p.ring = p.ring + (p.grow or 1.5)
    elseif p.ball then p.ball = p.ball * 0.8
    else p.x, p.y, p.dx, p.dy = p.x + p.dx, p.y + p.dy, p.dx * 0.95, p.dy * 0.95 end
    if p.life <= 0 then table.remove(parts, i) end
  end
  for i = #texts, 1, -1 do
    local t = texts[i]
    t.y, t.life = t.y - 0.4, t.life - 1
    if t.life <= 0 then table.remove(texts, i) end
  end
end

-- ---------- draw ----------

function draw_world()
  cls(0)
  for _, s in ipairs(stars) do if s.s < 0.8 then pix(s.x, s.y, 5) end end
  -- the ice planet: map rows scroll down and wrap every 64 cells (512 px)
  local y = flr(scroll) % 512
  map(0, 0, 0, y - 512, 20, 64)
  map(0, 0, 0, y, 20, 64)
  -- the nearer stars and streaks pass over the planet
  for _, s in ipairs(stars) do
    if s.s >= 0.8 then
      local c = s.s > 1.4 and 7 or 6
      pix(s.x, s.y, c)
      if s.s > 1.6 then pix(s.x, s.y - 1, 5) end
    end
  end
end

function draw_ship()
  local s = ship
  if s.inv > 0 and frame() % 6 < 3 then return end
  local n = s.bank < 0 and 2 or (s.bank > 0 and 3 or 1)
  spr(n, s.x, s.y)
  local f = frame() % 3
  pix(s.x + 3, s.y + 8 + f % 2, 9) pix(s.x + 4, s.y + 8 + f % 2, 10)
  if f == 0 then pix(s.x + 3, s.y + 10, 8) end
  if s.muzzle > 0 then circf(s.x + 4, s.y - 2, 2, 10) pix(s.x + 4, s.y - 2, 7) end
  if s.shield > 0 and (s.shield > 120 or frame() % 8 < 4) then
    circ(s.x + 4, s.y + 4, 7, 12)
    pix(s.x + 4 + cos(time()) * 7, s.y + 4 + sin(time()) * 7, 7)
  end
end

function draw_foes()
  for _, f in ipairs(foes) do
    if f.hit > 0 then pal(8, 7) pal(2, 7) pal(11, 7) pal(3, 7) end
    spr(FOE[f.kind].spr + flr(f.t / 8) % 2, f.x, f.y)
    pal()
  end
  local b = boss
  if b then
    if b.hit > 0 or (b.dying > 0 and frame() % 4 < 2) then for c = 1, 15 do pal(c, 7) end
    elseif b.phase == 3 and frame() % 20 < 10 then pal(2, 8) pal(13, 14) end
    spr(64, b.x, b.y, 4, 4)
    pal()
    -- health bar, split in thirds
    rectf(20, 11, 120, 3, 1)
    rectf(20, 11, 120 * max(0, b.hp) / b.max, 3, b.phase == 3 and 8 or 14)
    pix(60, 11, 0) pix(100, 11, 0) pix(60, 13, 0) pix(100, 13, 0)
  end
end

function draw_bullets()
  for _, b in ipairs(shots) do spr(4, b.x - 3, b.y - 4) end
  for _, b in ipairs(bullets) do
    circf(b.x, b.y, 1.5, frame() % 4 < 2 and 14 or 8)
    pix(b.x, b.y, 7)
  end
  for _, it in ipairs(items) do spr(({p = 22, s = 23, b = 24})[it.kind], it.x, it.y + sin(time() * 2) * 1.5) end
end

function draw_parts()
  for _, p in ipairs(parts) do
    if p.ring then circ(p.x, p.y, p.ring, p.life > 6 and p.c or 6)
    elseif p.ball then circf(p.x, p.y, p.ball, p.life > 3 and 7 or 10)
    else pix(p.x, p.y, p.life > 8 and p.c or 4) end
  end
  for _, t in ipairs(texts) do
    text(t.s, t.x + 1, t.y + 1, 0)
    text(t.s, t.x, t.y, t.life > 10 and 10 or 9)
  end
end

function draw_hud()
  rectf(0, 0, 160, 9, 0)
  text(string.format("%07d", score), 2, 2, 7)
  text("stage " .. stage, 80 - textw("stage " .. stage) / 2, 2, 13)
  text("hi " .. string.format("%07d", max(hi, score)), 158 - textw("hi 0000000"), 2, 6)
  for i = 1, lives do spr(26, 2 + (i - 1) * 8, 111) end
  for i = 1, bombs do spr(27, 150 - (i - 1) * 8, 111) end
end

-- text with a one-pixel dark outline, readable over anything
function outlined(s, x, y, c, scale)
  for oy = -1, 1 do for ox = -1, 1 do text(s, x + ox, y + oy, 0, scale) end end
  text(s, x, y, c, scale)
end

function centred(s, y, c, scale) scale = scale or 1 outlined(s, 80 - textw(s, scale) / 2, y, c, scale) end

function draw()
  local ox, oy = 0, 0
  if shake > 0 then ox, oy = rndi(-2, 2), rndi(-2, 2) end
  camera(ox, oy)
  draw_world()
  if mode == "title" then
    camera()
    spr(64, 64, 22 + sin(time() / 3) * 3, 4, 4)
    centred("COMET FLOE", 62, 12, 2)
    centred("the frost raiders are coming", 80, 6)
    centred("hi " .. hi, 90, 10)
    if flr(time() * 2) % 2 == 0 then centred("press \132 to launch", 104, 7) end
    return
  end
  draw_foes()
  draw_bullets()
  if mode ~= "over" then draw_ship() end
  draw_parts()
  camera()
  if bomb_flash > 0 then swap(0, bomb_flash % 4 < 2 and 7 or 12)
  elseif flash > 0 then swap(0, 2)
  else swap() end
  draw_hud()
  if banner > 0 then centred("STAGE " .. stage, 50, 10, 2) end
  if warn > 0 and flr(warn / 15) % 2 == 0 then
    rectf(0, 52, 160, 14, 8)
    centred("WARNING", 53, 7, 2)
  end
  if mode == "over" then
    rectf(24, 40, 112, 44, 0) rect(24, 40, 112, 44, 8)
    centred("GAME OVER", 45, 8, 2)
    centred(new_hi and "new high score!" or ("score " .. score), 62, new_hi and 11 or 7)
    if over_t > LOCK and flr(time() * 2) % 2 == 0 then centred("press \132", 73, 6) end
  end
end
