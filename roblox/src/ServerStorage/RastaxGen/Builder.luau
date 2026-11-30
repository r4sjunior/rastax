-- Transforma os dados do LevelGen em Parts. Rodado no modo Edit do Studio (ver Build.luau),
-- então as fases ficam salvas no place e podem ser editadas à mão.
local Builder = {}

local S = 3
local BASE = -30

local TINTS = { "#f3d9a8", "#ec9474", "#86cdbd", "#f2c64c", "#cfa6de", "#a3bbdc", "#eee7dc", "#f0a9a0" }
local NEON = {
	neonR = Color3.fromRGB(255, 70, 55),
	neonY = Color3.fromRGB(255, 200, 40),
	neonG = Color3.fromRGB(40, 230, 110),
}
local BULB = { Color3.fromRGB(255, 80, 60), Color3.fromRGB(255, 205, 60), Color3.fromRGB(70, 255, 130) }
local SEED_COLORS = { [0] = Color3.fromRGB(70, 255, 140), [1] = Color3.fromRGB(255, 205, 50), [2] = Color3.fromRGB(255, 80, 60) }
local MAT = {
	metal = { Color3.fromRGB(154, 161, 168), Enum.Material.DiamondPlate },
	dark = { Color3.fromRGB(44, 43, 49), Enum.Material.Metal },
	tank = { Color3.fromRGB(148, 80, 47), Enum.Material.CorrodedMetal },
	wood = { Color3.fromRGB(154, 99, 48), Enum.Material.WoodPlanks },
}
local RASTA = { Color3.fromRGB(0, 150, 60), Color3.fromRGB(255, 205, 0), Color3.fromRGB(215, 30, 40) }
local WORDS = { "RASTAX", "SOBE!", "PAZ & AMOR", "VOA ALTO", "UNIÃO" }

local VERT = CFrame.Angles(0, 0, math.pi / 2) -- cilindro do Roblox tem o eixo em X

local function mk(parent, size, cf, color, mat, collide, shape)
	local p = Instance.new("Part")
	p.Anchored = true
	p.Size = size
	p.CFrame = cf
	p.Color = color
	p.Material = mat
	p.CanCollide = collide
	p.CanTouch = false
	p.CanQuery = collide
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	if shape then p.Shape = shape end
	p.Parent = parent
	return p
end

local function folder(name, parent)
	local f = Instance.new("Folder")
	f.Name = name
	f.Parent = parent
	return f
end

-- painel com faixas rasta + palavra (o "mural" do jogo web)
local function muralGui(p, word, big)
	local g = Instance.new("SurfaceGui")
	g.Face = Enum.NormalId.Front
	g.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud
	g.PixelsPerStud = big and 12 or 20
	g.LightInfluence = 0.4
	g.Brightness = 1.4
	g.Parent = p
	for i, c in RASTA do
		local f = Instance.new("Frame")
		f.BorderSizePixel = 0
		f.BackgroundColor3 = c
		f.Size = UDim2.fromScale(1, 1 / 3)
		f.Position = UDim2.fromScale(0, (i - 1) / 3)
		f.Parent = g
	end
	local t = Instance.new("TextLabel")
	t.BackgroundTransparency = 1
	t.Size = UDim2.fromScale(0.92, 0.8)
	t.Position = UDim2.fromScale(0.04, 0.1)
	t.Font = Enum.Font.LuckiestGuy
	t.TextScaled = true
	t.Text = word
	t.TextColor3 = Color3.fromRGB(255, 248, 234)
	t.TextStrokeTransparency = 0
	t.TextStrokeColor3 = Color3.fromRGB(25, 12, 20)
	t.Parent = g
end

