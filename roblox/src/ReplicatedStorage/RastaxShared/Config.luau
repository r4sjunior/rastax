-- RASTAX (Roblox) — configuração compartilhada entre servidor e cliente.
-- O jogo web trabalha em metros; aqui 1 m = 3 studs.
local C = {}

C.S = 3              -- studs por metro
C.BASE = -30         -- nível da rua (metros)
C.MAX_ROOM = 5       -- jogadores por sala online

-- física equivalente à do jogo web (G 26 m/s², pulo 8,7 m/s, corrida 6,6, sprint 9,8, pad 16,2)
C.PHYS = {
	GRAVITY = 26 * 3,
	JUMP = 8.7 * 3,
	RUN = 6.6 * 3,
	SPRINT = 9.8 * 3,
	BOUNCE = 16.2 * 3,
	FALL_MULT = 1.22,    -- gravidade extra na descida
	SHORT_MULT = 2.1,    -- pulo curto ao soltar o botão cedo
}

-- sons da Creator Store (gratuitos)
C.SOUNDS = {
	menu = "rbxassetid://129433825059467",      -- Jamaican Beach (reggae)
	race = "rbxassetid://9044545570",           -- Night Run (drum & bass, APM)
	collect = "rbxassetid://1169806635",
	checkpoint = "rbxassetid://6979299092",
	finish = "rbxassetid://9067124098",
	bounce = "rbxassetid://8624429033",
	beep = "rbxassetid://7743999789",
	jump = "rbxasset://sounds/action_jump.mp3",
	land = "rbxasset://sounds/action_jump_land.mp3",
	fall = "rbxasset://sounds/action_falling.ogg",
}

-- climas: iluminação do Roblox para cada tema do jogo web
C.THEMES = {
	pordosol = {
		name = "Pôr do sol", clock = 17.75, brightness = 2.6,
		ambient = Color3.fromRGB(95, 70, 85), outdoor = Color3.fromRGB(170, 120, 130),
		shiftTop = Color3.fromRGB(255, 197, 150), shiftBottom = Color3.fromRGB(110, 70, 60),
		atmoColor = Color3.fromRGB(255, 170, 125), atmoDecay = Color3.fromRGB(150, 80, 100),
		density = 0.33, haze = 1.6, glare = 0.8, offset = 0.2,
		tint = Color3.fromRGB(255, 240, 230), saturation = 0.15, bloom = 0.9, clouds = 0.55,
		cloudColor = Color3.fromRGB(255, 170, 150), stars = 0,
	},
	noite = {
		name = "Noite", clock = 0.2, brightness = 1.4,
		ambient = Color3.fromRGB(60, 60, 110), outdoor = Color3.fromRGB(95, 95, 160),
		shiftTop = Color3.fromRGB(160, 180, 255), shiftBottom = Color3.fromRGB(40, 30, 60),
		atmoColor = Color3.fromRGB(60, 60, 130), atmoDecay = Color3.fromRGB(30, 25, 70),
		density = 0.34, haze = 1.2, glare = 0.3, offset = 0.1,
		tint = Color3.fromRGB(235, 235, 255), saturation = 0.2, bloom = 1.2, clouds = 0.35,
		cloudColor = Color3.fromRGB(70, 70, 120), stars = 3000,
	},
	aurora = {
		name = "Amanhecer", clock = 6.35, brightness = 2.4,
		ambient = Color3.fromRGB(110, 100, 120), outdoor = Color3.fromRGB(180, 165, 190),
		shiftTop = Color3.fromRGB(255, 217, 184), shiftBottom = Color3.fromRGB(120, 96, 96),
		atmoColor = Color3.fromRGB(240, 205, 200), atmoDecay = Color3.fromRGB(170, 140, 180),
		density = 0.3, haze = 1.4, glare = 0.6, offset = 0.25,
		tint = Color3.fromRGB(255, 245, 245), saturation = 0.1, bloom = 0.7, clouds = 0.5,
		cloudColor = Color3.fromRGB(255, 215, 215), stars = 0,
	},
	tempestade = {
		name = "Tempestade", clock = 15.5, brightness = 1.1,
		ambient = Color3.fromRGB(90, 95, 115), outdoor = Color3.fromRGB(120, 125, 145),
		shiftTop = Color3.fromRGB(200, 212, 255), shiftBottom = Color3.fromRGB(58, 52, 56),
		atmoColor = Color3.fromRGB(110, 110, 125), atmoDecay = Color3.fromRGB(60, 60, 75),
		density = 0.48, haze = 2.6, glare = 0, offset = 0.05,
		tint = Color3.fromRGB(225, 230, 245), saturation = -0.15, bloom = 0.8, clouds = 0.92,
		cloudColor = Color3.fromRGB(85, 88, 100), stars = 0,
	},
	neon = {
		name = "Neon", clock = 22.8, brightness = 1.6,
		ambient = Color3.fromRGB(120, 60, 150), outdoor = Color3.fromRGB(150, 80, 190),
		shiftTop = Color3.fromRGB(255, 138, 216), shiftBottom = Color3.fromRGB(58, 16, 64),
		atmoColor = Color3.fromRGB(200, 60, 170), atmoDecay = Color3.fromRGB(90, 20, 110),
		density = 0.38, haze = 1.8, glare = 0.4, offset = 0.15,
		tint = Color3.fromRGB(255, 225, 255), saturation = 0.35, bloom = 1.4, clouds = 0.45,
		cloudColor = Color3.fromRGB(190, 70, 170), stars = 1500,
	},
}

