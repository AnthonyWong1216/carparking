import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { LEVELS } from './levels.js?v=19';
import { createTextureBundle } from './textures.js';
import { VehiclePhysics, evaluateParking } from './physics.js?v=16';
import { buildLevelScene } from './scene.js?v=7';
import { CockpitRig, getCameraLabel } from './cockpit.js?v=18';
import { MirrorAndBackupSystem } from './mirrors.js?v=17';
import { RadarOverlay } from './radar.js?v=16';
import { TruckRig } from './truck.js?v=18';
import { RIG_CENTER_Z } from './truckConfig.js';
import { SoundEngine } from './audio.js';
import { InputController } from './controls.js?v=7';
import { HudManager, saveProgress } from './hud.js?v=19';
import { AutoParkDemo } from './autopilot.js?v=7';
import { TruckParkingDemo } from './truckDemo.js?v=19';
import { RealisticAssetManager } from './assets.js?v=7';

class GameApp {
  constructor() {
    this.viewport = document.getElementById('viewport');
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.viewport.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.08, 120);

    // Post-processing pipeline (subtle realistic Bloom on headlights, taillights, taxi lamps & garage lights)
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.24,
      0.42,
      0.94
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.textures = createTextureBundle();
    this.assets = new RealisticAssetManager();
    this.vehicle = new VehiclePhysics();
    this.cockpit = new CockpitRig(this.scene, this.camera, this.textures);
    this.truck = new TruckRig(this.scene);
    this.mirrors = new MirrorAndBackupSystem(
      this.renderer,
      this.scene,
      this.cockpit,
      document.getElementById('hud-backup-canvas'),
      document.getElementById('hud-left-mirror-canvas'),
      document.getElementById('hud-right-mirror-canvas')
    );
    this.radar = new RadarOverlay(document.getElementById('radar-canvas'));
    this.audio = new SoundEngine();
    this.hud = new HudManager();
    this.carDemo = new AutoParkDemo();
    this.truckDemo = new TruckParkingDemo();
    this.demo = this.carDemo;
    this._usedDemoThisRun = false;
    this._demoGraceSec = 0;

    this.isRHD = true;
    this.hardcore = false;
    this.currentLevel = LEVELS[0];
    this.levelHandles = null;
    this.phase = 'menu'; // 'menu' | 'playing' | 'won' | 'failed'
    this.elapsedSec = 0;
    this.timerStarted = false;
    this._parkHintShown = false;

    this.controls = new InputController({
      onUserGesture: () => this.audio.unlock(),
      onGear: (g) => {
        if (this.demo.active) this.stopDemo(true);
        this.shiftGear(g);
      },
      onQuickToggleDR: () => {
        if (this.phase !== 'playing') return;
        if (this.demo.active) this.stopDemo(true);
        this.shiftGear(this.vehicle.gear === 'R' ? 'D' : 'R');
      },
      onToggleHandbrake: () => {
        if (this.phase !== 'playing') return;
        if (this.demo.active) this.stopDemo(true);
        this.vehicle.handbrake = !this.vehicle.handbrake;
        this.audio.playGearShift();
        this.hud.showToast(this.vehicle.handbrake ? 'Handbrake ON' : 'Handbrake Released', 1100);
      },
      onSignal: (dir) => {
        this.vehicle.signal = this.vehicle.signal === dir ? 'off' : dir;
        this.vehicle._signalTurnAccum = 0;
      },
      onCycleCamera: () => {
        const mode = this.cockpit.cycleCameraMode();
        this.hud.showToast(`View: ${this.cameraLabel(mode)}`, 1100);
      },
      onSetCamera: (mode) => {
        this.cockpit.setCameraMode(mode);
        this.hud.showToast(`View: ${this.cameraLabel(mode)}`, 900);
      },
      onFreeGlance: (dyaw, dpitch) => {
        this.cockpit.addFreeGlance(dyaw, dpitch);
      },
      onResetGlance: () => {
        this.cockpit.resetFreeGlance();
      },
      onToggleDriveSide: () => this.setDriveSide(!this.isRHD),
      onToggleHardcore: () => this.setHardcore(!this.hardcore),
      onToggleSteerHold: (hold) => {
        this.hud.showToast(hold ? '🔒 鎖軚模式：放手保持軚盤位置' : '↩ 自動回正模式：放手回直軚盤', 1500);
      },
      onReset: () => {
        if (this.phase !== 'menu') this.startLevel(this.currentLevel.id);
      },
    });

    this._bindButtons();
    window.addEventListener('resize', () => this._onResize());

