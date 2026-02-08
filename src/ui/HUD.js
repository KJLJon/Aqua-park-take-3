// Responsive HUD overlay for race info

export class HUD {
  constructor(container) {
    this.container = container;
    this.el = document.createElement('div');
    this.el.className = 'game-hud';
    this.el.innerHTML = `
      <div class="hud-top">
        <div class="hud-placement">
          <span class="hud-place-num">1</span>
          <span class="hud-place-total">/13</span>
        </div>
        <div class="hud-center-info">
          <div class="hud-time">0:00.0</div>
          <div class="hud-speed">0 km/h</div>
        </div>
        <div class="hud-progress">
          <div class="hud-progress-bar">
            <div class="hud-progress-fill"></div>
          </div>
          <span class="hud-progress-text">0%</span>
        </div>
      </div>
      <div class="hud-pause-btn">&#x2759;&#x2759;</div>
      <div class="hud-minimap">
        <canvas class="minimap-canvas" width="80" height="200"></canvas>
      </div>
    `;
    container.appendChild(this.el);

    this.placeNum = this.el.querySelector('.hud-place-num');
    this.placeTotal = this.el.querySelector('.hud-place-total');
    this.timeEl = this.el.querySelector('.hud-time');
    this.speedEl = this.el.querySelector('.hud-speed');
    this.progressFill = this.el.querySelector('.hud-progress-fill');
    this.progressText = this.el.querySelector('.hud-progress-text');
    this.pauseBtn = this.el.querySelector('.hud-pause-btn');
    this.minimapCanvas = this.el.querySelector('.minimap-canvas');
    this.minimapCtx = this.minimapCanvas.getContext('2d');

    this.onPause = null;
    this.pauseBtn.addEventListener('click', () => {
      if (this.onPause) this.onPause();
    });
    this.pauseBtn.addEventListener('touchend', (e) => {
      e.preventDefault();
      if (this.onPause) this.onPause();
    });

    this._addStyles();
  }

  _addStyles() {
    const style = document.createElement('style');
    style.textContent = `
      .game-hud {
        position: fixed;
        inset: 0;
        pointer-events: none;
        z-index: 50;
        font-family: 'Segoe UI', system-ui, sans-serif;
      }
      .hud-top {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        padding: max(env(safe-area-inset-top, 8px), 8px) 12px 0 12px;
        gap: 8px;
      }
      .hud-placement {
        background: rgba(0,0,0,0.5);
        border-radius: 12px;
        padding: 6px 14px;
        backdrop-filter: blur(8px);
        white-space: nowrap;
      }
      .hud-place-num {
        font-size: 28px;
        font-weight: 900;
        color: #4dd8ff;
      }
      .hud-place-total {
        font-size: 16px;
        color: rgba(255,255,255,0.6);
      }
      .hud-center-info {
        background: rgba(0,0,0,0.5);
        border-radius: 12px;
        padding: 6px 16px;
        text-align: center;
        backdrop-filter: blur(8px);
      }
      .hud-time {
        font-size: 20px;
        font-weight: 700;
        color: white;
        font-variant-numeric: tabular-nums;
      }
      .hud-speed {
        font-size: 12px;
        color: rgba(255,255,255,0.6);
        font-variant-numeric: tabular-nums;
      }
      .hud-progress {
        background: rgba(0,0,0,0.5);
        border-radius: 12px;
        padding: 8px 12px;
        display: flex;
        align-items: center;
        gap: 8px;
        backdrop-filter: blur(8px);
      }
      .hud-progress-bar {
        width: 60px;
        height: 6px;
        background: rgba(255,255,255,0.2);
        border-radius: 3px;
        overflow: hidden;
      }
      .hud-progress-fill {
        height: 100%;
        width: 0%;
        background: linear-gradient(90deg, #4dd8ff, #00ff88);
        border-radius: 3px;
        transition: width 0.1s;
      }
      .hud-progress-text {
        font-size: 14px;
        font-weight: 700;
        color: white;
        min-width: 32px;
        text-align: right;
      }
      .hud-pause-btn {
        position: fixed;
        top: max(env(safe-area-inset-top, 8px), 8px);
        right: 12px;
        width: 40px;
        height: 40px;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(0,0,0,0.5);
        border-radius: 10px;
        color: white;
        font-size: 16px;
        pointer-events: auto;
        cursor: pointer;
        backdrop-filter: blur(8px);
        margin-top: 58px;
      }
      .hud-minimap {
        position: fixed;
        top: 50%;
        right: 8px;
        transform: translateY(-50%);
        background: rgba(0,0,0,0.4);
        border-radius: 8px;
        padding: 4px;
        backdrop-filter: blur(4px);
      }
      .minimap-canvas {
        display: block;
      }

      @media (orientation: landscape) {
        .hud-top { padding-top: max(env(safe-area-inset-top, 4px), 4px); }
        .hud-placement { padding: 4px 10px; }
        .hud-place-num { font-size: 22px; }
        .hud-center-info { padding: 4px 12px; }
        .hud-time { font-size: 16px; }
        .hud-minimap { display: none; }
        .hud-pause-btn { margin-top: 48px; }
      }

      @media (max-width: 380px) {
        .hud-place-num { font-size: 22px; }
        .hud-time { font-size: 16px; }
        .hud-progress-bar { width: 40px; }
      }
    `;
    document.head.appendChild(style);
  }

  update(placement, totalRacers, raceTime, speed, progress, racerPositions) {
    this.placeNum.textContent = placement;
    this.placeTotal.textContent = `/${totalRacers}`;

    // Format time as M:SS.s
    const mins = Math.floor(raceTime / 60);
    const secs = Math.floor(raceTime % 60);
    const tenths = Math.floor((raceTime * 10) % 10);
    this.timeEl.textContent = `${mins}:${secs.toString().padStart(2, '0')}.${tenths}`;

    this.speedEl.textContent = `${Math.round(speed * 3.6)} km/h`;

    const pct = Math.round(progress * 100);
    this.progressFill.style.width = `${pct}%`;
    this.progressText.textContent = `${pct}%`;

    // Update placement color
    if (placement <= 3) {
      this.placeNum.style.color = placement === 1 ? '#ffd700' : placement === 2 ? '#c0c0c0' : '#cd7f32';
    } else {
      this.placeNum.style.color = '#4dd8ff';
    }

    // Draw minimap
    this._drawMinimap(racerPositions, progress);
  }

  _drawMinimap(positions, playerProgress) {
    const ctx = this.minimapCtx;
    const w = 80, h = 200;
    ctx.clearRect(0, 0, w, h);

    // Track line
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w / 2, h - 10);
    ctx.lineTo(w / 2, 10);
    ctx.stroke();

    // Finish
    ctx.fillStyle = 'rgba(255,68,0,0.7)';
    ctx.fillRect(w / 2 - 15, 8, 30, 4);

    // Racer dots
    if (positions) {
      for (let i = 0; i < positions.length; i++) {
        const p = positions[i];
        const y = h - 10 - p.progress * (h - 20);
        const isPlayer = p.isPlayer;

        ctx.beginPath();
        ctx.arc(w / 2 + (p.u || 0) * 2, y, isPlayer ? 5 : 3, 0, Math.PI * 2);
        ctx.fillStyle = isPlayer ? '#4dd8ff' : 'rgba(255,255,255,0.5)';
        ctx.fill();

        if (isPlayer) {
          ctx.strokeStyle = 'white';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
    }
  }

  setVisible(visible) {
    this.el.style.display = visible ? 'block' : 'none';
  }

  dispose() {
    this.el.remove();
  }
}
