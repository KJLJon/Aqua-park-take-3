// Menu, countdown, results, settings, pause screens

export class ScreenManager {
  constructor(container) {
    this.container = container;
    this.currentScreen = null;
    this.callbacks = {};

    // Create screen container
    this.el = document.createElement('div');
    this.el.className = 'screen-container';
    container.appendChild(this.el);

    this._addStyles();
  }

  _addStyles() {
    const style = document.createElement('style');
    style.textContent = `
      .screen-container {
        position: fixed;
        inset: 0;
        z-index: 200;
        pointer-events: none;
      }
      .screen-container > .screen {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        pointer-events: auto;
        opacity: 0;
        transition: opacity 0.3s ease;
      }
      .screen-container > .screen.active {
        opacity: 1;
      }

      .screen-overlay {
        position: absolute;
        inset: 0;
        background: rgba(10, 22, 40, 0.85);
        backdrop-filter: blur(10px);
      }
      .screen-content {
        position: relative;
        z-index: 1;
        text-align: center;
        padding: 20px;
        max-width: 400px;
        width: 90%;
      }

      .screen-title {
        font-size: clamp(2rem, 8vw, 3.5rem);
        font-weight: 900;
        background: linear-gradient(135deg, #4dd8ff, #00ff88);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        background-clip: text;
        margin-bottom: 8px;
        line-height: 1.1;
      }
      .screen-subtitle {
        color: rgba(255,255,255,0.6);
        font-size: 14px;
        margin-bottom: 24px;
      }

      .btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 14px 32px;
        border: none;
        border-radius: 14px;
        font-size: 16px;
        font-weight: 700;
        cursor: pointer;
        min-width: 180px;
        margin: 6px;
        transition: transform 0.15s, box-shadow 0.15s;
        -webkit-tap-highlight-color: transparent;
      }
      .btn:active { transform: scale(0.96); }

      .btn-primary {
        background: linear-gradient(135deg, #00aaff, #00ddaa);
        color: #0a1628;
        box-shadow: 0 4px 20px rgba(0,170,255,0.4);
      }
      .btn-secondary {
        background: rgba(255,255,255,0.15);
        color: white;
        border: 1px solid rgba(255,255,255,0.2);
      }
      .btn-danger {
        background: rgba(255,68,0,0.3);
        color: #ff8866;
        border: 1px solid rgba(255,68,0,0.3);
      }

      .toggle-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 10px 0;
        border-bottom: 1px solid rgba(255,255,255,0.1);
        color: white;
        font-size: 14px;
      }
      .toggle-label { opacity: 0.8; }
      .toggle-switch {
        width: 48px;
        height: 26px;
        border-radius: 13px;
        background: rgba(255,255,255,0.2);
        position: relative;
        cursor: pointer;
        transition: background 0.2s;
        -webkit-tap-highlight-color: transparent;
      }
      .toggle-switch.on { background: #00aaff; }
      .toggle-switch::after {
        content: '';
        position: absolute;
        width: 22px;
        height: 22px;
        border-radius: 50%;
        background: white;
        top: 2px;
        left: 2px;
        transition: transform 0.2s;
      }
      .toggle-switch.on::after { transform: translateX(22px); }

      .select-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 10px 0;
        border-bottom: 1px solid rgba(255,255,255,0.1);
        color: white;
        font-size: 14px;
      }
      .select-row select {
        background: rgba(255,255,255,0.15);
        color: white;
        border: 1px solid rgba(255,255,255,0.2);
        border-radius: 8px;
        padding: 6px 10px;
        font-size: 14px;
      }

      .countdown-text {
        font-size: clamp(4rem, 15vw, 8rem);
        font-weight: 900;
        color: white;
        text-shadow: 0 0 40px rgba(77,216,255,0.8);
        animation: countPulse 0.5s ease-out;
      }
      @keyframes countPulse {
        from { transform: scale(1.5); opacity: 0; }
        to { transform: scale(1); opacity: 1; }
      }
      .countdown-go {
        color: #00ff88;
        text-shadow: 0 0 60px rgba(0,255,136,0.8);
      }

      .result-place {
        font-size: clamp(3rem, 12vw, 6rem);
        font-weight: 900;
        margin-bottom: 4px;
      }
      .result-place.gold { color: #ffd700; text-shadow: 0 0 30px rgba(255,215,0,0.5); }
      .result-place.silver { color: #c0c0c0; }
      .result-place.bronze { color: #cd7f32; }
      .result-place.other { color: #4dd8ff; }

      .result-time {
        font-size: 1.5rem;
        color: white;
        font-weight: 700;
        margin-bottom: 4px;
      }
      .result-new-best {
        color: #00ff88;
        font-size: 14px;
        font-weight: 700;
        margin-bottom: 16px;
      }

      .result-leaderboard {
        width: 100%;
        max-height: 200px;
        overflow-y: auto;
        margin: 12px 0;
      }
      .result-entry {
        display: flex;
        justify-content: space-between;
        padding: 6px 12px;
        color: rgba(255,255,255,0.7);
        font-size: 13px;
        border-radius: 6px;
      }
      .result-entry.player {
        background: rgba(77,216,255,0.15);
        color: #4dd8ff;
        font-weight: 700;
      }
      .result-entry .entry-name { flex: 1; text-align: left; }
      .result-entry .entry-time { min-width: 70px; text-align: right; }

      .settings-panel {
        max-height: 50vh;
        overflow-y: auto;
        padding: 0 4px;
        margin-bottom: 16px;
      }

      .cosmetic-row {
        display: flex;
        gap: 8px;
        justify-content: center;
        flex-wrap: wrap;
        margin: 12px 0;
      }
      .cosmetic-option {
        width: 50px;
        height: 50px;
        border-radius: 12px;
        background: rgba(255,255,255,0.1);
        border: 2px solid rgba(255,255,255,0.2);
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 20px;
        transition: border-color 0.2s;
      }
      .cosmetic-option.selected {
        border-color: #4dd8ff;
        background: rgba(77,216,255,0.2);
      }

      /* Landscape layout */
      @media (orientation: landscape) {
        .screen-content {
          max-width: 500px;
          padding: 12px 20px;
        }
        .screen-title { font-size: clamp(1.5rem, 5vw, 2.5rem); margin-bottom: 4px; }
        .screen-subtitle { margin-bottom: 12px; font-size: 12px; }
        .btn { padding: 10px 24px; font-size: 14px; min-width: 150px; margin: 4px; }
        .settings-panel { max-height: 40vh; }
        .result-leaderboard { max-height: 150px; }
      }
    `;
    document.head.appendChild(style);
  }

