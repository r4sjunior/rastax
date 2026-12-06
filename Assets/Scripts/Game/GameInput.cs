using UnityEngine;
using UnityEngine.InputSystem;

namespace Rastax
{
    // Teclado + mouse + controle (PS/Xbox). Mesmo mapa da versão web:
    // WASD/setas mover · mouse/analógico direito câmera · Espaço/A pular · Shift/RB/R1/L3 correr
    // C/B deslizar · R/Y checkpoint · M som · Esc/Start pausa.
    public class GameInput
    {
        public float sens = 1f;     // sensibilidade (configurações)
        public bool invY;
        public float lastLookTime = -10;
        Vector2 look;

        public struct Nav { public int dx, dy; public bool ok, back; }

        // ================= toque (celular/tablet) — mesmo esquema da web =================
        // joystick à esquerda, arrastar à direita gira a câmera, botões PULO / CORRER (liga-desliga) / DESLIZA.
        // Tudo em unidades da interface (GameUI: altura virtual VH, u = px por unidade).
        public static bool TouchMode = Application.isMobilePlatform || Application.absoluteURL.Contains("toque=1"); // ?toque=1 força (teste no PC)
        public float uiU = 1, uiVW = 1920, uiVH = 1080;
        public bool touchPlaying;                // só lê os controles de toque durante a corrida
        public struct Circ { public Vector2 c; public float r; public bool Hit(Vector2 p, float pad = 1.15f) => (p - c).sqrMagnitude <= r * r * pad * pad; }
        public Circ Stick => new Circ { c = new Vector2(47 + 117, uiVH - 50 - 117), r = 117 };
        public Circ JumpB => new Circ { c = new Vector2(uiVW - 47 - 83, uiVH - 61 - 83), r = 83 };
        public Circ RunB => new Circ { c = new Vector2(uiVW - 238 - 63, uiVH - 72 - 63), r = 63 };
        public Circ SlideB => new Circ { c = new Vector2(uiVW - 67 - 63, uiVH - 252 - 63), r = 63 };
        public Vector2 stickOrigin, knob;        // centro atual do joystick e deslocamento do pino (unidades)
        public bool stickActive, sprintToggle, jumpHeldT, slideFlash;
        int stickId = -1, lookId = -1, jumpId = -1;
        Vector2 lookLast, touchLook;
        bool jumpPressedT, slidePressedT;

        Vector2 ToUi(Vector2 px) => new Vector2(px.x / uiU, (Screen.height - px.y) / uiU);

        // chamado uma vez por quadro (Game.Update), antes do Poll
        public void UpdateTouch()
        {
            var ts = Touchscreen.current;
            if (ts == null) return;
            if (ts.primaryTouch.press.wasPressedThisFrame) TouchMode = true;
            if (!touchPlaying) { ResetTouch(); return; }
            foreach (var t in ts.touches)
            {
                int id = t.touchId.ReadValue();
                var ph = t.phase.ReadValue();
                var p = ToUi(t.position.ReadValue());
                if (ph == UnityEngine.InputSystem.TouchPhase.Began)
                {
                    if (p.y < 110) continue; // faixa do HUD (pausa/som): fica para a interface
                    if (JumpB.Hit(p)) { jumpId = id; jumpHeldT = true; jumpPressedT = true; }
                    else if (SlideB.Hit(p)) { slidePressedT = true; slideFlash = true; }
                    else if (RunB.Hit(p)) sprintToggle = !sprintToggle;
                    else if (p.x < uiVW * 0.4f && stickId < 0)
                    {
                        // joystick: no próprio círculo ou "flutuante" onde o dedo encostar
                        stickId = id; stickActive = true;
                        stickOrigin = Stick.Hit(p, 1.3f) ? Stick.c : p;
                        knob = Vector2.zero; MoveStick(p);
                    }
                    else if (lookId < 0) { lookId = id; lookLast = p; }
                }
                else if (ph == UnityEngine.InputSystem.TouchPhase.Moved || ph == UnityEngine.InputSystem.TouchPhase.Stationary)
                {
                    if (id == stickId) MoveStick(p);
                    else if (id == lookId)
                    {
                        var d = p - lookLast; lookLast = p;
                        if (d.sqrMagnitude > 0) { touchLook.x += d.x * 0.0033f * sens; touchLook.y += d.y * 0.0027f * sens * (invY ? -1 : 1); lastLookTime = Time.time; }
                    }
                }
                else if (ph == UnityEngine.InputSystem.TouchPhase.Ended || ph == UnityEngine.InputSystem.TouchPhase.Canceled)
                {
                    if (id == stickId) { stickId = -1; stickActive = false; knob = Vector2.zero; }
                    if (id == lookId) lookId = -1;
                    if (id == jumpId) { jumpId = -1; jumpHeldT = false; }
                }
            }
        }
        void MoveStick(Vector2 p)
        {
            float R = Stick.r * 0.86f;
            knob = Vector2.ClampMagnitude(p - stickOrigin, R);
        }
        void ResetTouch()
        {
            stickId = lookId = jumpId = -1; stickActive = jumpHeldT = false; knob = Vector2.zero;
            jumpPressedT = slidePressedT = false; touchLook = Vector2.zero;
        }

