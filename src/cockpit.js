import * as THREE from 'three';
import { VEHICLE, STEERING, lerp, clamp } from './config.js';
import { DashboardCluster } from './textures.js';
import { createAerodynamicMirrorHousing } from './carBuilder.js?v=7';

function mapMirrorUVs(geometry) {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  const { position } = geometry.attributes;
  const uv = new THREE.Float32BufferAttribute(new Float32Array(position.count * 2), 2);
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (position.getX(i) - min.x) / (max.x - min.x), (position.getY(i) - min.y) / (max.y - min.y));
  }
  geometry.setAttribute('uv', uv);
}

function createShapedMirrorGlass(housing, material) {
  const { shapes, options } = housing.geometry.parameters;
  const geometry = new THREE.ShapeGeometry(shapes, options.curveSegments);
  geometry.scale(0.94, 0.88, 1);
  mapMirrorUVs(geometry);
  const glass = new THREE.Mesh(geometry, material);
  housing.geometry.computeBoundingBox();
  glass.position.z = housing.geometry.boundingBox.max.z + 0.002;
  return glass;
}

function extractFerrariMirrorGlass(shell, materials) {
  const chrome = shell.getObjectByName('chrome');
  if (!chrome?.isMesh) return [];

  // The Ferrari GLB merges both mirror faces with unrelated chrome trim. Keep
  // only triangles inside the two mirror regions, in normalized car coordinates.
  shell.updateMatrixWorld(true);
  const { position } = chrome.geometry.attributes;
  const index = chrome.geometry.index;
  const vertices = Array.from({ length: position.count }, (_, i) =>
    new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(chrome.matrixWorld)
  );
  const faces = [[], []];
  for (let i = 0; i < (index?.count ?? position.count); i += 3) {
    const triangle = [0, 1, 2].map((j) => vertices[index ? index.getX(i + j) : i + j]);
    const side = Math.sign(triangle[0].x);
    if (triangle.every(({ x, y, z }) => side * x > 0.75 && side * x < 0.92 &&
      y > 0.95 && y < 1.12 && z > -1.85 && z < -1.73)) {
      for (const { x, y, z } of triangle) faces[side < 0 ? 0 : 1].push(x, y, z);
    }
  }

  return faces.flatMap((points, side) => {
    if (points.length === 0) return [];
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    mapMirrorUVs(geometry);
    return [new THREE.Mesh(geometry, materials[side])];
  });
}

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
  constructor(scene, camera, textures = null) {
    this.scene = scene;
    this.camera = camera;
    this.textures = textures;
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
    this._smoothFov = 75;
    this._snapCameraNext = true;
  }

  _buildExteriorShell() {
    // Automotive metallic clearcoat paint reflects sky/clouds & garage fluorescent strips
    const paintMat = new THREE.MeshPhysicalMaterial({
      color: '#18365c',
      roughness: 0.20,
      metalness: 0.65,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.35,
    });
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.14, metalness: 0.94 });
    const darkTrim = new THREE.MeshStandardMaterial({ color: '#11151b', roughness: 0.72, metalness: 0.1 });

    // Sculpted curved hood extruded sideways so driver sees realistic sloping sheet metal
    const hoodShape = new THREE.Shape();
    hoodShape.moveTo(-3.55, 0.68);
    hoodShape.quadraticCurveTo(-3.50, 0.78, -3.22, 0.82);
    hoodShape.quadraticCurveTo(-2.72, 0.88, -2.22, 0.90);
    hoodShape.lineTo(-2.22, 0.76);
    hoodShape.lineTo(-3.55, 0.64);
    hoodShape.closePath();

    const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, {
      depth: 1.62,
      bevelEnabled: true,
      bevelThickness: 0.07,
      bevelSize: 0.025,
      bevelSegments: 4,
      curveSegments: 16,
    });
    hoodGeo.translate(0, 0, -0.81);
    hoodGeo.rotateY(-Math.PI / 2);
    hoodGeo.computeVertexNormals();
    const hood = new THREE.Mesh(hoodGeo, paintMat);
    this.exteriorGroup.add(hood);

    // Subtle sculpted hood character creases for bay-line alignment
    [-0.50, 0.50].forEach((rx) => {
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.018, 1.24), paintMat);
      ridge.position.set(rx, 0.865, -2.83);
      ridge.rotation.x = 0.072;
      ridge.rotation.y = rx > 0 ? -0.05 : 0.05;
      this.exteriorGroup.add(ridge);
    });

    // Articulated windshield wipers (group mirrors cleanly between UK/HK RHD and EU LHD)
    this.wiperGroup = new THREE.Group();
    const wiperMat = new THREE.MeshStandardMaterial({ color: '#0d1015', roughness: 0.52, metalness: 0.25 });
    [
      { x: -0.34, len: 0.58, ang: 0.09 },
      { x: 0.26, len: 0.52, ang: 0.11 },
    ].forEach(({ x, len, ang }) => {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.010, len, 8), wiperMat);
      arm.rotation.z = Math.PI / 2;
      arm.rotation.y = ang;
      arm.position.set(x, 0.905, -2.18);
      this.wiperGroup.add(arm);
    });
    this.exteriorGroup.add(this.wiperGroup);

    // Curved front fender shoulders visible at outer hood corners
    [-0.84, 0.84].forEach((fx) => {
      const fenderShape = new THREE.Shape();
      fenderShape.moveTo(-3.52, 0.66);
      fenderShape.quadraticCurveTo(-2.90, 0.88, -2.14, 0.92);
      fenderShape.lineTo(-2.14, 0.72);
      fenderShape.lineTo(-3.52, 0.60);
      fenderShape.closePath();
      const fg = new THREE.ExtrudeGeometry(fenderShape, {
        depth: 0.11,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.018,
        bevelSegments: 3,
        curveSegments: 14,
      });
      fg.translate(0, 0, -0.055);
      fg.rotateY(-Math.PI / 2);
      fg.computeVertexNormals();
      const f = new THREE.Mesh(fg, paintMat);
      f.position.x = fx;
      this.exteriorGroup.add(f);
    });

    // Sculpted rear body flanks (visible in left & right wing mirrors for bay-line judging!)
    [-1, 1].forEach((side) => {
      const flankShape = new THREE.Shape();
      flankShape.moveTo(-1.98, 0.44);
      flankShape.lineTo(0.80, 0.46);
      flankShape.quadraticCurveTo(0.84, 0.70, 0.78, 0.92);
      flankShape.lineTo(-1.98, 0.89);
      flankShape.closePath();
      const flGeo = new THREE.ExtrudeGeometry(flankShape, {
        depth: 0.08,
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.02,
        bevelSegments: 3,
        curveSegments: 10,
      });
      flGeo.translate(0, 0, -0.04);
      flGeo.rotateY(-Math.PI / 2);
      flGeo.computeVertexNormals();
      const flank = new THREE.Mesh(flGeo, paintMat);
      flank.position.x = side * 0.86;
      this.exteriorGroup.add(flank);

      // Chrome beltline window molding & realistic curved door handles visible in mirrors
      const beltChrome = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.022, 2.65), chromeMat);
      beltChrome.position.set(side * 0.905, 0.90, -0.58);
      this.exteriorGroup.add(beltChrome);

      [-1.02, -0.02].forEach((hz) => {
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.16), paintMat);
        handle.position.set(side * 0.916, 0.82, hz);
        this.exteriorGroup.add(handle);
      });

      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.07, 2.6), darkTrim);
      skirt.position.set(side * 0.89, 0.44, -0.56);
      this.exteriorGroup.add(skirt);
    });
  }

  _buildInterior() {
    const leatherBump = this.textures?.leatherBump || null;
    const brushedTex = this.textures?.brushedMetal || null;

    const dashLeatherMat = new THREE.MeshStandardMaterial({
      color: '#1b1f26',
      roughness: 0.78,
      metalness: 0.06,
      bumpMap: leatherBump,
      bumpScale: 0.004,
    });
    const dashUpperMat = new THREE.MeshStandardMaterial({
      color: '#111419',
      roughness: 0.84,
      metalness: 0.04,
      bumpMap: leatherBump,
      bumpScale: 0.003,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#b8c1ce',
      map: brushedTex,
      roughness: 0.28,
      metalness: 0.82,
    });
    const glossPianoMat = new THREE.MeshPhysicalMaterial({
      color: '#0c0f14',
      roughness: 0.14,
      metalness: 0.28,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#2b303a', roughness: 0.88 });
    const housingMat = new THREE.MeshStandardMaterial({ color: '#141820', roughness: 0.48, metalness: 0.30 });
    const mirrorShellMat = new THREE.MeshPhysicalMaterial({
      color: '#18365c',
      roughness: 0.20,
      metalness: 0.65,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });

    // --- Curved Wrap-Around Dashboard Profile ---
    const dashShape = new THREE.Shape();
    dashShape.moveTo(-2.22, 0.56);
    dashShape.lineTo(-2.22, 0.88);
    dashShape.quadraticCurveTo(-1.98, 0.92, -1.78, 0.87);
    dashShape.quadraticCurveTo(-1.67, 0.82, -1.71, 0.68);
    dashShape.quadraticCurveTo(-1.76, 0.52, -1.86, 0.44);
    dashShape.lineTo(-2.22, 0.44);
    dashShape.closePath();

    const dashGeo = new THREE.ExtrudeGeometry(dashShape, {
      depth: 1.72,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.015,
      bevelSegments: 4,
      curveSegments: 16,
    });
    dashGeo.translate(0, 0, -0.86);
    dashGeo.rotateY(-Math.PI / 2);
    dashGeo.computeVertexNormals();
    const dashBody = new THREE.Mesh(dashGeo, dashLeatherMat);
    this.interiorGroup.add(dashBody);

    // Anti-glare stitched upper cowl (extends forward to seal windshield base cleanly)
    const cowlGeo = new THREE.CylinderGeometry(0.14, 0.16, 1.78, 12, 1, false, 0, Math.PI);
    cowlGeo.rotateZ(Math.PI / 2);
    cowlGeo.scale(1, 0.30, 2.35);
    const dashTop = new THREE.Mesh(cowlGeo, dashUpperMat);
    dashTop.position.set(0, 0.865, -2.06);
    this.interiorGroup.add(dashTop);

    // Louvered AC vents (outer left/right + center pair) sitting flush on curved dash face
    [-0.70, -0.22, 0.22, 0.70].forEach((vx) => {
      const vent = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.055, 0.024), glossPianoMat);
      vent.add(frame);
      const ring = new THREE.Mesh(new THREE.BoxGeometry(0.158, 0.008, 0.026), trimMat);
      ring.position.y = -0.028;
      vent.add(ring);
      [-0.012, 0.004, 0.018].forEach((ly) => {
        const louver = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.005, 0.028), housingMat);
        louver.position.y = ly;
        vent.add(louver);
      });
      vent.position.set(vx, 0.80, -1.658);
      this.interiorGroup.add(vent);
    });

    // Sweeping brushed aluminum accent bar + ambient light strip
    const accent = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.024, 0.024), trimMat);
    accent.position.set(0, 0.755, -1.652);
    this.interiorGroup.add(accent);

    const ambLightStrip = new THREE.Mesh(
      new THREE.BoxGeometry(1.66, 0.005, 0.008),
      new THREE.MeshBasicMaterial({ color: '#38bdf8' })
    );
    ambLightStrip.position.set(0, 0.74, -1.644);
    this.interiorGroup.add(ambLightStrip);

    // Passenger-side glovebox / badge (mirrors to opposite side of driver pod on RHD <-> LHD)
    this.passengerPod = new THREE.Group();
    const gloveSeam = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.018), glossPianoMat);
    gloveSeam.position.set(0, 0.62, -1.67);
    this.passengerPod.add(gloveSeam);
    const gloveHandle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.016, 0.026), trimMat);
    gloveHandle.position.set(0, 0.66, -1.658);
    this.passengerPod.add(gloveHandle);
    this.interiorGroup.add(this.passengerPod);

    // --- Center Console + Pleated Shift Boot + Handbrake Lever ---
    const consoleBase = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.30, 1.08), dashLeatherMat);
    consoleBase.position.set(0, 0.44, -1.32);
    this.interiorGroup.add(consoleBase);

    const consoleDeck = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.028, 0.96), glossPianoMat);
    consoleDeck.position.set(0, 0.595, -1.34);
    this.interiorGroup.add(consoleDeck);

    const shifterPlate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.016, 0.30), trimMat);
    shifterPlate.position.set(0, 0.612, -1.44);
    this.interiorGroup.add(shifterPlate);

    this.shifterLever = new THREE.Group();
    this.shifterLever.position.set(0, 0.615, -1.44);
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.048, 0.075, 14), dashUpperMat);
    boot.position.y = 0.036;
    this.shifterLever.add(boot);
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.015, 0.09, 12), trimMat);
    stalk.position.y = 0.095;
    this.shifterLever.add(stalk);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 12), glossPianoMat);
    knob.scale.set(1.0, 0.78, 1.35);
    knob.position.y = 0.148;
    this.shifterLever.add(knob);
    const knobRing = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.004, 8, 18), trimMat);
    knobRing.rotation.x = Math.PI / 2;
    knobRing.position.y = 0.125;
    this.shifterLever.add(knobRing);
    this.interiorGroup.add(this.shifterLever);

    // Physical handbrake lever (repositions to driver's side on RHD/LHD and tilts up/down!)
    this.handbrakeGroup = new THREE.Group();
    this.handbrakeGroup.position.set(0.105, 0.605, -1.24);
    const hbShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.017, 0.22, 10), dashUpperMat);
    hbShaft.rotation.x = Math.PI / 2;
    hbShaft.position.set(0, 0, -0.10);
    this.handbrakeGroup.add(hbShaft);
    const hbBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.02, 10), trimMat);
    hbBtn.rotation.x = Math.PI / 2;
    hbBtn.position.set(0, 0, -0.215);
    this.handbrakeGroup.add(hbBtn);
    this.interiorGroup.add(this.handbrakeGroup);

    // --- Driver-Side Movable Rig (low-profile cluster + wheel + column + stalks, no obstructing hood/pad) ---
    this.driverPod = new THREE.Group();
    this.interiorGroup.add(this.driverPod);

    // Live CanvasTexture instrument cluster tucked cleanly inside the dash cowl
    this.clusterMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.34, 0.105),
      new THREE.MeshBasicMaterial({ map: this.cluster.texture, toneMapped: false })
    );
    this.clusterMesh.position.set(0, 0.895, -1.79);
    this.clusterMesh.rotation.x = -0.14;
    this.driverPod.add(this.clusterMesh);

    // Steering column shroud
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.072, 0.34, 16), housingMat);
    col.rotation.x = Math.PI / 2 - 0.34;
    col.position.set(0, 0.785, -1.69);
    this.driverPod.add(col);

    // Turn-signal & wiper stalks (mirror side cleanly between UK/HK RHD and EU LHD!)
    this.signalStalk = new THREE.Group();
    this.signalStalk.position.set(0.05, 0.80, -1.64);
    const sBar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.15, 10), housingMat);
    sBar.rotation.z = Math.PI / 2;
    sBar.position.x = 0.075;
    this.signalStalk.add(sBar);
    const sTip = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.011, 0.036, 10), trimMat);
    sTip.rotation.z = Math.PI / 2;
    sTip.position.x = 0.155;
    this.signalStalk.add(sTip);
    this.driverPod.add(this.signalStalk);

    this.wiperStalk = new THREE.Group();
    this.wiperStalk.position.set(-0.05, 0.80, -1.64);
    const wBar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.145, 10), housingMat);
    wBar.rotation.z = Math.PI / 2;
    wBar.position.x = -0.072;
    this.wiperStalk.add(wBar);
    const wTip = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.011, 0.034, 10), trimMat);
    wTip.rotation.z = Math.PI / 2;
    wTip.position.x = -0.148;
    this.wiperStalk.add(wTip);
    this.driverPod.add(this.wiperStalk);

    // --- Sculpted Leather-Wrapped Steering Wheel ---
    this.steeringWheel = new THREE.Group();
    this.steeringWheel.position.set(0, 0.81, -1.53);
    this.steeringWheel.rotation.x = -0.34;

    const rimMat = new THREE.MeshStandardMaterial({
      color: '#16191f',
      roughness: 0.42,
      metalness: 0.12,
      bumpMap: leatherBump,
      bumpScale: 0.003,
    });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.022, 18, 48), rimMat);
    this.steeringWheel.add(rim);

    // Subtle contoured 10-and-2 thumb grips
    [Math.PI * 0.83, Math.PI * 0.17].forEach((ga) => {
      const grip = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.026, 12, 12, 0.24), rimMat);
      grip.rotation.z = ga - 0.12;
      this.steeringWheel.add(grip);
    });

    // Red 12-o'clock centering stripe
    const topStripe = new THREE.Mesh(
      new THREE.TorusGeometry(0.185, 0.0235, 10, 10, 0.13),
      new THREE.MeshBasicMaterial({ color: '#ef4444' })
    );
    topStripe.rotation.z = Math.PI * 0.5 - 0.065;
    this.steeringWheel.add(topStripe);

    // Sculpted center airbag pad & metallic emblem ring
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.072, 0.048, 24), rimMat);
    hub.rotation.x = Math.PI / 2;
    this.steeringWheel.add(hub);

    const emblem = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.0045, 10, 24), trimMat);
    emblem.position.z = 0.027;
    this.steeringWheel.add(emblem);

    // Brushed metallic 3-spoke trim with slight taper
    [Math.PI, 0, -Math.PI / 2].forEach((ang) => {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.030, 0.022), trimMat);
      spoke.position.set(Math.cos(ang) * 0.095, Math.sin(ang) * 0.095, -0.002);
      spoke.rotation.z = ang;
      this.steeringWheel.add(spoke);
    });

    this.driverPod.add(this.steeringWheel);

    // --- Tapered A-Pillars, Door Cards, Armrests & Pull Handles ---
    this.proceduralPillars = [];
    [-1, 1].forEach((side) => {
      const aPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.046, 0.72, 12), pillarMat);
      aPillar.position.set(side * 0.86, 1.18, -2.04);
      aPillar.rotation.x = 0.42;
      aPillar.rotation.z = side * 0.14;
      this.interiorGroup.add(aPillar);
      this.proceduralPillars.push(aPillar);

      // Padded inner door sill + leather armrest + chrome pull handle
      const doorSill = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.24, 1.78), dashLeatherMat);
      doorSill.position.set(side * 0.90, 0.76, -1.22);
      this.interiorGroup.add(doorSill);

      const armrest = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.055, 0.76), dashUpperMat);
      armrest.position.set(side * 0.835, 0.67, -1.24);
      this.interiorGroup.add(armrest);

      const pull = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, 0.11), trimMat);
      pull.position.set(side * 0.84, 0.79, -1.42);
      this.interiorGroup.add(pull);
    });

    // Subtle upper windshield header, sun-band tint strip & roof liner
    const header = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.08, 0.18), pillarMat);
    header.position.set(0, 1.495, -1.86);
    this.interiorGroup.add(header);

    const sunBand = new THREE.Mesh(
      new THREE.PlaneGeometry(1.72, 0.11),
      new THREE.MeshBasicMaterial({ color: '#0b1220', transparent: true, opacity: 0.26, depthWrite: false })
    );
    sunBand.position.set(0, 1.43, -1.94);
    sunBand.rotation.x = 0.28;
    this.interiorGroup.add(sunBand);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.05, 1.85), pillarMat);
    roof.position.set(0, 1.525, -0.96);
    this.interiorGroup.add(roof);

    // --- Center Interior Rearview Mirror (housing & glass rotate together!) ---
    const rvStem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.14, 10), housingMat);
    rvStem.position.set(0, 1.425, -1.90);
    this.interiorGroup.add(rvStem);

    this.rearviewPivot = new THREE.Group();
    // Hang the mirror below and cabin-side of the windshield header.
    this.rearviewPivot.position.set(0, 1.35, -1.90);
    const rvFrame = createAerodynamicMirrorHousing(housingMat, 0.39, 0.125, 0.032);
    this.rearviewPivot.add(rvFrame);

    this.rearviewMat = new THREE.MeshBasicMaterial({ color: '#111827', toneMapped: false });
    this.rearviewMesh = createShapedMirrorGlass(rvFrame, this.rearviewMat);
    this.rearviewPivot.add(this.rearviewMesh);
    this.interiorGroup.add(this.rearviewPivot);

    // --- Procedural wing mirror housings (used only until the GLB shell loads) ---
    this.wingMirrorMaterials = [-1, 1].map(() => new THREE.MeshBasicMaterial({
      color: '#111827', toneMapped: false, side: THREE.DoubleSide,
    }));
    this.glbWingGlass = new THREE.Group();
    this.interiorGroup.add(this.glbWingGlass);
    this.proceduralMirrorStalks = [];
    [-1, 1].forEach((side) => {
      const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.042, 0.06), housingMat);
      stalk.position.set(side * 0.90, 0.96, -2.18);
      stalk.rotation.z = side * 0.28;
      this.interiorGroup.add(stalk);
      this.proceduralMirrorStalks.push(stalk);
    });

    this.leftMirrorHousing = new THREE.Group();
    this.leftMirrorHousing.position.set(-1.02, 1.01, -2.20);
    const leftFrame = createAerodynamicMirrorHousing(mirrorShellMat, 0.42, 0.26, 0.062);
    this.leftMirrorHousing.add(leftFrame, createShapedMirrorGlass(leftFrame, this.wingMirrorMaterials[0]));
    this.interiorGroup.add(this.leftMirrorHousing);

    this.rightMirrorHousing = new THREE.Group();
    this.rightMirrorHousing.position.set(1.02, 1.01, -2.20);
    const rightFrame = createAerodynamicMirrorHousing(mirrorShellMat, 0.42, 0.26, 0.062);
    this.rightMirrorHousing.add(rightFrame, createShapedMirrorGlass(rightFrame, this.wingMirrorMaterials[1]));
    this.interiorGroup.add(this.rightMirrorHousing);
  }

  _buildCameraPlaceholder() {
    // Gentle cabin illumination so steering wheel & leather stay rich dark without Bloom washout
    const cabinLight = new THREE.PointLight('#dbeafe', 0.65, 3.6, 1.5);
    cabinLight.position.set(0, 1.32, -1.20);
    this.interiorGroup.add(cabinLight);

    const clusterLight = new THREE.PointLight('#60a5fa', 0.18, 1.2, 2.0);
    clusterLight.position.set(0, 0.92, -1.62);
    this.interiorGroup.add(clusterLight);
  }

  // Full RHD (UK/HK) <-> LHD (EU) cockpit conversion.
  setDriveSide(isRHD) {
    this.isRHD = Boolean(isRHD);
    const side = this.isRHD ? 1 : -1;

    // Driver pod (steering wheel, cluster, binnacle, column) & opposite passenger glovebox
    this.driverPod.position.x = side * 0.32;
    this.passengerPod.position.x = -side * 0.36;

    // Stalks: UK/HK RHD puts indicator on right (+1), wiper on left (-1); EU LHD swaps to classic left indicator (-1)
    this.signalStalk.position.x = side * 0.05;
    this.signalStalk.scale.x = side;
    this.wiperStalk.position.x = -side * 0.05;
    this.wiperStalk.scale.x = side;

    // Windshield wipers mirror sweep orientation
    this.wiperGroup.scale.x = side;

    // Handbrake lever moves to driver side of center console
    this.handbrakeGroup.position.x = side * 0.105;

    // Rearview mirror housing AND glass pivot together toward driver (no clipping!)
    this.rearviewPivot.rotation.y = -side * 0.12;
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
    [left, right].forEach((texture, i) => {
      if (!texture) return;
      const material = this.wingMirrorMaterials[i];
      material.map = texture;
      material.color.set('#ffffff');
      material.needsUpdate = true;
    });
    if (backup && this.backupScreenMat) {
      this.backupScreenMat.map = backup;
      this.backupScreenMat.color.set('#ffffff');
      this.backupScreenMat.needsUpdate = true;
    }
  }

  setInteriorVisible(visible) {
    this.interiorGroup.visible = visible;
  }

  setTruckView(enabled) {
    // Reuse the full car cockpit, including its original glass, textures and instruments.
    // Raise it to truck eye height and move it ahead of the fifth wheel.
    this.carGroup.scale.set(enabled ? 1.32 : 1, enabled ? 1.95 : 1, enabled ? 1.28 : 1);
  }

  // Hot-swap procedural hood/flanks & steering wheel with real GLB 3D meshes once loaded!
  applyRealisticAssets(assets) {
    if (!assets) return;

    // 1. Replace steering wheel with real carbon-fiber & leather GLB steering wheel
    if (assets.steeringWheelTemplate && this.steeringWheel) {
      while (this.steeringWheel.children.length > 0) {
        this.steeringWheel.remove(this.steeringWheel.children[0]);
      }
      const realWheel = assets.steeringWheelTemplate.clone(true);
      // Normalize GLB steering wheel diameter (~0.37m) cleanly onto the steering column
      const box = new THREE.Box3().setFromObject(realWheel);
      const sz = new THREE.Vector3();
      box.getSize(sz);
      const maxDim = Math.max(sz.x, sz.y, 0.25);
      const scale = 0.37 / maxDim;
      realWheel.scale.setScalar(scale);
      this.steeringWheel.add(realWheel);
    }

    // 2. Replace exterior shell (hood, front fenders, side flanks seen in wing mirrors) with real GLB bodywork!
    if (assets.carTemplate && this.exteriorGroup) {
      const shell = assets.carTemplate.clone(true);
      const sx = VEHICLE.WIDTH / assets.carSize.w;
      const sz = VEHICLE.LENGTH / assets.carSize.l;
      // Match VEHICLE.HEIGHT so the GLB windshield header sits well above driver eye level (1.19m)
      const sy = VEHICLE.HEIGHT / assets.carSize.h;
      shell.scale.set(sx, sy, sz);
      // Align car geometric center (z = 0 in template) with VEHICLE.CENTER_Z (-1.38)
      shell.position.set(0, 0.0, VEHICLE.CENTER_Z);

      // Use the original glass instead of placing a separate plate over each curved housing.
      this.glbWingGlass.children.forEach((mesh) => mesh.geometry.dispose());
      this.glbWingGlass.clear();
      for (const glass of extractFerrariMirrorGlass(shell, this.wingMirrorMaterials)) {
        this.glbWingGlass.add(glass);
      }

      const playerPaint = new THREE.MeshPhysicalMaterial({
        color: '#18365c',
        metalness: 0.78,
        roughness: 0.16,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        envMapIntensity: 1.45,
      });

      // Whitelist ONLY the painted exterior 'body' sheet metal (hood, fenders, flanks, mirrors).
      // Hiding all GLB interior trim, LHD gauge pods, chrome bezels, stitching & internal lights prevents clipping!
      shell.traverse((obj) => {
        if (!obj.isMesh) return;
        const n = (obj.name || '').toLowerCase();
        const matName = obj.material?.name || '';
        if (n === 'body' || matName === 'Body_Color') {
          obj.visible = true;
          obj.material = playerPaint;
        } else {
          obj.visible = false;
        }
      });

      // Hide the redundant procedural A-pillars and wing mirror housings/stalks.
      if (this.proceduralPillars) {
        this.proceduralPillars.forEach((p) => (p.visible = false));
      }
      if (this.proceduralMirrorStalks) {
        this.proceduralMirrorStalks.forEach((s) => (s.visible = false));
      }
      this.leftMirrorHousing.visible = false;
      this.rightMirrorHousing.visible = false;

      // Keep reversible RHD/LHD wiperGroup, replace procedural hood/fenders/flanks with real GLB shell
      const keepWipers = this.wiperGroup;
      while (this.exteriorGroup.children.length > 0) {
        this.exteriorGroup.remove(this.exteriorGroup.children[0]);
      }
      this.exteriorGroup.add(shell);
      if (keepWipers) this.exteriorGroup.add(keepWipers);
    }
  }

  update(dt, vehicle, nowMs) {
    // Sync player car transform
    const outsideTruck = vehicle.trailer && ['hood', 'glance_back'].includes(this.cameraMode);
    const cabOffset = vehicle.trailer ? -2.18 : 0;
    this.carGroup.position.set(vehicle.x + Math.sin(vehicle.theta) * cabOffset, 0,
      vehicle.z + Math.cos(vehicle.theta) * cabOffset);
    this.carGroup.rotation.y = vehicle.theta;
    this.carGroup.visible = !outsideTruck;

    // Rotate steering wheel (+steerAngle = LEFT = CCW = +rotation.z)
    this.steeringWheel.rotation.z = vehicle.steerAngle * STEERING.WHEEL_RATIO;

    // Animate indicator stalk subtly when blinker is on (respects RHD/LHD flip)
    const sigTarget = vehicle.signal === 'left' ? 0.18 : vehicle.signal === 'right' ? -0.18 : 0;
    const stalkTarget = this.isRHD ? sigTarget : -sigTarget;
    this.signalStalk.rotation.z = lerp(this.signalStalk.rotation.z, stalkTarget, Math.min(1, dt * 16));

    // Animate physical handbrake lever angle (+X rotation lifts -Z handle upward)
    const hbPitch = vehicle.handbrake ? 0.34 : 0.02;
    this.handbrakeGroup.rotation.x = lerp(this.handbrakeGroup.rotation.x, hbPitch, Math.min(1, dt * 14));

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
    let targetFov = 75;

    if (this.cameraMode === 'glance_left') {
      targetYaw = 1.05;
      targetPitch = -0.09;
      targetX = side * 0.28 - 0.14;
      targetZ = -1.14;
    } else if (this.cameraMode === 'glance_right') {
      targetYaw = -1.05;
      targetPitch = -0.09;
      targetX = side * 0.28 + 0.14;
      targetZ = -1.14;
    } else if (this.cameraMode === 'glance_back') {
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
      if (this.holdGlance < 0) targetYaw = 1.08;
      else if (this.holdGlance > 0) targetYaw = -1.08;
    }

    this.interiorGroup.visible = this.cameraMode !== 'hood' && !outsideTruck;

    if (outsideTruck) {
      const heading = vehicle.theta;
      const pos = new THREE.Vector3(this.cameraMode === 'hood' ? 10 : -10, 6.7, 8.2);
      pos.applyAxisAngle(THREE.Object3D.DEFAULT_UP, heading).add(new THREE.Vector3(vehicle.x, 0, vehicle.z));
      this.camera.position.lerp(pos, Math.min(1, dt * 14));
      this.camera.lookAt(vehicle.x + Math.sin(vehicle.trailer.theta) * 1.7, 1.4,
        vehicle.z + Math.cos(vehicle.trailer.theta) * 1.7);
      if (this.camera.fov !== 63) {
        this.camera.fov = 63;
        this.camera.updateProjectionMatrix();
      }
      this._snapCameraNext = true;
      return;
    }

    const t = this._snapCameraNext ? 1 : Math.min(1, dt * 11);
    this._snapCameraNext = false;

    this._smoothPos.x = lerp(this._smoothPos.x, targetX, t);
    this._smoothPos.y = lerp(this._smoothPos.y, targetY, t);
    this._smoothPos.z = lerp(this._smoothPos.z, targetZ, t);

    let dyaw = targetYaw - this._smoothLookYaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    this._smoothLookYaw += dyaw * t;
    this._smoothLookPitch = lerp(this._smoothLookPitch, targetPitch, t);
    this._smoothFov = lerp(this._smoothFov, targetFov, t);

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
