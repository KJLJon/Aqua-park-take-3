// Mobile joystick + jump button + keyboard input
// Multi-touch safe

export class InputManager {
  constructor(container) {
    this.container = container;

    // State
    this.steerX = 0; // -1..1
    this.jumpPressed = false;
    this.jumpJustPressed = false;
    this._prevJump = false;

    // Touch state
    this.joystickTouchId = null;
    this.joystickOrigin = { x: 0, y: 0 };
    this.joystickCurrent = { x: 0, y: 0 };
    this.joystickActive = false;

    this.jumpTouchId = null;

    // Keyboard state
    this.keys = {};

    // Settings
    this.sensitivity = 1.0;
    this.leftHanded = false;
    this.isMobile = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

    // Create touch UI
    this.joystickEl = null;
    this.joystickKnob = null;
    this.jumpBtn = null;
    this._createTouchUI();

    // Bind events
    this._bindKeyboard();
    this._bindTouch();
  }

  _createTouchUI() {
    // Joystick container
    this.joystickEl = document.createElement('div');
    this.joystickEl.className = 'game-joystick';
    this.joystickEl.innerHTML = `
      <div class="joystick-base">
        <div class="joystick-knob"></div>
      </div>
    `;

    // Jump button
    this.jumpBtn = document.createElement('div');
    this.jumpBtn.className = 'game-jump-btn';
    this.jumpBtn.innerHTML = '<span>JUMP</span>';

    this.container.appendChild(this.joystickEl);
    this.container.appendChild(this.jumpBtn);

    this.joystickKnob = this.joystickEl.querySelector('.joystick-knob');

    // Add styles
    const style = document.createElement('style');
    style.textContent = `
      .game-joystick {
        position: fixed;
        bottom: 20px;
        left: 20px;
        width: 120px;
        height: 120px;
        z-index: 100;
        display: ${this.isMobile ? 'block' : 'none'};
        pointer-events: auto;
      }
      .game-joystick.right-side {
        left: auto;
        right: 140px;
      }
      .joystick-base {
        width: 120px;
        height: 120px;
        border-radius: 50%;
        background: rgba(255,255,255,0.15);
        border: 2px solid rgba(255,255,255,0.3);
        position: relative;
        backdrop-filter: blur(4px);
      }
      .joystick-knob {
        width: 50px;
        height: 50px;
        border-radius: 50%;
        background: rgba(255,255,255,0.5);
        border: 2px solid rgba(255,255,255,0.7);
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        transition: none;
      }
      .game-jump-btn {
        position: fixed;
        bottom: 30px;
        right: 20px;
        width: 90px;
        height: 90px;
        border-radius: 50%;
        background: rgba(0, 200, 255, 0.3);
        border: 3px solid rgba(0, 200, 255, 0.6);
        display: ${this.isMobile ? 'flex' : 'none'};
        align-items: center;
        justify-content: center;
        z-index: 100;
        pointer-events: auto;
        backdrop-filter: blur(4px);
      }
      .game-jump-btn.left-side {
        right: auto;
        left: 20px;
      }
      .game-jump-btn.left-side ~ .game-joystick {
        left: auto;
      }
      .game-jump-btn span {
        color: rgba(255,255,255,0.8);
        font-size: 14px;
        font-weight: bold;
        text-transform: uppercase;
        letter-spacing: 1px;
      }
      .game-jump-btn.active {
        background: rgba(0, 200, 255, 0.6);
        transform: scale(0.95);
      }

      /* Landscape adjustments */
      @media (orientation: landscape) {
        .game-joystick {
          bottom: 15px;
          left: 15px;
          width: 100px;
          height: 100px;
        }
        .joystick-base {
          width: 100px;
          height: 100px;
        }
        .game-jump-btn {
          bottom: 20px;
          right: 15px;
          width: 80px;
          height: 80px;
        }
      }
    `;
    document.head.appendChild(style);
  }

