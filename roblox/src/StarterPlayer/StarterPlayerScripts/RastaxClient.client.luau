-- RASTAX (Roblox) — cliente: menu, HUD, parkour, sementes, checkpoints, climas e corrida online.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")
local ContextActionService = game:GetService("ContextActionService")
local TweenService = game:GetService("TweenService")
local Lighting = game:GetService("Lighting")
local SoundService = game:GetService("SoundService")

local Config = require(ReplicatedStorage:WaitForChild("RastaxShared"):WaitForChild("Config"))
local Remotes = ReplicatedStorage:WaitForChild("RastaxRemotes")
local Levels = workspace:WaitForChild("Rastax"):WaitForChild("Levels")
local lp = Players.LocalPlayer
local camera = workspace.CurrentCamera
local S, PH, fmt = Config.S, Config.PHYS, Config.fmt
local UP = Vector3.yAxis

local ACC = { ["á"] = "Á", ["à"] = "À", ["â"] = "Â", ["ã"] = "Ã", ["é"] = "É", ["ê"] = "Ê", ["í"] = "Í", ["ó"] = "Ó", ["ô"] = "Ô", ["õ"] = "Õ", ["ú"] = "Ú", ["ç"] = "Ç" }
local function upper(str)
	str = string.upper(str)
	for a, b in ACC do str = str:gsub(a, b) end
	return str
end
local function smooth(e0, e1, x)
	local t = math.clamp((x - e0) / (e1 - e0), 0, 1)
	return t * t * (3 - 2 * t)
end
local function tween(o, t, props, style)
	local tw = TweenService:Create(o, TweenInfo.new(t, style or Enum.EasingStyle.Quad, Enum.EasingDirection.Out), props)
	tw:Play()
	return tw
end

-- ---------- estado ----------
local state = "menu"         -- menu | countdown | play | pause | finish
local faseN = 1
local L = nil                -- fase carregada
local runStart, pausedAt, pausedTotal = 0, 0, 0
local runTime = 0
local cpIndex, falls, seedsGot = 0, 0, 0
local lastGroundY = 0
local sprinting = false
local climb = nil
local climbCooldown = 0
local jumped = false
local respawning = false
local lastBounce = 0
local best = {}
local room = nil
local onlineRace, raceId, raceStartAt, myFinish = false, 0, 0, nil
local lastCount = 99
local muted = false
local char, hum, hrp, animator
local tracks = {}

-- ---------- sons ----------
local group = Instance.new("SoundGroup")
group.Name = "Rastax"
group.Volume = 1
group.Parent = SoundService
local sounds = {}
for name, id in Config.SOUNDS do
	local s = Instance.new("Sound")
	s.Name = name
	s.SoundId = id
	s.Volume = (name == "menu" or name == "race") and 0.3 or 0.55
	s.Looped = name == "menu" or name == "race"
	s.SoundGroup = group
	s.Parent = SoundService
	sounds[name] = s
end
local function sfx(name, pitch)
	local s = sounds[name]
	if not s then return end
	s.PlaybackSpeed = pitch or 1
	s.TimePosition = 0
	s:Play()
end
local function setMusic(which)
	for _, k in { "menu", "race" } do
		local s = sounds[k]
		if k == which then
			if not s.IsPlaying then s:Play() end
		else
			s:Stop()
		end
	end
end

-- ---------- climas ----------
local function getOrMake(class, parent)
	local o = parent:FindFirstChildOfClass(class)
	if not o then o = Instance.new(class); o.Parent = parent end
	return o
end
local atmo = getOrMake("Atmosphere", Lighting)
local bloom = getOrMake("BloomEffect", Lighting)
local cc = getOrMake("ColorCorrectionEffect", Lighting)
local sky = getOrMake("Sky", Lighting)
local clouds = getOrMake("Clouds", workspace.Terrain)
local function applyTheme(name)
	local th = Config.THEMES[name] or Config.THEMES.pordosol
	Lighting.ClockTime = th.clock
	Lighting.Brightness = th.brightness
	Lighting.Ambient = th.ambient
	Lighting.OutdoorAmbient = th.outdoor
	Lighting.ColorShift_Top = th.shiftTop
	Lighting.ColorShift_Bottom = th.shiftBottom
	Lighting.EnvironmentDiffuseScale = 0.6
	Lighting.EnvironmentSpecularScale = 0.6
	atmo.Color, atmo.Decay, atmo.Density = th.atmoColor, th.atmoDecay, th.density
	atmo.Haze, atmo.Glare, atmo.Offset = th.haze, th.glare, th.offset
	bloom.Intensity, bloom.Size, bloom.Threshold = th.bloom, 28, 0.92
	cc.TintColor, cc.Saturation, cc.Contrast = th.tint, th.saturation, 0.08
	clouds.Cover, clouds.Density, clouds.Color = th.clouds, 0.65, th.cloudColor
	sky.StarCount = th.stars
	sky.CelestialBodiesShown = true
end

-- ---------- UI ----------
local YELLOW = Color3.fromRGB(255, 198, 26)
local CREAM = Color3.fromRGB(255, 244, 224)
local PANEL = Color3.fromRGB(24, 10, 22)
local GREEN = Color3.fromRGB(40, 200, 95)
local RED = Color3.fromRGB(225, 55, 50)
local RASTA = { Color3.fromRGB(0, 150, 60), Color3.fromRGB(255, 205, 0), Color3.fromRGB(215, 30, 40) }

local function new(class, props, children)
	local o = Instance.new(class)
	local parent = props.Parent
	props.Parent = nil
	for k, v in props do o[k] = v end
	for _, c in children or {} do c.Parent = o end
	if parent then o.Parent = parent end
	return o
end
local function corner(r) return new("UICorner", { CornerRadius = UDim.new(0, r or 12) }) end
local function stroke(c, t) return new("UIStroke", { Color = c or YELLOW, Thickness = t or 2, ApplyStrokeMode = Enum.ApplyStrokeMode.Border }) end
local function pad(n) return new("UIPadding", { PaddingTop = UDim.new(0, n), PaddingBottom = UDim.new(0, n), PaddingLeft = UDim.new(0, n), PaddingRight = UDim.new(0, n) }) end
local function list(gap, align)
	return new("UIListLayout", { Padding = UDim.new(0, gap or 8), SortOrder = Enum.SortOrder.LayoutOrder, HorizontalAlignment = align or Enum.HorizontalAlignment.Center })
end
local function text(props)
	props.BackgroundTransparency = props.BackgroundTransparency or 1
	props.Font = props.Font or Enum.Font.GothamBold
	props.TextColor3 = props.TextColor3 or CREAM
	props.RichText = true
	props.TextSize = props.TextSize or 16
	return new("TextLabel", props)
end
local function button(label, color, props, onClick)
	props.Text = label
	props.Font = props.Font or Enum.Font.LuckiestGuy
	props.TextSize = props.TextSize or 24
	props.TextColor3 = props.TextColor3 or Color3.fromRGB(30, 12, 24)
	props.BackgroundColor3 = color or YELLOW
	props.AutoButtonColor = true
	local b = new("TextButton", props, { corner(12) })
	b.Activated:Connect(function()
		sfx("beep", 1.6)
		onClick()
	end)
	return b
end
local function stripe(parent, order, h)
	local f = new("Frame", { Parent = parent, LayoutOrder = order, Size = UDim2.new(1, 0, 0, h or 6), BackgroundTransparency = 1 })
	for i, c in RASTA do
		new("Frame", { Parent = f, BorderSizePixel = 0, BackgroundColor3 = c, Size = UDim2.new(1 / 3, 0, 1, 0), Position = UDim2.fromScale((i - 1) / 3, 0) })
	end
	return f
end

local gui = new("ScreenGui", { Name = "RastaxUI", ResetOnSpawn = false, IgnoreGuiInset = true, ZIndexBehavior = Enum.ZIndexBehavior.Sibling, Parent = lp:WaitForChild("PlayerGui") })
local uiScale = new("UIScale", { Parent = gui })
local function rescale()
	local v = camera.ViewportSize
	uiScale.Scale = math.clamp(math.min(v.Y / 820, v.X / 1100), 0.55, 1.25)
end
camera:GetPropertyChangedSignal("ViewportSize"):Connect(rescale)
rescale()

local fade = new("Frame", { Parent = gui, Size = UDim2.fromScale(1, 1), BackgroundColor3 = Color3.new(0, 0, 0), BackgroundTransparency = 1, ZIndex = 50, Active = false })

