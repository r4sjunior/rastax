-- Monta os rigs R15 dos RASTAs em ReplicatedStorage.RastaxChars.
-- Entrada: modelos importados em Workspace.RastaxImport.RASTA0N (de personagens/r15/RASTA0N.glb, enviados como Model)
--          e personagens/r15/RASTA0N.json (centro/tamanho de cada membro e posição das juntas, em studs).
-- Uso (com "node tools/serve.mjs 5179" na raiz):
--   loadstring(game:GetService("HttpService"):GetAsync("http://localhost:5179/roblox/tools/rigs.luau"))()
local HttpService = game:GetService("HttpService")
local RS = game:GetService("ReplicatedStorage")
local URL = "http://localhost:5179/roblox/personagens/r15/"

-- membro → { pai, nome do Motor6D }
local JOINTS = {
	LowerTorso = { "HumanoidRootPart", "Root" },
	UpperTorso = { "LowerTorso", "Waist" },
	Head = { "UpperTorso", "Neck" },
	LeftUpperArm = { "UpperTorso", "LeftShoulder" },
	LeftLowerArm = { "LeftUpperArm", "LeftElbow" },
	LeftHand = { "LeftLowerArm", "LeftWrist" },
	RightUpperArm = { "UpperTorso", "RightShoulder" },
	RightLowerArm = { "RightUpperArm", "RightElbow" },
	RightHand = { "RightLowerArm", "RightWrist" },
	LeftUpperLeg = { "LowerTorso", "LeftHip" },
	LeftLowerLeg = { "LeftUpperLeg", "LeftKnee" },
	LeftFoot = { "LeftLowerLeg", "LeftAnkle" },
	RightUpperLeg = { "LowerTorso", "RightHip" },
	RightLowerLeg = { "RightUpperLeg", "RightKnee" },
	RightFoot = { "RightLowerLeg", "RightAnkle" },
}
local ORDER = { "LowerTorso", "UpperTorso", "Head", "LeftUpperArm", "LeftLowerArm", "LeftHand", "RightUpperArm", "RightLowerArm", "RightHand", "LeftUpperLeg", "LeftLowerLeg", "LeftFoot", "RightUpperLeg", "RightLowerLeg", "RightFoot" }

local v3 = function(t) return Vector3.new(t[1], t[2], t[3]) end

