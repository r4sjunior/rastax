-- Port do gerador de fases do RASTAX web (js/level.js + js/levels.js).
-- Gera só DADOS em metros (prédios, decoração, sementes, checkpoints...). O Builder transforma em Parts.
local Gen = {}

local band, bxor, rshift, bor = bit32.band, bit32.bxor, bit32.rshift, bit32.bor
local U32 = 4294967296
local BASE = -30

local function imul(a, b)
	local ah, al = rshift(a, 16), band(a, 0xffff)
	local bh, bl = rshift(b, 16), band(b, 0xffff)
	local hi = ((ah * bl + al * bh) % 65536) * 65536
	return (al * bl + hi) % U32
end

-- mesmo PRNG do jogo web: mesmos seeds → mesmas cidades
function Gen.mulberry32(a)
	a = a % U32
	return function()
		a = (a + 0x6d2b79f5) % U32
		local t = imul(bxor(a, rshift(a, 15)), bor(1, a))
		t = bxor((t + imul(bxor(t, rshift(t, 7)), bor(61, t))) % U32, t)
		return bxor(t, rshift(t, 14)) / U32
	end
end

Gen.DEFAULT_SEQ = {
	"roof", "roof", "climb", "roof", "pillars", "CP",
	"roof", "turn", "beam", "roof", "climb", "drop", "CP",
	"mover", "roof", "bounce", "roof", "CP",
	"turn", "pillars", "climb", "roof", "gapLong", "CP",
	"mover", "turn", "climb", "roof", "climb", "CP",
	"beam", "pillars", "roof", "bounce", "drop", "CP",
	"roof", "turn", "roof", "gapLong", "roof", "finish",
}

