-- aurora loops: a 16-step music toy
-- paint notes on the grid; the loop plays
-- forever and the northern lights dance.
-- mouse: click or drag over cells to paint,
--   click a voice or the tempo arrows
-- arrows: move   A: note on/off
-- B: next voice   X: clear   Y: random mix
-- - and +: tempo
-- your loop is saved (store/recall), so it
-- is still there next time.
--
-- the title theme is song 0 (music tab);
-- the horizon is the map (map tab).

COLS, ROWS = 16, 8
GX, GY, CS = 16, 14, 8          -- grid position and cell size
BAR_Y = 98                      -- the voice and tempo buttons
SCALE = {0, 3, 5, 7, 10, 12}    -- minor pentatonic, low to high
ROOT = 57                       -- A3
KICK, HAT = 8, 7                -- the two drum rows
VOICES = {"bell", "glass", "reed", "pad"}
VOICE_COL = {12, 14, 10, 11}    -- each voice's colour
TEMPO_MIN, TEMPO_STEP = 40, 8   -- slowest tempo; no top limit
SAVE_FLAG, SAVE_BPM, SAVE_VOICE = 0, 17, 18   -- store slots; 1-16 hold the columns

function init()
  grid = {}
  for c = 1, COLS do grid[c] = {} end
  step, timer, bpm, voice = 0, 0, 112, 1
  cx, cy = 1, 1
  sparks, ripples, glow = {}, {}, {}
  for r = 1, ROWS do glow[r] = 0 end
  stars = {}
  for i = 1, 40 do stars[i] = {x = rndi(0, 159), y = rndi(0, 90), c = i % 5 == 0 and 7 or 5, phase = rndi(0, 89)} end
  if not load_loop() then surprise() end
  mode = "title"
  last_mouse, paint = false, nil
  music(0)
end

-- ---------- the loop ----------

function surprise()
  for c = 1, COLS do
    for r = 1, ROWS do grid[c][r] = nil end
    if rnd() < 0.55 then grid[c][rndi(1, 6)] = rndi(1, 4) end
    if c % 4 == 1 then grid[c][KICK] = 1 end
    if c % 2 == 0 and rnd() < 0.7 then grid[c][HAT] = 1 end
  end
end

-- each column is saved as one number: 3 bits per row (0 empty, 1-4 voice)
function save_loop()
  for c = 1, COLS do
    local v = 0
    for r = 1, ROWS do v = v * 8 + (grid[c][r] or 0) end
    store(c, v)
  end
  store(SAVE_BPM, bpm) store(SAVE_VOICE, voice) store(SAVE_FLAG, 1)
end

function load_loop()
  if recall(SAVE_FLAG) ~= 1 then return false end
  for c = 1, COLS do
    local v = recall(c)
    for r = ROWS, 1, -1 do
      local x = v % 8
      grid[c][r] = x > 0 and x or nil
      v = flr(v / 8)
    end
  end
  bpm, voice = recall(SAVE_BPM), recall(SAVE_VOICE)
  return true
end

function pitch(r) return ROOT + SCALE[7 - r] end   -- row 1 is the highest note

function sound_cell(c, r, ticks)
  local v = grid[c][r]
  if r == KICK then sfx(0, 3)
  elseif r == HAT then sfx(1, 2)
  else note(pitch(r), v - 1, ticks, r % 2) end
end