    // Build Level 1 immediately (procedural fallback), then hot-swap in real HDRI, PBR maps & GLB cars once loaded!
    this.loadLevel(1);
    this.assets.loadAll(this.renderer).then(() => {
      this.cockpit.applyRealisticAssets(this.assets);
      this.levelHandles = buildLevelScene(this.scene, this.currentLevel, this.textures, this.renderer, this.assets);
      if (this.phase === 'playing') {
        this.hud.showToast('✨ 高清真車模型與 HDRI 環境光已載入', 1800);
      }
    });
    this.renderLevelMenu();
    this.hud.updateModes({ isRHD: this.isRHD, hardcore: this.hardcore, muted: this.audio.muted });
    this.hud.showMenu();

    // Non-intrusive inspection/debug handle
    window.__parkSim = {
      getState: () => ({
        phase: this.phase,
        levelId: this.currentLevel.id,
        x: this.vehicle.x,
        z: this.vehicle.z,
        theta: this.vehicle.theta,
        trailerTheta: this.vehicle.trailer?.theta ?? null,
        speed: this.vehicle.speed,
        steerAngle: this.vehicle.steerAngle,
        gear: this.vehicle.gear,
        handbrake: this.vehicle.handbrake,
        integrity: this.vehicle.integrity,
        collisions: this.vehicle.collisions,
        isRHD: this.isRHD,
        hardcore: this.hardcore,
        cameraMode: this.cockpit.cameraMode,
        sensors: this.vehicle.sensors,
        eval: evaluateParking(this.vehicle, this.currentLevel.target),
      }),
      startLevel: (id) => this.startLevel(id),
      startDemo: (id) => this.startDemo(id ?? this.currentLevel.id),
      stopDemo: () => this.stopDemo(false),
      shiftGear: (g) => this.shiftGear(g),
      setCamera: (m) => this.cockpit.setCameraMode(m),
      parkAtTarget: () => {
        // Test helper: place car cleanly centered at current level's target
        const t = this.currentLevel.target;
        const c = Math.cos(t.heading);
        const s = Math.sin(t.heading);
        const offset = this.vehicle.trailer ? RIG_CENTER_Z : this.vehicle.spec.CENTER_Z;
        this.vehicle.x = t.x - offset * s;
        this.vehicle.z = t.z - offset * c;
        this.vehicle.theta = t.heading;
        if (this.vehicle.trailer) this.vehicle.trailer.theta = t.heading;
        this.vehicle.speed = 0;
        this.vehicle.steerAngle = 0;
      },
      levels: LEVELS,
    };

