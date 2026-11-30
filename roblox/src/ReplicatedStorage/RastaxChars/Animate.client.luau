-- Animações dos RASTAs (rig R15 próprio). O servidor copia este LocalScript para o personagem.
-- Usa as animações R15 padrão do Roblox; a velocidade do passo acompanha a corrida.
local char = script.Parent
local hum = char:WaitForChild("Humanoid")
local animator = hum:WaitForChild("Animator")

local IDS = {
	idle = "rbxassetid://507766666",
	idle2 = "rbxassetid://507766951",
	walk = "rbxassetid://507777826",
	run = "rbxassetid://507767714",
	jump = "rbxassetid://507765000",
	fall = "rbxassetid://507767968",
	climb = "rbxassetid://507765644",
	swim = "rbxassetid://507784897",
	swimidle = "rbxassetid://507785072",
	sit = "rbxassetid://2506281703",
}
local tracks = {}
for k, id in IDS do
	local a = Instance.new("Animation")
	a.AnimationId = id
	local ok, tr = pcall(function() return animator:LoadAnimation(a) end)
	if ok then
		tr.Priority = Enum.AnimationPriority.Core
		tr.Looped = k ~= "jump"
		tracks[k] = tr
	end
end

local current, currentName = nil, nil
local function play(name, fade, speed)
	local tr = tracks[name]
	if not tr then return end
	if currentName ~= name or not tr.IsPlaying then
		if current and current ~= tr then current:Stop(fade or 0.2) end
		tr:Play(fade or 0.2)
		current, currentName = tr, name
	end
	tr:AdjustSpeed(speed or 1)
end

local speedNow = 0
local airborne = false
local function onGround()
	if speedNow > 0.75 then
		-- passo de caminhada até ~12 studs/s, corrida acima; acelera com o sprint
		if speedNow < 12 then
			play("walk", 0.2, math.clamp(speedNow / 10, 0.5, 1.2))
		else
			play("run", 0.2, math.clamp(speedNow / 18, 0.9, 1.6))
		end
	else
		play(math.random() < 0.8 and "idle" or "idle2", 0.3)
	end
end

hum.Running:Connect(function(speed)
	speedNow = speed
	if not airborne then onGround() end
end)
hum.StateChanged:Connect(function(_, new)
	local S = Enum.HumanoidStateType
	if new == S.Jumping then
		airborne = true
		play("jump", 0.1)
	elseif new == S.Freefall then
		airborne = true
		if currentName ~= "jump" or not current.IsPlaying then play("fall", 0.25) end
	elseif new == S.Climbing then
		airborne = false
		play("climb", 0.1)
	elseif new == S.Swimming then
		airborne = false
		play("swim", 0.3)
	elseif new == S.Seated then
		airborne = false
		play("sit", 0.3)
	elseif new == S.Landed or new == S.Running or new == S.RunningNoPhysics then
		airborne = false
		onGround()
	end
end)
hum.Climbing:Connect(function(speed)
	if tracks.climb then tracks.climb:AdjustSpeed(math.max(speed / 8, 0.2)) end
end)
if tracks.jump then
	tracks.jump.Stopped:Connect(function()
		if airborne and currentName == "jump" then play("fall", 0.25) end
	end)
end
onGround()