  setLeftHanded(leftHanded) {
    this.leftHanded = leftHanded;
    if (leftHanded) {
      this.joystickEl.style.left = 'auto';
      this.joystickEl.style.right = '20px';
      this.jumpBtn.style.right = 'auto';
      this.jumpBtn.style.left = '20px';
    } else {
      this.joystickEl.style.left = '20px';
      this.joystickEl.style.right = 'auto';
      this.jumpBtn.style.left = 'auto';
      this.jumpBtn.style.right = '20px';
    }
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      // Prevent scrolling
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });
  }

  _bindTouch() {
    const el = this.container;

    el.addEventListener('touchstart', (e) => {
      e.preventDefault();
      for (const touch of e.changedTouches) {
        const x = touch.clientX;
        const y = touch.clientY;

        // Check if touch is on jump button
        const jumpRect = this.jumpBtn.getBoundingClientRect();
        if (x >= jumpRect.left - 20 && x <= jumpRect.right + 20 &&
            y >= jumpRect.top - 20 && y <= jumpRect.bottom + 20) {
          this.jumpTouchId = touch.identifier;
          this.jumpBtn.classList.add('active');
          continue;
        }

        // Otherwise it's a joystick touch
        if (this.joystickTouchId === null) {
          this.joystickTouchId = touch.identifier;
          const joyRect = this.joystickEl.getBoundingClientRect();
          this.joystickOrigin.x = joyRect.left + joyRect.width / 2;
          this.joystickOrigin.y = joyRect.top + joyRect.height / 2;
          this.joystickCurrent.x = x;
          this.joystickCurrent.y = y;
          this.joystickActive = true;
        }
      }
    }, { passive: false });

    el.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const touch of e.changedTouches) {
        if (touch.identifier === this.joystickTouchId) {
          this.joystickCurrent.x = touch.clientX;
          this.joystickCurrent.y = touch.clientY;
        }
      }
    }, { passive: false });

    el.addEventListener('touchend', (e) => {
      for (const touch of e.changedTouches) {
        if (touch.identifier === this.joystickTouchId) {
          this.joystickTouchId = null;
          this.joystickActive = false;
          this.joystickCurrent = { ...this.joystickOrigin };
          // Reset knob position
          if (this.joystickKnob) {
            this.joystickKnob.style.transform = 'translate(-50%, -50%)';
          }
        }
        if (touch.identifier === this.jumpTouchId) {
          this.jumpTouchId = null;
          this.jumpBtn.classList.remove('active');
        }
      }
    });

    el.addEventListener('touchcancel', (e) => {
      this.joystickTouchId = null;
      this.joystickActive = false;
      this.jumpTouchId = null;
      this.jumpBtn.classList.remove('active');
    });
  }

  update() {
    this._prevJump = this.jumpPressed;

    // Keyboard input
    let kbSteer = 0;
    if (this.keys['ArrowLeft'] || this.keys['KeyA']) kbSteer -= 1;
    if (this.keys['ArrowRight'] || this.keys['KeyD']) kbSteer += 1;
    const kbJump = this.keys['Space'] || false;

    // Touch input
    let touchSteer = 0;
    if (this.joystickActive) {
      const dx = this.joystickCurrent.x - this.joystickOrigin.x;
      const maxRadius = 50;
      touchSteer = Math.max(-1, Math.min(1, dx / maxRadius));

      // Update knob visual
      if (this.joystickKnob) {
        const clampedDx = Math.max(-maxRadius, Math.min(maxRadius, dx));
        const dy = this.joystickCurrent.y - this.joystickOrigin.y;
        const clampedDy = Math.max(-maxRadius, Math.min(maxRadius, dy));
        this.joystickKnob.style.transform = `translate(calc(-50% + ${clampedDx}px), calc(-50% + ${clampedDy}px))`;
      }
    }

    const touchJump = this.jumpTouchId !== null;

    // Combine inputs
    this.steerX = Math.abs(touchSteer) > Math.abs(kbSteer) ? touchSteer : kbSteer;
    this.steerX *= this.sensitivity;
    this.jumpPressed = kbJump || touchJump;
    this.jumpJustPressed = this.jumpPressed && !this._prevJump;
  }

  setVisible(visible) {
    const d = visible && this.isMobile ? 'flex' : 'none';
    this.joystickEl.style.display = visible && this.isMobile ? 'block' : 'none';
    this.jumpBtn.style.display = d;
  }

  dispose() {
    this.joystickEl?.remove();
    this.jumpBtn?.remove();
  }
}
