import * as THREE from 'three';
import { STEERING } from './config.js';
import { TRACTOR, TRAILER } from './truckConfig.js';
import { createAerodynamicMirrorHousing } from './carBuilder.js?v=7';

export class TruckRig {
  constructor(scene, camera) {
    this.camera = camera;
    this.exteriorGroup = new THREE.Group();
    this.exteriorGroup.name = '__truckExterior';
    this.interiorGroup = new THREE.Group();
    this.interiorGroup.name = '__truckCab';
    this.trailer = new THREE.Group();
    this.tractor = new THREE.Group();
    this.exteriorGroup.add(this.tractor, this.trailer);
    scene.add(this.exteriorGroup, this.interiorGroup);

    const paint = new THREE.MeshStandardMaterial({ color: '#128188', metalness: 0.45, roughness: 0.36 });
    const trim = new THREE.MeshStandardMaterial({ color: '#17212b', roughness: 0.8 });
    const metal = new THREE.MeshStandardMaterial({ color: '#a9bac6', metalness: 0.64, roughness: 0.38 });
    const cargo = new THREE.MeshStandardMaterial({ color: '#d3dce1', roughness: 0.68 });
    const red = new THREE.MeshBasicMaterial({ color: '#e64149' });
    const white = new THREE.MeshBasicMaterial({ color: '#fff0c4' });
    const box = (parent, mat, w, h, l, x, y, z) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    box(this.tractor, trim, 1.87, 0.32, 5.5, 0, 0.77, -1.8);
    box(this.tractor, paint, 2.46, 1.24, 3.13, 0, 1.30, -3.27);
    box(this.tractor, paint, 2.46, 0.20, 3.13, 0, 3.27, -3.27);
    box(this.tractor, paint, 2.46, 1.25, 0.18, 0, 2.49, -1.79);
    box(this.tractor, trim, 2.38, 0.48, 0.08, 0, 1.26, -4.81);
    box(this.tractor, metal, 2.44, 0.21, 0.10, 0, 0.76, -4.80);
    box(this.tractor, metal, 0.82, 0.13, 0.70, 0, 1.07, 0);
    box(this.trailer, trim, 2.12, 0.24, TRAILER.LENGTH, 0, 1.12, TRAILER.CENTER_Z);
    box(this.trailer, cargo, TRAILER.WIDTH, 2.62, TRAILER.LENGTH, 0, 2.6, TRAILER.CENTER_Z);
    box(this.trailer, metal, 2.54, 0.16, TRAILER.LENGTH, 0, 3.94, TRAILER.CENTER_Z);
    box(this.trailer, trim, 2.52, 0.20, 0.12, 0, 0.80, 8.18);
    box(this.trailer, metal, 0.035, 2.47, 0.04, 0, 2.59, 8.25);

    const tire = new THREE.CylinderGeometry(0.49, 0.49, 0.31, 20);
    const hub = new THREE.CylinderGeometry(0.27, 0.27, 0.326, 16);
    tire.rotateZ(Math.PI / 2);
    hub.rotateZ(Math.PI / 2);
    const wheels = (parent, z) => [-1, 1].map((side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side, 0.49, z);
      pivot.add(new THREE.Mesh(tire, trim), new THREE.Mesh(hub, metal));
      parent.add(pivot);
      return pivot;
    });
    this.frontWheels = wheels(this.tractor, TRACTOR.FRONT_AXLE_Z);
    wheels(this.tractor, 0);
    wheels(this.trailer, TRAILER.AXLE_Z - 0.61);
    wheels(this.trailer, TRAILER.AXLE_Z + 0.61);

