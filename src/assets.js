import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

// Centralized loader & cache for photorealistic CC0 HDRIs, scanned PBR textures, and real GLB 3D cars.
export class RealisticAssetManager {
  constructor() {
    this.ready = false;
    this.envTextures = {
      outdoor: null,
      garage: null,
    };
    this.pbr = {
      asphalt: null,
      concrete: null,
    };
    this.carTemplate = null; // Normalized GLB car root (centered X/Z, grounded Y=0, front=-Z)
    this.carSize = { w: 1.94, l: 4.53, h: 1.21 };
    this.steeringWheelTemplate = null;
  }

  _configureTiledTex(tex, rx, ry, isColor) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.anisotropy = 8;
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return tex;
  }

  async loadAll(renderer) {
    const texLoader = new THREE.TextureLoader();
    const rgbeLoader = new RGBELoader();
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const draco = new DRACOLoader();
    draco.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');
    const gltfLoader = new GLTFLoader();
    gltfLoader.setDRACOLoader(draco);

    const loadTex = (url, rx, ry, isColor) =>
      new Promise((resolve) => {
        texLoader.load(
          url,
          (t) => resolve(this._configureTiledTex(t, rx, ry, isColor)),
          undefined,
          () => resolve(null)
        );
      });

    const loadHdr = (url) =>
      new Promise((resolve) => {
        rgbeLoader.load(
          url,
          (hdrTex) => {
            hdrTex.mapping = THREE.EquirectangularReflectionMapping;
            const envRT = pmrem.fromEquirectangular(hdrTex);
            hdrTex.dispose();
            resolve(envRT.texture);
          },
          undefined,
          () => resolve(null)
        );
      });

    const loadGlb = (url) =>
      new Promise((resolve) => {
        gltfLoader.load(url, (gltf) => resolve(gltf), undefined, () => resolve(null));
      });

    // Load HDRIs, real scanned PBR ground maps, and real Ferrari 458 GLB in parallel
    const [
      envOutdoor,
      envGarage,
      asphaltDiff,
      asphaltNor,
      asphaltRough,
      concDiff,
      concNor,
      concRough,
      carGltf,
    ] = await Promise.all([
      loadHdr('./assets/env/daylight_sky_1k.hdr'),
      loadHdr('./assets/env/parking_garage_1k.hdr'),
      loadTex('./assets/textures/asphalt_diff.jpg', 14, 14, true),
      loadTex('./assets/textures/asphalt_nor.jpg', 14, 14, false),
      loadTex('./assets/textures/asphalt_rough.jpg', 14, 14, false),
      loadTex('./assets/textures/concrete_diff.jpg', 10, 10, true),
      loadTex('./assets/textures/concrete_nor.jpg', 10, 10, false),
      loadTex('./assets/textures/concrete_rough.jpg', 10, 10, false),
      loadGlb('./assets/models/ferrari.glb'),
    ]);

    pmrem.dispose();
    draco.dispose();

    this.envTextures.outdoor = envOutdoor;
    this.envTextures.garage = envGarage;

    if (asphaltDiff) {
      this.pbr.asphalt = { map: asphaltDiff, normalMap: asphaltNor, roughnessMap: asphaltRough };
    }
    if (concDiff) {
      this.pbr.concrete = { map: concDiff, normalMap: concNor, roughnessMap: concRough };
    }

    if (carGltf && carGltf.scene) {
      this._prepareCarTemplates(carGltf.scene);
    }

    this.ready = true;
    return this;
  }

  _prepareCarTemplates(rawScene) {
    // Normalize car root so bounding box sits grounded at y = 0 and centered at (x = 0, z = 0)
    rawScene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rawScene);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const wrapper = new THREE.Group();
    wrapper.name = '__glbCarTemplate';
    rawScene.position.set(-center.x, -box.min.y, -center.z);
    wrapper.add(rawScene);
    wrapper.updateMatrixWorld(true);

    // Extract a clean centered copy of the real carbon/leather steering wheel for CockpitRig
    // Note: GLB steering_wheel vertices lie in XZ plane (node rotates ~-110 deg around X),
    // so rotating -PI/2 around X stands it cleanly upright in XY facing +Z (driver) for Z-axis spin!
    const swNode = rawScene.getObjectByName('steering_wheel');
    if (swNode) {
      const swClone = swNode.clone(true);
      swClone.position.set(0, 0, 0);
      swClone.rotation.set(-Math.PI / 2, 0, 0);
      swClone.scale.set(1, 1, 1);
      swClone.updateMatrixWorld(true);
      const swBox = new THREE.Box3().setFromObject(swClone);
      const swCenter = new THREE.Vector3();
      swBox.getCenter(swCenter);
      const swWrap = new THREE.Group();
      swClone.position.set(-swCenter.x, -swCenter.y, -swCenter.z);
      swWrap.add(swClone);
      this.steeringWheelTemplate = swWrap;
    }

    this.carTemplate = wrapper;
    this.carSize = {
      w: size.x || 1.94,
      h: size.y || 1.21,
      l: size.z || 4.53,
    };
  }

  getEnvTexture(theme) {
    const isIndoor = theme === 'garage' || theme === 'hk_garage';
    return isIndoor ? this.envTextures.garage : this.envTextures.outdoor;
  }
}
