import { STEERING, clamp } from './config.js';

export class InputController {
  constructor(handlers) {
    this.h = handlers;
    this.keys = new Set();

    // Pointer / touch states
    this.touchGas = false;
    this.touchBrake = false;
    this.wheelDragging = false;
    this.wheelNorm = null; // null = use keyboard/preset/hold; [-1, 1] = direct wheel position
    this.steerHold = true; // Hold steering angle when releasing A/D or wheel (great for parking!)
    this.steerTargetNorm = null; // Preset target in [-1, 1] (e.g. +0.8 = 1 full turn left)
    this._currentSteerNorm = 0;
    this._wheelAngleDeg = 0;
    this._wheelStartX = 0;
    this._wheelStartNorm = 0;
    this._wheelEl = document.getElementById('touch-wheel');

    // Free look drag on windshield viewport
    this._lookDragging = false;
    this._lookLastX = 0;
    this._lookLastY = 0;

    this._bindKeyboard();
    this._bindTouchControls();
    this._bindViewportDrag();
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (e.repeat && ['Space', 'KeyQ', 'KeyE', 'KeyC', 'KeyR', 'KeyH', 'KeyM', 'KeyP', 'KeyF', 'Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code)) {
        e.preventDefault();
        return;
      }

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }

      this.h.onUserGesture();
      this.keys.add(e.code);

      // Manual A/D steering overrides any active preset target
      if (['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        this.steerTargetNorm = null;
      }

      if (e.code === 'Space') this.h.onToggleHandbrake();
      else if (e.code === 'KeyF') this.setSteerPreset(0);
      else if (e.code === 'KeyQ') this.h.onSignal('left');
      else if (e.code === 'KeyE') this.h.onSignal('right');
      else if (e.code === 'KeyC') this.h.onCycleCamera();
      else if (e.code === 'KeyR') this.h.onReset();
      else if (e.code === 'KeyH') this.h.onToggleDriveSide();
      else if (e.code === 'KeyM') this.h.onToggleHardcore();
      else if (e.code === 'Digit1' || e.code === 'KeyP') this.h.onGear('P');
      else if (e.code === 'Digit2') this.h.onGear('R');
      else if (e.code === 'Digit3') this.h.onGear('N');
      else if (e.code === 'Digit4') this.h.onGear('D');
      else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.h.onQuickToggleDR();
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.touchGas = false;
      this.touchBrake = false;
      this.wheelDragging = false;
      this.wheelNorm = null;
    });
  }

  _bindTouchControls() {
    // Multi-touch-safe pedal bindings
    const bindPedal = (id, setter) => {
      const el = document.getElementById(id);
      if (!el) return;
      const down = (e) => {
        e.preventDefault();
        this.h.onUserGesture();
        setter(true);
        el.classList.add('pressed');
        el.setPointerCapture?.(e.pointerId);
      };
      const up = (e) => {
        e.preventDefault();
        setter(false);
        el.classList.remove('pressed');
      };
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('lostpointercapture', up);
    };

    bindPedal('pedal-gas', (v) => (this.touchGas = v));
    bindPedal('pedal-brake', (v) => (this.touchBrake = v));

    // Steering wheel drag (smooth horizontal drag works naturally on mouse, trackpad & mobile!)
    const wheel = this._wheelEl;
    if (wheel) {
      let lastTap = 0;
      wheel.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.h.onUserGesture();
        const now = performance.now();
        this.steerTargetNorm = null;
        if (now - lastTap < 260) {
          this.setSteerPreset(0);
          this.wheelDragging = false;
          this.wheelNorm = null;
          lastTap = 0;
          return;
        }
        lastTap = now;
        this.wheelDragging = true;
        this._wheelStartX = e.clientX;
        this._wheelStartNorm = this._currentSteerNorm;
        this.wheelNorm = this._currentSteerNorm;
        wheel.setPointerCapture?.(e.pointerId);
      });

      wheel.addEventListener('pointermove', (e) => {
        if (!this.wheelDragging) return;
        e.preventDefault();
        const dx = e.clientX - this._wheelStartX;
        // Dragging LEFT = positive steer (+1 = turn left)
        this.wheelNorm = clamp(this._wheelStartNorm - dx / 210, -1, 1);
      });

      const endWheel = () => {
        this.wheelDragging = false;
        this.wheelNorm = null; // In hold mode, physics keeps the exact current angle!
      };
      wheel.addEventListener('pointerup', endWheel);
      wheel.addEventListener('pointercancel', endWheel);
      wheel.addEventListener('lostpointercapture', endWheel);
    }

    // Steering preset buttons (e.g. Full L, 1 Turn L, 0.5 L, Straight 0, 0.5 R, 1 Turn R, Full R)
    document.querySelectorAll('.steer-preset-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.currentTarget.blur();
        this.h.onUserGesture();
        const norm = parseFloat(btn.dataset.steer);
        if (!Number.isNaN(norm)) {
          this.setSteerPreset(norm);
        }
      });
    });

    // Hold / Auto-center toggle button
    const holdBtn = document.getElementById('btn-steer-hold');
    holdBtn?.addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.h.onUserGesture();
      this.steerHold = !this.steerHold;
      if (!this.steerHold) this.steerTargetNorm = null;
      this._syncHoldButton();
      this.h.onToggleSteerHold?.(this.steerHold);
    });
    this._syncHoldButton();

    // Gear selector buttons
    document.querySelectorAll('.gear-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.h.onUserGesture();
        this.h.onGear(btn.dataset.gear);
      });
    });

    // Handbrake toggle button
    const hb = document.getElementById('btn-handbrake');
    hb?.addEventListener('click', () => {
      this.h.onUserGesture();
      this.h.onToggleHandbrake();
    });

    // Camera / glance pills
    document.querySelectorAll('.cam-pill[data-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.h.onUserGesture();
        this.h.onSetCamera(btn.dataset.cam);
      });
    });

    // Indicator pills
    document.getElementById('btn-sig-left')?.addEventListener('click', () => {
      this.h.onUserGesture();
      this.h.onSignal('left');
    });
    document.getElementById('btn-sig-right')?.addEventListener('click', () => {
      this.h.onUserGesture();
      this.h.onSignal('right');
    });
  }

  _bindViewportDrag() {
    const vp = document.getElementById('viewport');
    if (!vp) return;
    vp.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      this.h.onUserGesture();
      this._lookDragging = true;
      this._lookLastX = e.clientX;
      this._lookLastY = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (!this._lookDragging) return;
      const dx = e.clientX - this._lookLastX;
      const dy = e.clientY - this._lookLastY;
      this._lookLastX = e.clientX;
      this._lookLastY = e.clientY;
      this.h.onFreeGlance(-dx * 0.0055, -dy * 0.0038);
    });
    window.addEventListener('pointerup', () => {
      this._lookDragging = false;
    });
    vp.addEventListener('dblclick', () => {
      this.h.onResetGlance();
    });
  }

  setSteerPreset(norm) {
    this.steerHold = true;
    this.steerTargetNorm = clamp(norm, -1, 1);
    this._syncHoldButton();
  }

  clearInput() {
    this.keys.clear();
    this.touchGas = false;
    this.touchBrake = false;
    this.wheelDragging = false;
    this.wheelNorm = null;
    this.steerTargetNorm = null;
  }

  _syncHoldButton() {
    const btn = document.getElementById('btn-steer-hold');
    if (!btn) return;
    btn.textContent = this.steerHold ? '🔒 鎖軚' : '↩ 自動回正';
    btn.classList.toggle('active', this.steerHold);
    btn.setAttribute('aria-pressed', String(this.steerHold));
  }

  sample() {
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight');
    const gas = this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touchGas;
    const brake = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touchBrake;
    const glanceL = this.keys.has('KeyZ');
    const glanceR = this.keys.has('KeyX');

    return {
      steer: (left ? 1 : 0) - (right ? 1 : 0),
      directSteer: this.wheelDragging ? this.wheelNorm : null,
      steerTarget: this.steerTargetNorm,
      steerHold: this.steerHold,
      throttle: gas ? 1 : 0,
      brake: brake ? 1 : 0,
      holdGlance: (glanceR ? 1 : 0) - (glanceL ? 1 : 0),
    };
  }

  syncWheelGraphic(steerAngleRad) {
    this._currentSteerNorm = clamp(steerAngleRad / STEERING.MAX_ANGLE, -1, 1);
    if (this._wheelEl) {
      const deg = -(steerAngleRad * STEERING.WHEEL_RATIO * 180) / Math.PI;
      this._wheelEl.style.transform = `rotate(${deg.toFixed(1)}deg)`;
    }
    // Clear preset target once smoothly reached (so hold mode cleanly keeps it there)
    if (this.steerTargetNorm !== null && Math.abs(this._currentSteerNorm - this.steerTargetNorm) < 0.008) {
      this.steerTargetNorm = null;
    }
    // Highlight nearest active preset button
    document.querySelectorAll('.steer-preset-btn').forEach((btn) => {
      const v = parseFloat(btn.dataset.steer);
      btn.classList.toggle('active', !Number.isNaN(v) && Math.abs(this._currentSteerNorm - v) < 0.045);
    });
  }
}