function Gen.makeSeq(seed, D, sections)
	local rnd = Gen.mulberry32(seed * 7919 + 13)
	local function pick(arr) return arr[math.floor(rnd() * #arr) + 1] end
	local pool = { "roof", "climb", "pillars", "beam", "mover", "bounce", "gapLong", "drop" }
	local function push(...) for _, v in { ... } do table.insert(pool, v) end end
	if D >= 0.1 then push("stairs") end
	if D >= 0.2 then push("zig", "climb") end
	if D >= 0.3 then push("tower", "leap") end
	if D >= 0.45 then push("mover2", "zig", "pillars") end
	if D >= 0.65 then push("tower", "leap", "beam", "mover2") end
	local seq = { "roof", "roof" }
	local prev = ""
	for i = 0, sections - 1 do
		local n = 3 + math.round(D * 2) + (rnd() < 0.5 and 1 or 0)
		for _ = 1, n do
			local c = pick(pool)
			local t = 0
			while t < 4 and c == prev do c = pick(pool); t += 1 end
			table.insert(seq, c)
			prev = c
			if c ~= "roof" and rnd() > 0.35 + D * 0.5 then table.insert(seq, "roof"); prev = "roof" end
		end
		if i % 2 == 1 then table.insert(seq, "turn") end
		table.insert(seq, "roof"); table.insert(seq, "CP")
	end
	for _, v in { "roof", "turn", "roof", D > 0.5 and "leap" or "gapLong", "roof", "finish" } do table.insert(seq, v) end
	return seq
end

-- def = { seed, seq, diff }
function Gen.generate(def)
	local seedNum = def.seed or 7
	local SEQ = def.seq or Gen.DEFAULT_SEQ
	local D = math.clamp(def.diff or 0, 0, 1)
	local rnd = Gen.mulberry32(seedNum)
	local function R(a, b) return a + (b - a) * rnd() end
	local function pick(arr) return arr[math.floor(rnd() * #arr) + 1] end

	local out = {
		buildings = {}, parts = {}, bulbs = {}, seeds = {}, movers = {}, pads = {},
		checkpoints = {}, hints = {}, murals = {}, banners = {}, city = {},
	}
	local pathPts = {}

	-- part decorativa ou sólida: shape 'box' | 'cyl' (vertical)
	local function part(shape, mat, sx, sy, sz, x, y, z, collide)
		table.insert(out.parts, { shape = shape, mat = mat, sx = sx, sy = sy, sz = sz, x = x, y = y, z = z, collide = collide })
	end

	local function building(cx, cz, w, d, top, o)
		o = o or {}
		local facade = o.facade
		if facade == nil then facade = math.floor(rnd() * 8) end
		local neon = o.neon
		if neon == nil then neon = pick({ "neonR", "neonY", "neonG" }) end
		table.insert(out.buildings, { cx = cx, cz = cz, w = w, d = d, top = top, facade = facade, neon = neon })
	end

	-- ---------- referencial do percurso ----------
	local DIRS = { { 0, 1 }, { 1, 0 }, { 0, 1 }, { -1, 0 } }
	local di, ox, oz, s, top = 0, 0, 0, 0, 12
	local function dir() return DIRS[(di % 4) + 1] end
	local function P(along, lat)
		local d = dir()
		return ox + d[1] * along + d[2] * lat, oz + d[2] * along - d[1] * lat
	end
	local function dims(L, W)
		if dir()[1] ~= 0 then return L, W end
		return W, L
	end

	local function seed(x, y, z)
		table.insert(out.seeds, { x = x, y = y, z = z, c = #out.seeds % 3 })
	end

	local function mural(info, along, lat, normalSign, key)
		local d = dir()
		local h = math.min(4.2, info.top - BASE - 2)
		local w = math.min(info.W - 1.2, h * 2)
		if w < 2 then return end
		local px, pz = P(along + normalSign * 0.04, lat)
		local idx = key
		if idx == nil then idx = math.floor(rnd() * 5) end
		table.insert(out.murals, { x = px, y = info.top - 0.6 - w / 4, z = pz, w = w, nx = d[1] * normalSign, nz = d[2] * normalSign, idx = idx })
	end

	local function decorate(info)
		local placed = {}
		local function spot(sa, sl)
			for _ = 1, 14 do
				local a = R(info.s0 + 1.2 + sa / 2, info.s1 - 1.2 - sa / 2)
				local l = R(info.lat - info.W / 2 + 0.7 + sl / 2, info.lat + info.W / 2 - 0.7 - sl / 2)
				if math.abs(l) < 1.7 + sl / 2 then continue end
				local clash = false
				for _, p in placed do
					if math.abs(p.a - a) < (p.sa + sa) / 2 + 0.5 and math.abs(p.l - l) < (p.sl + sl) / 2 + 0.5 then clash = true; break end
				end
				if clash then continue end
				table.insert(placed, { a = a, l = l, sa = sa, sl = sl })
				local x, z = P(a, l)
				return { x = x, z = z, a = a, l = l }
			end
			return nil
		end
		local y0 = info.top
		local nAC = math.floor(R(0, 3.2))
		for _ = 1, nAC do
			local p = spot(1.5, 1.1)
			if not p then continue end
			local w, d = dims(1.5, 1.1)
			part("box", "metal", w, 0.95, d, p.x, y0 + 0.475, p.z, true)
			part("cyl", "dark", 0.72, 0.05, 0.72, p.x, y0 + 0.975, p.z, false)
			if rnd() < 0.35 then seed(p.x, y0 + 2.0, p.z) end
		end
		if rnd() < 0.4 then
			local p = spot(2.3, 2.3)
			if p then
				part("box", "dark", 2.3, 0.5, 2.3, p.x, y0 + 0.25, p.z, true)
				part("cyl", "tank", 2.0, 1.8, 2.0, p.x, y0 + 1.4, p.z, true)
				part("cyl", "tank", 1.5, 0.5, 1.5, p.x, y0 + 2.55, p.z, true)
				seed(p.x, y0 + 3.6, p.z)
			end
		end
		if rnd() < 0.35 then
			local p = spot(0.4, 0.4)
			if p then
				local h = R(3, 5.5)
				part("cyl", "dark", 0.13, h, 0.13, p.x, y0 + h / 2, p.z, false)
				part("box", "dark", 1.2, 0.04, 0.04, p.x, y0 + h * 0.8, p.z, false)
				table.insert(out.bulbs, { x = p.x, y = y0 + h + 0.06, z = p.z, c = 1, s = 1.4 })
			end
		end
		-- varal de lâmpadas atravessando o percurso
		if rnd() < 0.5 and info.L > 8 then
			local a = R(info.s0 + 2, info.s1 - 2)
			local l0, l1 = info.lat - info.W / 2 + 0.35, info.lat + info.W / 2 - 0.35
			local x0, z0 = P(a, l0)
			local x1, z1 = P(a, l1)
			part("cyl", "dark", 0.15, 3.7, 0.15, x0, y0 + 1.85, z0, false)
			part("cyl", "dark", 0.15, 3.7, 0.15, x1, y0 + 1.85, z1, false)
			local n = math.max(8, math.round(info.W * 1.6))
			for i = 0, n, 2 do
				local u = i / n
				local sag = 0.55 * (1 - (2 * u - 1) ^ 2)
				table.insert(out.bulbs, { x = x0 + (x1 - x0) * u, y = y0 + 3.55 - sag, z = z0 + (z1 - z0) * u, c = (i // 2) % 3 + 1, s = 1 })
			end
		end
		-- pano rasta pendurado numa lateral
		if rnd() < 0.35 then
			local side = rnd() < 0.5 and -1 or 1
			local lat = info.lat + side * (info.W / 2 + 0.03)
			local x, z = P(R(info.s0 + 1.5, info.s1 - 1.5), lat)
			local d = dir()
			table.insert(out.banners, { x = x, y = y0 - 0.3, z = z, nx = d[2] * side, nz = -d[1] * side })
		end
	end

	-- ---------- trechos ----------
	local last = nil
	local function roof(o)
		o = o or {}
		local gap = o.gap; if gap == nil then gap = R(2.2 + 0.5 * D, 3.5 + 0.8 * D) end
		local dy = o.dy; if dy == nil then dy = R(-2.2, 0.9) end
		local L = o.L; if L == nil then L = R(8 - 1.5 * D, 13 - 3 * D) end
		local W = o.W; if W == nil then W = R(7 - 2 * D, 10.5 - 3 * D) end
		local lat = o.lat; if lat == nil then lat = R(-1.1, 1.1) end
		local prevTop = top
		top = math.max(4, math.min(42, top + dy))
		if gap > 1.4 and o.gapSeed ~= false then
			local mx, mz = P(s + gap / 2, 0)
			seed(mx, math.max(prevTop, top) + 1.5, mz)
		end
		local s0 = s + gap
		local s1 = s0 + L
		local cx, cz = P(s0 + L / 2, lat)
		local w, d = dims(L, W)
		building(cx, cz, w, d, top, o)
		local info = { s0 = s0, s1 = s1, lat = lat, W = W, L = L, top = top, prevTop = prevTop }
		if o.seedsOn ~= false then
			local n = L > 10.5 and 3 or 2
			for i = 0, n - 1 do
				local a = s0 + L * (i + 1) / (n + 1)
				local px, pz = P(a, math.sin(a * 0.7) * 0.7)
				seed(px, top + 1.1, pz)
			end
		end
		if o.props ~= false then decorate(info) end
		if top - prevTop > 0.8 or rnd() < 0.25 then mural(info, s0, lat, -1) end
		local px, pz = P(s0 + L / 2, 0)
		table.insert(pathPts, { px, pz })
		s = s1
		last = info
		return info
	end

	local shown = {}
	local function hint(id, text, along)
		if shown[id] then return end
		shown[id] = true
		local x, z = P(along, 0)
		table.insert(out.hints, { x = x, y = top, z = z, r = 7, text = text })
	end

	local function climbChunk()
		hint("climb", "Corra contra a parede para <b>ESCALAR</b>", s - 3)
		local gap = rnd() < 0.65 and 0 or R(0.9, 1.3)
		local dy = math.min(2.6, R(1.7, 2.5) + 0.15 * D)
		local L = R(9 - 2 * D, 12 - 2 * D)
		local W = R(7 - 1.5 * D, 10 - 2 * D)
		local info = roof({ gap = gap, dy = dy, L = L, W = W })
		mural(info, info.s0, info.lat, -1, 1)
	end

	local function tower()
		hint("tower", "Torre! Escale de novo logo após subir", s - 3)
		local dy = R(2.0, 2.5); local L = R(4.5, 5.5); local W = R(6, 8)
		roof({ gap = 0, dy = dy, L = L, W = W, props = false })
		dy = R(2.0, 2.5); L = R(9, 11); W = R(7, 9)
		roof({ gap = 0, dy = dy, L = L, W = W })
	end

	local function stairs()
		hint("stairs", "Suba os blocos pulando", s - 2)
		local n = 4 + math.round(2 * D)
		local sz = 2.4 - 0.5 * D
		for i = 0, n - 1 do
			local gap = R(1.5, 2.1) + 0.5 * D
			top = math.min(42, top + R(0.6, 1.0))
			local s0 = s + gap
			local cx, cz = P(s0 + sz / 2, math.sin(i * 1.3) * 0.5)
			building(cx, cz, sz, sz, top)
			seed(cx, top + 1.2, cz)
			table.insert(pathPts, { cx, cz })
			s = s0 + sz
		end
		local gap = R(2.0, 2.6); local dy = R(-0.3, 0.3)
		roof({ gap = gap, dy = dy })
	end

	local function zig()
		hint("zig", "Zigue-zague — mire na diagonal", s - 2)
		local n = 4 + math.round(2 * D)
		local sz = 2.1 - 0.4 * D
		for i = 0, n - 1 do
			local gap = R(1.4, 1.9) + 0.4 * D
			top = math.max(4, top + R(-0.5, 0.5))
			local s0 = s + gap
			local lat = (i % 2 == 1 and 1 or -1) * (1.3 + 0.5 * D)
			local cx, cz = P(s0 + sz / 2, lat)
			building(cx, cz, sz, sz, top)
			seed(cx, top + 1.25, cz)
			table.insert(pathPts, { cx, cz })
			s = s0 + sz
		end
		local gap = R(2.2, 2.7); local dy = R(-0.4, 0.4)
		roof({ gap = gap, dy = dy })
	end

	local function leap()
		hint("leap", "<b>SHIFT</b> + pulo e agarre a borda", s - 4)
		local gap = R(4.6, 5.0) + 0.3 * D; local dy = R(0.8, 1.1); local L = R(10, 12)
		roof({ gap = gap, dy = dy, L = L })
	end

	local function pillars()
		hint("pillars", "Pulos curtos e precisos — <b>ESPAÇO</b> para pular", s - 2)
		local n = 3 + math.floor(rnd() * 3) + math.round(2 * D)
		for i = 0, n - 1 do
			local gap = R(1.9 + 0.4 * D, 2.5 + 0.6 * D)
			top = math.max(4, top + R(-0.6 - 0.4 * D, 0.6 + 0.4 * D))
			local sz = 1.9 - 0.5 * D
			local s0 = s + gap
			local lat = (i % 2 == 1 and 1 or -1) * (R(0.2, 0.65) + 0.5 * D)
			local cx, cz = P(s0 + sz / 2, lat)
			building(cx, cz, sz, sz, top)
			seed(cx, top + 1.25, cz)
			table.insert(pathPts, { cx, cz })
			s = s0 + sz
		end
		local gap = R(2.2, 2.7); local dy = R(-0.4, 0.4)
		roof({ gap = gap, dy = dy })
	end

	local function beam()
		hint("beam", "Equilíbrio na viga", s - 2)
		local gap = R(9, 12) + 3 * D
		local mx, mz = P(s + gap / 2, 0)
		local w, d = dims(gap + 0.6, 0.55 - 0.18 * D)
		part("box", "wood", w, 0.3, d, mx, top - 0.15, mz, true)
		for i = 1, 3 do
			local px, pz = P(s + gap * i / 4, 0)
			seed(px, top + 1.0, pz)
		end
		roof({ gap = gap, dy = 0, gapSeed = false })
	end

	local function mover(chain)
		hint("mover", "Plataforma móvel — <b>calcule o tempo</b>", s - 2)
		local gap = R(10, 12.5) + 2 * D
		local size = 3 - 0.8 * D
		local d = dir()
		local bx, bz = P(0, 0)
		local a0, a1 = s + 1.5 + size / 2, s + gap - 1.5 - size / 2
		local w, dd = dims(size, size)
		local period = R(4.2, 5.2) * (1 - 0.25 * D)
		local phase = rnd() * 6.28
		table.insert(out.movers, { bx = bx, bz = bz, dx = d[1], dz = d[2], a0 = a0, a1 = a1, y = top, w = w, d = dd, period = period, phase = phase })
		local mx, mz = P(s + gap / 2, 0)
		seed(mx, top + 1.4, mz)
		if chain then
			roof({ gap = gap, dy = 0, L = 2.6, W = 2.6, lat = 0, props = false, seedsOn = false, gapSeed = false })
		else
			local dy = R(0, 0.6)
			roof({ gap = gap, dy = dy, gapSeed = false })
		end
	end

	local function bounce()
		hint("bounce", "Pise no <b>pad verde</b> para voar", s - 6)
		local px, pz = P(s - 2.0, 0)
		table.insert(out.pads, { x = px, y = top, z = pz })
		for i = 0, 2 do seed(px, top + 2.2 + i * 1.4, pz) end
		local gap = R(2.2, 2.7); local dy = R(4.3, 5.1); local L = R(10, 13)
		roof({ gap = gap, dy = dy, L = L })
	end

	local function drop()
		local dy = R(-7, -5)
		roof({ gap = 3, dy = dy, L = 14, W = 12 })
	end

	local function gapLong()
		hint("sprint", "Segure <b>SHIFT</b> para o pulo longo", s - 4)
		local gap = R(4.6, 5.1) + 0.5 * D; local dy = R(-1.4, -0.6) - 0.5 * D
		roof({ gap = gap, dy = dy, L = 12 - 2 * D })
	end

	local function turn()
		local size = R(11, 13)
		local gap = R(2.2, 3.0); local dy = R(-0.8, 0.8)
		local info = roof({ gap = gap, dy = dy, L = size, W = size, lat = 0, props = false })
		local cx, cz = P(info.s0 + size / 2, 0)
		ox, oz = cx, cz
		di += 1
		s = size / 2
		part("cyl", "dark", 0.22, 4.5, 0.22, cx + 2.6, top + 2.25, cz + 2.6, false)
		table.insert(out.bulbs, { x = cx + 2.6, y = top + 4.6, z = cz + 2.6, c = 2, s = 2.2, light = true })
	end

	local function checkpoint()
		local info = last
		local along = info.s0 + 2.6
		local px, pz = P(along, 0)
		local fx, fz = P(along, info.lat + info.W / 2 - 1.0)
		local d = dir()
		table.insert(out.checkpoints, { x = px, y = info.top, z = pz, fx = fx, fz = fz, dx = d[1], dz = d[2] })
	end

	local function finishChunk()
		local dy = R(-0.6, 0.6)
		local info = roof({ gap = 3, dy = dy, L = 20, W = 18, lat = 0, props = false, seedsOn = false })
		local along = info.s0 + 11
		local cx, cz = P(along, 0)
		local d = dir()
		local tx, tz = P(info.s1 + 5, 0)
		local w, dd = dims(8, 10)
		building(tx, tz, w, dd, info.top + 22, { facade = 6, neon = "neonG" })
		local mx, mz = P(info.s1 + 1 - 0.04, 0)
		table.insert(out.murals, { x = mx, y = info.top + 6, z = mz, w = 9, nx = -d[1], nz = -d[2], idx = 0, big = true })
		for i = 0, 4 do
			local px, pz = P(info.s0 + 2 + i * 1.8, math.sin(i) * 1.2)
			seed(px, info.top + 1.1, pz)
		end
		out.finish = { x = cx, y = info.top, z = cz, r = 2.6, dx = d[1], dz = d[2] }
	end

	-- ---------- roteiro da fase ----------
	local start = roof({ gap = 0, dy = 0, L = 16, W = 12, lat = 0, props = false, seedsOn = false })
	do
		local sx, sz = P(3, 0)
		local d = dir()
		out.start = { x = sx, y = start.top, z = sz, dx = d[1], dz = d[2] }
		local ax, az = P(8, 0); seed(ax, start.top + 1.1, az)
		local bx, bz = P(12, 0); seed(bx, start.top + 1.1, bz)
	end
	mural(start, 0, 0, -1, 0)

	local handlers = {
		roof = function() roof() end, climb = climbChunk, pillars = pillars, beam = beam,
		mover = function() mover(false) end, bounce = bounce, drop = drop, gapLong = gapLong,
		turn = turn, CP = checkpoint, finish = finishChunk, tower = tower, stairs = stairs,
		zig = zig, leap = leap, mover2 = function() mover(true); mover(false) end,
	}
	for _, c in SEQ do
		local h = handlers[c]
		if h then h() end
	end

	local length = 0
	for i = 2, #pathPts do
		length += math.sqrt((pathPts[i][1] - pathPts[i - 1][1]) ^ 2 + (pathPts[i][2] - pathPts[i - 1][2]) ^ 2)
	end
	out.length = length

	-- ---------- cidade de fundo ----------
	local minX, maxX, minZ, maxZ = math.huge, -math.huge, math.huge, -math.huge
	for _, b in out.buildings do
		minX = math.min(minX, b.cx - b.w / 2); maxX = math.max(maxX, b.cx + b.w / 2)
		minZ = math.min(minZ, b.cz - b.d / 2); maxZ = math.max(maxZ, b.cz + b.d / 2)
	end
	out.bounds = { minX = minX, maxX = maxX, minZ = minZ, maxZ = maxZ }
	local function distCourse(x, z)
		local m = math.huge
		for _, b in out.buildings do
			local dx = math.max(math.abs(x - b.cx) - b.w / 2, 0)
			local dz = math.max(math.abs(z - b.cz) - b.d / 2, 0)
			m = math.min(m, math.sqrt(dx * dx + dz * dz))
		end
		return m
	end
	local pad = 70
	local tries = 0
	while tries < 900 and #out.city < 190 do
		tries += 1
		local x, z = R(minX - pad, maxX + pad), R(minZ - pad, maxZ + pad)
		local w, d = R(7, 17), R(7, 17)
		if distCourse(x, z) < 10 + math.max(w, d) * 0.7 then continue end
		local clash = false
		for _, c in out.city do
			if math.abs(c.x - x) < (c.w + w) / 2 + 3 and math.abs(c.z - z) < (c.d + d) / 2 + 3 then clash = true; break end
		end
		if clash then continue end
		local tall = rnd() < 0.12
		table.insert(out.city, { x = x, z = z, w = w, d = d, top = tall and R(35, 70) or R(-12, 30), tint = math.floor(rnd() * 8) })
	end
	out.extent = { minX = minX - pad - 10, maxX = maxX + pad + 10, minZ = minZ - pad - 10, maxZ = maxZ + pad + 10 }
	return out
end

-- dados das 20 fases (Config.LEVELS)
function Gen.forLevel(lv)
	local seq = lv.n == 1 and Gen.DEFAULT_SEQ or Gen.makeSeq(lv.seed, lv.diff, lv.sections)
	return Gen.generate({ seed = lv.seed, seq = seq, diff = lv.diff })
end

return Gen
