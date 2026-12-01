-- RASTAX (Roblox) — servidor: salas online (até 5), corrida sincronizada, ranking TOP 10 e recordes.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local DataStoreService = game:GetService("DataStoreService")
local PhysicsService = game:GetService("PhysicsService")

local Config = require(ReplicatedStorage:WaitForChild("RastaxShared"):WaitForChild("Config"))
local Levels = workspace:WaitForChild("Rastax"):WaitForChild("Levels")

workspace.Gravity = Config.PHYS.GRAVITY
Players.RespawnTime = 1.5

-- ---------- remotes ----------
local remotes = Instance.new("Folder")
remotes.Name = "RastaxRemotes"
local function remote(class, name)
	local r = Instance.new(class)
	r.Name = name
	r.Parent = remotes
	return r
end
local RoomFn = remote("RemoteFunction", "Room")          -- op, arg → estado da sala ou erro
local RoomEvent = remote("RemoteEvent", "RoomUpdate")    -- servidor → cliente: estado da sala (nil = saiu)
local ProgressEvent = remote("RemoteEvent", "Progress")  -- cliente → servidor: checkpoint atual
local RunFn = remote("RemoteFunction", "Run")            -- "start" | "finish" (solo e online)
local TopFn = remote("RemoteFunction", "Top")            -- fase → TOP 10
local ProfileFn = remote("RemoteFunction", "Profile")    -- recordes do jogador
local CharFn = remote("RemoteFunction", "Char")          -- id do personagem → troca e salva
remotes.Parent = ReplicatedStorage

-- ---------- jogadores não colidem entre si ----------
local GROUP = "RastaxPlayers"
pcall(function() PhysicsService:RegisterCollisionGroup(GROUP) end)
PhysicsService:CollisionGroupSetCollidable(GROUP, GROUP, false)
local function setGroup(char)
	for _, d in char:GetDescendants() do
		if d:IsA("BasePart") then d.CollisionGroup = GROUP end
	end
	char.DescendantAdded:Connect(function(d)
		if d:IsA("BasePart") then d.CollisionGroup = GROUP end
	end)
end

-- ---------- DataStore (recordes + ranking) ----------
local profileStore, dsError
do
	local ok, err = pcall(function() profileStore = DataStoreService:GetDataStore("RastaxProfile_v1") end)
	if not ok then dsError = tostring(err) end
end
local topStores = {}
local function topStore(n)
	if dsError then return nil end
	if not topStores[n] then
		local ok, s = pcall(function() return DataStoreService:GetOrderedDataStore("RastaxTop_F" .. n) end)
		if not ok then dsError = tostring(s); return nil end
		topStores[n] = s
	end
	return topStores[n]
end

local profiles = {}   -- userId → { best = { ["n"] = { t, rank } } }
local function loadProfile(plr)
	local data = { best = {} }
	if profileStore then
		local ok, res = pcall(function() return profileStore:GetAsync("u" .. plr.UserId) end)
		if ok and type(res) == "table" then data = res; data.best = data.best or {} end
	end
	profiles[plr.UserId] = data
	return data
end
local function saveProfile(userId)
	local data = profiles[userId]
	if not (data and profileStore and data.dirty) then return end
	data.dirty = nil
	pcall(function() profileStore:SetAsync("u" .. userId, { best = data.best, char = data.char }) end)
end

local names = {}
local function nameOf(userId)
	if names[userId] then return names[userId] end
	local plr = Players:GetPlayerByUserId(userId)
	if plr then names[userId] = plr.DisplayName; return plr.DisplayName end
	local ok, n = pcall(function() return Players:GetNameFromUserIdAsync(userId) end)
	names[userId] = ok and n or ("Rasta" .. tostring(userId):sub(-3))
	return names[userId]
end

local topCache = {}   -- n → { t = os.clock(), list = {...} }
local function getTop(n, force)
	local c = topCache[n]
	if c and not force and os.clock() - c.t < 30 then return c.list end
	local store = topStore(n)
	if not store then return nil end
	local ok, pages = pcall(function() return store:GetSortedAsync(true, 10) end)
	if not ok then return nil end
	local list = {}
	for i, e in pages:GetCurrentPage() do
		local id = tonumber(e.key)
		table.insert(list, { pos = i, id = id, name = nameOf(id), time = e.value / 1000 })
	end
	topCache[n] = { t = os.clock(), list = list }
	return list
