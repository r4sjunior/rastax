// Teclado + mouse (pointer lock) + gamepad + controles de toque.
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.look = { x: 0, y: 0 };
    this.touchMove = { x: 0, y: 0, active: false };
    this.touchJump = false;
    this.touchJumpPressed = false;
    this.touchSprint = false;
    this.touchSlidePressed = false;
    this.locked = false;
    this.sens = 0.0024;
    this.lookMul = 1;   // sensibilidade da câmera (configurações): mouse, toque e analógico
    this.invY = false;  // inverter o eixo vertical da câmera
    this.padPrev = [];
    this.navPrev = [];
    this.lastLookTime = 0;
    this.enabled = false;

    addEventListener('keydown', (e) => {
      // não interferir quando o jogador digita em campos (ex.: login do Clerk)
      // (o controle deslizante das configurações é navegado pelo jogo: setas e ESC)
      if (e.target.closest?.('input:not([type=range]), textarea, select, [contenteditable]')) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());

    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; });
    addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      if (this.locked || this.dragging) { this.look.x += e.movementX * this.sens * this.lookMul; this.look.y += e.movementY * this.sens * this.lookMul * (this.invY ? -1 : 1); this.lastLookTime = performance.now(); }
    });
    canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled) return;
      if (e.button === 0 && !this.locked && canvas.requestPointerLock) {
        try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => { this.dragging = true; }); } catch { this.dragging = true; }
      }
    });
    addEventListener('mouseup', () => { this.dragging = false; });

    this.setupTouch();
  }

  setupTouch() {
    const stick = document.getElementById('stick');
    const knob = document.getElementById('knob');
    const bJump = document.getElementById('btnJump');
    const bRun = document.getElementById('btnRun');
    const bSlide = document.getElementById('btnSlide');
    if (!stick) return;
    let stickId = null, ox = 0, oy = 0, lookId = null, lx = 0, ly = 0;
    let RAD = 56; // acompanha o tamanho dos botões (configurações): 43% da largura do joystick
    stick.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0]; stickId = t.identifier;
      const r = stick.getBoundingClientRect(); ox = r.left + r.width / 2; oy = r.top + r.height / 2; RAD = r.width * 0.43;
      this.touchMove.active = true; move(t); e.preventDefault();
    }, { passive: false });
    const move = (t) => {
      let dx = t.clientX - ox, dy = t.clientY - oy;
      const l = Math.hypot(dx, dy);
      if (l > RAD) { dx *= RAD / l; dy *= RAD / l; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.touchMove.x = dx / RAD; this.touchMove.y = -dy / RAD;
    };
    addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === stickId) move(t);
        else if (t.identifier === lookId) {
          this.look.x += (t.clientX - lx) * 0.006 * this.lookMul; this.look.y += (t.clientY - ly) * 0.005 * this.lookMul * (this.invY ? -1 : 1);
          lx = t.clientX; ly = t.clientY; this.lastLookTime = performance.now();
        }
      }
    }, { passive: false });
    const end = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === stickId) { stickId = null; this.touchMove.x = this.touchMove.y = 0; this.touchMove.active = false; knob.style.transform = ''; }
        if (t.identifier === lookId) lookId = null;
      }
    };
    addEventListener('touchend', end); addEventListener('touchcancel', end);
    this.canvas.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      if (lookId === null && t.clientX > innerWidth * 0.4) { lookId = t.identifier; lx = t.clientX; ly = t.clientY; }
      e.preventDefault();
    }, { passive: false });
    bJump.addEventListener('touchstart', (e) => { this.touchJump = true; this.touchJumpPressed = true; e.preventDefault(); }, { passive: false });
    // touchcancel (notificação, gesto do sistema) também solta o pulo
    for (const ev of ['touchend', 'touchcancel']) bJump.addEventListener(ev, () => { this.touchJump = false; });
    if (bSlide) bSlide.addEventListener('touchstart', (e) => { this.touchSlidePressed = true; e.preventDefault(); }, { passive: false });
    bRun.addEventListener('touchstart', (e) => { this.touchSprint = !this.touchSprint; bRun.classList.toggle('on', this.touchSprint); e.preventDefault(); }, { passive: false });
  }

  // dt: duração do frame — a câmera pelo analógico gira na mesma velocidade a 60 ou 144 Hz
  poll(dt = 1 / 60) {
    const k = this.keys;
    const lookK = Math.min(dt, 1 / 20) * 60;
    let x = 0, y = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) y += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) y -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    let jump = k.has('Space');
    let jumpPressed = this.pressed.has('Space');
    let sprint = k.has('ShiftLeft') || k.has('ShiftRight');
    let pause = this.pressed.has('Escape') || this.pressed.has('KeyP');
    let respawn = this.pressed.has('KeyR');
    let mute = this.pressed.has('KeyM');
    // deslizar: C (Ctrl não — Ctrl+W com o W segurado fecharia a aba)
    let slidePressed = this.pressed.has('KeyC');
    // navegação nos menus (setas ou direcional/analógico do controle; A confirma, B volta)
    const nav = { dx: 0, dy: 0, a: false, b: false };
    if (this.pressed.has('ArrowUp')) nav.dy = -1; else if (this.pressed.has('ArrowDown')) nav.dy = 1;
    if (this.pressed.has('ArrowLeft')) nav.dx = -1; else if (this.pressed.has('ArrowRight')) nav.dx = 1;

    if (this.touchMove.active) {
      x = this.touchMove.x; y = this.touchMove.y;
      if (Math.hypot(x, y) > 0.93) sprint = true;
    }
    if (this.touchSprint) sprint = true;
    if (this.touchJump) jump = true;
    if (this.touchJumpPressed) jumpPressed = true;
    if (this.touchSlidePressed) slidePressed = true;

    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of pads) {
      if (!gp) continue;
      const dz = (v) => (Math.abs(v) < 0.15 ? 0 : v);
      const ax = dz(gp.axes[0] || 0), ay = dz(gp.axes[1] || 0);
      if (ax || ay) { x = ax; y = -ay; }
      const lx = dz(gp.axes[2] || 0), ly = dz(gp.axes[3] || 0);
      if (lx || ly) { this.look.x += lx * 0.045 * lookK * this.lookMul; this.look.y += ly * 0.035 * lookK * this.lookMul * (this.invY ? -1 : 1); this.lastLookTime = performance.now(); }
      const b = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed);
      const prev = this.padPrev[gp.index] || [];
      const edge = (i) => b(i) && !prev[i];
      if (b(0)) jump = true;
      if (edge(0)) jumpPressed = true;
      if (b(10) || b(7) || b(5) || b(2)) sprint = true;
      if (edge(9)) pause = true;
      if (edge(3)) respawn = true;
      if (edge(1)) slidePressed = true; // B / bolinha
      if (edge(12)) nav.dy = -1; else if (edge(13)) nav.dy = 1;
      if (edge(14)) nav.dx = -1; else if (edge(15)) nav.dx = 1;
      // analógico: conta só quando cruza a metade (um passo por empurrão)
      const q = [Math.abs(ax) > 0.5 ? Math.sign(ax) : 0, Math.abs(ay) > 0.5 ? Math.sign(ay) : 0];
      const np = this.navPrev[gp.index] || [0, 0];
      if (q[1] && q[1] !== np[1]) nav.dy = q[1];
      if (q[0] && q[0] !== np[0]) nav.dx = q[0];
      this.navPrev[gp.index] = q;
      if (edge(0)) nav.a = true;
      if (edge(1)) nav.b = true;
      this.padPrev[gp.index] = gp.buttons.map((bt) => bt.pressed);
    }

    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    this.pressed.clear();
    this.touchJumpPressed = false;
    this.touchSlidePressed = false;
    return { x, y, jump, jumpPressed, slidePressed, sprint, pause, respawn, mute, nav };
  }

  consumeLook() {
    const l = { x: this.look.x, y: this.look.y };
    this.look.x = this.look.y = 0;
    return l;
  }
}