  on(event, callback) {
    this.callbacks[event] = callback;
  }

  _emit(event, data) {
    if (this.callbacks[event]) this.callbacks[event](data);
  }

  showMainMenu(settings) {
    this._clear();
    const screen = this._createScreen();
    screen.innerHTML = `
      <div class="screen-overlay"></div>
      <div class="screen-content">
        <div class="screen-title">Aqua Slide Racer</div>
        <div class="screen-subtitle">Race down the ultimate water slide!</div>
        <div style="margin-bottom: 12px;">
          <button class="btn btn-primary" id="btn-race">Play Race</button>
        </div>
        <div class="toggle-row" style="justify-content: center; border: none; gap: 12px;">
          <span class="toggle-label">Practice Mode</span>
          <div class="toggle-switch ${settings.practiceMode ? 'on' : ''}" id="toggle-practice"></div>
        </div>
        <div style="margin-top: 8px;">
          <button class="btn btn-secondary" id="btn-settings">Settings</button>
          <button class="btn btn-secondary" id="btn-cosmetics">Customize</button>
        </div>
      </div>
    `;
    this.el.appendChild(screen);
    requestAnimationFrame(() => screen.classList.add('active'));

    screen.querySelector('#btn-race').onclick = () => this._emit('startRace');
    screen.querySelector('#btn-settings').onclick = () => this._emit('openSettings');
    screen.querySelector('#btn-cosmetics').onclick = () => this._emit('openCosmetics');

    const toggle = screen.querySelector('#toggle-practice');
    toggle.onclick = () => {
      toggle.classList.toggle('on');
      this._emit('togglePractice', toggle.classList.contains('on'));
    };

    this.currentScreen = 'menu';
  }