end

local function submitRanking(userId, n, time)
	local store = topStore(n)
	if not store then return { status = "error", error = "Ranking offline (no Studio: Game Settings → Security → API Services)." } end
	local ms = math.floor(time * 1000 + 0.5)
	local improved, best = false, ms
	local ok, err = pcall(function()
		store:UpdateAsync(tostring(userId), function(old)
			if old and old <= ms then best = old; return nil end
			improved = true
			return ms
		end)
	end)
	if not ok then return { status = "error", error = "Ranking indisponível agora." } end
	local list = getTop(n, improved) or {}
	local pos
	for _, e in list do if e.id == userId then pos = e.pos end end
	return { status = "saved", improved = improved, best = best / 1000, position = pos }
end

-- ---------- validação de tempo ----------
local runs = {}  -- userId → { fase, t0 }
local function levelModel(n) return Levels:FindFirstChild(string.format("Fase%02d", n)) end

-- ---------- salas ----------
local rooms = {}        -- code → room
local playerRoom = {}   -- userId → code
local LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ"

local function newCode()
	for _ = 1, 50 do
		local c = ""
		for _ = 1, 4 do
			local i = math.random(1, #LETTERS)
			c ..= LETTERS:sub(i, i)
		end
		if not rooms[c] then return c end
	end
	return nil
end

local function snapshot(room)
	local list = {}
	for _, p in room.players do
		table.insert(list, { id = p.id, name = p.name, slot = p.slot, host = p.id == room.host, finish = p.finish, cp = p.cp })
	end
	table.sort(list, function(a, b) return a.slot < b.slot end)
	return { code = room.code, host = room.host, fase = room.fase, status = room.status, race = room.race, startAt = room.startAt, players = list, max = Config.MAX_ROOM }
end

local function broadcast(room)
	local snap = snapshot(room)
	for id in room.players do
		local plr = Players:GetPlayerByUserId(id)
		if plr then RoomEvent:FireClient(plr, snap) end
	end
end

local function count(room)
	local n = 0
	for _ in room.players do n += 1 end
	return n
end

local function leaveRoom(plr)
	local code = playerRoom[plr.UserId]
	if not code then return end
	playerRoom[plr.UserId] = nil
	local room = rooms[code]
	if not room then return end
	room.players[plr.UserId] = nil
	if plr.Parent then RoomEvent:FireClient(plr, nil) end
	if count(room) == 0 then rooms[code] = nil; return end
	if room.host == plr.UserId then
		-- passa a coroa para quem está na menor vaga
		local nextHost, slot = nil, math.huge
		for id, p in room.players do if p.slot < slot then nextHost, slot = id, p.slot end end
		room.host = nextHost
	end
	broadcast(room)
end

local function addToRoom(room, plr)
	local used = {}
	for _, p in room.players do used[p.slot] = true end
	local slot = 0
	while used[slot] do slot += 1 end
	room.players[plr.UserId] = { id = plr.UserId, name = plr.DisplayName, slot = slot, finish = nil, cp = 0 }
	playerRoom[plr.UserId] = room.code
end

-- termina a corrida quando todos chegaram ou depois de 15 minutos
local function checkRaceEnd(room)
	if room.status ~= "race" then return end
	local all = true
	for _, p in room.players do if p.finish == nil then all = false end end
	if all or workspace:GetServerTimeNow() - room.startAt > 900 then room.status = "lobby" end
end

local ops = {}
function ops.create(plr, fase)
	leaveRoom(plr)
	local code = newCode()
	if not code then return { error = "Não deu para criar a sala, tente de novo." } end
	local room = { code = code, host = plr.UserId, fase = math.clamp(tonumber(fase) or 1, 1, #Config.LEVELS), status = "lobby", race = 0, startAt = 0, players = {} }
	rooms[code] = room
	addToRoom(room, plr)
	broadcast(room)
	return { ok = true, room = snapshot(room) }
end
function ops.join(plr, code)
	code = string.upper(tostring(code or "")):gsub("[^A-Z]", "")
	local room = rooms[code]
	if not room then return { error = "Sala " .. code .. " não existe neste servidor." } end
	if playerRoom[plr.UserId] == code then return { ok = true, room = snapshot(room) } end
	if count(room) >= Config.MAX_ROOM then return { error = "Sala cheia (máximo " .. Config.MAX_ROOM .. ")." } end
	if room.status == "race" then return { error = "Corrida em andamento — espere terminar." } end
	leaveRoom(plr)
	addToRoom(room, plr)
	broadcast(room)
	return { ok = true, room = snapshot(room) }
end
function ops.leave(plr)
	leaveRoom(plr)
	return { ok = true }
end
local function hostRoom(plr)
	local room = rooms[playerRoom[plr.UserId] or ""]
	if not room then return nil, "Você não está numa sala." end
	if room.host ~= plr.UserId then return nil, "Só o dono da sala pode fazer isso." end
	return room
end
function ops.fase(plr, n)
	local room, err = hostRoom(plr)
	if not room then return { error = err } end
	if room.status == "race" then return { error = "Corrida em andamento." } end
	room.fase = math.clamp(tonumber(n) or 1, 1, #Config.LEVELS)
	broadcast(room)
	return { ok = true }
end
function ops.start(plr)
	local room, err = hostRoom(plr)
	if not room then return { error = err } end
	if room.status == "race" then return { error = "Corrida em andamento." } end
	room.status = "race"
	room.race += 1
	room.startAt = workspace:GetServerTimeNow() + 4.5
	for _, p in room.players do p.finish = nil; p.cp = 0 end
	broadcast(room)
	return { ok = true }
end

RoomFn.OnServerInvoke = function(plr, op, arg)
	local f = ops[op]
	if not f then return { error = "operação inválida" } end
	return f(plr, arg)
end

ProgressEvent.OnServerEvent:Connect(function(plr, cp)
	local room = rooms[playerRoom[plr.UserId] or ""]
	if not room or room.status ~= "race" then return end
	local p = room.players[plr.UserId]
	if p and type(cp) == "number" and cp > p.cp then
		p.cp = math.floor(cp)
		broadcast(room)
	end
end)

-- ---------- corridas (solo e online) ----------
RunFn.OnServerInvoke = function(plr, op, info)
	info = type(info) == "table" and info or {}
	local n = math.clamp(tonumber(info.fase) or 1, 1, #Config.LEVELS)
	if op == "start" then
		runs[plr.UserId] = { fase = n, t0 = os.clock() }
		return true
	elseif op == "pause" then
		local r = runs[plr.UserId]
		if r and not r.pausedAt then r.pausedAt = os.clock() end
		return true
	elseif op == "resume" then
		local r = runs[plr.UserId]
		if r and r.pausedAt then r.t0 += os.clock() - r.pausedAt; r.pausedAt = nil end
		return true
	elseif op == "finish" then
		local lm = levelModel(n)
		if not lm then return { status = "error", error = "fase inválida" } end
		local time = tonumber(info.time) or 0
		local res = {}
		-- corrida online: o tempo oficial é o do relógio do servidor
		local room = rooms[playerRoom[plr.UserId] or ""]
		if info.online and room and room.status == "race" and room.fase == n then
			local p = room.players[plr.UserId]
			if p and p.finish == nil then
				p.finish = math.max(0, workspace:GetServerTimeNow() - room.startAt)
				p.cp = math.max(p.cp, lm:GetAttribute("CPs"))
				time = p.finish
				checkRaceEnd(room)
				broadcast(room)
			elseif p then
				time = p.finish
			end
			res.time = time
		else
			-- solo: confere com o tempo que o servidor viu passar
			local r = runs[plr.UserId]
			if not r or r.fase ~= n then return { status = "error", error = "Corrida não registrada." } end
			if r.pausedAt then r.t0 += os.clock() - r.pausedAt; r.pausedAt = nil end
			local elapsed = os.clock() - r.t0
			if time < elapsed - 3 then time = elapsed end
			runs[plr.UserId] = nil
		end
		if time < 10 then return { status = "error", error = "Tempo inválido." } end
		-- recorde pessoal
		local prof = profiles[plr.UserId] or loadProfile(plr)
		local key = tostring(n)
		local frac = (tonumber(info.seeds) or 0) / math.max(1, lm:GetAttribute("Seeds"))
		local rank = Config.rankFor(time, frac, lm:GetAttribute("Par"))
		local old = prof.best[key]
		res.record = not old or time < old.t
		if res.record then
			prof.best[key] = { t = time, rank = rank }
			prof.dirty = true
			task.spawn(saveProfile, plr.UserId)
		end
		res.best = prof.best[key]
		res.rank = rank
		res.time = time
		res.ranking = submitRanking(plr.UserId, n, time)
		return res
	end
	return nil
end

TopFn.OnServerInvoke = function(_, n)
	n = math.clamp(tonumber(n) or 1, 1, #Config.LEVELS)
	local list = getTop(n)
	if not list then return { error = "Ranking offline." } end
	return { list = list }
end

ProfileFn.OnServerInvoke = function(plr)
	local prof = profiles[plr.UserId]
	local tries = 0
	while not prof and tries < 50 do task.wait(0.1); tries += 1; prof = profiles[plr.UserId] end
	return prof and prof.best or {}, prof and prof.char or Config.DEFAULT_CHAR
end

-- ---------- personagens (só RASTA 01–08) ----------
Players.CharacterAutoLoads = false
local Chars = ReplicatedStorage:WaitForChild("RastaxChars")
local validChar, firstChar = {}, nil
for _, c in Config.CHARS do
	if Chars:FindFirstChild(c.id) then
		validChar[c.id] = true
		firstChar = firstChar or c.id
	end
end
-- perfil antigo com "AVATAR" (opção removida) cai no RASTA padrão
local function charOf(plr)
	local prof = profiles[plr.UserId]
	local id = prof and prof.char
	if id and validChar[id] then return id end
	return validChar[Config.DEFAULT_CHAR] and Config.DEFAULT_CHAR or firstChar
end

local spawnChar
local function watchDeath(plr, char)
	local hum = char:WaitForChild("Humanoid", 10)
	if not hum then return end
	hum.Died:Connect(function()
		task.wait(Players.RespawnTime)
		if plr.Parent and plr.Character == char then spawnChar(plr) end
	end)
end

function spawnChar(plr, at)
	if not plr.Parent then return end
	local old = plr.Character
	at = at or (old and old.Parent and old:GetPivot())
	local id = charOf(plr)
	if not id then
		-- emergência: nenhum rig em RastaxChars (place sem os RASTAs montados)
		warn("RASTAX: nenhum RASTA em ReplicatedStorage.RastaxChars; usando o avatar do Roblox")
		plr:LoadCharacter()
		local c = plr.Character
		if c and at then c:PivotTo(at) end
		if c then task.spawn(watchDeath, plr, c) end
		return
	end
	local c = Chars[id]:Clone()
	c.Name = plr.Name
	local hum = c:FindFirstChildOfClass("Humanoid")
	hum.DisplayName = plr.DisplayName
	Chars.Animate:Clone().Parent = c
	if not at then
		local sp = workspace:FindFirstChildOfClass("SpawnLocation")
		at = sp and sp.CFrame + Vector3.new(0, 4 + hum.HipHeight, 0) or CFrame.new(0, 20, 0)
	end
	c:PivotTo(at)
	plr.Character = c
	c.Parent = workspace
	if old and old ~= c then old:Destroy() end
	pcall(function() c.HumanoidRootPart:SetNetworkOwner(plr) end)
	task.spawn(watchDeath, plr, c)
end

CharFn.OnServerInvoke = function(plr, id)
	if type(id) ~= "string" or not validChar[id] then return { error = "Personagem inválido." } end
	local prof = profiles[plr.UserId]
	if prof then
		prof.char = id
		prof.dirty = true
	end
	spawnChar(plr)
	return { ok = true, char = id }
end

-- ---------- entrada e saída ----------
local function onPlayer(plr)
	plr.CharacterAdded:Connect(setGroup)
	if plr.Character then setGroup(plr.Character) end
	task.spawn(function()
		loadProfile(plr)
		spawnChar(plr)
	end)
end
Players.PlayerAdded:Connect(onPlayer)
for _, p in Players:GetPlayers() do onPlayer(p) end
Players.PlayerRemoving:Connect(function(plr)
	leaveRoom(plr)
	runs[plr.UserId] = nil
	saveProfile(plr.UserId)
	profiles[plr.UserId] = nil
end)
game:BindToClose(function()
	for id in profiles do saveProfile(id) end
end)

-- salas em corrida que estouraram o tempo voltam ao lobby
task.spawn(function()
	while true do
		task.wait(5)
		for _, room in rooms do
			if room.status == "race" then
				local before = room.status
				checkRaceEnd(room)
				if room.status ~= before then broadcast(room) end
			end
		end
	end
end)
