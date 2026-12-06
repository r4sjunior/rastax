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
            if (!active) return look;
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
            var gp = Gamepad.current;
            return gp != null && (gp.buttonSouth.wasPressedThisFrame || gp.startButton.wasPressedThisFrame);
        }
        public static bool Clicked() => Mouse.current != null && Mouse.current.leftButton.wasPressedThisFrame;
    }
}