-- toast
local toast = text({ Parent = gui, AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 120), Size = UDim2.fromOffset(560, 46), BackgroundTransparency = 0.25, BackgroundColor3 = PANEL, TextSize = 20, Visible = false, ZIndex = 20 }, nil)
corner(14).Parent = toast
local toastStroke = stroke(YELLOW, 2)
toastStroke.Parent = toast
local toastId = 0
local function showToast(msg, dur, color)
	toastId += 1
	local id = toastId
	toast.Text = msg
	toastStroke.Color = color or YELLOW
	toast.Visible = true
	toast.TextTransparency = 0
	task.delay(dur or 2.6, function()
		if toastId == id then toast.Visible = false end
	end)
end

local countdown = text({ Parent = gui, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.42), Size = UDim2.fromOffset(300, 170), Font = Enum.Font.LuckiestGuy, TextScaled = true, TextColor3 = YELLOW, TextStrokeTransparency = 0, TextStrokeColor3 = Color3.fromRGB(40, 10, 30), Visible = false, ZIndex = 30 })

-- ---------- menu (painel esquerdo) ----------
local menu = new("Frame", { Parent = gui, Name = "Menu", Size = UDim2.new(0, 400, 1, 0), BackgroundColor3 = PANEL, BackgroundTransparency = 0.18, BorderSizePixel = 0 }, { pad(26), list(10) })
new("UIGradient", { Parent = menu, Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0), NumberSequenceKeypoint.new(0.85, 0.15), NumberSequenceKeypoint.new(1, 1) }) })
text({ Parent = menu, LayoutOrder = 1, Size = UDim2.new(1, 0, 0, 92), Text = "RASTAX", Font = Enum.Font.LuckiestGuy, TextSize = 96, TextColor3 = YELLOW, TextStrokeTransparency = 0.2, TextStrokeColor3 = Color3.fromRGB(120, 30, 20) })
stripe(menu, 2, 8)
local tagLine = text({ Parent = menu, LayoutOrder = 3, Size = UDim2.new(1, 0, 0, 22), Text = "PARKOUR NOS TELHADOS", TextSize = 15, TextColor3 = Color3.fromRGB(255, 220, 170) })

local picker = new("Frame", { Parent = menu, LayoutOrder = 4, Size = UDim2.new(1, 0, 0, 132), BackgroundColor3 = Color3.fromRGB(50, 20, 44), BackgroundTransparency = 0.2 }, { corner(16), stroke(Color3.fromRGB(255, 198, 26), 1.5) })
local faseNum = text({ Parent = picker, Position = UDim2.new(0, 56, 0, 10), Size = UDim2.new(1, -112, 0, 34), Font = Enum.Font.LuckiestGuy, TextSize = 34, TextColor3 = YELLOW, Text = "FASE 01" })
local faseStars = text({ Parent = picker, Position = UDim2.new(0, 56, 0, 44), Size = UDim2.new(1, -112, 0, 22), TextSize = 20, TextColor3 = Color3.fromRGB(255, 210, 80), Text = "★☆☆☆☆" })
local faseName = text({ Parent = picker, Position = UDim2.new(0, 56, 0, 68), Size = UDim2.new(1, -112, 0, 24), TextSize = 18, Text = "", TextWrapped = true })
local faseBest = text({ Parent = picker, Position = UDim2.new(0, 56, 0, 96), Size = UDim2.new(1, -112, 0, 22), TextSize = 14, TextColor3 = Color3.fromRGB(200, 180, 200), Text = "" })

local charBox = new("Frame", { Parent = menu, LayoutOrder = 5, Size = UDim2.new(1, 0, 0, 0), AutomaticSize = Enum.AutomaticSize.Y, BackgroundTransparency = 1 }, { list(6) })
local soloBox = new("Frame", { Parent = menu, LayoutOrder = 6, Size = UDim2.new(1, 0, 0, 200), BackgroundTransparency = 1 }, { list(10) })
local lobbyBox = new("Frame", { Parent = menu, LayoutOrder = 7, Size = UDim2.new(1, 0, 0, 380), BackgroundTransparency = 1, Visible = false }, { list(8) })
text({ Parent = menu, LayoutOrder = 9, Size = UDim2.new(1, 0, 0, 60), TextWrapped = true, TextSize = 13, TextColor3 = Color3.fromRGB(200, 185, 200), Text = "WASD mover · Espaço pular · <b>Shift</b> correr<br/>Corra contra a parede para escalar · R checkpoint · M som" })

-- ---------- painéis modais ----------
local function modal(name, w, h)
	local f = new("Frame", { Parent = gui, Name = name, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromOffset(w, h), BackgroundColor3 = PANEL, BackgroundTransparency = 0.06, Visible = false, ZIndex = 10 }, { corner(20), stroke(YELLOW, 2), pad(22), list(10) })
	return f
end

-- online
local onlinePanel = modal("Online", 440, 400)
text({ Parent = onlinePanel, LayoutOrder = 1, Size = UDim2.new(1, 0, 0, 40), Text = "🌐 MODO ONLINE", Font = Enum.Font.LuckiestGuy, TextSize = 36, TextColor3 = YELLOW })
text({ Parent = onlinePanel, LayoutOrder = 2, Size = UDim2.new(1, 0, 0, 40), TextWrapped = true, TextSize = 15, Text = "Até 5 jogadores por sala. Crie uma sala e mande o código para a galera deste servidor." })
local onMsg

-- ranking
local rankPanel = modal("Ranking", 460, 560)
local rankTitle = text({ Parent = rankPanel, LayoutOrder = 1, Size = UDim2.new(1, 0, 0, 40), Text = "TOP 10", Font = Enum.Font.LuckiestGuy, TextSize = 34, TextColor3 = YELLOW })
local rankList = new("Frame", { Parent = rankPanel, LayoutOrder = 2, Size = UDim2.new(1, 0, 0, 380), BackgroundTransparency = 1 }, { list(4) })
local rankHint = text({ Parent = rankPanel, LayoutOrder = 3, Size = UDim2.new(1, 0, 0, 22), TextSize = 14, TextColor3 = Color3.fromRGB(200, 180, 200), Text = "" })

-- chegada
local finishPanel = modal("Finish", 480, 600)
text({ Parent = finishPanel, LayoutOrder = 1, Size = UDim2.new(1, 0, 0, 50), Text = "CHEGOU!", Font = Enum.Font.LuckiestGuy, TextSize = 52, TextColor3 = YELLOW })
local fFase = text({ Parent = finishPanel, LayoutOrder = 2, Size = UDim2.new(1, 0, 0, 22), TextSize = 16, Text = "" })
local fStats = new("Frame", { Parent = finishPanel, LayoutOrder = 3, Size = UDim2.new(1, 0, 0, 110), BackgroundTransparency = 1 })
local fTime = text({ Parent = fStats, Size = UDim2.new(0.65, 0, 0, 44), Font = Enum.Font.LuckiestGuy, TextSize = 42, TextXAlignment = Enum.TextXAlignment.Left, Text = "00:00.00" })
local fSeeds = text({ Parent = fStats, Position = UDim2.new(0, 0, 0, 50), Size = UDim2.new(0.65, 0, 0, 24), TextSize = 18, TextXAlignment = Enum.TextXAlignment.Left, Text = "" })
local fFalls = text({ Parent = fStats, Position = UDim2.new(0, 0, 0, 78), Size = UDim2.new(0.65, 0, 0, 24), TextSize = 18, TextXAlignment = Enum.TextXAlignment.Left, Text = "" })
local fRank = text({ Parent = fStats, AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, 0, 0, 0), Size = UDim2.fromOffset(110, 110), Font = Enum.Font.LuckiestGuy, TextSize = 100, Text = "S", TextStrokeTransparency = 0, TextStrokeColor3 = Color3.fromRGB(40, 10, 30) })
local fBest = text({ Parent = finishPanel, LayoutOrder = 4, Size = UDim2.new(1, 0, 0, 24), TextSize = 18, TextColor3 = YELLOW, Text = "" })
local fSubmit = text({ Parent = finishPanel, LayoutOrder = 5, Size = UDim2.new(1, 0, 0, 24), TextSize = 15, TextWrapped = true, Text = "" })
local fResults = new("Frame", { Parent = finishPanel, LayoutOrder = 6, Size = UDim2.new(1, 0, 0, 170), BackgroundTransparency = 1, Visible = false }, { list(4) })
local fButtons = new("Frame", { Parent = finishPanel, LayoutOrder = 7, Size = UDim2.new(1, 0, 0, 52), BackgroundTransparency = 1 }, {
	new("UIListLayout", { FillDirection = Enum.FillDirection.Horizontal, Padding = UDim.new(0, 10), HorizontalAlignment = Enum.HorizontalAlignment.Center, SortOrder = Enum.SortOrder.LayoutOrder }),
})