        static bool Held(UnityEngine.InputSystem.Key k) => Keyboard.current != null && Keyboard.current[k].isPressed;
        static bool Down(UnityEngine.InputSystem.Key k) => Keyboard.current != null && Keyboard.current[k].wasPressedThisFrame;

        public PlayerInput Poll(out bool pause, out bool respawn, out bool mute)
        {
            var p = new PlayerInput();
            float x = 0, y = 0;
            if (Held(UnityEngine.InputSystem.Key.A) || Held(UnityEngine.InputSystem.Key.LeftArrow)) x -= 1;
            if (Held(UnityEngine.InputSystem.Key.D) || Held(UnityEngine.InputSystem.Key.RightArrow)) x += 1;
            if (Held(UnityEngine.InputSystem.Key.W) || Held(UnityEngine.InputSystem.Key.UpArrow)) y += 1;
            if (Held(UnityEngine.InputSystem.Key.S) || Held(UnityEngine.InputSystem.Key.DownArrow)) y -= 1;
            p.jump = Held(UnityEngine.InputSystem.Key.Space);
            p.jumpPressed = Down(UnityEngine.InputSystem.Key.Space);
            p.sprint = Held(UnityEngine.InputSystem.Key.LeftShift) || Held(UnityEngine.InputSystem.Key.RightShift);
            p.slidePressed = Down(UnityEngine.InputSystem.Key.C) || Down(UnityEngine.InputSystem.Key.LeftCtrl) || Down(UnityEngine.InputSystem.Key.RightCtrl);
            pause = Down(UnityEngine.InputSystem.Key.Escape) || Down(UnityEngine.InputSystem.Key.P);
            respawn = Down(UnityEngine.InputSystem.Key.R);
            mute = Down(UnityEngine.InputSystem.Key.M);

            if (touchPlaying)
            {
                if (stickActive) { float R = Stick.r * 0.86f; x = knob.x / R; y = -knob.y / R; }
                if (sprintToggle) p.sprint = true;
                if (jumpHeldT) p.jump = true;
                if (jumpPressedT) p.jumpPressed = true;
                if (slidePressedT) p.slidePressed = true;
                jumpPressedT = slidePressedT = false;
            }

            var gp = Gamepad.current;
            if (gp != null)
            {
                var ls = gp.leftStick.ReadValue();
                if (ls.magnitude > 0.15f) { x = ls.x; y = ls.y; }
                if (gp.buttonSouth.isPressed) p.jump = true;
                if (gp.buttonSouth.wasPressedThisFrame) p.jumpPressed = true;
                if (gp.rightShoulder.isPressed || gp.leftStickButton.isPressed || gp.rightTrigger.ReadValue() > 0.4f || gp.buttonWest.isPressed) p.sprint = true;
                if (gp.buttonEast.wasPressedThisFrame) p.slidePressed = true;
                if (gp.startButton.wasPressedThisFrame) pause = true;
                if (gp.buttonNorth.wasPressedThisFrame) respawn = true;
            }
            float l = Mathf.Sqrt(x * x + y * y);
            if (l > 1) { x /= l; y /= l; }
            p.x = x; p.y = y;
            return p;
        }

