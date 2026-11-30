-- (Re)constrói as 20 fases em Workspace.Rastax.Levels no modo Edit.
-- Uso: rode sync.luau antes, depois, na barra de comando:
--   loadstring(game:GetService("HttpService"):GetAsync("http://localhost:5179/roblox/tools/build.luau"))()
-- Para uma fase só: _G.RASTAX_ONLY = 3 antes de rodar.
local RS = game:GetService("ReplicatedStorage")
local SS = game:GetService("ServerStorage")

-- módulos clonados para não pegar versão antiga do cache do require
local function fresh(m) local c = m:Clone(); c.Parent = m.Parent; local r = require(c); c:Destroy(); return r end
local Config = fresh(RS.RastaxShared.Config)
local Gen = fresh(SS.RastaxGen.LevelGen)
local Builder = fresh(SS.RastaxGen.Builder)
local S = Config.S

local root = workspace:FindFirstChild("Rastax") or Instance.new("Folder")
root.Name = "Rastax"
root.Parent = workspace
local levels = root:FindFirstChild("Levels") or Instance.new("Folder")
levels.Name = "Levels"
levels.Parent = root

-- gera todos os dados primeiro para saber o tamanho de cada fase
local all = {}
local cellW, cellD = 0, 0
for _, lv in Config.LEVELS do
	local data = Gen.forLevel(lv)
	all[lv.n] = data
	cellW = math.max(cellW, data.extent.maxX - data.extent.minX)
	cellD = math.max(cellD, data.extent.maxZ - data.extent.minZ)
end

-- grade de 5 x 4 fases centrada na origem
local COLS = 5
local report = {}
for _, lv in Config.LEVELS do
	if _G.RASTAX_ONLY and _G.RASTAX_ONLY ~= lv.n then continue end
	if _G.RASTAX_RANGE and (lv.n < _G.RASTAX_RANGE[1] or lv.n > _G.RASTAX_RANGE[2]) then continue end
	local data = all[lv.n]
	local col, row = (lv.n - 1) % COLS, (lv.n - 1) // COLS
	local cx = (col - (COLS - 1) / 2) * cellW
	local cz = (row - 1.5) * cellD
	local e = data.extent
	-- centro da extensão da fase no centro da célula
	local origin = Vector3.new((cx - (e.minX + e.maxX) / 2) * S, 0, (cz - (e.minZ + e.maxZ) / 2) * S)
	local old = levels:FindFirstChild(string.format("Fase%02d", lv.n))
	if old then old:Destroy() end
	local m = Builder.build(lv, data, origin, levels)
	local n = 0
	for _, d in m:GetDescendants() do if d:IsA("BasePart") then n += 1 end end
	table.insert(report, string.format("%s: %d parts, %d sementes, %d CPs, par %ds", m.Name, n, #data.seeds, #data.checkpoints, m:GetAttribute("Par")))
	task.wait()
end

-- spawn na largada da fase 1
local f1 = levels:FindFirstChild("Fase01")
if f1 then
	local sp = workspace:FindFirstChild("SpawnLocation")
	if sp then
		sp.Anchored = true
		sp.Size = Vector3.new(6, 1, 6)
		sp.Transparency = 1
		sp.CanCollide = false
		sp.CFrame = CFrame.new(f1:GetAttribute("StartPos") + Vector3.new(0, 0.5, 0))
		local dcl = sp:FindFirstChildOfClass("Decal")
		if dcl then dcl:Destroy() end
	end
end
-- configurações do place que o jogo espera
workspace.StreamingEnabled = false -- o cliente lê sementes/checkpoints de todas as fases
workspace.Gravity = Config.PHYS.GRAVITY
workspace.FallenPartsDestroyHeight = -800
local SP = game:GetService("StarterPlayer")
SP.CharacterWalkSpeed = Config.PHYS.RUN
SP.CharacterUseJumpPower = true
SP.CharacterJumpPower = Config.PHYS.JUMP
SP.EnableMouseLockOption = false -- Shift é correr
SP.AutoJumpEnabled = false
SP.CameraMaxZoomDistance = 60
pcall(function() game:GetService("Lighting").Technology = Enum.Technology.Future end)

local bp = workspace:FindFirstChild("Baseplate")
if bp then bp:Destroy() end

table.insert(report, string.format("célula %.0f x %.0f studs", cellW * S, cellD * S))
return table.concat(report, "\n")