for _, p in { finishPanel } do
	p.Size = UDim2.fromOffset(p.Size.X.Offset, 0)
	p.AutomaticSize = Enum.AutomaticSize.Y
end

-- pausa
local pausePanel = modal("Pause", 360, 0)
pausePanel.AutomaticSize = Enum.AutomaticSize.Y
text({ Parent = pausePanel, LayoutOrder = 1, Size = UDim2.new(1, 0, 0, 44), Text = "PAUSA", Font = Enum.Font.LuckiestGuy, TextSize = 44, TextColor3 = YELLOW })

-- HUD
local hud = new("Frame", { Parent = gui, Name = "HUD", Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, Visible = false })
local timerLbl = text({ Parent = hud, AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 44), Size = UDim2.fromOffset(300, 56), Font = Enum.Font.LuckiestGuy, TextSize = 54, TextColor3 = CREAM, TextStrokeTransparency = 0.3, Text = "00:00.00" })
local hudFase = text({ Parent = hud, AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 100), Size = UDim2.fromOffset(500, 22), TextSize = 15, TextColor3 = Color3.fromRGB(255, 220, 170), TextStrokeTransparency = 0.5, Text = "" })
local statBox = new("Frame", { Parent = hud, Position = UDim2.new(0, 18, 0, 60), Size = UDim2.fromOffset(190, 92), BackgroundColor3 = PANEL, BackgroundTransparency = 0.3 }, { corner(14), pad(10), list(4, Enum.HorizontalAlignment.Left) })
local seedLbl = text({ Parent = statBox, Size = UDim2.new(1, 0, 0, 32), Font = Enum.Font.LuckiestGuy, TextSize = 28, TextXAlignment = Enum.TextXAlignment.Left, TextColor3 = Color3.fromRGB(110, 255, 160), Text = "◆ 0/0" })
local cpLbl = text({ Parent = statBox, Size = UDim2.new(1, 0, 0, 30), Font = Enum.Font.LuckiestGuy, TextSize = 24, TextXAlignment = Enum.TextXAlignment.Left, Text = "CP 0/0" })
local raceBoard = new("Frame", { Parent = hud, AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -18, 0, 60), Size = UDim2.fromOffset(260, 200), BackgroundTransparency = 1, Visible = false }, { list(4, Enum.HorizontalAlignment.Right) })
local hudButtons = new("Frame", { Parent = gui, AnchorPoint = Vector2.new(1, 1), Position = UDim2.new(1, -16, 1, -16), Size = UDim2.fromOffset(120, 52), BackgroundTransparency = 1 }, {
	new("UIListLayout", { FillDirection = Enum.FillDirection.Horizontal, Padding = UDim.new(0, 8), HorizontalAlignment = Enum.HorizontalAlignment.Right }),
})

-- ---------- fase ----------
local function legOffset()
	if hum.RigType == Enum.HumanoidRigType.R15 then return hum.HipHeight + hrp.Size.Y / 2 end
	return hrp.Size.Y / 2 + 2
end

local function resetLevelVisuals(o)
	for _, sd in o.seeds do
		sd.taken = false
		sd.part.Transparency = 0
		sd.part.Size = sd.size
	end
	for _, cp in o.cps do
		cp.active = false
		cp.flag:PivotTo(cp.flagBase)
		for _, st in cp.flag:GetChildren() do
			st.Color = (st:GetAttribute("Color") :: Color3):Lerp(Color3.fromRGB(110, 110, 110), 0.7)
		end
		cp.ring.Color = Color3.fromRGB(150, 150, 150)
		cp.ring.Transparency = 0.5
	end
	for _, h in o.hints do h.done = false end
end

