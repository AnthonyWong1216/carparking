import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TRACTOR, TRAILER } from './truckConfig.js';

const material = (color, roughness, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

function part(group, geometry, mat, x, y, z) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function panel(group, mat, w, h, d, x, y, z, radius = 0.04, segments = 2) {
  return part(group, new RoundedBoxGeometry(w, h, d, segments, radius), mat, x, y, z);
}

// Sculpted horizontal sections give the cab a tapered roof and raked windscreen.
function cabSurface(sections) {
  const positions = [], uv = [], indices = [], count = 48;
  sections.forEach(([y, width, front, rear], row) => {
    for (let i = 0; i <= count; i++) {
      const a = i * Math.PI * 2 / count;
      const curve = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.36);
      positions.push(width / 2 * curve(Math.cos(a)), y, (front + rear + (rear - front) * curve(Math.sin(a))) / 2);
      uv.push(i / count, row / (sections.length - 1));
      const p = row * (count + 1) + i;
      if (row && i) indices.push(p - count - 2, p - 1, p, p - count - 2, p, p - count - 1);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function decal(text, sub) {
  const canvas = document.createElement('canvas');
  canvas.width = 768; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#164653';
  ctx.fillRect(0, 35, 768, 186);
  ctx.fillStyle = '#59d6c9';
  ctx.fillRect(28, 61, 12, 129);
  ctx.fillStyle = '#f2f8fa';
  ctx.font = 'bold 86px Arial';
  ctx.fillText(text, 60, 130);
  ctx.font = 'bold 34px Arial';
  ctx.fillText(sub, 64, 181);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map, transparent: true, alphaTest: 0.5, roughness: 0.7 });
}

function ribbedMetal() {
  const size = 128, data = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const rib = Math.pow(Math.max(0, Math.cos(x * Math.PI * 2 / size)), 5);
      data[y * size + x] = 45 + Math.round(155 * rib + 7 * Math.sin(x * 8.3 + y * 5.7));
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RedFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(37, 2);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

export class TruckRig {
  constructor(scene) {
    this.exteriorGroup = new THREE.Group();
    this.exteriorGroup.name = '__truckExterior';
    this.tractor = new THREE.Group();
    this.tractor.name = '__freightTractor';
    this.trailer = new THREE.Group();
    this.trailer.name = '__freightTrailer';
    this.exteriorGroup.add(this.tractor, this.trailer);
    scene.add(this.exteriorGroup);

    const paint = new THREE.MeshPhysicalMaterial({ color: '#087e89', metalness: 0.53, roughness: 0.29, clearcoat: 0.9, clearcoatRoughness: 0.13, side: THREE.DoubleSide });
    const glass = new THREE.MeshPhysicalMaterial({ color: '#172831', metalness: 0.35, roughness: 0.12, clearcoat: 1, side: THREE.DoubleSide });
    const rubber = material('#171b21', 0.91);
    const trim = material('#23303a', 0.62, 0.18);
    const alloy = material('#b4c5cd', 0.31, 0.78);
    const cargo = material('#c8d2d9', 0.57, 0.32);
    const ribbed = cargo.clone();
    ribbed.bumpMap = ribbedMetal();
    ribbed.bumpScale = 0.055;
    const lamp = (color) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.42, roughness: 0.28 });
    const white = lamp('#e7f5ff'), red = lamp('#ea3245'), amber = lamp('#ff9d35');
    const tractor = this.tractor, trailer = this.trailer;

    // Frame, tanks, fifth wheel, and smooth painted cab.
    panel(tractor, trim, 1.72, 0.24, 5.68, 0, 0.79, TRACTOR.CENTER_Z);
    panel(tractor, alloy, 0.9, 0.15, 0.74, 0, 1.12, 0);
    panel(tractor, paint, 2.43, 1.28, 2.74, 0, 1.64, -3.43, 0.19, 5);
    const cabSections = [[2.14, 2.35, -4.75, -2.08], [2.29, 2.34, -4.73, -2.08],
      [2.51, 2.29, -4.62, -2.07], [2.88, 2.19, -4.42, -2.08], [3.04, 2.12, -4.31, -2.09]];
    part(tractor, cabSurface(cabSections), glass, 0, 0, 0);
    const roof = panel(tractor, paint, 2.16, 0.36, 2.33, 0, 3.14, -3.19, 0.17, 5);
    roof.rotation.x = 0.025;
    panel(tractor, trim, 2.44, 0.33, 0.47, 0, 0.91, -4.58, 0.14, 4);
    panel(tractor, alloy, 2.30, 0.075, 0.16, 0, 0.88, -4.77);
    panel(tractor, trim, 1.61, 0.82, 0.14, 0, 1.55, -4.75, 0.06, 3);
    for (let i = 0; i < 10; i++) panel(tractor, alloy, 1.48, 0.024, 0.025, 0, 1.23 + i * 0.071, -4.822, 0.007, 1);
    const badge = part(tractor, new THREE.CircleGeometry(0.085, 32), alloy, 0, 1.93, -4.842);
    badge.rotation.y = Math.PI;

    // Independent chassis, skin, door hardware and bump-textured side walls.
    panel(trailer, trim, 2.17, 0.24, 9.40, 0, 1.10, TRAILER.CENTER_Z);
    panel(trailer, cargo, 2.53, 2.67, TRAILER.LENGTH, 0, 2.625, TRAILER.CENTER_Z, 0.09, 3);
    for (const y of [1.34, 3.93]) panel(trailer, alloy, 2.55, 0.10, TRAILER.LENGTH, 0, y, TRAILER.CENTER_Z);
    panel(trailer, alloy, 2.51, 0.16, 0.17, 0, 0.76, 8.14);
    const livery = decal('APEXPARK', 'FREIGHT OPERATIONS  /  01');
    const wheelGeometry = new THREE.LatheGeometry([
      [0.26, -0.156], [0.35, -0.165], [0.43, -0.151], [0.478, -0.113], [0.49, -0.075],
      [0.49, 0.075], [0.478, 0.113], [0.43, 0.151], [0.35, 0.165], [0.26, 0.156],
    ].map(([r, y]) => new THREE.Vector2(r, y)), 48).rotateZ(Math.PI / 2);
    const hubGeometry = new THREE.CylinderGeometry(0.215, 0.245, 0.11, 40).rotateZ(Math.PI / 2);
    const nutGeometry = new THREE.CylinderGeometry(0.022, 0.022, 0.035, 6).rotateZ(Math.PI / 2);
    this.frontWheels = [];
    this.rollingWheels = [];
    for (const side of [-1, 1]) {
      const marker = panel(tractor, trim, 0.42, 0.37, 0.13, side * 0.98, 1.17, -4.73, 0.06, 3);
      marker.rotation.y = -side * 0.13;
      panel(tractor, white, 0.33, 0.15, 0.08, side * 0.98, 1.22, -4.803, 0.035);
      panel(tractor, amber, 0.28, 0.043, 0.065, side * 0.98, 1.08, -4.805, 0.015);
      // Curved A-pillar follows the rake of the panoramic glass.
      const pillar = panel(tractor, paint, 0.092, 0.89, 0.115, side * 1.055, 2.63, -4.49, 0.038);
      pillar.rotation.x = 0.48;
      panel(tractor, paint, 0.12, 0.94, 0.31, side * 1.07, 2.60, -2.26, 0.052);
      panel(tractor, alloy, 0.035, 0.046, 0.23, side * 1.216, 2.00, -2.65, 0.016);
      panel(tractor, trim, 0.25, 0.076, 0.085, side * 1.285, 2.50, -4.06);
      panel(tractor, paint, 0.15, 0.42, 0.26, side * 1.40, 2.56, -4.08, 0.07, 4);
      panel(tractor, glass, 0.11, 0.32, 0.035, side * 1.40, 2.56, -3.944, 0.016);
      panel(tractor, alloy, 0.37, 0.22, 1.15, side * 0.92, 0.69, -2.02, 0.10, 4);
      panel(tractor, alloy, 0.30, 0.073, 0.61, side * 1.01, 1.00, -2.78);

      const skin = part(trailer, new THREE.PlaneGeometry(9.28, 2.45), ribbed, side * 1.266, 2.635, TRAILER.CENTER_Z);
      skin.rotation.y = side * Math.PI / 2;
      const logo = part(trailer, new THREE.PlaneGeometry(3.10, 1.033), livery, side * 1.27, 2.69, 2.15);
      logo.rotation.y = side * Math.PI / 2;
      panel(trailer, cargo, 1.205, 2.49, 0.07, side * 0.620, 2.645, 8.211, 0.022);
      panel(trailer, alloy, 0.037, 2.32, 0.043, side * 0.43, 2.65, 8.245, 0.016);
      panel(trailer, alloy, 0.20, 0.05, 0.07, side * 0.34, 2.30, 8.23, 0.022);
      for (const y of [1.56, 2.24, 3.12, 3.77]) panel(trailer, alloy, 0.19, 0.076, 0.07, side * 1.09, y, 8.23);
      panel(trailer, red, 0.33, 0.115, 0.084, side * 0.95, 0.81, 8.206, 0.025);
      for (const z of [-0.73, 2.50, 5.01, 7.88]) panel(trailer, amber, 0.043, 0.075, 0.14, side * 1.247, 1.31, z, 0.018);

      for (const [group, axle] of [[tractor, TRACTOR.FRONT_AXLE_Z], [tractor, 0], [trailer, TRAILER.AXLE_Z - 0.61], [trailer, TRAILER.AXLE_Z + 0.61]]) {
        const pivot = new THREE.Group(), rolling = new THREE.Group();
        pivot.position.set(side * 1.028, 0.49, axle);
        part(rolling, wheelGeometry, rubber, 0, 0, 0);
        part(rolling, hubGeometry, alloy, side * 0.122, 0, 0);
        for (let i = 0; i < 8; i++) {
          const angle = i * Math.PI / 4;
          part(rolling, nutGeometry, trim, side * 0.184, Math.cos(angle) * 0.148, Math.sin(angle) * 0.148);
        }
        pivot.add(rolling);
        group.add(pivot);
        this.rollingWheels.push(rolling);
        if (group === tractor && axle === TRACTOR.FRONT_AXLE_Z) this.frontWheels.push(pivot);
      }
    }
    this.setActive(false);
  }

  setActive(active) {
    this.exteriorGroup.visible = active;
    this.lastPose = null;
  }

  update(vehicle, externalView) {
    const { x, z, theta, trailer } = vehicle;
    this.tractor.position.set(x, 0, z);
    this.tractor.rotation.y = theta;
    this.trailer.position.set(x, 0, z);
    this.trailer.rotation.y = trailer.theta;
    this.tractor.visible = externalView;
    this.frontWheels[0].rotation.y = vehicle.steerLeft;
    this.frontWheels[1].rotation.y = vehicle.steerRight;
    if (this.lastPose) {
      const distance = -(x - this.lastPose.x) * Math.sin(theta) - (z - this.lastPose.z) * Math.cos(theta);
      if (Math.abs(distance) < 0.3) this.rollingWheels.forEach((wheel) => { wheel.rotation.x -= distance / 0.49; });
      this.lastPose.x = x;
      this.lastPose.z = z;
    } else {
      this.lastPose = { x, z };
      this.rollingWheels.forEach((wheel) => { wheel.rotation.x = 0; });
    }
  }
}