  showCountdown(onDone) {
    this._clear();
    const screen = this._createScreen();
    screen.innerHTML = `
      <div class="screen-content">
        <div class="countdown-text" id="countdown-num">3</div>
      </div>
    `;
    this.el.appendChild(screen);
    requestAnimationFrame(() => screen.classList.add('active'));

    const numEl = screen.querySelector('#countdown-num');
    let count = 3;

    const tick = () => {
      if (count > 0) {
        numEl.textContent = count;
        numEl.style.animation = 'none';
        void numEl.offsetWidth; // reflow
        numEl.style.animation = 'countPulse 0.5s ease-out';
        count--;
        setTimeout(tick, 800);
      } else {
        numEl.textContent = 'GO!';
        numEl.classList.add('countdown-go');
        numEl.style.animation = 'none';
        void numEl.offsetWidth;
        numEl.style.animation = 'countPulse 0.5s ease-out';
        setTimeout(() => {
          this._clear();
          if (onDone) onDone();
        }, 600);
      }
    };
    setTimeout(tick, 300);
    this.currentScreen = 'countdown';
  }

  showResults(playerPlacement, playerTime, leaderboard, isNewBest) {
    this._clear();
    const screen = this._createScreen();

    const placeClass = playerPlacement === 1 ? 'gold' : playerPlacement === 2 ? 'silver' : playerPlacement === 3 ? 'bronze' : 'other';
    const placeOrdinal = this._ordinal(playerPlacement);

    let boardHTML = '';
    for (const entry of leaderboard) {
      const cls = entry.isPlayer ? 'player' : '';
      const time = entry.finished ? this._formatTime(entry.time) : 'DNF';
      boardHTML += `<div class="result-entry ${cls}">
        <span>${entry.placement}.</span>
        <span class="entry-name">${entry.name}</span>
        <span class="entry-time">${time}</span>
      </div>`;
    }

    screen.innerHTML = `
      <div class="screen-overlay"></div>
      <div class="screen-content">
        <div class="result-place ${placeClass}">${placeOrdinal}</div>
        <div class="result-time">${this._formatTime(playerTime)}</div>
        ${isNewBest ? '<div class="result-new-best">New Best Time!</div>' : '<div style="height:16px"></div>'}
        <div class="result-leaderboard">${boardHTML}</div>
        <div style="margin-top: 12px;">
          <button class="btn btn-primary" id="btn-retry">Race Again</button>
          <button class="btn btn-secondary" id="btn-menu">Menu</button>
        </div>
      </div>
    `;
    this.el.appendChild(screen);
    requestAnimationFrame(() => screen.classList.add('active'));

    screen.querySelector('#btn-retry').onclick = () => this._emit('retry');
    screen.querySelector('#btn-menu').onclick = () => this._emit('backToMenu');

    this.currentScreen = 'results';
  }

  showFellScreen(practiceMode) {
    this._clear();
    const screen = this._createScreen();
    screen.innerHTML = `
      <div class="screen-overlay"></div>
      <div class="screen-content">
        <div class="screen-title" style="font-size: clamp(2rem, 7vw, 3rem);">Splash!</div>
        <div class="screen-subtitle">You fell off the slide!</div>
        <div style="margin-top: 12px;">
          ${practiceMode
            ? '<button class="btn btn-primary" id="btn-respawn">Respawn</button>'
            : '<button class="btn btn-primary" id="btn-retry">Try Again</button>'
          }
          <button class="btn btn-secondary" id="btn-menu">Menu</button>
        </div>
      </div>
    `;
    this.el.appendChild(screen);
    requestAnimationFrame(() => screen.classList.add('active'));

    if (practiceMode) {
      screen.querySelector('#btn-respawn').onclick = () => this._emit('respawn');
    } else {
      screen.querySelector('#btn-retry').onclick = () => this._emit('retry');
    }
    screen.querySelector('#btn-menu').onclick = () => this._emit('backToMenu');

    this.currentScreen = 'fell';
  }

