-- Copia os scripts de roblox/src para o place aberto no Studio.
-- Uso (barra de comando do Studio, com "node tools/serve.mjs 5179" rodando na raiz do repo):
--   loadstring(game:GetService("HttpService"):GetAsync("http://localhost:5179/roblox/tools/sync.luau"))()
local HttpService = game:GetService("HttpService")
local URL = "http://localhost:5179/roblox/src/"

local FILES = {
	{ "ReplicatedStorage/RastaxShared/Config.luau", "ModuleScript" },
	{ "ReplicatedStorage/RastaxChars/Animate.client.luau", "LocalScript" },
	{ "ServerStorage/RastaxGen/LevelGen.luau", "ModuleScript" },
	{ "ServerStorage/RastaxGen/Builder.luau", "ModuleScript" },
	{ "ServerScriptService/RastaxServer.server.luau", "Script" },
	{ "StarterPlayer/StarterPlayerScripts/RastaxClient.client.luau", "LocalScript" },
}

local done = {}
for _, f in FILES do
	local path, class = f[1], f[2]
	local ok, src = pcall(HttpService.GetAsync, HttpService, URL .. path .. "?t=" .. os.clock(), true)
	if not ok then
		table.insert(done, "FALHOU " .. path .. ": " .. tostring(src))
		continue
	end
	local parts = string.split(path, "/")
	local parent: Instance = game:GetService(parts[1])
	for i = 2, #parts - 1 do
		local nxt = parent:FindFirstChild(parts[i])
		if not nxt then
			nxt = Instance.new("Folder")
			nxt.Name = parts[i]
			nxt.Parent = parent
		end
		parent = nxt
	end
	local name = parts[#parts]:gsub("%.server%.luau$", ""):gsub("%.client%.luau$", ""):gsub("%.luau$", "")
	local s = parent:FindFirstChild(name)
	if s and s.ClassName ~= class then s:Destroy(); s = nil end
	if not s then
		s = Instance.new(class)
		s.Name = name
		s.Parent = parent
	end
	(s :: any).Source = src
	table.insert(done, "ok " .. s:GetFullName() .. " (" .. #src .. ")")
end
return table.concat(done, "\n")
