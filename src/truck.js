import * as THREE from 'three';
import { TRACTOR, TRAILER } from './truckConfig.js';

export class TruckRig {
  constructor(scene) {
    this.exteriorGroup = new THREE.Group();
    this.exteriorGroup.name = '__truckExterior';
    this.trailer = new THREE.Group();
    this.tractor = new THREE.Group();
    this.exteriorGroup.add(this.tractor, this.trailer);
    scene.add(this.exteriorGroup);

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

    for (const side of [-1, 1]) {
      for (const z of [-4.72, -1.84]) box(this.tractor, paint, 0.11, 1.36, 0.12, side * 1.17, 2.56, z);
      box(this.tractor, white, 0.37, 0.17, 0.06, side * 0.89, 1.05, -4.84);
      box(this.tractor, trim, 0.37, 0.09, 0.12, side * 1.37, 2.42, -4.12);
      box(this.trailer, red, 0.29, 0.12, 0.06, side * 0.94, 0.83, 8.23);
      box(this.trailer, metal, 0.04, 2.23, 0.035, side * 0.23, 2.58, 8.26);
      for (let z = -0.8; z < 8; z += 0.48) box(this.trailer, metal, 0.018, 2.41, 0.032, side * 1.272, 2.62, z);
    }
    this.setActive(false);
  }

  setActive(active) {
    this.exteriorGroup.visible = active;
  }

  update(vehicle, externalView) {
    const { x, z, theta, trailer } = vehicle;
    for (const [group, heading] of [[this.tractor, theta], [this.trailer, trailer.theta]]) {
      group.position.set(x, 0, z);
      group.rotation.y = heading;
    }
    this.frontWheels[0].rotation.y = vehicle.steerLeft;
    this.frontWheels[1].rotation.y = vehicle.steerRight;
    this.tractor.visible = externalView;
  }
}