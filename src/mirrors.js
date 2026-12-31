import * as THREE from 'three';
import { VEHICLE, localToWorld } from './config.js';
import { TRAILER } from './truckConfig.js';

function createMirrorTarget(w, h) {
  const rt = new THREE.WebGLRenderTarget(w, h, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
  });
  // Horizontal flip so mirror behaves like a real reflective surface
  rt.texture.wrapS = THREE.RepeatWrapping;
  rt.texture.repeat.x = -1;
  rt.texture.offset.x = 1;
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  return rt;
}

const SIDE_MIRROR_W = 480;
const SIDE_MIRROR_H = 300;

export class MirrorAndBackupSystem {
  constructor(renderer, scene, cockpit, hudBackupCanvas, hudLeftMirrorCanvas = null, hudRightMirrorCanvas = null) {
    this.renderer = renderer;
    this.scene = scene;
    this.cockpit = cockpit;
    this.hudBackupCanvas = hudBackupCanvas;
    this.hudBackupCtx = hudBackupCanvas ? hudBackupCanvas.getContext('2d') : null;
    this.hudLeftMirrorCanvas = hudLeftMirrorCanvas;
    this.hudLeftMirrorCtx = hudLeftMirrorCanvas ? hudLeftMirrorCanvas.getContext('2d') : null;
    this.hudRightMirrorCanvas = hudRightMirrorCanvas;
    this.hudRightMirrorCtx = hudRightMirrorCanvas ? hudRightMirrorCanvas.getContext('2d') : null;

    this.centerRT = createMirrorTarget(360, 128);
    this.leftRT = createMirrorTarget(SIDE_MIRROR_W, SIDE_MIRROR_H);
    this.rightRT = createMirrorTarget(SIDE_MIRROR_W, SIDE_MIRROR_H);
    this.backupRT = new THREE.WebGLRenderTarget(384, 232, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
    });
    this.backupRT.texture.colorSpace = THREE.SRGBColorSpace;

    // 2D compositor canvas for the dashboard backup screen (camera feed + dynamic Ackermann lines)
    this.dashCanvas = document.createElement('canvas');
    this.dashCanvas.width = 384;
    this.dashCanvas.height = 232;
    this.dashCtx = this.dashCanvas.getContext('2d');
    this.dashTex = new THREE.CanvasTexture(this.dashCanvas);
    this.dashTex.colorSpace = THREE.SRGBColorSpace;

    // Reusable pixel buffers to read WebGLRenderTargets onto 2D canvases
    this._readBuf = new Uint8Array(384 * 232 * 4);
    this._imgData = this.dashCtx.createImageData(384, 232);
    this._sideReadBuf = new Uint8Array(SIDE_MIRROR_W * SIDE_MIRROR_H * 4);
    this._sideCanvas = document.createElement('canvas');
    this._sideCanvas.width = SIDE_MIRROR_W;
    this._sideCanvas.height = SIDE_MIRROR_H;
    this._sideCtx = this._sideCanvas.getContext('2d');
    this._sideImgData = this._sideCtx.createImageData(SIDE_MIRROR_W, SIDE_MIRROR_H);
    this._wasHudVisible = false;

    // Sub-cameras (side mirrors use wider FOV & downward tilt to show rear wheels and bay lines)
    this.centerCam = new THREE.PerspectiveCamera(44, 360 / 128, 0.2, 65);
    this.leftCam = new THREE.PerspectiveCamera(58, SIDE_MIRROR_W / SIDE_MIRROR_H, 0.12, 55);
    this.rightCam = new THREE.PerspectiveCamera(58, SIDE_MIRROR_W / SIDE_MIRROR_H, 0.12, 55);
    this.backupCam = new THREE.PerspectiveCamera(78, 384 / 232, 0.15, 45);

    this.cockpit.setMirrorTextures({
      center: this.centerRT.texture,
      left: this.leftRT.texture,
      right: this.rightRT.texture,
      backup: this.dashTex,
    });