  showPause() {
    this._clear();
    const screen = this._createScreen();
    screen.innerHTML = `
      <div class="screen-overlay"></div>
      <div class="screen-content">
        <div class="screen-title" style="font-size: 2rem;">Paused</div>
        <div style="margin-top: 16px;">
          <button class="btn btn-primary" id="btn-resume">Resume</button>
          <button class="btn btn-secondary" id="btn-settings-pause">Settings</button>
          <button class="btn btn-danger" id="btn-quit">Quit Race</button>
        </div>
      </div>
    `;
    this.el.appendChild(screen);
    requestAnimationFrame(() => screen.classList.add('active'));

    screen.querySelector('#btn-resume').onclick = () => this._emit('resume');
    screen.querySelector('#btn-settings-pause').onclick = () => this._emit('openSettings');
    screen.querySelector('#btn-quit').onclick = () => this._emit('backToMenu');

    this.currentScreen = 'pause';
  }

  showSettings(settings, onSave) {
    this._clear();
    const screen = this._createScreen();

    const toggleHTML = (id, label, value) => `
      <div class="toggle-row">
        <span class="toggle-label">${label}</span>
        <div class="toggle-switch ${value ? 'on' : ''}" data-setting="${id}"></div>
      </div>
    `;

    screen.innerHTML = `
      <div class="screen-overlay"></div>
      <div class="screen-content">
        <div class="screen-title" style="font-size: 1.8rem;">Settings</div>
        <div class="settings-panel">
          <div class="select-row">
            <span class="toggle-label">Graphics Quality</span>
            <select data-setting="graphicsQuality">
              <option value="low" ${settings.graphicsQuality === 'low' ? 'selected' : ''}>Low</option>
              <option value="medium" ${settings.graphicsQuality === 'medium' ? 'selected' : ''}>Medium</option>
              <option value="high" ${settings.graphicsQuality === 'high' ? 'selected' : ''}>High</option>
            </select>
          </div>
          ${toggleHTML('shadows', 'Shadows', settings.shadows)}
          ${toggleHTML('vfxTrails', 'Speed Trails', settings.vfxTrails)}
          ${toggleHTML('vfxSplash', 'Splash Effects', settings.vfxSplash)}
          ${toggleHTML('leftHanded', 'Left-Handed Controls', settings.leftHanded)}
          ${toggleHTML('musicEnabled', 'Music', settings.musicEnabled)}
          ${toggleHTML('sfxEnabled', 'Sound Effects', settings.sfxEnabled)}
          <div class="select-row">
            <span class="toggle-label">Sensitivity</span>
            <input type="range" min="0.5" max="2" step="0.1" value="${settings.sensitivity}"
                   data-setting="sensitivity" style="width: 100px; accent-color: #00aaff;" />
          </div>
        </div>
        <button class="btn btn-primary" id="btn-save-settings">Save & Back</button>
      </div>
    `;
    this.el.appendChild(screen);
    requestAnimationFrame(() => screen.classList.add('active'));

    // Toggle switches
    screen.querySelectorAll('.toggle-switch').forEach(el => {
      el.onclick = () => el.classList.toggle('on');
    });

    screen.querySelector('#btn-save-settings').onclick = () => {
      const newSettings = { ...settings };
      screen.querySelectorAll('[data-setting]').forEach(el => {
        const key = el.dataset.setting;
        if (el.classList.contains('toggle-switch')) {
          newSettings[key] = el.classList.contains('on');
        } else if (el.tagName === 'SELECT') {
          newSettings[key] = el.value;
        } else if (el.type === 'range') {
          newSettings[key] = parseFloat(el.value);
        }
      });
      if (onSave) onSave(newSettings);
      this._emit('settingsSaved', newSettings);
    };

    this.currentScreen = 'settings';
  }