    this.wingGlass = [-1, 1].map((side) => {
      for (const z of [-4.72, -1.84]) box(this.tractor, paint, 0.11, 1.36, 0.12, side * 1.17, 2.56, z);
      box(this.tractor, white, 0.37, 0.17, 0.06, side * 0.89, 1.05, -4.84);
      box(this.tractor, trim, 0.37, 0.09, 0.12, side * 1.37, 2.42, -4.12);
      box(this.trailer, red, 0.29, 0.12, 0.06, side * 0.94, 0.83, 8.23);
      box(this.trailer, metal, 0.04, 2.23, 0.035, side * 0.23, 2.58, 8.26);
      for (let z = -0.8; z < 8; z += 0.48) box(this.trailer, metal, 0.018, 2.41, 0.032, side * 1.272, 2.62, z);

      const pivot = new THREE.Group();
      pivot.position.set(side * 1.57, 2.53, -4.12);
      pivot.rotation.y = -side * 0.35;
      const frame = createAerodynamicMirrorHousing(trim, 0.32, 0.53, 0.075);
      const geometry = new THREE.ShapeGeometry(frame.geometry.parameters.shapes, 14);
      geometry.scale(0.9, 0.92, 1);
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox;
      const { position, uv } = geometry.attributes;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (position.getX(i) - min.x) / (max.x - min.x), (position.getY(i) - min.y) / (max.y - min.y));
      const glass = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: '#111827', toneMapped: false }));
      frame.geometry.computeBoundingBox();
      glass.position.z = frame.geometry.boundingBox.max.z + 0.003;
      pivot.add(frame, glass);
      this.interiorGroup.add(pivot);
      return glass;
    });

    box(this.interiorGroup, trim, 2.31, 0.30, 0.76, 0, 1.95, -4.32);
    box(this.interiorGroup, trim, 2.25, 0.08, 2.47, 0, 1.55, -3.30);
    this.wheel = new THREE.Group();
    this.wheel.position.set(0.68, 2.12, -3.96);
    this.wheel.rotation.x = -0.47;
    this.rim = new THREE.Group();
    this.rim.add(new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.032, 12, 40), trim));
    box(this.rim, metal, 0.43, 0.045, 0.05, 0, 0, 0);
    box(this.rim, trim, 0.15, 0.13, 0.075, 0, 0, 0.02);
    this.wheel.add(this.rim);
    this.interiorGroup.add(this.wheel);
    this.setActive(false);
  }

  setActive(active) {
    this.exteriorGroup.visible = active;
    this.interiorGroup.visible = active;
  }

  setInteriorVisible(visible) { this.interiorGroup.visible = visible; }

  setMirrorTextures({ left, right }) {
    this.wingGlass.forEach(({ material }, i) => {
      material.map = i === 0 ? left : right;
      material.color.set('#fff');
      material.needsUpdate = true;
    });
  }

  update(vehicle, controls, dt) {
    const { x, z, theta, trailer } = vehicle;
    for (const [group, heading] of [[this.tractor, theta], [this.interiorGroup, theta], [this.trailer, trailer.theta]]) {
      group.position.set(x, 0, z);
      group.rotation.y = heading;
    }
    this.frontWheels[0].rotation.y = vehicle.steerLeft;
    this.frontWheels[1].rotation.y = vehicle.steerRight;
    const side = controls.isRHD ? 1 : -1;
    this.wheel.position.x = side * 0.68;
    this.rim.rotation.z = vehicle.steerAngle * STEERING.WHEEL_RATIO;
    const mode = controls.cameraMode;
    const outside = mode === 'hood' || mode === 'glance_back';
    this.setInteriorVisible(!outside);
    const yaw = controls.holdGlance ? -controls.holdGlance * 0.93
      : mode === 'glance_left' ? 0.95 : mode === 'glance_right' ? -0.95 : controls.freeYaw;
    const position = outside ? new THREE.Vector3(mode === 'hood' ? 9 : -9, 9, 13)
      : new THREE.Vector3(side * 0.61 + vehicle.jolt.x, 2.52 + vehicle.jolt.y, -3.19);
    position.applyAxisAngle(THREE.Object3D.DEFAULT_UP, theta).add(new THREE.Vector3(x, 0, z));
    if (!outside) {
      this.camera.position.copy(position);
      this.camera.rotation.set(-0.10 + controls.freePitch, theta + yaw, vehicle.jolt.roll, 'YXZ');
    } else {
      this.camera.position.lerp(position, Math.min(1, dt * 14));
      this.camera.lookAt(x, 1.5, z);
    }
    if (this.camera.fov !== 72) {
      this.camera.fov = 72;
      this.camera.updateProjectionMatrix();
    }
  }
}