function play_column(c)
  for r = 1, ROWS do
    local v = grid[c][r]
    if v then
      sound_cell(c, r, 18)
      local x, y = GX + (c - 1) * CS + 4, GY + (r - 1) * CS + 4
      local col = r >= HAT and 7 or VOICE_COL[v]
      ripples[#ripples + 1] = {x = x, y = y, r = 1, c = col}
      for i = 1, 5 do
        local a = rnd()
        sparks[#sparks + 1] = {x = x, y = y, dx = cos(a) * rnd(1.5), dy = sin(a) * rnd(1.5) - 0.6, life = 20 + rnd(20), c = r >= HAT and 6 or col}
      end
      glow[r] = 1
    end
  end
end

function set_cell(c, r, on)
  if on then grid[c][r] = r >= HAT and 1 or voice else grid[c][r] = nil end
  if on then sound_cell(c, r, 14) end
  save_loop()
end

-- ---------- update ----------

-- the buttons act once per press (btnp repeats while held, which would flicker a note on and off); arrows repeat
now, last = {}, {}
function read_pad() for b = 0, 7 do last[b], now[b] = now[b], btn(b) end end
function pressed(b) return now[b] and not last[b] end

function update()
  read_pad()
  update_effects()
  if mode == "title" then
    local _, _, down = mouse()
    if pressed(4) or (down and not last_mouse) then mode = "play" music(-1) step, timer = 0, 0 end
    last_mouse = down
    return
  end
  -- the clock: 4 steps per beat
  timer = timer + bpm * 4 / 3600
  if timer >= 1 then
    timer = timer - 1
    step = step % COLS + 1
    play_column(step)
  end
  if btnp(0) then cx = (cx - 2) % COLS + 1 end
  if btnp(1) then cx = cx % COLS + 1 end
  if btnp(2) then cy = (cy - 2) % ROWS + 1 end
  if btnp(3) then cy = cy % ROWS + 1 end
  if pressed(4) then set_cell(cx, cy, not grid[cx][cy]) end
  if pressed(5) then voice = voice % 4 + 1 save_loop() end
  if pressed(6) then for c = 1, COLS do grid[c] = {} end save_loop() end
  if pressed(7) then surprise() save_loop() end
  if keyp("-") then tempo(-TEMPO_STEP) end
  if keyp("=") or keyp("+") then tempo(TEMPO_STEP) end
  update_mouse()
end

function tempo(d) bpm = max(TEMPO_MIN, bpm + d) save_loop() end

-- click a cell to toggle it, then drag to paint (or erase) more cells the same way
function update_mouse()
  local mx, my, down = mouse()
  local c, r = flr((mx - GX) / CS) + 1, flr((my - GY) / CS) + 1
  local on_grid = c >= 1 and c <= COLS and r >= 1 and r <= ROWS
  if down and not last_mouse then
    if on_grid then
      cx, cy = c, r
      paint = not grid[c][r]
      set_cell(c, r, paint)
    elseif my >= BAR_Y and my < BAR_Y + 9 then
      for i = 1, 4 do if mx >= 4 + (i - 1) * 30 and mx < 32 + (i - 1) * 30 then voice = i save_loop() end end
      if mx >= 128 and mx < 140 then tempo(-TEMPO_STEP) end
      if mx >= 144 and mx < 156 then tempo(TEMPO_STEP) end
    end
  elseif down and paint ~= nil and on_grid and (grid[c][r] ~= nil) ~= paint then
    cx, cy = c, r
    set_cell(c, r, paint)
  end
  if not down then paint = nil end
  last_mouse = down
end

function update_effects()
  for i = #sparks, 1, -1 do
    local s = sparks[i]
    s.x, s.y, s.dy, s.life = s.x + s.dx, s.y + s.dy, s.dy + 0.03, s.life - 1
    if s.life <= 0 then table.remove(sparks, i) end
  end
  for i = #ripples, 1, -1 do
    local p = ripples[i]
    p.r = p.r + 0.6
    if p.r > 12 then table.remove(ripples, i) end
  end
  for r = 1, ROWS do glow[r] = glow[r] * 0.9 end
end

-- ---------- draw ----------

-- two curtains of light; their height follows how many notes just played
function aurora(top_y)
  local t = time()
  local energy = 0
  for r = 1, 6 do energy = energy + glow[r] end
  for layer = 0, 1 do
    local hi, lo = ({11, 13})[layer + 1], ({3, 2})[layer + 1]
    for x = 0, 159, 2 do
      local base = top_y + layer * 14 + sin(x / 97 + t * 0.07 + layer * 0.4) * 12 + sin(x / 41 - t * 0.23) * 5
      local h = 22 + energy * 8 + sin(x / 19 + t * 0.6 + layer) * 6
      dither(layer == 0 and 0x5a5a or 0xa5a5, -1)
      rectf(x, base, 2, h * 0.35, hi)
      dither(0xedb7, -1)
      rectf(x, base + h * 0.35, 2, h * 0.65, lo)
    end
  end
  dither()
end

function draw_sky(top_y)
  cls(0)
  for i, s in ipairs(stars) do
    if (frame() + s.phase) % 90 > 4 then pix(s.x, s.y, s.c) end
  end
  aurora(top_y)
  map(0, 0, 0, 82, 20, 2)   -- the snowy horizon
end

-- the conductor penguin waves his baton on every beat
function draw_conductor(x, y, scale)
  local up = (mode == "title" and flr(time() * 100 / 60 * 2) or flr((step - 1) / 2)) % 2 == 0
  local sx = up and 0 or 8
  for k = 1, 15 do pal(k, 13) end            -- a lavender outline first
  for _, o in ipairs({{-1, 0}, {1, 0}, {0, -1}, {0, 1}}) do sspr(sx, 8, 8, 8, x + o[1], y + o[2], 8 * scale, 8 * scale) end
  pal()
  sspr(sx, 8, 8, 8, x, y, 8 * scale, 8 * scale)
end

function outlined(s, x, y, c, scale)
  for oy = -1, 1 do for ox = -1, 1 do text(s, x + ox, y + oy, 0, scale) end end
  text(s, x, y, c, scale)
end

function centred(s, y, c, scale) scale = scale or 1 outlined(s, 80 - textw(s, scale) / 2, y, c, scale) end

function draw_title()
  draw_sky(20)
  centred("AURORA LOOPS", 18, 11, 2)
  centred("music under the northern lights", 34, 6)
  draw_conductor(72, 70, 2)
  if flr(time() * 2) % 2 == 0 then centred("press \132 to play", 100, 7) end
  centred("paint notes, the lights dance", 110, 13)
end

function draw_grid()
  -- a dark veil behind the grid keeps the notes readable over the lights
  dither(0x5a5a, -1) rectf(GX - 2, GY - 2, COLS * CS + 4, ROWS * CS + 4, 0) dither()
  rect(GX - 3, GY - 3, COLS * CS + 6, ROWS * CS + 6, 13)
  for c = 1, COLS do
    for r = 1, ROWS do
      local x, y = GX + (c - 1) * CS, GY + (r - 1) * CS
      local v = grid[c][r]
      local beat = (c - 1) % 4 == 0
      if v then
        local col = r >= HAT and (r == KICK and 9 or 6) or VOICE_COL[v]
        rectf(x + 1, y + 1, 6, 6, col)
        if c == step then rectf(x, y, 8, 8, 7) rectf(x + 2, y + 2, 4, 4, col) end
      else
        pix(x + 3, y + 3, beat and 5 or 1) pix(x + 4, y + 4, beat and 5 or 1)
        if c == step then rect(x + 1, y + 1, 6, 6, 5) end
      end
    end
  end
  -- row icons: note gems light up when their row plays; the drums are pictures
  for r = 1, ROWS do
    local y = GY + (r - 1) * CS
    if r == KICK then spr(1, 4, y)
    elseif r == HAT then spr(2, 4, y)
    else
      pal(7, glow[r] > 0.3 and 7 or 13)
      spr(3, 4, y)
      pal()
    end
  end
  local x, y = GX + (cx - 1) * CS, GY + (cy - 1) * CS
  if frame() % 30 < 20 then rect(x - 1, y - 1, 10, 10, 10) end
end

function draw_bar()
  for i = 1, 4 do
    local x = 4 + (i - 1) * 30
    rectf(x, BAR_Y, 28, 9, i == voice and VOICE_COL[i] or 1)
    text(VOICES[i], x + 14 - textw(VOICES[i]) / 2, BAR_Y + 2, i == voice and 0 or 6)
  end
  rectf(128, BAR_Y, 12, 9, 1) text("-", 132, BAR_Y + 2, 6)
  rectf(144, BAR_Y, 12, 9, 1) text("+", 148, BAR_Y + 2, 6)
  text("\132note \133voice \134clear \135mix", 80 - textw("\132note \133voice \134clear \135mix") / 2, 111, 5)
end

function draw()
  if mode == "title" then draw_title() return end
  draw_sky(18)
  draw_grid()
  for _, p in ipairs(ripples) do circ(p.x, p.y, p.r, p.c) end
  for _, s in ipairs(sparks) do pix(s.x, s.y, s.life > 10 and s.c or 5) end
  draw_conductor(146, 80, 1)
  draw_bar()
  outlined("AURORA LOOPS", 3, 3, 7)
  local b = bpm .. " bpm"
  outlined(b, 157 - textw(b), 3, 6)
end