-- lv: entrada de Config.LEVELS; data: saída do LevelGen; origin: Vector3 em studs (deslocamento da fase)
function Builder.build(lv, data, origin, parent)
	local model = Instance.new("Model")
	model.Name = string.format("Fase%02d", lv.n)
	local function W(x, y, z) return origin + Vector3.new(x * S, y * S, z * S) end

	local geo = folder("Geo", model)
	local city = folder("City", model)
	local deco = folder("Deco", model)

	-- prédios do percurso: corpo + laje do telhado + faixa neon abaixo da borda
	for _, b in data.buildings do
		local H = b.top - BASE
		local tint = Color3.fromHex(TINTS[b.facade + 1])
		local body = mk(geo, Vector3.new(b.w * S, H * S - 0.6, b.d * S), CFrame.new(W(b.cx, BASE + H / 2, b.cz) - Vector3.new(0, 0.3, 0)), tint, Enum.Material.Brick, true)
		body.Name = "Predio"
		local roof = mk(geo, Vector3.new(b.w * S, 0.6, b.d * S), CFrame.new(W(b.cx, b.top, b.cz) - Vector3.new(0, 0.3, 0)), Color3.fromRGB(194, 182, 166), Enum.Material.Concrete, true)
		roof.Name = "Telhado"
		local neon = mk(deco, Vector3.new(b.w * S + 0.3, 0.3, b.d * S + 0.3), CFrame.new(W(b.cx, b.top - 0.22, b.cz)), NEON[b.neon], Enum.Material.Neon, false)
		neon.CastShadow = false
		neon.Name = "Faixa"
	end

	for _, p in data.parts do
		local m = MAT[p.mat]
		local size, cf, shape
		if p.shape == "cyl" then
			size = Vector3.new(p.sy * S, p.sx * S, p.sz * S)
			cf = CFrame.new(W(p.x, p.y, p.z)) * VERT
			shape = Enum.PartType.Cylinder
		else
			size = Vector3.new(p.sx * S, p.sy * S, p.sz * S)
			cf = CFrame.new(W(p.x, p.y, p.z))
		end
		local part = mk(p.collide and geo or deco, size, cf, m[1], m[2], p.collide, shape)
		if p.mat == "wood" then part.Name = "Viga" end
	end

	for _, b in data.bulbs do
		local p = mk(deco, Vector3.one * 0.5 * b.s, CFrame.new(W(b.x, b.y, b.z)), BULB[b.c], Enum.Material.Neon, false, Enum.PartType.Ball)
		p.CastShadow = false
		if b.light then
			local l = Instance.new("PointLight")
			l.Color = BULB[b.c]; l.Range = 22; l.Brightness = 2
			l.Parent = p
		end
	end

	for _, m in data.murals do
		local n = Vector3.new(m.nx, 0, m.nz)
		local pos = W(m.x, m.y, m.z) + n * 0.08
		local p = mk(deco, Vector3.new(m.w * S, m.w / 2 * S, 0.1), CFrame.lookAt(pos, pos + n), Color3.new(1, 1, 1), Enum.Material.SmoothPlastic, false)
		p.Name = "Mural"
		p.CastShadow = false
		muralGui(p, WORDS[m.idx + 1], m.big)
	end

	for _, bn in data.banners do
		local n = Vector3.new(bn.nx, 0, bn.nz)
		local top = W(bn.x, bn.y, bn.z) + n * 0.08
		for i, c in RASTA do
			local pos = top - Vector3.new(0, (i - 0.5) * 1.4 * S, 0)
			local p = mk(deco, Vector3.new(1.1 * S, 1.4 * S, 0.1), CFrame.lookAt(pos, pos + n), c, Enum.Material.Fabric, false)
			p.CastShadow = false
		end
	end

	-- cidade de fundo
	for _, c in data.city do
		local H = c.top - BASE
		local tint = Color3.fromHex(TINTS[c.tint + 1]):Lerp(Color3.new(0, 0, 0), 0.2)
		local p = mk(city, Vector3.new(c.w * S, H * S, c.d * S), CFrame.new(W(c.x, BASE + H / 2, c.z)), tint, Enum.Material.Brick, true)
		p.CastShadow = false
	end

	-- chão (rua) em ladrilhos de no máximo 2048 studs
	do
		local e = data.extent
		local x0, x1, z0, z1 = e.minX * S, e.maxX * S, e.minZ * S, e.maxZ * S
		local T = 2000
		local x = x0
		while x < x1 do
			local z = z0
			local wx = math.min(T, x1 - x)
			while z < z1 do
				local wz = math.min(T, z1 - z)
				local g = mk(city, Vector3.new(wx, 2, wz), CFrame.new(origin + Vector3.new(x + wx / 2, BASE * S - 1, z + wz / 2)), Color3.fromRGB(46, 42, 52), Enum.Material.Asphalt, true)
				g.Name = "Rua"
				z += wz
			end
			x += wx
		end
	end

	-- sementes (orbes coletáveis; o cliente gira e esconde ao pegar)
	local seeds = folder("Seeds", model)
	for i, sd in data.seeds do
		local p = mk(seeds, Vector3.one * 1.05, CFrame.new(W(sd.x, sd.y, sd.z)) * CFrame.Angles(math.rad(45), 0, math.rad(45)), SEED_COLORS[sd.c], Enum.Material.Neon, false)
		p.Name = "Seed" .. i
		p.CanQuery = false
		p.CastShadow = false
	end

	-- plataformas móveis: o cliente move pelo relógio do servidor (todo mundo vê igual)
	local movers = folder("Movers", model)
	for i, mv in data.movers do
		local cf = CFrame.new(origin + Vector3.new((mv.bx + mv.dx * mv.a0) * S, mv.y * S - 0.6, (mv.bz + mv.dz * mv.a0) * S))
		local p = mk(movers, Vector3.new(mv.w * S, 1.2, mv.d * S), cf, Color3.fromRGB(74, 79, 88), Enum.Material.DiamondPlate, true)
		p.Name = "Mover" .. i
		local edge = mk(p, Vector3.new(mv.w * S + 0.2, 0.25, mv.d * S + 0.2), cf * CFrame.new(0, -0.35, 0), NEON.neonY, Enum.Material.Neon, false)
		edge.Name = "Edge"
		edge.CastShadow = false
		p:SetAttribute("Base", origin + Vector3.new(mv.bx * S, mv.y * S - 0.6, mv.bz * S))
		p:SetAttribute("Dir", Vector3.new(mv.dx, 0, mv.dz))
		p:SetAttribute("A0", mv.a0 * S)
		p:SetAttribute("A1", mv.a1 * S)
		p:SetAttribute("Period", mv.period)
		p:SetAttribute("Phase", mv.phase)
	end

	-- pads de pulo
	local pads = folder("Pads", model)
	for i, pd in data.pads do
		local p = mk(pads, Vector3.new(0.22 * S, 2.0 * S, 2.0 * S), CFrame.new(W(pd.x, pd.y + 0.11, pd.z)) * VERT, Color3.fromRGB(31, 191, 95), Enum.Material.Neon, true, Enum.PartType.Cylinder)
		p.Name = "Pad" .. i
		local ring = mk(p, Vector3.new(0.1 * S, 2.3 * S, 2.3 * S), CFrame.new(W(pd.x, pd.y + 0.03, pd.z)) * VERT, NEON.neonG, Enum.Material.Neon, false, Enum.PartType.Cylinder)
		ring.Name = "Ring"
	end

	-- checkpoints: poste + bandeira rasta (sobe quando ativa) + anel no chão
	local cps = folder("Checkpoints", model)
	for i, cp in data.checkpoints do
		local m = Instance.new("Model")
		m.Name = "CP" .. i
		local dirv = Vector3.new(cp.dx, 0, cp.dz)
		local base = W(cp.fx, cp.y, cp.fz)
		mk(m, Vector3.new(4.2 * S, 0.24, 0.24), CFrame.new(base + Vector3.new(0, 2.1 * S, 0)) * VERT, Color3.fromRGB(154, 161, 168), Enum.Material.Metal, false, Enum.PartType.Cylinder).Name = "Pole"
		local flag = Instance.new("Model"); flag.Name = "Flag"; flag.Parent = m
		local fwd = CFrame.lookAt(base, base + dirv)
		for k, c in RASTA do
			local p = mk(flag, Vector3.new(0.1, 0.37 * S, 1.8 * S), fwd * CFrame.new(0, 1.2 * S + (2 - k) * 0.37 * S, 0.9 * S), c:Lerp(Color3.fromRGB(110, 110, 110), 0.7), Enum.Material.Fabric, false)
			p.Name = "Stripe" .. k
			p:SetAttribute("Color", c)
		end
		local ring = mk(m, Vector3.new(0.08, 3.5 * S, 3.5 * S), CFrame.new(W(cp.x, cp.y + 0.02, cp.z)) * VERT, Color3.fromRGB(150, 150, 150), Enum.Material.Neon, false, Enum.PartType.Cylinder)
		ring.Name = "Ring"
		ring.Transparency = 0.5
		ring.CastShadow = false
		m:SetAttribute("Idx", i)
		m:SetAttribute("Pos", W(cp.x, cp.y, cp.z))
		m:SetAttribute("Dir", dirv)
		m.Parent = cps
	end

	-- dicas
	local hints = folder("Hints", model)
	for _, h in data.hints do
		local v = Instance.new("StringValue")
		v.Name = "Hint"
		v.Value = h.text
		v:SetAttribute("Pos", W(h.x, h.y, h.z))
		v:SetAttribute("R", h.r * S)
		v.Parent = hints
	end

	-- portal de chegada: três arcos neon (verde, amarelo, vermelho) + colunas
	do
		local f = data.finish
		local c = W(f.x, f.y, f.z)
		local fwd = Vector3.new(f.dx, 0, f.dz)
		local base = CFrame.lookAt(c, c + fwd)
		local arch = Instance.new("Model"); arch.Name = "Finish"
		for k, rad in { 3.9, 3.4, 2.9 } do
			local col = ({ NEON.neonG, NEON.neonY, NEON.neonR })[k]
			local r = rad * S
			local N = 12
			for j = 0, N - 1 do
				local th = (j + 0.5) / N * math.pi
				local len = r * math.pi / N * 1.08
				local p = mk(arch, Vector3.new(len, 0.6, 0.6), base * CFrame.new(math.cos(th) * r, math.sin(th) * r, 0) * CFrame.Angles(0, 0, th + math.pi / 2), col, Enum.Material.Neon, false)
				p.CastShadow = false
			end
		end
		for _, sx in { -4.3, 4.3 } do
			mk(arch, Vector3.new(0.7 * S, 1.2 * S, 0.7 * S), base * CFrame.new(sx * S, 0.6 * S, 0), MAT.dark[1], Enum.Material.Metal, true)
		end
		local light = Instance.new("PointLight"); light.Color = NEON.neonG; light.Range = 40; light.Brightness = 3
		light.Parent = arch:FindFirstChildWhichIsA("BasePart")
		arch:SetAttribute("Pos", c)
		arch:SetAttribute("R", f.r * S)
		arch.Parent = model
	end

	local st = data.start
	model:SetAttribute("N", lv.n)
	model:SetAttribute("LevelName", lv.name)
	model:SetAttribute("Theme", lv.theme)
	model:SetAttribute("Diff", lv.diff)
	model:SetAttribute("StartPos", W(st.x, st.y, st.z))
	model:SetAttribute("StartDir", Vector3.new(st.dx, 0, st.dz))
	model:SetAttribute("Seeds", #data.seeds)
	model:SetAttribute("CPs", #data.checkpoints)
	model:SetAttribute("Length", data.length)
	model:SetAttribute("Par", math.max(45, math.round(data.length * (150 / 595) * (1 + 0.3 * lv.diff))))
	model:SetAttribute("BaseY", BASE * S)
	model.Parent = parent
	return model
end

return Builder
