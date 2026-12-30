import * as THREE from 'three';
import { STEERING, lerp, clamp } from './config.js';
import { DashboardCluster } from './textures.js';

export const CAMERA_MODES = ['cockpit', 'glance_left', 'glance_right', 'glance_back', 'hood'];

const CAMERA_LABELS = {
  cockpit: 'Cockpit',
  glance_left: 'Left Glance',
  glance_right: 'Right Glance',
  glance_back: 'Rear Check',
  hood: 'Hood Cam',
};

export function getCameraLabel(mode) {
  return CAMERA_LABELS[mode] || 'Cockpit';
}

export class CockpitRig {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.isRHD = true;
    this.cameraMode = 'cockpit';
    this.freeYaw = 0;
    this.freePitch = 0;
    this.holdGlance = 0; // -1 left, +1 right, 0 none

    this.carGroup = new THREE.Group();
    this.carGroup.name = '__playerCar';
    scene.add(this.carGroup);

    // Interior group is hidden during mirror & rear camera passes
    this.interiorGroup = new THREE.Group();
    this.carGroup.add(this.interiorGroup);

    // Exterior group is visible from driver seat (hood) AND in wing mirrors (rear flanks)
    this.exteriorGroup = new THREE.Group();
    this.carGroup.add(this.exteriorGroup);

    this.cluster = new DashboardCluster();
    this._buildExteriorShell();
    this._buildInterior();
    this._buildCameraPlaceholder();