  showCosmetics(selectedPalette, selectedAccessory, onSave) {
    this._clear();
    const screen = this._createScreen();

    const paletteColors = ['#ff4444', '#4444ff', '#44cc44', '#ff44ff', '#ff8800', '#8844cc', '#00cccc', '#cc2222'];
    const accessoryNames = ['None', 'Goggles', 'Float Ring', 'Cap', 'Snorkel'];
    const accessoryEmojis = ['--', '\u{1F97D}', '\u{1F6DF}', '\u{1F9E2}', '\u{1F93F}'];

    let palHTML = '';
    for (let i = 0; i < paletteColors.length; i++) {
      palHTML += `<div class="cosmetic-option ${i === selectedPalette ? 'selected' : ''}"
        data-type="palette" data-index="${i}"
        style="background: ${paletteColors[i]}40; border-color: ${i === selectedPalette ? '#4dd8ff' : paletteColors[i]};">
        <div style="width:24px;height:24px;border-radius:50%;background:${paletteColors[i]}"></div>
      </div>`;
    }

    let accHTML = '';
    for (let i = 0; i < accessoryNames.length; i++) {
      accHTML += `<div class="cosmetic-option ${i === selectedAccessory ? 'selected' : ''}"
        data-type="accessory" data-index="${i}">
        ${accessoryEmojis[i]}
      </div>`;
    }

    screen.innerHTML = `
      <div class="screen-overlay"></div>
      <div class="screen-content">
        <div class="screen-title" style="font-size: 1.8rem;">Customize</div>
        <div style="color: rgba(255,255,255,0.7); font-size: 13px; margin-bottom: 8px;">Color Palette</div>
        <div class="cosmetic-row" id="palette-row">${palHTML}</div>
        <div style="color: rgba(255,255,255,0.7); font-size: 13px; margin: 12px 0 8px;">Accessory</div>
        <div class="cosmetic-row" id="accessory-row">${accHTML}</div>
        <button class="btn btn-primary" id="btn-save-cosmetics" style="margin-top: 16px;">Save & Back</button>
      </div>
    `;
    this.el.appendChild(screen);
    requestAnimationFrame(() => screen.classList.add('active'));

    let curPal = selectedPalette;
    let curAcc = selectedAccessory;

    screen.querySelectorAll('[data-type="palette"]').forEach(el => {
      el.onclick = () => {
        screen.querySelectorAll('[data-type="palette"]').forEach(e => e.classList.remove('selected'));
        el.classList.add('selected');
        curPal = parseInt(el.dataset.index);
      };
    });

    screen.querySelectorAll('[data-type="accessory"]').forEach(el => {
      el.onclick = () => {
        screen.querySelectorAll('[data-type="accessory"]').forEach(e => e.classList.remove('selected'));
        el.classList.add('selected');
        curAcc = parseInt(el.dataset.index);
      };
    });

    screen.querySelector('#btn-save-cosmetics').onclick = () => {
      if (onSave) onSave(curPal, curAcc);
      this._emit('cosmeticsSaved', { palette: curPal, accessory: curAcc });
    };

    this.currentScreen = 'cosmetics';
  }

  _createScreen() {
    const screen = document.createElement('div');
    screen.className = 'screen';
    return screen;
  }

  _clear() {
    while (this.el.firstChild) {
      this.el.removeChild(this.el.firstChild);
    }
    this.currentScreen = null;
  }

  hide() {
    this._clear();
  }

  _ordinal(n) {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }

  _formatTime(seconds) {
    if (!seconds && seconds !== 0) return '--:--';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    const ms = Math.floor((seconds * 100) % 100);
    return `${m}:${s.toString().padStart(2, '0')}.${ms.toString().padStart(2, '0')}`;
  }
}