local function findPart(model, name)
	local best
	for _, d in model:GetDescendants() do
		if d:IsA("MeshPart") then
			if d.Name == name then return d end
			if not best and (d.Name:sub(1, #name) == name and not d.Name:sub(#name + 1):match("^%a")) then best = d end
		end
	end
	return best
end

local folder = RS:FindFirstChild("RastaxChars") or Instance.new("Folder")
folder.Name = "RastaxChars"
folder.Parent = RS
local import = workspace:FindFirstChild("RastaxImport") or game:GetService("ServerStorage"):FindFirstChild("RastaxImport")
assert(import, "falta Workspace.RastaxImport (ou ServerStorage.RastaxImport) com os modelos importados")

local report = {}
for n = 1, 8 do
	local id = string.format("RASTA%02d", n)
	local src = import:FindFirstChild(id)
	if not src then table.insert(report, id .. ": sem modelo importado"); continue end
	local info = HttpService:JSONDecode(HttpService:GetAsync(URL .. id .. ".json?t=" .. os.clock(), true))

	-- importado → espaço do JSON: escala pela distância pé–cabeça, rotação pelos eixos (cima e lado)
	local src_parts = {}
	for _, name in ORDER do
		src_parts[name] = findPart(src, name)
		assert(src_parts[name], id .. ": sem " .. name)
	end
	local function frame(head, foot, la, ra)
		local up = (head - foot).Unit
		local side = (la - ra)
		side = (side - up * side:Dot(up)).Unit
		return CFrame.fromMatrix(Vector3.zero, side, up)
	end
	local P = function(name) return src_parts[name].Position end
	local J = function(name) return v3(info.parts[name].center) end
	local fImp = frame(P("Head"), P("LeftFoot"), P("LeftUpperArm"), P("RightUpperArm"))
	local fJson = frame(J("Head"), J("LeftFoot"), J("LeftUpperArm"), J("RightUpperArm"))
	local rot = fJson * fImp:Inverse() -- leva direções importadas para as do JSON
	local k = (J("Head") - J("LeftFoot")).Magnitude / (P("Head") - P("LeftFoot")).Magnitude

	local old = folder:FindFirstChild(id)
	if old then old:Destroy() end
	local rig = Instance.new("Model")
	rig.Name = id

	local root = Instance.new("Part")
	root.Name = "HumanoidRootPart"
	root.Size = Vector3.new(2, 2, 1)
	root.Transparency = 1
	root.CanCollide = true
	root.CFrame = CFrame.new(v3(info.joints.LowerTorso))
	root.Parent = rig

	local parts = { HumanoidRootPart = root }
	for _, name in ORDER do
		local p = src_parts[name]:Clone()
		p.Name = name
		for _, c in p:GetChildren() do
			if not (c:IsA("SurfaceAppearance") or c:IsA("Decal") or c:IsA("Texture")) then c:Destroy() end
		end
		p.Size = p.Size * k
		p.CFrame = CFrame.new(J(name)) * (rot * p.CFrame.Rotation)
		p.Anchored = false
		p.CanCollide = false
		p.Massless = false
		p.CastShadow = true
		-- sem LOD automático: o Roblox simplifica a malha à distância e a skin do Tripo racha
		pcall(function() p.RenderFidelity = Enum.RenderFidelity.Precise end)
		p.Parent = rig
		parts[name] = p
	end
	for _, name in ORDER do
		local j = JOINTS[name]
		local p0, p1 = parts[j[1]], parts[name]
		local at = CFrame.new(v3(info.joints[name]))
		local m = Instance.new("Motor6D")
		m.Name = j[2]
		m.Part0 = p0
		m.Part1 = p1
		m.C0 = p0.CFrame:Inverse() * at
		m.C1 = p1.CFrame:Inverse() * at
		m.Parent = p1
	end

	-- brasa do cigarro/cachimbo: luz laranja fraca + fumaça de partículas subindo
	if info.fx and info.fx.ember then
		local at = Instance.new("Attachment")
		at.Name = "Brasa"
		at.Position = parts.Head.CFrame:PointToObjectSpace(v3(info.fx.ember))
		at.Parent = parts.Head
		local light = Instance.new("PointLight")
		light.Color = Color3.fromRGB(255, 110, 30)
		light.Brightness = 1.2
		light.Range = 2.5
		light.Shadows = false
		light.Parent = at
		local pe = Instance.new("ParticleEmitter")
		pe.Name = "Fumaca"
		pe.Texture = "rbxasset://textures/particles/smoke_main.dds"
		pe.Color = ColorSequence.new(Color3.fromRGB(225, 225, 220))
		pe.LightEmission = 0
		pe.LightInfluence = 0.6
		pe.Rate = 7
		pe.Lifetime = NumberRange.new(1.2, 2)
		pe.Speed = NumberRange.new(0.4, 0.9)
		pe.EmissionDirection = Enum.NormalId.Top
		pe.SpreadAngle = Vector2.new(12, 12)
		pe.Acceleration = Vector3.new(0, 0.8, 0)
		pe.Drag = 1
		pe.Rotation = NumberRange.new(0, 360)
		pe.RotSpeed = NumberRange.new(-40, 40)
		pe.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.12), NumberSequenceKeypoint.new(1, 0.9) })
		pe.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.55), NumberSequenceKeypoint.new(0.3, 0.6), NumberSequenceKeypoint.new(1, 1) })
		pe.Parent = at
	end

	local hum = Instance.new("Humanoid")
	hum.RigType = Enum.HumanoidRigType.R15
	pcall(function() hum.AutomaticScalingEnabled = false end)
	hum.HipHeight = root.Position.Y - root.Size.Y / 2
	hum.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.Viewer
	Instance.new("Animator").Parent = hum
	hum.Parent = rig
	rig.PrimaryPart = root
	rig.Parent = folder
	table.insert(report, string.format("%s: escala %.3f, quadril %.2f, altura %.2f", id, k, hum.HipHeight, info.height))
end
game:GetService("ChangeHistoryService"):SetWaypoint("RASTAX: rigs dos personagens")
return table.concat(report, "\n")