    this._lastTime = performance.now();
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  _bindButtons() {
    document.querySelector('.truck-series-link').addEventListener('click', () => {
      const section = document.getElementById('truck-series');
      section.focus({ preventScroll: true });
      section.scrollIntoView({ block: 'start' });
    });
    document.getElementById('btn-menu').addEventListener('click', () => {
      this.audio.unlock();
      this.stopDemo(false);
      this.phase = 'menu';
      this.renderLevelMenu();
      this.hud.showMenu();
    });
    document.getElementById('btn-drive-side').addEventListener('click', () => {
      this.audio.unlock();
      this.setDriveSide(!this.isRHD);
    });
    document.getElementById('btn-hardcore').addEventListener('click', () => {
      this.audio.unlock();
      this.setHardcore(!this.hardcore);
    });
    document.getElementById('btn-mute').addEventListener('click', () => {
      this.audio.unlock();
      this.audio.toggleMute();
      this.hud.updateModes({ isRHD: this.isRHD, hardcore: this.hardcore, muted: this.audio.muted });
    });
    document.getElementById('btn-demo').addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.audio.unlock();
      if (this.demo.active) {
        this.stopDemo(true);
      } else {
        this.startDemo(this.currentLevel.id);
      }
    });
    document.getElementById('btn-reset').addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.audio.unlock();
      this.startLevel(this.currentLevel.id);
    });

    document.getElementById('menu-demo-btn').addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.startDemo(this.currentLevel.series === 'truck' ? 1 : this.currentLevel.id);
    });

    document.getElementById('menu-rhd-btn').addEventListener('click', () => {
      this.setDriveSide(true);
    });
    document.getElementById('menu-lhd-btn').addEventListener('click', () => {
      this.setDriveSide(false);
    });
    document.getElementById('menu-hardcore-toggle').addEventListener('change', (e) => {
      this.setHardcore(e.target.checked);
    });

    document.getElementById('btn-win-next').addEventListener('click', () => {
      const nextId = this.nextLevel?.id;
      if (!nextId) return;
      if (this._usedDemoThisRun) {
        this.startDemo(nextId);
      } else {
        this.startLevel(nextId);
      }
    });
    document.getElementById('btn-win-demo').addEventListener('click', () => {
      this.startDemo(this.currentLevel.id);
    });
    document.getElementById('btn-win-retry').addEventListener('click', () => {
      this.startLevel(this.currentLevel.id);
    });
    document.getElementById('btn-win-menu').addEventListener('click', () => {
      this.phase = 'menu';
      this.renderLevelMenu();
      this.hud.showMenu();
    });

    document.getElementById('btn-fail-retry').addEventListener('click', () => {
      this.startLevel(this.currentLevel.id);
    });
    document.getElementById('btn-fail-menu').addEventListener('click', () => {
      this.phase = 'menu';
      this.renderLevelMenu();
      this.hud.showMenu();
    });
  }

  renderLevelMenu() {
    this.hud.renderLevelGrid((id) => this.startLevel(id), (id) => this.startDemo(id));
  }

  setDriveSide(isRHD) {
    this.isRHD = Boolean(isRHD);
    this.cockpit.setDriveSide(this.isRHD);
    this.hud.updateModes({ isRHD: this.isRHD, hardcore: this.hardcore, muted: this.audio.muted });
    if (this.phase === 'playing') {
      this.hud.showToast(this.isRHD ? '英式右軚 · RHD (UK/HK)' : '歐式左軚 · LHD (EU)', 1400);
    }
  }

  setHardcore(hc) {
    this.hardcore = Boolean(hc);
    this.hud.updateModes({ isRHD: this.isRHD, hardcore: this.hardcore, muted: this.audio.muted });
    if (this.phase === 'playing') {
      this.hud.showToast(this.hardcore ? 'Hardcore Mode: Radar & Guides OFF' : 'Assist Mode: Radar & Guides ON', 1500);
    }
  }

  loadLevel(levelId) {
    const lvl = LEVELS.find((l) => l.id === levelId) || LEVELS[0];
    this.currentLevel = lvl;
    this.levelHandles = buildLevelScene(
      this.scene,
      lvl,
      this.textures,
      this.renderer,
      this.assets.ready ? this.assets : null
    );
    const isTruck = lvl.series === 'truck';
    this.vehicle.reset(lvl.spawn, isTruck);
    this.cockpit.setTruckView(isTruck);
    this.truck.setActive(isTruck);
    this.demo = isTruck ? this.truckDemo : this.carDemo;
    this.mirrors.invalidateSideViews();
    this.cockpit.setCameraMode('cockpit');
    this.cockpit._snapCameraNext = true;
    this.elapsedSec = 0;
    this.timerStarted = false;
    this._parkHintShown = false;
  }

  startLevel(levelId) {
    this.audio.unlock();
    this.demo.stop();
    this._usedDemoThisRun = false;
    this.loadLevel(levelId);
    this.phase = 'playing';
    this.hud.showGame(this.currentLevel);
    this.hud.updateModes({ isRHD: this.isRHD, hardcore: this.hardcore, muted: this.audio.muted });
    this.hud.updateDemoState(false);
    this.hud.showToast(`Level ${this.currentLevel.id}: Shift to D or R to begin`, 2600);
  }

  startDemo(levelId) {
    this.audio.unlock();
    this.controls.clearInput();
    this.demo.stop();
    this.loadLevel(levelId);
    this.phase = 'playing';
    this._usedDemoThisRun = true;
    this._demoGraceSec = 0.45;
    const truck = this.currentLevel.series === 'truck';
    this.demo.start(truck ? this.currentLevel : this.currentLevel.id);
    this.hud.showGame(this.currentLevel);
    this.hud.updateModes({ isRHD: this.isRHD, hardcore: this.hardcore, muted: this.audio.muted });
    this.hud.updateDemoState(true, this.demo.caption);
    this.hud.showToast(`🤖 Level ${this.currentLevel.id} 電腦自動泊車示範`, 2000);
  }

  stopDemo(showToast = false) {
    if (!this.demo.active) return;
    this.demo.stop();
    this.hud.updateDemoState(false);
    if (showToast) {
      this.hud.showToast('已切換回手動駕駛', 1400);
    }
  }

  shiftGear(gear) {
    if (this.phase !== 'playing') return;
    const res = this.vehicle.setGear(gear);
    if (!res.ok && res.reason) {
      this.hud.showToast(res.reason, 1800);
      return;
    }
    this.audio.playGearShift();
    if (gear === 'D' || gear === 'R') {
      this.timerStarted = true;
    }
  }

  _computeStars(evalResult) {
    if (this.vehicle.collisions === 0 && this.elapsedSec <= this.currentLevel.parTime && evalResult.angleErrorDeg <= 5.5) {
      return 3;
    }
    if (this.vehicle.collisions <= 2 && this.vehicle.integrity >= 70) {
      return 2;
    }
    return 1;
  }

  get nextLevel() {
    return LEVELS.find((level) => level.id === this.currentLevel.id + 1 && level.series === this.currentLevel.series);
  }

  cameraLabel(mode) {
    if (this.vehicle.trailer) {
      if (mode === 'hood') return 'Exterior Right';
      if (mode === 'glance_back') return 'Exterior Left';
    }
    return getCameraLabel(mode);
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
  }

  _loop(nowMs) {
    requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this._lastTime) / 1000));
    this._lastTime = nowMs;

    const input = this.controls.sample();
    this.cockpit.holdGlance = this.phase === 'playing' ? input.holdGlance : 0;

    if (this.phase === 'playing') {
      if (this.timerStarted) {
        this.elapsedSec += dt;
      }

      // Any manual driving input cancels AI Demo immediately so the player can take over seamlessly
      let driveInput = {
        steer: input.steer,
        directSteer: input.directSteer,
        steerTarget: input.steerTarget,
        steerHold: input.steerHold,
        throttle: input.throttle,
        brake: input.brake,
      };
      if (this.demo.active) {
        if (this._demoGraceSec > 0) this._demoGraceSec -= dt;
        const userTakingOver =
          this._demoGraceSec <= 0 &&
          (Math.abs(input.steer) > 0.05 ||
            input.directSteer !== null ||
            input.steerTarget !== null ||
            input.throttle > 0.05 ||
            input.brake > 0.05);
        if (userTakingOver) {
          this.stopDemo(true);
        } else {
          driveInput = {
            ...this.demo.step(dt, this.vehicle, (g) => this.shiftGear(g)),
            steerTarget: null,
            steerHold: true,
          };
          this.hud.updateDemoState(this.demo.active, this.demo.caption);
          if (this.demo.failed) this.hud.showToast('示範未能完成 · 撳 Demo 再試', 2400);
        }
      }

      const events = this.vehicle.step(dt, driveInput, this.currentLevel.obstacles);

      events.forEach((ev) => {
        if (ev.type === 'jackknife') this.hud.showToast('拖卡角度太大 · 掛 D 拉直再倒車', 1800);
        if (ev.type === 'collision') {
          this.audio.playCollision(ev.intensity, ev.isCurb);
          this.hud.triggerHitFlash();
          this.hud.showToast(ev.isCurb ? 'Curb bump! Watch your line' : `Bump! -${ev.damage}% body`, 1200);
          if (ev.integrity <= 0) {
            this.phase = 'failed';
            this.hud.showFail();
          }
        }
      });

      this.controls.syncWheelGraphic(this.vehicle.steerAngle);
    }

    const evalResult = evaluateParking(this.vehicle, this.currentLevel.target);

    if (this.phase === 'playing') {
      if (evalResult.won) {
        this.phase = 'won';
        const isDemo = this._usedDemoThisRun;
        this.demo.stop();
        this.hud.updateDemoState(false);
        const stars = this._computeStars(evalResult);
        if (!isDemo) {
          saveProgress(this.currentLevel.id, stars, this.elapsedSec, this.hardcore);
        }
        this.audio.playWinChime();
        this.hud.showWin({
          level: this.currentLevel,
          stars,
          elapsedSec: this.elapsedSec,
          angleErrorDeg: evalResult.angleErrorDeg,
          collisions: this.vehicle.collisions,
          integrity: this.vehicle.integrity,
          hardcore: this.hardcore,
          isDemo,
          hasNext: Boolean(this.nextLevel),
        });
      } else if (evalResult.allReadyToPark && !this._parkHintShown) {
        this._parkHintShown = true;
        this.hud.showToast('Perfect position! Shift to P to finish', 2800);
      } else if (!evalResult.allReadyToPark) {
        this._parkHintShown = false;
      }
    }

    // Update target bay visuals
    if (this.levelHandles) {
      this.levelHandles.updateTargetVisual(evalResult, nowMs * 0.001);
    }

    // Update cockpit, cluster, camera rig
    this.cockpit.update(dt, this.vehicle, nowMs);
    if (this.vehicle.trailer) this.truck.update(this.vehicle, !this.cockpit.carGroup.visible);

    // Render live mirrors & backup camera (with dynamic Ackermann lines)
    this.mirrors.render(this.vehicle, this.hardcore, this.currentLevel.name, this.phase === 'playing');

    // Render primary first-person cockpit view with realistic Bloom & ACES output pass
    this.composer.render();

    // Render radar & update HUD
    if (this.phase === 'playing') {
      if (!this.hardcore) {
        this.radar.render(this.vehicle, this.currentLevel, evalResult);
      }
      this.hud.updateFrame(this.vehicle, evalResult, this.elapsedSec, this.cockpit.cameraMode, this.hardcore, nowMs);
    }

    // Update Web Audio engine, blinkers, parking sensor beep cadence
    this.audio.update(dt, {
      active: this.phase === 'playing',
      rpm: this.vehicle.rpm,
      gear: this.vehicle.gear,
      signal: this.vehicle.signal,
      sensors: this.vehicle.sensors,
    });
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new GameApp();
});