    this.setDriveSide(true);
    this._smoothPos = new THREE.Vector3();
    this._smoothLookYaw = 0;
    this._smoothLookPitch = 0;
    this._smoothFov = 72;
    this._snapCameraNext = true;
  }

  _buildExteriorShell() {
    const paintMat = new THREE.MeshStandardMaterial({
      color: '#1e3a5f',
      roughness: 0.28,
      metalness: 0.55,
    });
    const darkTrim = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.72 });

    // Sculpted front hood visible out the windshield for corner spatial reference
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.16, 1.36), paintMat);
    hood.position.set(0, 0.80, -2.84);
    hood.rotation.x = 0.065;
    this.exteriorGroup.add(hood);

    // Subtle hood crease ridges so driver can line up bay lines accurately
    [-0.56, 0.56].forEach((rx) => {
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.025, 1.24), paintMat);
      ridge.position.set(rx, 0.885, -2.82);
      ridge.rotation.x = 0.065;
      this.exteriorGroup.add(ridge);
    });

    // Subtle black windshield wipers resting along cowl
    const wiperMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.6 });
    [-0.36, 0.24].forEach((wx) => {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.018, 0.022), wiperMat);
      w.position.set(wx, 0.905, -2.18);
      w.rotation.y = 0.07;
      this.exteriorGroup.add(w);
    });

    // Front fender corners visible at extreme hood edges
    [-0.86, 0.86].forEach((fx) => {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 1.34), paintMat);
      f.position.set(fx, 0.77, -2.85);
      f.rotation.x = 0.06;
      this.exteriorGroup.add(f);
    });

    // Rear flank / body sides visible in the left & right wing mirrors for bay-line judging
    [-0.87, 0.87].forEach((sx) => {
      const flank = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.44, 2.75), paintMat);
      flank.position.set(sx, 0.68, -0.58);
      this.exteriorGroup.add(flank);

      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.16), darkTrim);
      handle.position.set(sx + Math.sign(sx) * 0.04, 0.84, -0.95);
      this.exteriorGroup.add(handle);
    });
  }

  _buildInterior() {
    const dashMat = new THREE.MeshStandardMaterial({ color: '#1b1f26', roughness: 0.86, metalness: 0.05 });
    const dashUpperMat = new THREE.MeshStandardMaterial({ color: '#12151a', roughness: 0.92, metalness: 0.04 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.35, metalness: 0.65 });
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#272c35', roughness: 0.9 });
    const housingMat = new THREE.MeshStandardMaterial({ color: '#0f1318', roughness: 0.52, metalness: 0.25 });

    // Lower dashboard body
    const dashLower = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.42, 0.52), dashMat);
    dashLower.position.set(0, 0.66, -1.98);
    this.interiorGroup.add(dashLower);

    // Upper anti-glare dash cowl
    const dashTop = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.10, 0.58), dashUpperMat);
    dashTop.position.set(0, 0.875, -2.01);
    dashTop.rotation.x = 0.05;
    this.interiorGroup.add(dashTop);

    // Subtle brushed metallic horizontal accent bar
    const accent = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.022, 0.02), trimMat);
    accent.position.set(0, 0.77, -1.715);
    this.interiorGroup.add(accent);

    // Center console between front seats + P/R/N/D gear shifter
    const consoleBase = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.30, 1.05), dashMat);
    consoleBase.position.set(0, 0.44, -1.32);
    this.interiorGroup.add(consoleBase);

    const shifterPlate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.34), trimMat);
    shifterPlate.position.set(0, 0.60, -1.44);
    this.interiorGroup.add(shifterPlate);

    this.shifterLever = new THREE.Group();
    this.shifterLever.position.set(0, 0.61, -1.44);
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.14, 10), trimMat);
    stalk.position.y = 0.07;
    this.shifterLever.add(stalk);
    const knob = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.04, 0.075), housingMat);
    knob.position.y = 0.15;
    this.shifterLever.add(knob);
    this.interiorGroup.add(this.shifterLever);

    // Center infotainment screen (displays live backup camera & curved reversing guidelines in R)
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.25, 0.03), housingMat);
    bezel.position.set(0, 0.905, -1.83);
    bezel.rotation.x = -0.14;
    this.interiorGroup.add(bezel);

    this.backupScreenMat = new THREE.MeshBasicMaterial({
      color: '#111827',
      toneMapped: false,
    });
    this.backupScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.355, 0.215), this.backupScreenMat);
    this.backupScreen.position.set(0, 0.905, -1.812);
    this.backupScreen.rotation.x = -0.14;
    this.interiorGroup.add(this.backupScreen);

    // Driver-side movable rig (binnacle + steering column + steering wheel) — mirrors for RHD/LHD
    this.driverPod = new THREE.Group();
    this.interiorGroup.add(this.driverPod);

    const binnacleHood = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.24), dashUpperMat);
    binnacleHood.position.set(0, 0.975, -1.94);
    this.driverPod.add(binnacleHood);

    // Live CanvasTexture instrument cluster
    this.clusterMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.125),
      new THREE.MeshBasicMaterial({ map: this.cluster.texture, toneMapped: false })
    );
    this.clusterMesh.position.set(0, 0.945, -1.825);
    this.clusterMesh.rotation.x = -0.12;
    this.driverPod.add(this.clusterMesh);

    // Steering column
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.36, 12), housingMat);
    col.rotation.x = Math.PI / 2 - 0.34;
    col.position.set(0, 0.78, -1.70);
    this.driverPod.add(col);

    // Rotating Steering Wheel
    this.steeringWheel = new THREE.Group();
    this.steeringWheel.position.set(0, 0.81, -1.53);
    this.steeringWheel.rotation.x = -0.34;

    const rimMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.48, metalness: 0.15 });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.021, 14, 36), rimMat);
    this.steeringWheel.add(rim);

    // Red 12-o'clock centering stripe
    const stripeMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
    const topStripe = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.0225, 10, 8, 0.16), stripeMat);
    topStripe.rotation.z = Math.PI * 0.5 - 0.08;
    this.steeringWheel.add(topStripe);

    // Hub + 3 spokes
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.066, 0.048, 18), housingMat);
    hub.rotation.x = Math.PI / 2;
    this.steeringWheel.add(hub);

    const emblem = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.004, 8, 18), trimMat);
    emblem.position.z = 0.026;
    this.steeringWheel.add(emblem);

    [Math.PI, 0, -Math.PI / 2].forEach((ang) => {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.032, 0.024), trimMat);
      spoke.position.set(Math.cos(ang) * 0.095, Math.sin(ang) * 0.095, 0);
      spoke.rotation.z = ang;
      this.steeringWheel.add(spoke);
    });

    this.driverPod.add(this.steeringWheel);

    // Left & Right A-pillars + upper windshield header + roof
    [-1, 1].forEach((side) => {
      const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.68, 0.09), pillarMat);
      aPillar.position.set(side * 0.86, 1.18, -2.04);
      aPillar.rotation.x = 0.42;
      aPillar.rotation.z = side * 0.14;
      this.interiorGroup.add(aPillar);

      // Door top windowsill edge so glancing left/right feels grounded inside the car
      const doorSill = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.24, 1.78), dashMat);
      doorSill.position.set(side * 0.90, 0.78, -1.22);
      this.interiorGroup.add(doorSill);
    });

    // Subtle windshield header bar & visors
    const header = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.08, 0.18), pillarMat);
    header.position.set(0, 1.495, -1.86);
    this.interiorGroup.add(header);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.05, 1.85), pillarMat);
    roof.position.set(0, 1.525, -0.96);
    this.interiorGroup.add(roof);

    // Mirror stem + framed 3D planes (textures injected by MirrorSystem)
    // 1. Center Interior Rearview Mirror
    const rvStem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.11, 6), housingMat);
    rvStem.position.set(0, 1.44, -1.96);
    this.interiorGroup.add(rvStem);

    const rvFrame = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.125, 0.025), housingMat);
    rvFrame.position.set(0, 1.385, -1.96);
    this.interiorGroup.add(rvFrame);

    this.rearviewMat = new THREE.MeshBasicMaterial({ color: '#111827', toneMapped: false });
    this.rearviewMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.355, 0.102), this.rearviewMat);
    this.rearviewMesh.position.set(0, 1.385, -1.946);
    this.interiorGroup.add(this.rearviewMesh);

    // 2. Left Wing Mirror (positioned cleanly inside forward driver FOV)
    this.leftMirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.165, 0.045), housingMat);
    this.leftMirrorHousing.position.set(-0.98, 1.03, -2.14);
    this.leftMirrorHousing.rotation.y = 0.24;
    this.interiorGroup.add(this.leftMirrorHousing);

    this.leftMirrorMat = new THREE.MeshBasicMaterial({ color: '#111827', toneMapped: false });
    this.leftMirrorMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.252, 0.14), this.leftMirrorMat);
    this.leftMirrorMesh.position.set(0, 0, 0.024);
    this.leftMirrorHousing.add(this.leftMirrorMesh);

    // 3. Right Wing Mirror
    this.rightMirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.165, 0.045), housingMat);
    this.rightMirrorHousing.position.set(0.98, 1.03, -2.14);
    this.rightMirrorHousing.rotation.y = -0.24;
    this.interiorGroup.add(this.rightMirrorHousing);

    this.rightMirrorMat = new THREE.MeshBasicMaterial({ color: '#111827', toneMapped: false });
    this.rightMirrorMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.252, 0.14), this.rightMirrorMat);
    this.rightMirrorMesh.position.set(0, 0, 0.024);
    this.rightMirrorHousing.add(this.rightMirrorMesh);
  }

  _buildCameraPlaceholder() {
    // Interior lighting so dashboard and wheel read crisply even in dark HK garages
    const cabinLight = new THREE.PointLight('#dbeafe', 1.35, 3.8, 1.4);
    cabinLight.position.set(0, 1.34, -1.22);
    this.interiorGroup.add(cabinLight);

    // Subtle cluster bounce light
    const clusterLight = new THREE.PointLight('#60a5fa', 0.45, 1.4, 2.0);
    clusterLight.position.set(0, 0.96, -1.62);
    this.interiorGroup.add(clusterLight);
  }

  setDriveSide(isRHD) {
    this.isRHD = Boolean(isRHD);
    const side = this.isRHD ? 1 : -1;
    this.driverPod.position.x = side * 0.32;
    // Slight inward tilt of rearview mirror toward driver seat
    this.rearviewFrameYaw = -side * 0.10;
    this.rearviewMesh.rotation.y = this.rearviewFrameYaw;
    this.leftMirrorHousing.rotation.y = this.isRHD ? 0.32 : 0.22;
    this.rightMirrorHousing.rotation.y = this.isRHD ? -0.22 : -0.32;
    this._snapCameraNext = true;
  }

  setCameraMode(mode) {
    if (CAMERA_MODES.includes(mode)) {
      this.cameraMode = mode;
      this.freeYaw = 0;
      this.freePitch = 0;
    }
  }

  cycleCameraMode() {
    const idx = CAMERA_MODES.indexOf(this.cameraMode);
    const next = CAMERA_MODES[(idx + 1) % CAMERA_MODES.length];
    this.setCameraMode(next);
    return next;
  }

  addFreeGlance(dyaw, dpitch) {
    this.freeYaw = clamp(this.freeYaw + dyaw, -1.35, 1.35);
    this.freePitch = clamp(this.freePitch + dpitch, -0.38, 0.25);
  }

  resetFreeGlance() {
    this.freeYaw = 0;
    this.freePitch = 0;
  }

  setMirrorTextures({ center, left, right, backup }) {
    if (center) {
      this.rearviewMat.map = center;
      this.rearviewMat.color.set('#ffffff');
      this.rearviewMat.needsUpdate = true;
    }
    if (left) {
      this.leftMirrorMat.map = left;
      this.leftMirrorMat.color.set('#ffffff');
      this.leftMirrorMat.needsUpdate = true;
    }
    if (right) {
      this.rightMirrorMat.map = right;
      this.rightMirrorMat.color.set('#ffffff');
      this.rightMirrorMat.needsUpdate = true;
    }
    if (backup) {
      this.backupScreenMat.map = backup;
      this.backupScreenMat.color.set('#ffffff');
      this.backupScreenMat.needsUpdate = true;
    }
  }

  setInteriorVisible(visible) {
    this.interiorGroup.visible = visible;
  }

  update(dt, vehicle, nowMs) {
    // Sync player car transform
    this.carGroup.position.set(vehicle.x, 0, vehicle.z);
    this.carGroup.rotation.y = vehicle.theta;

    // Rotate steering wheel (+steerAngle = LEFT = CCW = +rotation.z)
    this.steeringWheel.rotation.z = vehicle.steerAngle * STEERING.WHEEL_RATIO;

    // Animate P/R/N/D gear lever position
    const gearZ = { P: -0.09, R: -0.03, N: 0.03, D: 0.09 }[vehicle.gear] ?? -0.09;
    this.shifterLever.position.z = lerp(this.shifterLever.position.z, -1.44 + gearZ, Math.min(1, dt * 14));

    // Update live dashboard CanvasTexture cluster
    this.cluster.update(vehicle, nowMs);

    // Camera target pose in car-local space
    const side = this.isRHD ? 1 : -1;
    let targetX = side * 0.32;
    let targetY = 1.19;
    let targetZ = -1.06;
    let targetYaw = this.freeYaw;
    let targetPitch = -0.065 + this.freePitch;
    let targetFov = 72;

    if (this.cameraMode === 'glance_left') {
      targetYaw = 1.05; // positive Y rot turns view LEFT
      targetPitch = -0.09;
      targetX = side * 0.28 - 0.14;
      targetZ = -1.14;
    } else if (this.cameraMode === 'glance_right') {
      targetYaw = -1.05;
      targetPitch = -0.09;
      targetX = side * 0.28 + 0.14;
      targetZ = -1.14;
    } else if (this.cameraMode === 'glance_back') {
      // Shoulder check looking over inner shoulder out rear window
      targetYaw = side > 0 ? 2.86 : -2.86;
      targetPitch = -0.08;
      targetX = side * 0.12;
      targetZ = -1.04;
      targetFov = 74;
    } else if (this.cameraMode === 'hood') {
      targetX = 0;
      targetY = 1.08;
      targetZ = -2.42;
      targetYaw = this.freeYaw * 0.35;
      targetPitch = -0.14;
      targetFov = 68;
    } else {
      // Hold-key shoulder glance while in cockpit mode
      if (this.holdGlance < 0) targetYaw = 1.08;
      else if (this.holdGlance > 0) targetYaw = -1.08;
    }

    // Hide interior mesh slightly when on hood cam so hood isn't clipped by windshield header
    this.interiorGroup.visible = this.cameraMode !== 'hood';

    const t = this._snapCameraNext ? 1 : Math.min(1, dt * 11);
    this._snapCameraNext = false;

    this._smoothPos.x = lerp(this._smoothPos.x, targetX, t);
    this._smoothPos.y = lerp(this._smoothPos.y, targetY, t);
    this._smoothPos.z = lerp(this._smoothPos.z, targetZ, t);

    // Shortest-angle yaw interpolation
    let dyaw = targetYaw - this._smoothLookYaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    this._smoothLookYaw += dyaw * t;
    this._smoothLookPitch = lerp(this._smoothLookPitch, targetPitch, t);
    this._smoothFov = lerp(this._smoothFov, targetFov, t);

    // Apply collision jolt
    const camLocalPos = new THREE.Vector3(
      this._smoothPos.x + vehicle.jolt.x,
      this._smoothPos.y + vehicle.jolt.y,
      this._smoothPos.z
    );
    this.carGroup.localToWorld(camLocalPos);
    this.camera.position.copy(camLocalPos);

    if (Math.abs(this.camera.fov - this._smoothFov) > 0.05) {
      this.camera.fov = this._smoothFov;
      this.camera.updateProjectionMatrix();
    }

    const qCar = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, vehicle.theta, 0, 'YXZ'));
    const qHead = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(this._smoothLookPitch, this._smoothLookYaw, vehicle.jolt.roll, 'YXZ')
    );
    this.camera.quaternion.copy(qCar).multiply(qHead);
  }
}