local function loadLevel(n)
	local m = Levels:WaitForChild(string.format("Fase%02d", n))
	local o = { n = n, lv = Config.LEVELS[n], model = m, seeds = {}, cps = {}, movers = {}, moverByPart = {}, pads = {}, hints = {} }
	for _, p in m:WaitForChild("Seeds"):GetChildren() do
		table.insert(o.seeds, { part = p, pos = p.Position, size = p.Size, taken = false, k = #o.seeds })
	end
	for _, c in m:WaitForChild("Checkpoints"):GetChildren() do
		table.insert(o.cps, { model = c, idx = c:GetAttribute("Idx"), pos = c:GetAttribute("Pos"), dir = c:GetAttribute("Dir"), flag = c:WaitForChild("Flag"), ring = c:WaitForChild("Ring"), flagBase = c.Flag:GetPivot(), active = false })
	end
	table.sort(o.cps, function(a, b) return a.idx < b.idx end)
	for _, p in m:WaitForChild("Movers"):GetChildren() do
		local mv = { part = p, edge = p:FindFirstChild("Edge"), base = p:GetAttribute("Base"), dir = p:GetAttribute("Dir"), a0 = p:GetAttribute("A0"), a1 = p:GetAttribute("A1"), period = p:GetAttribute("Period"), phase = p:GetAttribute("Phase"), pos = p.Position, delta = Vector3.zero }
		table.insert(o.movers, mv)
		o.moverByPart[p] = mv
	end
	for _, p in m:WaitForChild("Pads"):GetChildren() do o.pads[p] = { part = p, size = p.Size } end
	for _, h in m:WaitForChild("Hints"):GetChildren() do
		table.insert(o.hints, { text = h.Value, pos = h:GetAttribute("Pos"), r = h:GetAttribute("R"), done = false })
	end
	local f = m:WaitForChild("Finish")
	o.finish = { pos = f:GetAttribute("Pos"), r = f:GetAttribute("R") }
	o.start = { pos = m:GetAttribute("StartPos"), dir = m:GetAttribute("StartDir") }
	o.par = m:GetAttribute("Par")
	o.baseY = m:GetAttribute("BaseY")
	o.theme = m:GetAttribute("Theme")
	o.rayParams = RaycastParams.new()
	o.rayParams.FilterType = Enum.RaycastFilterType.Include
	o.rayParams.FilterDescendantsInstances = { m.Geo, m.Movers, m.Pads }
	o.overlap = OverlapParams.new()
	o.overlap.FilterType = Enum.RaycastFilterType.Include
	o.overlap.FilterDescendantsInstances = { m.Geo, m.Movers }
	return o
end

-- parte sob os pés (Humanoid não expõe a peça do chão)
local function floorPart()
	if not (L and hrp) then return nil end
	local r = workspace:Raycast(hrp.Position, -UP * (legOffset() + 0.6), L.rayParams)
	return r and r.Instance
end

local function updateMovers()
	if not L then return end
	local t = workspace:GetServerTimeNow()
	for _, mv in L.movers do
		local u = 0.5 - 0.5 * math.cos((t / mv.period) * math.pi * 2 + mv.phase)
		local p = mv.base + mv.dir * (mv.a0 + (mv.a1 - mv.a0) * u)
		mv.delta = p - mv.pos
		mv.pos = p
		mv.part.CFrame = CFrame.new(p)
		if mv.edge then mv.edge.CFrame = CFrame.new(p - Vector3.new(0, 0.35, 0)) end
	end
end

-- ---------- personagem ----------
local function placeChar(pos, dir)
	if not (char and hrp and hum) then return end
	local off = legOffset()
	local p = pos + UP * (off + 0.15)
	hrp.AssemblyLinearVelocity = Vector3.zero
	char:PivotTo(CFrame.lookAt(p, p + dir))
	lastGroundY = pos.Y
end

local camToken = 0
local function cameraBehind(pos, dir)
	camera.CameraType = Enum.CameraType.Custom
	local target = pos + UP * 4
	local cf = CFrame.lookAt(target - dir * 16 + UP * 6, target)
	camera.CFrame = cf
	-- o módulo de câmera do Roblox só respeita o CFrame novo depois de assumir o controle
	camToken += 1
	local my = camToken
	task.spawn(function()
		for _ = 1, 3 do
			RunService.RenderStepped:Wait()
			if my ~= camToken or camera.CameraType ~= Enum.CameraType.Custom then return end
			camera.CFrame = cf
		end
	end)
end

local function setControl(on)
	if not hum then return end
	hum.WalkSpeed = on and PH.RUN or 0
	hum.JumpPower = on and PH.JUMP or 0
end

local function stopTracks()
	for _, k in { "cheer", "dance" } do
		if tracks[k] then tracks[k]:Stop(0.3) end
	end
end

local function updateHUD()
	timerLbl.Text = fmt(runTime)
	if L then
		seedLbl.Text = string.format("◆ %d/%d", seedsGot, #L.seeds)
		cpLbl.Text = string.format("CP %d/%d", cpIndex, #L.cps)
	end
end

-- ---------- menu: escolha de fase ----------
local drawLobby, drawPicker
function drawPicker()
	local lv = Config.LEVELS[faseN]
	local st = Config.stars(lv)
	faseNum.Text = string.format("FASE %02d", lv.n)
	faseStars.Text = string.rep("★", st) .. string.rep("☆", 5 - st)
	faseName.Text = lv.name
	local b = best[tostring(lv.n)]
	local th = Config.THEMES[lv.theme]
	faseBest.Text = b and string.format("Recorde %s · rank %s", fmt(b.t), b.rank) or th.name
	tagLine.Text = "PARKOUR NOS TELHADOS · " .. upper(th.name)
end

local function parkInMenu()
	if not (L and char and hrp) then return end
	setControl(false)
	placeChar(L.start.pos, L.start.dir)
	stopTracks()
	if tracks.dance then tracks.dance:Play(0.3) end
end

local function selectFase(n, force)
	n = ((n - 1) % #Config.LEVELS) + 1
	if n == faseN and L and not force then return end
	if L then resetLevelVisuals(L) end
	faseN = n
	L = loadLevel(n)
	applyTheme(L.theme)
	hudFase.Text = string.format("FASE %02d · %s", n, L.lv.name)
	drawPicker()
	if state == "menu" then parkInMenu() end
end

local function changeFase(delta)
	if state ~= "menu" then return end
	if room then
		if room.host ~= lp.UserId then return end
		local n = ((faseN + delta - 1) % #Config.LEVELS) + 1
		task.spawn(function() Remotes.Room:InvokeServer("fase", n) end)
		selectFase(n)
	else
		selectFase(faseN + delta)
	end
end

local prevBtn = button("◀", YELLOW, { Parent = picker, AnchorPoint = Vector2.new(0, 0.5), Position = UDim2.new(0, 10, 0.5, 0), Size = UDim2.fromOffset(40, 64), TextSize = 26 }, function() changeFase(-1) end)
local nextBtn = button("▶", YELLOW, { Parent = picker, AnchorPoint = Vector2.new(1, 0.5), Position = UDim2.new(1, -10, 0.5, 0), Size = UDim2.fromOffset(40, 64), TextSize = 26 }, function() changeFase(1) end)

-- ---------- menu: escolha de personagem ----------
local charId = Config.DEFAULT_CHAR
local charBusy = false
local charTitle = text({ Parent = charBox, LayoutOrder = 1, Size = UDim2.new(1, 0, 0, 22), TextSize = 16, TextColor3 = Color3.fromRGB(255, 220, 170), Text = "" })
local charGrid = new("Frame", { Parent = charBox, LayoutOrder = 2, Size = UDim2.new(1, 0, 0, 0), AutomaticSize = Enum.AutomaticSize.Y, BackgroundTransparency = 1 }, {
	new("UIGridLayout", { CellSize = UDim2.fromOffset(62, 62), CellPadding = UDim2.fromOffset(9, 8), SortOrder = Enum.SortOrder.LayoutOrder, HorizontalAlignment = Enum.HorizontalAlignment.Center }),
})
local charTiles = {}
local function drawChars()
	local name = charId
	for _, c in Config.CHARS do
		if c.id == charId then name = c.name end
	end
	charTitle.Text = "PERSONAGEM · <b>" .. name .. "</b>"
	for id, t in charTiles do
		t.stroke.Color = id == charId and YELLOW or Color3.fromRGB(110, 70, 100)
		t.stroke.Thickness = id == charId and 3 or 1.5
	end
end
local function pickChar(id)
	if charBusy or id == charId or state ~= "menu" then return end
	charBusy = true
	local prev = charId
	charId = id
	drawChars()
	task.spawn(function()
		local ok, res = pcall(function() return Remotes.Char:InvokeServer(id) end)
		if not ok or type(res) ~= "table" or res.error then
			charId = prev
			drawChars()
			showToast((ok and type(res) == "table" and res.error) or "Não deu para trocar o personagem.", 2.4, RED)
		end
		charBusy = false
	end)
end
-- retrato 3D do rig (ViewportFrame) ou a foto do avatar do jogador
local function charPortrait(tile, id)
	if id == "AVATAR" then
		local img = new("ImageLabel", { Parent = tile, Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, ZIndex = 2 })
		task.spawn(function()
			local ok, url = pcall(function() return Players:GetUserThumbnailAsync(lp.UserId, Enum.ThumbnailType.HeadShot, Enum.ThumbnailSize.Size150x150) end)
			if ok then img.Image = url end
		end)
		return
	end
	local src = ReplicatedStorage:FindFirstChild("RastaxChars") and ReplicatedStorage.RastaxChars:FindFirstChild(id)
	if not src then return end
	local vp = new("ViewportFrame", { Parent = tile, Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, Ambient = Color3.fromRGB(170, 150, 160), LightColor = Color3.fromRGB(255, 235, 215), LightDirection = Vector3.new(-0.5, -1, 0.8), ZIndex = 2 })
	local m = src:Clone()
	for _, d in m:GetDescendants() do
		if d:IsA("BaseScript") or d:IsA("Humanoid") then d:Destroy() end
	end
	m:PivotTo(CFrame.new())
	m.Parent = vp
	local cf, size = m:GetBoundingBox()
	local top = cf.Position.Y + size.Y / 2
	local cam = new("Camera", { Parent = vp, FieldOfView = 30 })
	local target = Vector3.new(cf.Position.X, top - size.Y * 0.27, cf.Position.Z)
	-- o rig olha para −Z: a câmera fica à frente, um pouco de lado
	cam.CFrame = CFrame.lookAt(target + Vector3.new(-1.6, 0.4, -size.Y * 1.15), target)
	vp.CurrentCamera = cam
end
for i, c in Config.CHARS do
	local tile = new("TextButton", { Parent = charGrid, LayoutOrder = i, Text = "", AutoButtonColor = true, BackgroundColor3 = Color3.fromRGB(50, 20, 44), BackgroundTransparency = 0.1 }, { corner(10) })
	local st = stroke(Color3.fromRGB(110, 70, 100), 1.5)
	st.Parent = tile
	if c.id == "AVATAR" then
		text({ Parent = tile, AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -2), Size = UDim2.new(1, 0, 0, 12), TextSize = 10, Text = "AVATAR", ZIndex = 3, TextStrokeTransparency = 0.3 })
	end
	charTiles[c.id] = { tile = tile, stroke = st }
	tile.Activated:Connect(function()
		sfx("beep", 1.6)
		pickChar(c.id)
	end)
	task.spawn(charPortrait, tile, c.id)
end
drawChars()

-- ---------- corrida ----------
local function resetRun()
	cpIndex, falls, seedsGot, runTime = 0, 0, 0, 0
	pausedTotal = 0
	climb = nil
	if L then
		resetLevelVisuals(L)
		placeChar(L.start.pos, L.start.dir)
	end
	updateHUD()
end

local function showPlayUI()
	menu.Visible = false
	finishPanel.Visible = false
	pausePanel.Visible = false
	onlinePanel.Visible = false
	rankPanel.Visible = false
	hud.Visible = true
	raceBoard.Visible = onlineRace
end

local function startSolo()
	if state ~= "menu" and state ~= "finish" then return end
	if room then return end -- na sala quem inicia é o dono
	onlineRace = false
	resetRun()
	stopTracks()
	showPlayUI()
	setControl(true)
	cameraBehind(L.start.pos, L.start.dir)
	setMusic("race")
	state = "play"
	runStart = os.clock()
	task.spawn(function() Remotes.Run:InvokeServer("start", { fase = faseN }) end)
	showToast("Chegue ao <b>PORTAL</b> no fim dos telhados", 3.2)
end

local function backToMenu()
	state = "menu"
	onlineRace = false
	climb = nil
	hud.Visible = false
	finishPanel.Visible = false
	pausePanel.Visible = false
	countdown.Visible = false
	menu.Visible = true
	camera.CameraType = Enum.CameraType.Scriptable
	setMusic("menu")
	if L then resetLevelVisuals(L) end
	if room and room.fase ~= faseN then selectFase(room.fase) end
	parkInMenu()
	drawPicker()
	drawLobby()
end

local function respawn(countFall)
	if respawning or not L then return end
	respawning = true
	if countFall then
		falls += 1
		sfx("fall")
	end
	climb = nil
	tween(fade, 0.15, { BackgroundTransparency = 0 })
	task.delay(0.22, function()
		local cp = L.cps[cpIndex]
		local pos, dir = L.start.pos, L.start.dir
		if cp then pos, dir = cp.pos, cp.dir end
		placeChar(pos, dir)
		cameraBehind(pos, dir)
		tween(fade, 0.3, { BackgroundTransparency = 1 })
		respawning = false
	end)
end

local function setPause(on)
	if on and state == "play" then
		pausePanel.Visible = true
		if not onlineRace then
			state = "pause"
			pausedAt = os.clock()
			hrp.Anchored = true
			task.spawn(function() Remotes.Run:InvokeServer("pause", { fase = faseN }) end)
		end
	elseif not on then
		pausePanel.Visible = false
		if state == "pause" then
			pausedTotal += os.clock() - pausedAt
			hrp.Anchored = false
			state = "play"
			task.spawn(function() Remotes.Run:InvokeServer("resume", { fase = faseN }) end)
		end
	end
end

-- classificação da sala: quem chegou (por tempo), depois mais checkpoints
local function standings()
	local rows = {}
	if not room then return rows end
	for _, p in room.players do table.insert(rows, p) end
	table.sort(rows, function(a, b)
		if (a.finish ~= nil) ~= (b.finish ~= nil) then return a.finish ~= nil end
		if a.finish then return a.finish < b.finish end
		return (a.cp or 0) > (b.cp or 0)
	end)
	return rows
end

local function clear(f)
	for _, c in f:GetChildren() do if c:IsA("GuiObject") then c:Destroy() end end
end

local function drawRaceBoard()
	clear(raceBoard)
	if not (room and onlineRace and L) then return end
	for i, r in standings() do
		local me = r.id == lp.UserId
		local row = text({ Parent = raceBoard, LayoutOrder = i, Size = UDim2.fromOffset(260, 30), BackgroundTransparency = 0.3, BackgroundColor3 = me and Color3.fromRGB(90, 60, 10) or PANEL, TextSize = 15, TextXAlignment = Enum.TextXAlignment.Left,
			Text = string.format("  <b>%dº</b> %s  <font color='#ffc61a'>%s</font>", i, r.name, r.finish and fmt(r.finish) or string.format("CP %d/%d", r.cp or 0, #L.cps)) })
		corner(8).Parent = row
	end
end

local function drawResults()
	clear(fResults)
	fResults.Visible = room ~= nil and onlineRace
	if not fResults.Visible then return end
	for i, r in standings() do
		local me = r.id == lp.UserId
		local row = text({ Parent = fResults, LayoutOrder = i, Size = UDim2.new(1, 0, 0, 30), BackgroundTransparency = 0.2, BackgroundColor3 = me and Color3.fromRGB(90, 60, 10) or Color3.fromRGB(50, 20, 44), TextSize = 16, TextXAlignment = Enum.TextXAlignment.Left,
			Text = string.format("  <b>%dº</b>  %s   <font color='#ffc61a'>%s</font>", i, r.name, r.finish and fmt(r.finish) or string.format("correndo · CP %d/%d", r.cp or 0, #L.cps)) })
		corner(8).Parent = row
	end
end

local function finishRun()
	state = "finish"
	setControl(false)
	sfx("finish")
	setMusic("menu")
	hud.Visible = false
	if onlineRace then myFinish = runTime end
	local t = runTime
	local rank = Config.rankFor(t, seedsGot / math.max(1, #L.seeds), L.par)
	fFase.Text = string.format("FASE %02d · %s", faseN, L.lv.name)
	fTime.Text = fmt(t)
	fSeeds.Text = string.format("Sementes: <b>%d/%d</b>", seedsGot, #L.seeds)
	fFalls.Text = string.format("Quedas: <b>%d</b>", falls)
	fRank.Text = rank
	fRank.TextColor3 = Config.RANK_COLORS[rank]
	fBest.Text = ""
	fSubmit.Text = "Enviando para o ranking…"
	drawResults()
	stopTracks()
	if tracks.cheer then tracks.cheer:Play(0.2) end
	task.delay(0.9, function()
		if state == "finish" then finishPanel.Visible = true end
	end)
	task.spawn(function()
		local ok, res = pcall(function()
			return Remotes.Run:InvokeServer("finish", { fase = faseN, time = t, seeds = seedsGot, online = onlineRace })
		end)
		if not ok or type(res) ~= "table" then fSubmit.Text = "Servidor não respondeu."; return end
		if res.status == "error" then fSubmit.Text = res.error; return end
		if res.time then fTime.Text = fmt(res.time) end
		if res.rank then
			fRank.Text = res.rank
			fRank.TextColor3 = Config.RANK_COLORS[res.rank]
		end
		if res.best then best[tostring(faseN)] = res.best end
		fBest.Text = res.record and "NOVO RECORDE!" or (res.best and ("Recorde: " .. fmt(res.best.t)) or "")
		local rk = res.ranking
		if rk and rk.status == "saved" then
			if rk.position then
				fSubmit.Text = rk.improved and string.format("TOP 10 da fase: <b>#%d</b> 🏆", rk.position) or string.format("Seu melhor no TOP 10: %s (#%d)", fmt(rk.best), rk.position)
			else
				fSubmit.Text = string.format("Seu melhor: %s — fora do TOP 10", fmt(rk.best))
			end
		elseif rk and rk.error then
			fSubmit.Text = rk.error
		else
			fSubmit.Text = ""
		end
		drawPicker()
	end)
end

-- ---------- parkour: escalar, agarrar borda e subir ----------
local function startClimb(kind, feet, tgtFeet, inward, h)
	local off = legOffset()
	local S0 = hrp.Position
	local T = tgtFeet + UP * (off + 0.05)
	local dur
	if kind == "pop" then dur = 0.16
	elseif kind == "vault" then dur = 0.38
	elseif kind == "mantle" then dur = 0.42 + 0.035 * h
	else dur = 0.7 + 0.07 * h end
	climb = { kind = kind, S = S0, T = T, H = T.Y - S0.Y, F = Vector3.new(T.X - S0.X, 0, T.Z - S0.Z), inward = inward, t = 0, dur = dur }
	hum.AutoRotate = false
	if kind ~= "pop" and tracks.climb then
		tracks.climb:Play(0.1)
		tracks.climb:AdjustSpeed(1.6)
	end
	if kind ~= "pop" then sfx("land", 1.3) end
end

local function endClimb()
	local c = climb
	climb = nil
	climbCooldown = 0.15
	hrp.CFrame = CFrame.lookAt(c.T, c.T + c.inward)
	hrp.AssemblyLinearVelocity = c.inward * 7.5
	hum.AutoRotate = true
	if tracks.climb then tracks.climb:Stop(0.15) end
	lastGroundY = c.T.Y - legOffset()
end

local function stepClimb(dt)
	local c = climb
	c.t += dt
	local u = math.min(c.t / c.dur, 1)
	local up, fw
	if c.kind == "climb" then
		up = 1 - (1 - smooth(0, 0.75, u)) ^ 2
		fw = smooth(0.55, 1, u)
	else
		up = 1 - (1 - smooth(0, 0.55, u)) ^ 2
		fw = smooth(0.3, 1, u)
	end
	local pos = c.S + UP * (c.H * up) + c.F * fw
	hrp.CFrame = CFrame.lookAt(pos, pos + c.inward)
	hrp.AssemblyLinearVelocity = Vector3.zero
	if u >= 1 then endClimb() end
end

local function tryParkour()
	local md = hum.MoveDirection
	md = Vector3.new(md.X, 0, md.Z)
	if md.Magnitude < 0.3 then return end
	md = md.Unit
	local off = legOffset()
	local feet = hrp.Position - UP * off
	local grounded = hum.FloorMaterial ~= Enum.Material.Air
	local hit
	for _, h in { 0.8, 2.6, 4.6 } do
		local r = workspace:Raycast(feet + UP * h, md * 2.6, L.rayParams)
		if r and math.abs(r.Normal.Y) < 0.3 and -r.Normal:Dot(md) > 0.55 then hit = r; break end
	end
	if not hit then return end
	local part = hit.Instance
	if part:IsA("Part") and part.Shape ~= Enum.PartType.Block then return end
	local n = Vector3.new(hit.Normal.X, 0, hit.Normal.Z).Unit
	local inward = -n
	local probe = Vector3.new(hit.Position.X, feet.Y + 9.6, hit.Position.Z) + inward * 1.0
	local down = workspace:Raycast(probe, Vector3.new(0, -12, 0), L.rayParams)
	if not down or down.Normal.Y < 0.7 then return end
	local top = down.Position.Y
	local h = top - feet.Y
	local vy = hrp.AssemblyLinearVelocity.Y
	local kind
	if grounded then
		if h > 1.3 and h <= 8.4 then kind = h <= 3.5 and "vault" or "climb" end
	else
		if h > 0.05 and h <= 1.8 then kind = "pop"
		elseif h > 1.8 and h <= 7.4 and vy < 21 then kind = "mantle" end
	end
	if not kind then return end
	local tp = down.Instance
	local depth = math.abs(n.X) > 0.5 and tp.Size.X or tp.Size.Z
	local inset = math.clamp(kind == "climb" and 3.4 or 2.4, 1.1, math.max(1.1, depth - 1.0))
	local tgt = Vector3.new(hit.Position.X, top, hit.Position.Z) + inward * inset
	local blocked = workspace:GetPartBoundsInBox(CFrame.new(tgt + UP * 3.2), Vector3.new(1.6, 4.8, 1.6), L.overlap)
	if #blocked > 0 then return end
	startClimb(kind, feet, tgt, inward, h)
end

-- ---------- online ----------
local function slotPos(slot)
	local s = L.start
	local side = (slot - 2) * 1.3 * S
	return s.pos + Vector3.new(s.dir.Z, 0, -s.dir.X) * side
end

local function beginOnlineRace(snap)
	raceId, raceStartAt, myFinish, lastCount = snap.race, snap.startAt, nil, 99
	onlineRace = true
	selectFase(snap.fase)
	resetRun()
	local mySlot = 0
	for _, p in snap.players do if p.id == lp.UserId then mySlot = p.slot end end
	placeChar(slotPos(mySlot), L.start.dir)
	stopTracks()
	showPlayUI()
	setControl(false)
	cameraBehind(L.start.pos, L.start.dir)
	setMusic("race")
	state = "countdown"
end

local prevFinish = {}
Remotes.RoomUpdate.OnClientEvent:Connect(function(snap)
	local old = room
	room = snap
	if not snap then
		prevFinish = {}
		if onlineRace and state ~= "menu" then onlineRace = false end
		drawLobby()
		drawPicker()
		return
	end
	-- avisos de chegada dos outros
	for _, p in snap.players do
		if p.finish and not prevFinish[p.id] and p.id ~= lp.UserId and old and onlineRace then
			local pos = 0
			for i, r in standings() do if r.id == p.id then pos = i end end
			showToast(string.format("<b>%s</b> chegou em %dº — %s", p.name, pos, fmt(p.finish)), 2.6)
		end
		prevFinish[p.id] = p.finish
	end
	if snap.host ~= lp.UserId and snap.fase ~= faseN and (state == "menu" or state == "finish") then selectFase(snap.fase) end
	if snap.status == "race" and snap.race ~= raceId and state ~= "loading" then beginOnlineRace(snap) end
	drawLobby()
	drawRaceBoard()
	if state == "finish" then drawResults() end
end)

local function roomOp(op, arg)
	local ok, res = pcall(function() return Remotes.Room:InvokeServer(op, arg) end)
	if not ok then return { error = "Servidor não respondeu." } end
	return res or {}
end

-- ---------- botões ----------
button("JOGAR", YELLOW, { Parent = soloBox, LayoutOrder = 1, Size = UDim2.new(1, 0, 0, 70), TextSize = 40 }, startSolo)
local row = new("Frame", { Parent = soloBox, LayoutOrder = 2, Size = UDim2.new(1, 0, 0, 52), BackgroundTransparency = 1 }, {
	new("UIListLayout", { FillDirection = Enum.FillDirection.Horizontal, Padding = UDim.new(0, 10), HorizontalAlignment = Enum.HorizontalAlignment.Center }),
})
local function openRank()
	rankTitle.Text = string.format("TOP 10 · FASE %02d", faseN)
	clear(rankList)
	rankHint.Text = "Carregando…"
	rankPanel.Visible = true
	task.spawn(function()
		local ok, res = pcall(function() return Remotes.Top:InvokeServer(faseN) end)
		if not ok or type(res) ~= "table" or res.error then
			rankHint.Text = (ok and type(res) == "table" and res.error) or "Ranking offline."
			return
		end
		rankHint.Text = #res.list == 0 and "Ninguém no ranking ainda — seja o primeiro!" or ""
		for _, e in res.list do
			local me = e.id == lp.UserId
			local r = text({ Parent = rankList, LayoutOrder = e.pos, Size = UDim2.new(1, 0, 0, 34), BackgroundTransparency = 0.2, BackgroundColor3 = me and Color3.fromRGB(90, 60, 10) or Color3.fromRGB(50, 20, 44), TextSize = 17, TextXAlignment = Enum.TextXAlignment.Left,
				Text = string.format("  <b>%d</b>   %s   <font color='#ffc61a'>%s</font>", e.pos, e.name, fmt(e.time)) })
			corner(8).Parent = r
		end
	end)
end
button("🌐 ONLINE", Color3.fromRGB(80, 170, 255), { Parent = row, Size = UDim2.new(0.5, -5, 1, 0), TextSize = 22 }, function()
	onMsg.Text = ""
	onlinePanel.Visible = true
end)
button("🏆 TOP 10", Color3.fromRGB(255, 140, 60), { Parent = row, Size = UDim2.new(0.5, -5, 1, 0), TextSize = 22 }, openRank)

-- online: criar / entrar
button("CRIAR SALA", GREEN, { Parent = onlinePanel, LayoutOrder = 3, Size = UDim2.new(1, 0, 0, 56), TextSize = 30 }, function()
	onMsg.Text = "Criando sala…"
	local res = roomOp("create", faseN)
	if res.error then onMsg.Text = res.error; return end
	onlinePanel.Visible = false
	showToast(string.format("Sala <b>%s</b> criada — mande o código para a galera", res.room.code), 3.2)
end)
local codeBox = new("TextBox", { Parent = onlinePanel, LayoutOrder = 4, Size = UDim2.new(1, 0, 0, 52), BackgroundColor3 = Color3.fromRGB(255, 244, 224), TextColor3 = Color3.fromRGB(30, 12, 24), Font = Enum.Font.LuckiestGuy, TextSize = 32, PlaceholderText = "CÓDIGO", Text = "", ClearTextOnFocus = false }, { corner(12) })
codeBox:GetPropertyChangedSignal("Text"):Connect(function()
	local t = string.upper(codeBox.Text):gsub("[^A-Z]", ""):sub(1, 4)
	if t ~= codeBox.Text then codeBox.Text = t end
end)
local function join()
	if #codeBox.Text ~= 4 then onMsg.Text = "Digite o código de 4 letras da sala."; return end
	onMsg.Text = "Entrando…"
	local res = roomOp("join", codeBox.Text)
	if res.error then onMsg.Text = res.error; return end
	onlinePanel.Visible = false
	showToast(string.format("Você entrou na sala <b>%s</b>", res.room.code), 3)
end
codeBox.FocusLost:Connect(function(enter) if enter then join() end end)
button("ENTRAR", YELLOW, { Parent = onlinePanel, LayoutOrder = 5, Size = UDim2.new(1, 0, 0, 52), TextSize = 28 }, join)
onMsg = text({ Parent = onlinePanel, LayoutOrder = 6, Size = UDim2.new(1, 0, 0, 40), TextWrapped = true, TextSize = 15, TextColor3 = Color3.fromRGB(255, 160, 140), Text = "" })
button("✕", RED, { Parent = onlinePanel, AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, 8, 0, -8), Size = UDim2.fromOffset(40, 40), TextColor3 = CREAM }, function() onlinePanel.Visible = false end)
button("✕", RED, { Parent = rankPanel, AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, 8, 0, -8), Size = UDim2.fromOffset(40, 40), TextColor3 = CREAM }, function() rankPanel.Visible = false end)
for _, p in { onlinePanel, rankPanel } do
	p:FindFirstChildOfClass("UIListLayout").Parent = nil
	local holder = new("Frame", { Parent = p, Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1 }, { list(10) })
	for _, c in p:GetChildren() do
		if c:IsA("GuiObject") and c ~= holder and c.AnchorPoint.X ~= 1 then c.Parent = holder end
	end
end

-- lobby da sala
local lobCode = text({ Parent = lobbyBox, LayoutOrder = 1, Size = UDim2.new(1, 0, 0, 40), Font = Enum.Font.LuckiestGuy, TextSize = 32, TextColor3 = YELLOW, Text = "SALA ----" })
local lobList = new("Frame", { Parent = lobbyBox, LayoutOrder = 2, Size = UDim2.new(1, 0, 0, 180), BackgroundTransparency = 1 }, { list(4) })
local lobHint = text({ Parent = lobbyBox, LayoutOrder = 3, Size = UDim2.new(1, 0, 0, 22), TextSize = 14, TextColor3 = Color3.fromRGB(200, 185, 200), Text = "" })
local startBtn = button("INICIAR CORRIDA", GREEN, { Parent = lobbyBox, LayoutOrder = 4, Size = UDim2.new(1, 0, 0, 58), TextSize = 30 }, function()
	local res = roomOp("start")
	if res.error then showToast(res.error, 2.4, RED) end
end)
local lobRow = new("Frame", { Parent = lobbyBox, LayoutOrder = 5, Size = UDim2.new(1, 0, 0, 48), BackgroundTransparency = 1 }, {
	new("UIListLayout", { FillDirection = Enum.FillDirection.Horizontal, Padding = UDim.new(0, 10), HorizontalAlignment = Enum.HorizontalAlignment.Center }),
})
button("SAIR DA SALA", RED, { Parent = lobRow, Size = UDim2.new(0.5, -5, 1, 0), TextSize = 20, TextColor3 = CREAM }, function()
	roomOp("leave")
	showToast("Você saiu da sala", 1.6)
end)
button("🏆 TOP 10", Color3.fromRGB(255, 140, 60), { Parent = lobRow, Size = UDim2.new(0.5, -5, 1, 0), TextSize = 20 }, openRank)

function drawLobby()
	local inRoom = room ~= nil
	soloBox.Visible = not inRoom
	lobbyBox.Visible = inRoom
	local isHost = inRoom and room.host == lp.UserId
	prevBtn.Visible = not inRoom or isHost
	nextBtn.Visible = prevBtn.Visible
	if not inRoom then return end
	lobCode.Text = "SALA " .. room.code
	clear(lobList)
	for i, p in room.players do
		local me = p.id == lp.UserId
		local r = text({ Parent = lobList, LayoutOrder = i, Size = UDim2.new(1, 0, 0, 32), BackgroundTransparency = 0.2, BackgroundColor3 = me and Color3.fromRGB(90, 60, 10) or Color3.fromRGB(50, 20, 44), TextSize = 17, TextXAlignment = Enum.TextXAlignment.Left,
			Text = string.format("  %s%s", p.name, p.host and " 👑" or "") })
		corner(8).Parent = r
	end
	local free = room.max - #room.players
	if free > 0 then
		text({ Parent = lobList, LayoutOrder = 99, Size = UDim2.new(1, 0, 0, 28), TextSize = 14, TextColor3 = Color3.fromRGB(180, 160, 180), Text = string.format("%d vaga(s) — código <b>%s</b>", free, room.code) })
	end
	local racing = room.status == "race"
	startBtn.Visible = isHost and not racing
	lobHint.Text = racing and "Corrida em andamento…" or (isHost and "Escolha a fase e inicie." or "Esperando o dono da sala iniciar…")
end

-- chegada
button("DE NOVO", YELLOW, { Parent = fButtons, LayoutOrder = 1, Size = UDim2.fromOffset(130, 50), TextSize = 22 }, function()
	if room then return end
	finishPanel.Visible = false
	state = "menu"
	startSolo()
end)
local nextFaseBtn = button("PRÓXIMA ▶", GREEN, { Parent = fButtons, LayoutOrder = 2, Size = UDim2.fromOffset(150, 50), TextSize = 22 }, function()
	if room or faseN >= #Config.LEVELS then return end
	finishPanel.Visible = false
	state = "menu"
	selectFase(faseN + 1)
	startSolo()
end)
button("MENU", Color3.fromRGB(200, 190, 210), { Parent = fButtons, LayoutOrder = 3, Size = UDim2.fromOffset(120, 50), TextSize = 22 }, backToMenu)
finishPanel:GetPropertyChangedSignal("Visible"):Connect(function()
	nextFaseBtn.Visible = not room and faseN < #Config.LEVELS
	fButtons:FindFirstChild("TextButton").Visible = not room
end)

-- pausa
button("CONTINUAR", YELLOW, { Parent = pausePanel, LayoutOrder = 2, Size = UDim2.new(1, 0, 0, 52), TextSize = 26 }, function() setPause(false) end)
local restartBtn = button("REINICIAR", Color3.fromRGB(80, 170, 255), { Parent = pausePanel, LayoutOrder = 3, Size = UDim2.new(1, 0, 0, 52), TextSize = 26 }, function()
	if onlineRace then return end
	setPause(false)
	state = "menu"
	startSolo()
end)
button("MENU", Color3.fromRGB(200, 190, 210), { Parent = pausePanel, LayoutOrder = 4, Size = UDim2.new(1, 0, 0, 52), TextSize = 26 }, function()
	if hrp then hrp.Anchored = false end
	pausePanel.Visible = false
	backToMenu()
end)
pausePanel:GetPropertyChangedSignal("Visible"):Connect(function() restartBtn.Visible = not onlineRace end)

-- som e pausa (canto inferior direito)
local muteBtn = button("🔊", Color3.fromRGB(60, 30, 55), { Parent = hudButtons, Size = UDim2.fromOffset(52, 52), TextSize = 24, TextColor3 = CREAM }, function() end)
local function toggleMute()
	muted = not muted
	group.Volume = muted and 0 or 1
	muteBtn.Text = muted and "🔇" or "🔊"
end
muteBtn.Activated:Connect(toggleMute)
local pauseBtn = button("II", Color3.fromRGB(60, 30, 55), { Parent = hudButtons, Size = UDim2.fromOffset(52, 52), TextSize = 26, TextColor3 = CREAM }, function()
	if state == "play" then setPause(true) elseif state == "pause" then setPause(false) end
end)

-- ---------- controles ----------
ContextActionService:BindAction("RastaxSprint", function(_, st)
	sprinting = st == Enum.UserInputState.Begin
	return Enum.ContextActionResult.Pass
end, true, Enum.KeyCode.LeftShift, Enum.KeyCode.RightShift, Enum.KeyCode.ButtonL3, Enum.KeyCode.ButtonR2)
ContextActionService:SetTitle("RastaxSprint", "CORRER")
ContextActionService:SetPosition("RastaxSprint", UDim2.new(1, -190, 1, -150))
ContextActionService:BindAction("RastaxCP", function(_, st)
	if st == Enum.UserInputState.Begin and state == "play" then respawn(false) end
	return Enum.ContextActionResult.Pass
end, true, Enum.KeyCode.R, Enum.KeyCode.ButtonY)
ContextActionService:SetTitle("RastaxCP", "CP")
ContextActionService:SetPosition("RastaxCP", UDim2.new(1, -260, 1, -90))

UserInputService.InputBegan:Connect(function(input, processed)
	if processed then return end
	local k = input.KeyCode
	if k == Enum.KeyCode.M then toggleMute() end
	if state == "menu" then
		if (k == Enum.KeyCode.Return or k == Enum.KeyCode.Space or k == Enum.KeyCode.ButtonA) and not room and not onlinePanel.Visible and not rankPanel.Visible then startSolo()
		elseif k == Enum.KeyCode.Left or k == Enum.KeyCode.Up or k == Enum.KeyCode.DPadLeft or k == Enum.KeyCode.DPadUp then changeFase(-1)
		elseif k == Enum.KeyCode.Right or k == Enum.KeyCode.Down or k == Enum.KeyCode.DPadRight or k == Enum.KeyCode.DPadDown then changeFase(1) end
	elseif state == "finish" and k == Enum.KeyCode.Return and finishPanel.Visible and not room then
		state = "menu"
		startSolo()
	elseif (state == "play" or state == "pause") and (k == Enum.KeyCode.P or k == Enum.KeyCode.ButtonStart) then
		setPause(state == "play")
	end
end)

local function jumpHeld()
	if UserInputService.TouchEnabled and not UserInputService.KeyboardEnabled then return true end
	return UserInputService:IsKeyDown(Enum.KeyCode.Space) or UserInputService:IsGamepadButtonDown(Enum.UserInputType.Gamepad1, Enum.KeyCode.ButtonA)
end

-- ---------- personagem ----------
local ANIMS = {
	R15 = { climb = "rbxassetid://507765644", cheer = "rbxassetid://507770677", dance = "rbxassetid://507771019" },
	R6 = { climb = "rbxassetid://180436334", cheer = "rbxassetid://129423030", dance = "rbxassetid://182435998" },
}
local function onCharacter(c)
	char = c
	hum = c:WaitForChild("Humanoid")
	hrp = c:WaitForChild("HumanoidRootPart")
	animator = hum:WaitForChild("Animator")
	hum.UseJumpPower = true
	climb = nil
	tracks = {}
	local set = hum.RigType == Enum.HumanoidRigType.R15 and ANIMS.R15 or ANIMS.R6
	for k, id in set do
		local a = Instance.new("Animation")
		a.AnimationId = id
		local ok, tr = pcall(function() return animator:LoadAnimation(a) end)
		if ok then
			tr.Priority = Enum.AnimationPriority.Action
			tr.Looped = true
			tracks[k] = tr
		end
	end
	hum.StateChanged:Connect(function(old, new)
		if new == Enum.HumanoidStateType.Jumping then
			jumped = true
			if state == "play" then sfx("jump", 1 + math.random() * 0.1) end
		elseif new == Enum.HumanoidStateType.Landed or new == Enum.HumanoidStateType.Running then
			if old == Enum.HumanoidStateType.Freefall and state == "play" then sfx("land", 0.9 + math.random() * 0.2) end
			jumped = false
		end
	end)
	task.wait()
	if not L then return end
	if state == "play" or state == "pause" then
		state = "play"
		local cp = L.cps[cpIndex]
		setControl(true)
		placeChar(cp and cp.pos or L.start.pos, cp and cp.dir or L.start.dir)
		cameraBehind(cp and cp.pos or L.start.pos, cp and cp.dir or L.start.dir)
	elseif state == "countdown" then
		setControl(false)
		placeChar(L.start.pos, L.start.dir)
	else
		parkInMenu()
	end
end
lp.CharacterAdded:Connect(onCharacter)

-- ---------- laço principal ----------
-- antes da física: plataformas, carona nelas, escalada e gravidade extra
RunService.PreSimulation:Connect(function(dt)
	updateMovers()
	if not (hum and hrp and hrp.Parent) then return end
	if climb then stepClimb(dt); return end
	if state ~= "play" then return end
	local fp = hum.FloorMaterial ~= Enum.Material.Air and floorPart()
	local mv = fp and L.moverByPart[fp]
	if mv then hrp.CFrame += mv.delta end
	local st = hum:GetState()
	if st == Enum.HumanoidStateType.Freefall or st == Enum.HumanoidStateType.Jumping then
		local v = hrp.AssemblyLinearVelocity
		local g = 0
		if v.Y < 0 then g = PH.GRAVITY * (PH.FALL_MULT - 1)
		elseif jumped and not jumpHeld() then g = PH.GRAVITY * (PH.SHORT_MULT - 1) end
		if g > 0 then hrp.AssemblyLinearVelocity = Vector3.new(v.X, math.max(v.Y - g * dt, -130), v.Z) end
	end
end)

local menuT = 0
RunService.Heartbeat:Connect(function(dt)
	if not L then return end
	local now = os.clock()
	-- sementes girando
	local camPos = camera.CFrame.Position
	for _, sd in L.seeds do
		if not sd.taken and (sd.pos - camPos).Magnitude < 400 then
			local k = sd.k
			sd.part.CFrame = CFrame.new(sd.pos + UP * math.sin(now * 2.4 + k * 1.7) * 0.36) * CFrame.Angles(now * 1.3 + k, now * 2 + k * 0.7, 0)
		end
	end
	if not (hum and hrp and hrp.Parent) then return end

	if state == "menu" or state == "finish" then
		-- câmera de vitrine: de frente para o rasta, com ele à direita do painel
		menuT += dt
		camera.CameraType = Enum.CameraType.Scriptable
		local head = hrp.Position + UP * 1.5
		local fwd = hrp.CFrame.LookVector
		local ang = math.sin(menuT * 0.45) * 0.35 + (state == "finish" and menuT * 0.2 or 0)
		local dir = (CFrame.Angles(0, ang, 0) * Vector3.new(fwd.X, 0, fwd.Z)).Unit
		local dist = state == "finish" and 20 or 13
		local camPos2 = head + dir * dist + UP * (state == "finish" and 7 or 2)
		local cf = CFrame.lookAt(camPos2, head)
		local shift = (state == "menu" and camera.ViewportSize.X > 760) and cf.RightVector * -4.2 or Vector3.zero
		camera.CFrame = camera.CFrame:Lerp(CFrame.lookAt(camPos2 + shift, head + shift), math.min(1, dt * 4))
		return
	end

	if state == "countdown" then
		local ms = raceStartAt - workspace:GetServerTimeNow()
		local n = math.ceil(ms)
		if ms <= 0 then
			state = "play"
			setControl(true)
			runTime = 0
			sfx("beep", 1.5)
			countdown.Text = "VAI!"
			countdown.Visible = true
			task.delay(0.9, function() if countdown.Text == "VAI!" then countdown.Visible = false end end)
			showToast("Chegue ao <b>PORTAL</b> antes da galera!", 2.6)
		elseif n ~= lastCount and n <= 3 then
			lastCount = n
			sfx("beep", 1)
			countdown.Text = tostring(n)
			countdown.Visible = true
			countdown.Size = UDim2.fromOffset(440, 250)
			tween(countdown, 0.4, { Size = UDim2.fromOffset(300, 170) })
		end
		return
	end

	if state ~= "play" then return end
	runTime = onlineRace and math.max(0, workspace:GetServerTimeNow() - raceStartAt) or (now - runStart - pausedTotal)
	hum.WalkSpeed = sprinting and PH.SPRINT or PH.RUN

	if not climb then
		climbCooldown -= dt
		if climbCooldown <= 0 and not respawning then tryParkour() end
	end

	local pos = hrp.Position
	local feetY = pos.Y - legOffset()
	if hum.FloorMaterial ~= Enum.Material.Air then lastGroundY = feetY end

	-- pad de pulo
	local fp = floorPart()
	local pd = fp and L.pads[fp]
	if pd and now - lastBounce > 0.4 then
		lastBounce = now
		local v = hrp.AssemblyLinearVelocity
		hrp.AssemblyLinearVelocity = Vector3.new(v.X, PH.BOUNCE, v.Z)
		hum:ChangeState(Enum.HumanoidStateType.Freefall)
		jumped = false
		sfx("bounce")
		pd.part.Size = pd.size * Vector3.new(0.5, 1, 1)
		tween(pd.part, 0.35, { Size = pd.size }, Enum.EasingStyle.Back)
	end

	-- sementes
	for _, sd in L.seeds do
		if not sd.taken and (sd.pos - pos).Magnitude < 3.9 then
			sd.taken = true
			seedsGot += 1
			sfx("collect", 0.95 + (seedsGot % 5) * 0.04)
			tween(sd.part, 0.25, { Size = sd.size * 2.2, Transparency = 1 })
		end
	end

	-- checkpoints
	for _, cp in L.cps do
		if cp.idx > cpIndex then
			local d = Vector3.new(cp.pos.X - pos.X, 0, cp.pos.Z - pos.Z).Magnitude
			if d < 8.1 and math.abs(cp.pos.Y - feetY) < 7.5 then
				cpIndex = cp.idx
				cp.active = true
				for _, st in cp.flag:GetChildren() do st.Color = st:GetAttribute("Color") end
				cp.ring.Color = Color3.fromRGB(60, 255, 130)
				cp.ring.Transparency = 0.15
				local target = cp.flagBase + UP * (2.2 * S)
				task.spawn(function()
					for i = 1, 20 do
						cp.flag:PivotTo(cp.flagBase:Lerp(target, smooth(0, 1, i / 20)))
						task.wait(0.03)
					end
				end)
				sfx("checkpoint")
				showToast(string.format("CHECKPOINT <b>%d/%d</b>", cp.idx, #L.cps), 2, GREEN)
				if onlineRace then Remotes.Progress:FireServer(cpIndex) end
			end
		end
	end

	-- dicas
	for _, h in L.hints do
		if not h.done and (h.pos - pos).Magnitude < h.r + 3 then
			h.done = true
			showToast(h.text, 3.2, Color3.fromRGB(80, 170, 255))
		end
	end

	-- portal
	local f = L.finish
	if Vector3.new(f.pos.X - pos.X, 0, f.pos.Z - pos.Z).Magnitude < f.r + 1.5 and math.abs(f.pos.Y - feetY) < 9 then
		finishRun()
		return
	end

	-- queda
	if not respawning and not climb and (feetY < lastGroundY - 66 or pos.Y < L.baseY + 18) then respawn(true) end

	updateHUD()
end)

-- ---------- início ----------
camera.CameraType = Enum.CameraType.Scriptable
setMusic("menu")
selectFase(1, true)
if lp.Character then task.spawn(onCharacter, lp.Character) end
drawLobby()
task.spawn(function()
	local ok, res, ch = pcall(function() return Remotes.Profile:InvokeServer() end)
	if ok and type(res) == "table" then best = res end
	if ok and type(ch) == "string" and charTiles[ch] then
		charId = ch
		drawChars()
	end
	drawPicker()
end)