        // câmera: devolve (yaw, pitch) acumulados desde o último quadro
        public Vector2 ConsumeLook(float dt, bool active)
        {
            look = Vector2.zero;
            if (!active) { touchLook = Vector2.zero; return look; }
            if (touchLook.sqrMagnitude > 0) { look += touchLook; touchLook = Vector2.zero; }
            var m = Mouse.current;
            if (m != null && Cursor.lockState == CursorLockMode.Locked)
            {
                var d = m.delta.ReadValue();
                if (d.sqrMagnitude > 0) { look.x += d.x * 0.0024f * sens; look.y -= d.y * 0.0024f * sens * (invY ? -1 : 1); lastLookTime = Time.time; }
            }
            var gp = Gamepad.current;
            if (gp != null)
            {
                var rs = gp.rightStick.ReadValue();
                if (rs.magnitude > 0.15f) { look.x += rs.x * 2.7f * dt * sens; look.y -= rs.y * 2.1f * dt * sens * (invY ? -1 : 1); lastLookTime = Time.time; }
            }
            return look;
        }

        // navegação dos menus (teclado e controle)
        public Nav Menu()
        {
            var n = new Nav();
            if (Down(UnityEngine.InputSystem.Key.LeftArrow) || Down(UnityEngine.InputSystem.Key.A)) n.dx = -1;
            if (Down(UnityEngine.InputSystem.Key.RightArrow) || Down(UnityEngine.InputSystem.Key.D)) n.dx = 1;
            if (Down(UnityEngine.InputSystem.Key.UpArrow) || Down(UnityEngine.InputSystem.Key.W)) n.dy = -1;
            if (Down(UnityEngine.InputSystem.Key.DownArrow) || Down(UnityEngine.InputSystem.Key.S)) n.dy = 1;
            if (Down(UnityEngine.InputSystem.Key.Enter) || Down(UnityEngine.InputSystem.Key.NumpadEnter) || Down(UnityEngine.InputSystem.Key.Space)) n.ok = true;
            if (Down(UnityEngine.InputSystem.Key.Escape) || Down(UnityEngine.InputSystem.Key.Backspace)) n.back = true;
            var gp = Gamepad.current;
            if (gp != null)
            {
                if (gp.dpad.left.wasPressedThisFrame) n.dx = -1;
                if (gp.dpad.right.wasPressedThisFrame) n.dx = 1;
                if (gp.dpad.up.wasPressedThisFrame) n.dy = -1;
                if (gp.dpad.down.wasPressedThisFrame) n.dy = 1;
                if (gp.buttonSouth.wasPressedThisFrame || gp.startButton.wasPressedThisFrame) n.ok = true;
                if (gp.buttonEast.wasPressedThisFrame) n.back = true;
            }
            return n;
        }

        public static bool AnyKey()
        {
            if (Keyboard.current != null && Keyboard.current.anyKey.wasPressedThisFrame) return true;
            if (Mouse.current != null && Mouse.current.leftButton.wasPressedThisFrame) return true;
            if (Touchscreen.current != null && Touchscreen.current.primaryTouch.press.wasPressedThisFrame) return true;
            var gp = Gamepad.current;
            return gp != null && (gp.buttonSouth.wasPressedThisFrame || gp.startButton.wasPressedThisFrame);
        }
        public static bool Clicked() => Mouse.current != null && Mouse.current.leftButton.wasPressedThisFrame;
    }
}
