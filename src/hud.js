import { STORAGE_KEY, STEERING } from './config.js';
import { LEVELS } from './levels.js?v=19';

export function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${String(m).padStart(2, '0')}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}

export function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveProgress(levelId, stars, timeSec, hardcore) {
  try {
    const data = loadProgress();
    const prev = data[levelId] || { stars: 0, bestTime: null, hardcore: false };
    data[levelId] = {
      stars: Math.max(prev.stars, stars),
      bestTime: prev.bestTime === null ? timeSec : Math.min(prev.bestTime, timeSec),
      hardcore: prev.hardcore || hardcore,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return data;
  } catch {
    return {};
  }
}

function sensorBarColor(d) {
  if (d > 2.15) return 'rgba(148, 163, 184, 0.16)';
  if (d > 1.25) return '#22c55e';
  if (d > 0.7) return '#f59e0b';
  if (d > 0.35) return '#f97316';
  return '#ef4444';
}

export class HudManager {
  constructor() {
    this.hud = document.getElementById('hud');
    this.menuScreen = document.getElementById('menu-screen');
    this.winModal = document.getElementById('win-modal');
    this.failModal = document.getElementById('fail-modal');
    this.levelGrid = document.getElementById('level-grid');
    this.truckLevelGrid = document.getElementById('truck-level-grid');
    this.toastEl = document.getElementById('toast');
    this.hitFlash = document.getElementById('hit-flash');
    this.radarCard = document.getElementById('radar-card');
    this.backupPopup = document.getElementById('backup-popup');
    this.sensorBars = document.getElementById('sensor-bars');
    this.advSpeed = document.getElementById('adv-speed');
    this.advGear = document.getElementById('adv-gear');
    this.demoBanner = document.getElementById('demo-banner');
    this.demoStepText = document.getElementById('demo-step-text');
    this.demoBtn = document.getElementById('btn-demo');
    this.steerValEl = document.getElementById('steer-turns-val');
    this.steerFillEl = document.getElementById('steer-bar-fill');

    this._toastTimeout = null;
    this._flashTimeout = null;
    this._sensorBarEls = Array.from(document.querySelectorAll('.s-bar'));
  }

  renderLevelGrid(onPickLevel, onDemo) {
    const progress = loadProgress();
    this.levelGrid.innerHTML = '';
    this.truckLevelGrid.innerHTML = '';
    LEVELS.forEach((lvl) => {
      const p = progress[lvl.id] || { stars: 0, bestTime: null, hardcore: false };
      const starsStr = '★'.repeat(p.stars) + '☆'.repeat(3 - p.stars);
      const btn = document.createElement('button');
      btn.className = 'level-card';
      btn.innerHTML = `
        <div class="lc-top">
          <span class="lc-num">${lvl.series === 'truck' ? lvl.target.label : `LEVEL ${lvl.id}`}</span>
          <span class="lc-diff ${lvl.difficulty === 'Master' ? 'master' : ''}">${lvl.difficulty}</span>
        </div>
        <div class="lc-name">${lvl.name}</div>
        <div class="lc-sub">${lvl.subtitle}</div>
        <div class="lc-meta">
          <span class="lc-stars">${starsStr}</span>
          <span class="lc-best">${p.bestTime !== null ? formatTime(p.bestTime) : `Par ${lvl.parTime}s`}${p.hardcore ? ' · HC' : ''}</span>
        </div>
      `;
      btn.addEventListener('click', () => onPickLevel(lvl.id));
      if (lvl.series === 'truck') {
        const actions = document.createElement('div');
        actions.className = 'truck-level-actions';
        const demo = document.createElement('button');
        demo.type = 'button';
        demo.className = 'demo-launch-btn';
        demo.textContent = '🤖 睇泊車示範';
        demo.setAttribute('aria-label', `${lvl.target.label} 睇泊車示範`);
        demo.addEventListener('click', () => onDemo(lvl.id));
        actions.append(btn, demo);
        this.truckLevelGrid.appendChild(actions);
      } else {
        this.levelGrid.appendChild(btn);
      }
    });
  }

  showMenu() {
    this.menuScreen.classList.remove('hidden');
    this.hud.classList.add('hidden');
    this.winModal.classList.add('hidden');
    this.failModal.classList.add('hidden');
  }

  showGame(level) {
    this.menuScreen.classList.add('hidden');
    this.winModal.classList.add('hidden');
    this.failModal.classList.add('hidden');
    this.hud.classList.remove('hidden');
    document.getElementById('hud-level-num').textContent = `L${level.id}`;
    document.getElementById('hud-level-name').textContent = level.name;
    document.getElementById('hud-hint').textContent = level.hint;
    const truck = level.series === 'truck';
    document.getElementById('crit-fit-label').textContent = truck ? 'Whole Rig In' : '4 Wheels In';
    document.querySelector('.cam-pill[data-cam="glance_back"]').textContent = truck ? 'Ext. Left' : 'Rear';
    document.querySelector('.cam-pill[data-cam="hood"]').textContent = truck ? 'Ext. Right' : 'Hood';
  }

  showToast(msg, durationMs = 2400) {
    this.toastEl.textContent = msg;
    this.toastEl.classList.remove('hidden');
    clearTimeout(this._toastTimeout);
    this._toastTimeout = setTimeout(() => {
      this.toastEl.classList.add('hidden');
    }, durationMs);
  }

  triggerHitFlash() {
    this.hitFlash.classList.add('active');
    clearTimeout(this._flashTimeout);
    this._flashTimeout = setTimeout(() => {
      this.hitFlash.classList.remove('active');
    }, 150);
  }

  updateModes({ isRHD, hardcore, muted }) {
    const rhdBtn = document.getElementById('btn-drive-side');
    rhdBtn.textContent = isRHD ? 'RHD 右軚' : 'LHD 左軚';
    rhdBtn.classList.toggle('active', true);
    rhdBtn.classList.toggle('lhd-on', !isRHD);

    const hcBtn = document.getElementById('btn-hardcore');
    hcBtn.textContent = hardcore ? 'Hardcore' : 'Radar ON';
    hcBtn.classList.toggle('hardcore-on', hardcore);

    const muteBtn = document.getElementById('btn-mute');
    muteBtn.textContent = muted ? '🔇' : '🔊';

    const menuRhdBtn = document.getElementById('menu-rhd-btn');
    const menuLhdBtn = document.getElementById('menu-lhd-btn');
    if (menuRhdBtn) {
      menuRhdBtn.classList.toggle('active', isRHD);
      menuRhdBtn.setAttribute('aria-pressed', String(isRHD));
    }
    if (menuLhdBtn) {
      menuLhdBtn.classList.toggle('active', !isRHD);
      menuLhdBtn.setAttribute('aria-pressed', String(!isRHD));
    }
    const menuHc = document.getElementById('menu-hardcore-toggle');
    if (menuHc) menuHc.checked = hardcore;

    this.radarCard.classList.toggle('hidden', hardcore);
    this.sensorBars.classList.toggle('hidden', hardcore);
  }

  updateFrame(vehicle, evalResult, elapsedSec, cameraMode, hardcore, nowMs) {
    // Timer
    document.getElementById('hud-timer').textContent = formatTime(elapsedSec);

    // ETS2 Route Advisor telemetry
    if (this.advSpeed) {
      this.advSpeed.textContent = `${(Math.abs(vehicle.speed) * 3.6).toFixed(1)} km/h`;
    }
    if (this.advGear) {
      this.advGear.textContent = vehicle.gear;
    }

    // Live steering wheel turn count & degrees indicator (+/- 1.25 turns = +/- 450 deg)
    if (this.steerValEl && this.steerFillEl) {
      const wheelDeg = (vehicle.steerAngle * STEERING.WHEEL_RATIO * 180) / Math.PI; // + = LEFT, - = RIGHT
      const turns = Math.abs(wheelDeg) / 360;
      const absDeg = Math.round(Math.abs(wheelDeg));
      if (absDeg < 5) {
        this.steerValEl.textContent = '直 0.00 圈 · 0°';
        this.steerValEl.className = 'steer-turns-val straight';
      } else if (wheelDeg > 0) {
        const lock = turns >= 1.22 ? '盡 ' : '';
        this.steerValEl.textContent = `◀ 左${lock}${turns.toFixed(2)} 圈 · ${absDeg}°`;
        this.steerValEl.className = turns >= 1.22 ? 'steer-turns-val lock' : 'steer-turns-val turned';
      } else {
        const lock = turns >= 1.22 ? '盡 ' : '';
        this.steerValEl.textContent = `右${lock}${turns.toFixed(2)} 圈 · ${absDeg}° ▶`;
        this.steerValEl.className = turns >= 1.22 ? 'steer-turns-val lock' : 'steer-turns-val turned';
      }
      const norm = Math.max(-1, Math.min(1, vehicle.steerAngle / STEERING.MAX_ANGLE));
      const pct = Math.abs(norm) * 50;
      this.steerFillEl.style.width = `${pct.toFixed(1)}%`;
      this.steerFillEl.style.left = norm >= 0 ? `${(50 - pct).toFixed(1)}%` : '50%';
    }

    // Body integrity
    const fill = document.getElementById('hud-integrity-fill');
    fill.style.width = `${vehicle.integrity}%`;
    fill.style.background =
      vehicle.integrity > 65 ? '#22c55e' : vehicle.integrity > 35 ? '#f59e0b' : '#ef4444';
    document.getElementById('hud-integrity-val').textContent = `${vehicle.integrity}%`;

    // Checklist items
    document.getElementById('crit-wheels').classList.toggle('ok', evalResult.wheelsIn);
    document.getElementById('crit-angle').classList.toggle('ok', evalResult.angleOk);
    document.getElementById('crit-angle-val').textContent = `${evalResult.angleErrorDeg.toFixed(1)}°`;
    document.getElementById('crit-stop').classList.toggle('ok', evalResult.stopped);
    document.getElementById('crit-park').classList.toggle('ok', evalResult.inPark);

    // Backup cam popup in R gear (non-hardcore)
    this.backupPopup.classList.toggle('hidden', hardcore || vehicle.gear !== 'R');

    // Gear button highlight
    document.querySelectorAll('.gear-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.gear === vehicle.gear);
    });

    // Handbrake button
    const hb = document.getElementById('btn-handbrake');
    hb.classList.toggle('active', vehicle.handbrake);
    hb.setAttribute('aria-pressed', String(vehicle.handbrake));

    // Camera mode pills
    document.querySelectorAll('.cam-pill[data-cam]').forEach((b) => {
      b.classList.toggle('active', b.dataset.cam === cameraMode);
    });

    // Blinker indicator pills
    const blinkOn = Math.floor(nowMs / 360) % 2 === 0;
    document.getElementById('btn-sig-left').classList.toggle('blink', vehicle.signal === 'left' && blinkOn);
    document.getElementById('btn-sig-right').classList.toggle('blink', vehicle.signal === 'right' && blinkOn);

    // Ultrasonic color bars
    if (!hardcore && vehicle.sensors && vehicle.sensors.zones) {
      for (let i = 0; i < 8; i++) {
        const el = this._sensorBarEls[i];
        if (el) el.style.background = sensorBarColor(vehicle.sensors.zones[i]);
      }
    }
  }

  updateDemoState(active, caption = '') {
    if (this.demoBanner) {
      this.demoBanner.classList.toggle('hidden', !active);
    }
    if (this.demoStepText && caption) {
      this.demoStepText.textContent = caption;
    }
    if (this.demoBtn) {
      this.demoBtn.textContent = active ? '⏹ Stop Demo' : '🤖 Demo';
      this.demoBtn.classList.toggle('demo-on', active);
    }
  }

  showWin({ level, stars, elapsedSec, angleErrorDeg, collisions, integrity, hardcore, isDemo = false, hasNext }) {
    document.getElementById('win-title').textContent = isDemo ? `${level.name} · 電腦示範完成` : `${level.name} Cleared!`;
    document.getElementById('win-stars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    document.getElementById('win-hardcore-badge').classList.toggle('hidden', !hardcore || isDemo);
    document.getElementById('win-demo-badge').classList.toggle('hidden', !isDemo);
    document.getElementById('win-time').textContent = formatTime(elapsedSec);
    document.getElementById('win-angle').textContent = `${angleErrorDeg.toFixed(1)}°`;
    document.getElementById('win-hits').textContent = String(collisions);
    document.getElementById('win-integrity').textContent = `${integrity}%`;
    document.getElementById('btn-win-next').classList.toggle('hidden', !hasNext);
    this.winModal.classList.remove('hidden');
  }

  showFail() {
    this.failModal.classList.remove('hidden');
  }
}
