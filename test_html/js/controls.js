// test_html/js/controls.js
// Multi-touch Virtual Joystick (left thumb) + Touch-drag Camera Look (right side)
// + Simultaneous Action Buttons + Full Desktop keyboard/mouse fallback.

export class GameControls {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;

    this.moveX = 0;
    this.moveY = 0; // +1 forward, -1 backward
    this.camYaw = Math.PI; // facing into village/jungle initially
    this.camPitch = 0.28;

    this.keys = new Set();
    this.joyTouchId = null;
    this.camTouchId = null;
    this.camLastX = 0;
    this.camLastY = 0;
    this.mouseDragging = false;

    this.joyZone = document.getElementById('joystick-zone');
    this.joyBase = document.getElementById('joystick-base');
    this.joyKnob = document.getElementById('joystick-knob');
    this.camZone = document.getElementById('camera-touch-zone');

    this._bindTouch();
    this._bindButtons();
    this._bindDesktop();
  }

  _bindTouch() {
    const updateJoy = (touch) => {
      const rect = this.joyBase.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const maxR = rect.width * 0.42;
      let dx = touch.clientX - cx;
      let dy = touch.clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      this.joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.moveX = dx / maxR;
      this.moveY = -dy / maxR;
    };

    this.joyZone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (this.joyTouchId !== null) return;
      const t = e.changedTouches[0];
      this.joyTouchId = t.identifier;
      updateJoy(t);
    }, { passive: false });

    this.joyZone.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === this.joyTouchId) {
          updateJoy(t);
          break;
        }
      }
    }, { passive: false });

    const endJoy = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.joyTouchId) {
          this.joyTouchId = null;
          this.moveX = 0;
          this.moveY = 0;
          this.joyKnob.style.transform = 'translate(0px, 0px)';
          break;
        }
      }
    };
    this.joyZone.addEventListener('touchend', endJoy);
    this.joyZone.addEventListener('touchcancel', endJoy);

    // Camera drag right half (separate touch ID so it works WHILE moving!)
    this.camZone.addEventListener('touchstart', (e) => {
      if (this.camTouchId !== null) return;
      const t = e.changedTouches[0];
      this.camTouchId = t.identifier;
      this.camLastX = t.clientX;
      this.camLastY = t.clientY;
    }, { passive: true });

    this.camZone.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.camTouchId) {
          const dx = t.clientX - this.camLastX;
          const dy = t.clientY - this.camLastY;
          this.camLastX = t.clientX;
          this.camLastY = t.clientY;
          this.camYaw -= dx * 0.0065;
          this.camPitch = Math.max(0.12, Math.min(0.68, this.camPitch + dy * 0.004));
          break;
        }
      }
    }, { passive: true });

    const endCam = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.camTouchId) {
          this.camTouchId = null;
          break;
        }
      }
    };
    this.camZone.addEventListener('touchend', endCam);
    this.camZone.addEventListener('touchcancel', endCam);
  }

  _bindButtons() {
    document.querySelectorAll('.act-btn').forEach((btn) => {
      const action = btn.dataset.action;
      const fire = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.callbacks.onAction) this.callbacks.onAction(action);
      };
      btn.addEventListener('touchstart', fire, { passive: false });
      btn.addEventListener('mousedown', (e) => {
        if (e.button === 0) fire(e);
      });
    });
  }

  _bindDesktop() {
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (e.repeat) return;
      if (k === 'f') this.callbacks.onAction?.('torch');
      if (k === ' ' || k === 'shift') this.callbacks.onAction?.('dodge');
      if (k === 'e') this.callbacks.onAction?.('interact');
      if (k === '1') this.callbacks.onAction?.('rakh');
      if (k === '2') this.callbacks.onAction?.('paani');
      if (k === 'c') this.callbacks.onAction?.('chant');
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));

    this.camZone.addEventListener('mousedown', (e) => {
      this.mouseDragging = true;
      this.camLastX = e.clientX;
      this.camLastY = e.clientY;
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.mouseDragging) return;
      const dx = e.clientX - this.camLastX;
      const dy = e.clientY - this.camLastY;
      this.camLastX = e.clientX;
      this.camLastY = e.clientY;
      this.camYaw -= dx * 0.0055;
      this.camPitch = Math.max(0.12, Math.min(0.68, this.camPitch + dy * 0.0035));
    });
    window.addEventListener('mouseup', () => { this.mouseDragging = false; });
  }

  getMoveVector(dt) {
    let x = this.moveX;
    let y = this.moveY;
    if (this.keys.has('w') || this.keys.has('arrowup')) y += 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) y -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) x += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1;
    if (this.keys.has('q')) this.camYaw += 2.0 * dt;
    if (this.keys.has('r')) this.camYaw -= 2.0 * dt;
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return { x, y };
  }
}