    // Optional 3D ground reversing trajectory ribbons (hidden in Hardcore mode)
    this._initGroundGuides();
    this._frameCount = 0;
  }

  _initGroundGuides() {
    this.guideGroup = new THREE.Group();
    this.guideGroup.name = '__reverseGuides';

    const makeLine = (color) => {
      const geo = new THREE.BufferGeometry();
      const positions = new Float32Array(26 * 3);
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 });
      return new THREE.Line(geo, mat);
    };

    this.guideLeft = makeLine('#facc15');
    this.guideRight = makeLine('#facc15');
    this.guideGroup.add(this.guideLeft, this.guideRight);
    this.scene.add(this.guideGroup);
  }

  _placeLocalCamera(cam, vehicle, lx, ly, lz, lookLx, lookLy, lookLz) {
    const p = localToWorld(vehicle.x, vehicle.z, vehicle.theta, lx, lz);
    const t = localToWorld(vehicle.x, vehicle.z, vehicle.theta, lookLx, lookLz);
    cam.position.set(p.x, ly, p.z);
    cam.lookAt(t.x, lookLy, t.z);
  }

  _blitMirroredRT(rt, targetCanvas, targetCtx) {
    if (!targetCanvas || !targetCtx) return;
    const W = SIDE_MIRROR_W;
    const H = SIDE_MIRROR_H;
    this.renderer.readRenderTargetPixels(rt, 0, 0, W, H, this._sideReadBuf);
    const dst = this._sideImgData.data;
    const src = this._sideReadBuf;
    for (let y = 0; y < H; y++) {
      const sy = H - 1 - y;
      for (let x = 0; x < W; x++) {
        const sx = W - 1 - x; // flip horizontally like real mirror
        const si = (sy * W + sx) * 4;
        const di = (y * W + x) * 4;
        dst[di] = src[si];
        dst[di + 1] = src[si + 1];
        dst[di + 2] = src[si + 2];
        dst[di + 3] = 255;
      }
    }
    this._sideCtx.putImageData(this._sideImgData, 0, 0);
    targetCtx.drawImage(this._sideCanvas, 0, 0, targetCanvas.width, targetCanvas.height);
  }

  invalidateSideViews() { this._wasHudVisible = false; }

  render(vehicle, hardcoreMode, levelName = '', showHudMirrors = true) {
    this._frameCount += 1;
    const prevRT = this.renderer.getRenderTarget();
    const prevShadowAuto = this.renderer.shadowMap.autoUpdate;
    this.renderer.shadowMap.autoUpdate = false;

    const wasInteriorVisible = this.cockpit.interiorGroup.visible;
    this.cockpit.setInteriorVisible(false);

    // Hide reverse guide lines while rendering rearview mirror for cleaner reflection
    this.guideGroup.visible = !vehicle.trailer && !hardcoreMode && vehicle.gear === 'R';

    const forceBothSideBlit = showHudMirrors && (!this._wasHudVisible || this._frameCount < 3);
    this._wasHudVisible = showHudMirrors;

    // Update mirror cameras
    if (vehicle.trailer) {
      this._placeTrailerCamera(this.centerCam, vehicle);
      this.renderer.setRenderTarget(this.centerRT);
      this.renderer.render(this.scene, this.centerCam);
    } else {
      // The center camera is inside the car: skip the player's shell for this pass only.
      this._placeLocalCamera(this.centerCam, vehicle, 0, 1.36, -0.35, 0, 1.05, 16);
      const exterior = this.cockpit.exteriorGroup;
      const wasExteriorVisible = exterior.visible;
      exterior.visible = false;
      this.renderer.setRenderTarget(this.centerRT);
      this.renderer.render(this.scene, this.centerCam);
      exterior.visible = wasExteriorVisible;
    }

    // Share each rear-facing camera between its shaped glass and F2 canvas.
    // The glass is inside interiorGroup, already hidden to prevent texture feedback.
    if ((wasInteriorVisible || showHudMirrors) && (forceBothSideBlit || this._frameCount % 2 === 0)) {
      this._placeWingCamera(this.leftCam, vehicle, -1);
      this.renderer.setRenderTarget(this.leftRT);
      this.renderer.render(this.scene, this.leftCam);
      if (showHudMirrors) this._blitMirroredRT(this.leftRT, this.hudLeftMirrorCanvas, this.hudLeftMirrorCtx);
    }

    if ((wasInteriorVisible || showHudMirrors) && (forceBothSideBlit || this._frameCount % 2 === 1)) {
      this._placeWingCamera(this.rightCam, vehicle, 1);
      this.renderer.setRenderTarget(this.rightRT);
      this.renderer.render(this.scene, this.rightCam);
      if (showHudMirrors) this._blitMirroredRT(this.rightRT, this.hudRightMirrorCanvas, this.hudRightMirrorCtx);
    }

    // Restore interior visibility
    this.cockpit.setInteriorVisible(wasInteriorVisible);

    // Backup camera + dynamic curved Ackermann reversing guidelines
    if (vehicle.gear === 'R') {
      if (vehicle.trailer) {
        this._placeTrailerCamera(this.backupCam, vehicle);
      } else {
        this._placeLocalCamera(this.backupCam, vehicle, 0, 0.88, VEHICLE.REAR_Z + 0.04, 0, 0.08, VEHICLE.REAR_Z + 3.4);
      }
      this.renderer.setRenderTarget(this.backupRT);
      this.renderer.render(this.scene, this.backupCam);

      // Copy pixels (WebGL readRenderTargetPixels is upside-down + mirrored horizontally for natural rear view)
      if (this._frameCount % 2 === 0 || this._frameCount < 3) {
        this.renderer.readRenderTargetPixels(this.backupRT, 0, 0, 384, 232, this._readBuf);
        const dst = this._imgData.data;
        const src = this._readBuf;
        const W = 384;
        const H = 232;
        for (let y = 0; y < H; y++) {
          const sy = H - 1 - y;
          for (let x = 0; x < W; x++) {
            const sx = W - 1 - x; // flip horizontally like real backup cam
            const si = (sy * W + sx) * 4;
            const di = (y * W + x) * 4;
            dst[di] = src[si];
            dst[di + 1] = src[si + 1];
            dst[di + 2] = src[si + 2];
            dst[di + 3] = 255;
          }
        }
        this.dashCtx.putImageData(this._imgData, 0, 0);
        if (!vehicle.trailer) this._drawReverseGuidelines(this.dashCtx, 384, 232, vehicle, hardcoreMode);
        this.dashTex.needsUpdate = true;

        if (this.hudBackupCtx && !hardcoreMode) {
          this.hudBackupCtx.drawImage(this.dashCanvas, 0, 0, this.hudBackupCanvas.width, this.hudBackupCanvas.height);
        }
      }
      if (!vehicle.trailer) this._updateGroundGuides(vehicle);
    } else {
      // Idle infotainment display on center dashboard screen
      if (this._frameCount % 15 === 1) {
        this._drawIdleInfotainment(this.dashCtx, 384, 232, vehicle, levelName);
        this.dashTex.needsUpdate = true;
      }
      this.guideGroup.visible = false;
    }

    this.renderer.setRenderTarget(prevRT);
    this.renderer.shadowMap.autoUpdate = prevShadowAuto;
  }

  _placeWingCamera(camera, vehicle, side) {
    if (vehicle.trailer) {
      this._placeLocalCamera(camera, vehicle, side * 1.6, 2.54, -4.02, side * 2.25, 0.35, 8);
    } else {
      this._placeLocalCamera(camera, vehicle, side * 1.08, 1.05, -2.02, side * 2.28, -0.15, 4);
    }
  }

  _placeTrailerCamera(camera, vehicle) {
    const rear = { x: vehicle.x, z: vehicle.z, theta: vehicle.trailer.theta };
    this._placeLocalCamera(camera, rear, 0, 1.22, TRAILER.REAR_Z + 0.12, 0, 0.12, TRAILER.REAR_Z + 4);
  }

  _drawIdleInfotainment(ctx, w, h, vehicle, levelName) {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#0f172a');
    g.addColorStop(1, '#1e293b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.3)';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 20px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('APEXPARK OS', 28, 46);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 26px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText(levelName || 'Ready to Park', 28, 92);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 18px ui-monospace, monospace';
    ctx.fillText(`GEAR: ${vehicle.gear}   •   CAM: AUTO REAR`, 28, 134);

    // Subtle steering angle bar
    const norm = vehicle.steerAngle / 0.628;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(28, 166, w - 56, 16);
    ctx.fillStyle = '#22c55e';
    const mid = w / 2;
    ctx.fillRect(mid, 166, norm * ((w - 56) / 2), 16);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(mid - 2, 162, 4, 24);
  }

  _drawReverseGuidelines(ctx, w, h, vehicle, hardcoreMode) {
    // Fixed static distance zones (red 0.5m / amber 1.2m / green 2.2m)
    const projectRear = (lx, lz) => {
      // Approximate perspective projection onto backup camera image plane
      const zRel = lz - (VEHICLE.REAR_Z + 0.04); // distance behind bumper
      const depth = Math.max(0.45, zRel);
      const xScreen = w * 0.5 + (lx / (depth * 1.15)) * (w * 0.52);
      const yScreen = h * 0.30 + (1.0 / depth) * (h * 0.72);
      return { x: xScreen, y: Math.min(h - 4, Math.max(24, yScreen)) };
    };

    const drawStaticZone = (dist, color) => {
      const z = VEHICLE.REAR_Z + dist;
      const pL = projectRear(-VEHICLE.HALF_WIDTH, z);
      const pR = projectRear(VEHICLE.HALF_WIDTH, z);
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(pL.x, pL.y);
      ctx.lineTo(pR.x, pR.y);
      ctx.stroke();
    };

    drawStaticZone(0.65, 'rgba(239, 68, 68, 0.88)');
    drawStaticZone(1.35, 'rgba(245, 158, 11, 0.85)');
    drawStaticZone(2.35, 'rgba(34, 197, 94, 0.82)');

    // Dynamic curved Ackermann path lines predicted from current steerAngle
    const steer = vehicle.steerAngle;
    const drawCurve = (sideX, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      const steps = 22;
      for (let i = 0; i <= steps; i++) {
        const s = (i / steps) * 3.0; // 3m arc backward
        const ds = -s;
        let lx = sideX;
        let lz = VEHICLE.REAR_Z + s;
        if (Math.abs(steer) > 0.015) {
          const R = VEHICLE.WHEELBASE / Math.tan(steer);
          const dTheta = ds / R;
          const rx = -R * (1 - Math.cos(dTheta));
          const rz = -R * Math.sin(dTheta);
          // Transform bumper corner offset around rotated rear axle
          const c = Math.cos(dTheta);
          const sn = Math.sin(dTheta);
          lx = rx + sideX * c + VEHICLE.REAR_Z * sn;
          lz = rz - sideX * sn + VEHICLE.REAR_Z * c;
        }
        const pt = projectRear(lx, lz);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
    };

    if (!hardcoreMode) {
      drawCurve(-VEHICLE.HALF_WIDTH, 'rgba(250, 204, 21, 0.92)');
      drawCurve(VEHICLE.HALF_WIDTH, 'rgba(250, 204, 21, 0.92)');
    }

    // Distance pill at top
    const minRear = vehicle.sensors ? vehicle.sensors.rearMin : 2.5;
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(8, 8, 128, 28);
    ctx.fillStyle = minRear < 0.4 ? '#ef4444' : minRear < 0.9 ? '#f59e0b' : '#22c55e';
    ctx.font = 'bold 16px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`REAR ${minRear >= 2.45 ? '>2.4' : minRear.toFixed(2)}m`, 16, 27);
  }

  _updateGroundGuides(vehicle) {
    const steer = vehicle.steerAngle;
    const writeLine = (line, sideX) => {
      const arr = line.geometry.attributes.position.array;
      const steps = 25;
      for (let i = 0; i <= steps; i++) {
        const s = (i / steps) * 2.8;
        const ds = -s;
        let lx = sideX;
        let lz = VEHICLE.REAR_Z + s;
        if (Math.abs(steer) > 0.015) {
          const R = VEHICLE.WHEELBASE / Math.tan(steer);
          const dTheta = ds / R;
          const rx = -R * (1 - Math.cos(dTheta));
          const rz = -R * Math.sin(dTheta);
          const c = Math.cos(dTheta);
          const sn = Math.sin(dTheta);
          lx = rx + sideX * c + VEHICLE.REAR_Z * sn;
          lz = rz - sideX * sn + VEHICLE.REAR_Z * c;
        }
        const wp = localToWorld(vehicle.x, vehicle.z, vehicle.theta, lx, lz);
        arr[i * 3] = wp.x;
        arr[i * 3 + 1] = 0.032;
        arr[i * 3 + 2] = wp.z;
      }
      line.geometry.attributes.position.needsUpdate = true;
    };
    writeLine(this.guideLeft, -VEHICLE.HALF_WIDTH);
    writeLine(this.guideRight, VEHICLE.HALF_WIDTH);
  }
}