-- as 20 fases (mesmos seeds e dificuldades do jogo web)
C.LEVELS = {
	{ n = 1, name = "Telhados ao Pôr do Sol", theme = "pordosol", diff = 0, seed = 7, sections = 0 },
	{ n = 2, name = "Varal de Luzes", theme = "noite", diff = 0.05, sections = 5, seed = 21 },
	{ n = 3, name = "Amanhecer Dub", theme = "aurora", diff = 0.1, sections = 5, seed = 33 },
	{ n = 4, name = "Vigas e Pilares", theme = "pordosol", diff = 0.15, sections = 5, seed = 48 },
	{ n = 5, name = "Neon Babilônia", theme = "neon", diff = 0.2, sections = 6, seed = 55 },
	{ n = 6, name = "Tempestade de Lata", theme = "tempestade", diff = 0.25, sections = 6, seed = 61 },
	{ n = 7, name = "Escada pro Céu", theme = "aurora", diff = 0.3, sections = 6, seed = 77 },
	{ n = 8, name = "Zigue-Zague Jah", theme = "noite", diff = 0.35, sections = 6, seed = 88 },
	{ n = 9, name = "Plataformas Errantes", theme = "neon", diff = 0.4, sections = 6, seed = 93 },
	{ n = 10, name = "Raiz Profunda", theme = "pordosol", diff = 0.45, sections = 7, seed = 104 },
	{ n = 11, name = "Trovão Rasta", theme = "tempestade", diff = 0.5, sections = 7, seed = 117 },
	{ n = 12, name = "Lua Cheia", theme = "noite", diff = 0.55, sections = 7, seed = 128 },
	{ n = 13, name = "Elevação", theme = "aurora", diff = 0.6, sections = 7, seed = 139 },
	{ n = 14, name = "Cidade Elétrica", theme = "neon", diff = 0.65, sections = 7, seed = 142 },
	{ n = 15, name = "Fio da Navalha", theme = "pordosol", diff = 0.7, sections = 8, seed = 151 },
	{ n = 16, name = "Olho do Furacão", theme = "tempestade", diff = 0.75, sections = 8, seed = 166 },
	{ n = 17, name = "Madrugada Sem Fim", theme = "noite", diff = 0.8, sections = 8, seed = 173 },
	{ n = 18, name = "Sião Dourada", theme = "aurora", diff = 0.86, sections = 8, seed = 181 },
	{ n = 19, name = "Sobrecarga", theme = "neon", diff = 0.93, sections = 8, seed = 199 },
	{ n = 20, name = "Monte Zion", theme = "tempestade", diff = 1.0, sections = 9, seed = 207 },
}

function C.stars(lv)
	return 1 + math.round(lv.diff * 4)
end

function C.fmt(t)
	t = math.max(0, t)
	local m = math.floor(t / 60)
	local s = math.floor(t % 60)
	local c = math.floor((t * 100) % 100)
	return string.format("%02d:%02d.%02d", m, s, c)
end

-- rank como no jogo web: tempo-alvo (par) e fração de sementes
function C.rankFor(t, frac, par)
	par = par or 150
	if t < par and frac >= 0.85 then return "S" end
	if t < par * 1.33 and frac >= 0.6 then return "A" end
	if t < par * 1.87 then return "B" end
	return "C"
end

-- personagens: rigs R15 em ReplicatedStorage.RastaxChars (gerados por tools/rigs.luau);
-- "AVATAR" usa o avatar do próprio jogador no Roblox
C.CHARS = {}
for n = 1, 8 do
	table.insert(C.CHARS, { id = string.format("RASTA%02d", n), name = string.format("RASTA %02d", n) })
end
table.insert(C.CHARS, { id = "AVATAR", name = "SEU AVATAR" })
C.DEFAULT_CHAR = "RASTA01"

C.RANK_COLORS = {
	S = Color3.fromRGB(255, 205, 40),
	A = Color3.fromRGB(60, 220, 110),
	B = Color3.fromRGB(90, 170, 255),
	C = Color3.fromRGB(200, 200, 200),
}

return C
