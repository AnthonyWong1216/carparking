import * as THREE from 'three';
import {
  createSignTexture,
  createFloorLabelTexture,
  createLicensePlateTexture,
} from './textures.js';

function makeParkedCarMesh(obs, index) {
  const g = new THREE.Group();
  const w = obs.w;
  const l = obs.l;
  const isTaxi = Boolean(obs.isTaxi);
  const isMpv = Boolean(obs.isMpv);
  const bodyColor = obs.color || '#cbd5e1';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: 0.34,
    metalness: 0.42,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: isTaxi ? '#e2e8f0' : bodyColor,
    roughness: 0.32,
    metalness: 0.38,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#111827',
    roughness: 0.12,
    metalness: 0.85,
  });
  const wheelMat = new THREE.MeshStandardMaterial({ color: '#14171c', roughness: 0.88 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.35, metalness: 0.7 });

  // Lower chassis
  const lowerH = isMpv ? 0.72 : 0.58;
  const lower = new THREE.Mesh(new THREE.BoxGeometry(w, lowerH, l), bodyMat);
  lower.position.y = 0.28 + lowerH * 0.5;
  lower.castShadow = true;
  lower.receiveShadow = true;
  g.add(lower);

  // Upper cabin (HK taxi gets iconic silver/white upper roof!)
  const cabH = isMpv ? 0.74 : 0.54;
  const cabL = isMpv ? l * 0.74 : l * 0.54;
  const cabZ = isMpv ? 0.18 : 0.16;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, cabH, cabL), roofMat);
  cabin.position.set(0, 0.28 + lowerH + cabH * 0.5 - 0.04, cabZ);
  cabin.castShadow = true;
  g.add(cabin);

  // Tinted windshield / side glass band
  const glassBand = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, cabH * 0.68, cabL * 0.90), glassMat);
  glassBand.position.set(0, cabin.position.y + 0.02, cabZ);
  g.add(glassBand);

  // TAXI roof sign for HK red taxis
  if (isTaxi) {
    const signMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#f59e0b',
      emissiveIntensity: 0.65,
      roughness: 0.3,
    });
    const taxiSign = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.18), signMat);
    taxiSign.position.set(0, cabin.position.y + cabH * 0.5 + 0.09, cabZ - 0.2);
    g.add(taxiSign);
  }

  // Headlights (front is local -Z) & taillights (rear is local +Z)
  const headMat = new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fef08a', emissiveIntensity: 0.25 });
  const tailMat = new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#991b1b', emissiveIntensity: 0.35 });
  [-1, 1].forEach((side) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.06), headMat);
    hl.position.set(side * (w * 0.32), 0.60, -l * 0.5 - 0.01);
    g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.06), tailMat);
    tl.position.set(side * (w * 0.30), 0.64, l * 0.5 + 0.01);
    g.add(tl);
  });

  // License plates
  const plateCode = isTaxi ? `TAXI ${10 + index * 7}` : `HK ${240 + index * 37}`;
  const plateTex = createLicensePlateTexture(plateCode, isTaxi ? '#facc15' : '#f8fafc', '#111827');
  const plateMat = new THREE.MeshBasicMaterial({ map: plateTex });
  const frontPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.50, 0.13), plateMat);
  frontPlate.position.set(0, 0.44, -l * 0.5 - 0.015);
  frontPlate.rotation.y = Math.PI;
  g.add(frontPlate);
  const rearPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.50, 0.13), plateMat);
  rearPlate.position.set(0, 0.48, l * 0.5 + 0.015);
  g.add(rearPlate);

  // 4 wheels
  const wheelGeo = new THREE.CylinderGeometry(0.31, 0.31, 0.22, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.24, 10);
  rimGeo.rotateZ(Math.PI / 2);
  const zOff = l * 0.30;
  const xOff = w * 0.46;
  [
    [-xOff, -zOff],
    [xOff, -zOff],
    [-xOff, zOff],
    [xOff, zOff],
  ].forEach(([wx, wz]) => {
    const wh = new THREE.Mesh(wheelGeo, wheelMat);
    wh.position.set(wx, 0.31, wz);
    g.add(wh);
    const rm = new THREE.Mesh(rimGeo, rimMat);
    rm.position.set(wx, 0.31, wz);
    g.add(rm);
  });

  // Ground contact shadow plane
  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(w + 0.35, l + 0.35),
    new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.34, depthWrite: false })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.008;
  g.add(sh);

  g.position.set(obs.x, 0, obs.z);
  g.rotation.y = obs.angle || 0;
  return g;
}

function makeBayLines(x, z, w, l, angle, color = '#e2e8f0', lineW = 0.10, isTarget = false) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: isTarget,
    opacity: isTarget ? 0.92 : 0.85,
  });

  // Side lines (open at the front mouth? No, full U-box + dashed mouth looks crisp)
  const leftLine = new THREE.Mesh(new THREE.PlaneGeometry(lineW, l), mat);
  leftLine.rotation.x = -Math.PI / 2;
  leftLine.position.set(-w * 0.5, 0.015, 0);
  g.add(leftLine);

  const rightLine = new THREE.Mesh(new THREE.PlaneGeometry(lineW, l), mat);
  rightLine.rotation.x = -Math.PI / 2;
  rightLine.position.set(w * 0.5, 0.015, 0);
  g.add(rightLine);

  const backLine = new THREE.Mesh(new THREE.PlaneGeometry(w + lineW, lineW), mat);
  backLine.rotation.x = -Math.PI / 2;
  backLine.position.set(0, 0.015, -l * 0.5);
  g.add(backLine);

  const frontLine = new THREE.Mesh(new THREE.PlaneGeometry(w + lineW, lineW), mat);
  frontLine.rotation.x = -Math.PI / 2;
  frontLine.position.set(0, 0.015, l * 0.5);
  g.add(frontLine);

  g.position.set(x, 0, z);
  g.rotation.y = angle || 0;
  return g;
}

export function buildLevelScene(scene, level, textures) {
  // Remove previous level group if present
  const old = scene.getObjectByName('__levelRoot');
  if (old) scene.remove(old);

  const root = new THREE.Group();
  root.name = '__levelRoot';

  const isIndoor = level.theme === 'garage' || level.theme === 'hk_garage';
  const isHK = level.theme === 'hk_garage';

  // Background, fog, and lighting tailored to theme
  if (isHK) {
    scene.background = new THREE.Color('#1c2026');
    scene.fog = new THREE.Fog('#1c2026', 14, 34);
  } else if (isIndoor) {
    scene.background = new THREE.Color('#232933');
    scene.fog = new THREE.Fog('#232933', 16, 38);
  } else {
    scene.background = new THREE.Color('#8ec5e8');
    scene.fog = new THREE.Fog('#a9d2ed', 26, 72);
  }

  // Lighting
  const hemi = new THREE.HemisphereLight(
    isIndoor ? '#cbd5e1' : '#e0f2fe',
    isIndoor ? '#334155' : '#4b5563',
    isIndoor ? 0.92 : 1.05
  );
  root.add(hemi);

  const dir = new THREE.DirectionalLight(isIndoor ? '#f8fafc' : '#fff7ed', isIndoor ? 0.65 : 1.25);
  dir.position.set(10, 18, 8);
  dir.castShadow = !isIndoor;
  if (dir.castShadow) {
    dir.shadow.mapSize.set(1024, 1024);
    dir.shadow.camera.left = -18;
    dir.shadow.camera.right = 18;
    dir.shadow.camera.top = 18;
    dir.shadow.camera.bottom = -18;
    dir.shadow.camera.near = 2;
    dir.shadow.camera.far = 45;
    dir.shadow.bias = -0.0005;
  }
  root.add(dir);

  // Extra warm/cool practical garage lights
  if (isIndoor) {
    const lightPositions = [
      [-6, 3.0, -2.5],
      [0, 3.0, -2.5],
      [6, 3.0, -2.5],
      [0, 3.0, -6.0],
    ];
    lightPositions.forEach(([lx, ly, lz], i) => {
      const pt = new THREE.PointLight(isHK && i === 3 ? '#fef3c7' : '#e2f1ff', isHK ? 9.5 : 8.5, 16, 1.5);
      pt.position.set(lx, ly, lz);
      root.add(pt);
    });
  }

  // Ground plane
  const groundTex = isHK ? textures.concreteDark : isIndoor ? textures.concrete : textures.asphalt;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.MeshStandardMaterial({
      map: groundTex,
      roughness: isIndoor ? 0.68 : 0.88,
      metalness: isIndoor ? 0.08 : 0.02,
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  root.add(ground);

  // Indoor ceiling + emissive fluorescent tubes
  if (isIndoor) {
    const ceilH = isHK ? 3.2 : 3.45;
    const ceil = new THREE.Mesh(
      new THREE.PlaneGeometry(32, 22),
      new THREE.MeshStandardMaterial({ color: isHK ? '#373b42' : '#434a54', roughness: 0.92 })
    );
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(0, ceilH, -2.8);
    root.add(ceil);

    const tubeMat = new THREE.MeshBasicMaterial({ color: isHK ? '#fef9c3' : '#f1f5f9' });
    [-7.5, -2.5, 2.5, 7.5].forEach((tx) => {
      [-5.6, -0.2].forEach((tz) => {
        const tube = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.07, 0.18), tubeMat);
        tube.position.set(tx, ceilH - 0.05, tz);
        root.add(tube);
      });
    });

    // Overhead pipes in HK garage for unmistakable Hong Kong multi-storey atmosphere
    if (isHK) {
      const pipeMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45, metalness: 0.35 });
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 22, 8), pipeMat);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(0, ceilH - 0.24, -1.6);
      root.add(pipe);
    }
  } else {
    // Simple bright distant city skyline blocks for outdoor levels
    const bMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.85 });
    const skyline = [
      [-26, -24, 9, 14, 7],
      [-14, -26, 8, 21, 7],
      [-2, -28, 10, 16, 6],
      [10, -25, 8, 24, 7],
      [22, -24, 11, 13, 7],
      [-28, 2, 7, 11, 12],
      [28, -4, 7, 15, 11],
    ];
    skyline.forEach(([bx, bz, bw, bh, bd]) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), bMat);
      b.position.set(bx, bh * 0.5, bz);
      root.add(b);
    });
  }

  // Painted markings
  (level.markings || []).forEach((m) => {
    if (m.type === 'bay') {
      root.add(makeBayLines(m.x, m.z, m.w, m.l, m.angle, '#cbd5e1', 0.09, false));
    } else if (m.type === 'lane_dash') {
      const dx = m.x2 - m.x1;
      const dz = m.z2 - m.z1;
      const dist = Math.hypot(dx, dz);
      const ang = Math.atan2(dx, dz);
      const dashCount = Math.floor(dist / 2.2);
      const dMat = new THREE.MeshBasicMaterial({ color: '#f8fafc', transparent: true, opacity: 0.45 });
      for (let i = 0; i < dashCount; i++) {
        const t = (i + 0.5) / dashCount;
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 1.05), dMat);
        dash.rotation.x = -Math.PI / 2;
        dash.rotation.z = ang;
        dash.position.set(m.x1 + dx * t, 0.012, m.z1 + dz * t);
        root.add(dash);
      }
    } else if (m.type === 'label') {
      const tex = createFloorLabelTexture(m.text, m.sub || '', m.color || 'rgba(248,250,252,0.75)');
      const pl = new THREE.Mesh(
        new THREE.PlaneGeometry(2.6, 1.3),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
      );
      pl.rotation.x = -Math.PI / 2;
      pl.rotation.z = m.angle || 0;
      pl.position.set(m.x, 0.014, m.z);
      root.add(pl);
    }
  });

  // Obstacles
  const pillarMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.8 });
  const hazardMat = new THREE.MeshStandardMaterial({ map: textures.hazard, roughness: 0.65 });
  const hazardRedMat = new THREE.MeshStandardMaterial({ map: textures.hazardRed, roughness: 0.55 });
  const wallMat = new THREE.MeshStandardMaterial({
    map: isHK ? textures.wallHK : isIndoor ? textures.wallGarage : null,
    color: isIndoor ? '#ffffff' : '#64748b',
    roughness: 0.85,
  });
  const curbMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.85 });

  (level.obstacles || []).forEach((obs, idx) => {
    if (obs.type === 'car') {
      root.add(makeParkedCarMesh(obs, idx));
    } else if (obs.type === 'pillar') {
      const h = obs.height || 3.4;
      const g = new THREE.Group();
      const lower = new THREE.Mesh(new THREE.BoxGeometry(obs.w, 1.25, obs.l), hazardMat);
      lower.position.y = 0.625;
      lower.castShadow = true;
      lower.receiveShadow = true;
      g.add(lower);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(obs.w, h - 1.25, obs.l), pillarMat);
      upper.position.y = 1.25 + (h - 1.25) * 0.5;
      upper.castShadow = true;
      g.add(upper);
      g.position.set(obs.x, 0, obs.z);
      g.rotation.y = obs.angle || 0;
      root.add(g);
    } else if (obs.type === 'wall') {
      const h = obs.height || 1.6;
      const m = new THREE.Mesh(new THREE.BoxGeometry(obs.w, h, obs.l), wallMat);
      m.position.set(obs.x, h * 0.5, obs.z);
      m.rotation.y = obs.angle || 0;
      m.receiveShadow = true;
      root.add(m);
    } else if (obs.type === 'curb') {
      const h = obs.height || 0.16;
      const m = new THREE.Mesh(new THREE.BoxGeometry(obs.w, h, obs.l), curbMat);
      m.position.set(obs.x, h * 0.5, obs.z);
      m.rotation.y = obs.angle || 0;
      m.receiveShadow = true;
      root.add(m);
    } else if (obs.type === 'barrier') {
      const h = obs.height || 0.95;
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(obs.w, h * 0.72, obs.l), hazardRedMat);
      body.position.y = h * 0.42;
      g.add(body);
      const base = new THREE.Mesh(new THREE.BoxGeometry(obs.w, h * 0.16, obs.l * 1.15), curbMat);
      base.position.y = h * 0.08;
      g.add(base);
      g.position.set(obs.x, 0, obs.z);
      g.rotation.y = obs.angle || 0;
      root.add(g);
    } else if (obs.type === 'bollard') {
      const r = obs.radius || 0.12;
      const h = obs.height || 0.85;
      const g = new THREE.Group();
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(r, r, h, 14),
        new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.4, metalness: 0.25 })
      );
      pole.position.y = h * 0.5;
      g.add(pole);
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(r + 0.004, r + 0.004, 0.12, 14),
        new THREE.MeshBasicMaterial({ color: '#f8fafc' })
      );
      band.position.y = h * 0.78;
      g.add(band);
      g.position.set(obs.x, 0, obs.z);
      root.add(g);
    }
  });

  // Signage
  (level.signs || []).forEach((s) => {
    const tex = createSignTexture(s.title, s.subtitle, s.bg, s.fg || '#f8fafc', s.accent || '#f59e0b');
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 1.35),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    sign.position.set(s.x, isIndoor ? 2.18 : 2.1, s.z);
    sign.rotation.y = s.angle || 0;
    root.add(sign);
    // Subtle backing board
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(3.26, 1.41, 0.06),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.7 })
    );
    board.position.set(0, 0, -0.04);
    sign.add(board);
  });

  // Glowing animated target parking zone
  const t = level.target;
  const targetGroup = new THREE.Group();
  targetGroup.name = '__targetZone';

  const padMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.17,
    depthWrite: false,
  });
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(t.width, t.length), padMat);
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.018;
  targetGroup.add(pad);

  const border = makeBayLines(0, 0, t.width, t.length, 0, '#38bdf8', 0.12, true);
  targetGroup.add(border);

  // Corner beacons (subtle vertical light bars so driver spots target bay cleanly from cockpit!)
  const beaconMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.65 });
  const beacons = [];
  [
    [-t.width * 0.5, -t.length * 0.5],
    [t.width * 0.5, -t.length * 0.5],
    [-t.width * 0.5, t.length * 0.5],
    [t.width * 0.5, t.length * 0.5],
  ].forEach(([bx, bz]) => {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 8), beaconMat);
    b.position.set(bx, 0.36, bz);
    targetGroup.add(b);
    beacons.push(b);
  });

  // Directional arrow painted inside target bay showing desired heading (-Z in target local frame)
  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(0, -0.75);
  arrowShape.lineTo(0.45, -0.05);
  arrowShape.lineTo(0.20, -0.05);
  arrowShape.lineTo(0.20, 0.65);
  arrowShape.lineTo(-0.20, 0.65);
  arrowShape.lineTo(-0.20, -0.05);
  arrowShape.lineTo(-0.45, -0.05);
  arrowShape.closePath();
  const arrowGeo = new THREE.ShapeGeometry(arrowShape);
  const arrowMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const arrow = new THREE.Mesh(arrowGeo, arrowMat);
  // Rotate so shape's -Y maps to local -Z
  arrow.rotation.x = Math.PI / 2;
  arrow.position.y = 0.022;
  targetGroup.add(arrow);

  targetGroup.position.set(t.x, 0, t.z);
  targetGroup.rotation.y = t.heading;
  root.add(targetGroup);

  scene.add(root);

  return {
    root,
    updateTargetVisual(evalResult, timeSec) {
      const aligned = evalResult.wheelsIn && evalResult.angleOk;
      const colorHex = evalResult.won
        ? '#22c55e'
        : aligned
        ? '#34d399'
        : evalResult.wheelsIn
        ? '#facc15'
        : '#38bdf8';
      padMat.color.set(colorHex);
      beaconMat.color.set(colorHex);
      arrowMat.color.set(colorHex);
      border.children.forEach((child) => {
        if (child.material) child.material.color.set(colorHex);
      });
      const pulse = 0.14 + Math.sin(timeSec * 3.8) * 0.05;
      padMat.opacity = aligned ? 0.28 : pulse;
      beaconMat.opacity = aligned ? 0.85 : 0.45 + Math.sin(timeSec * 3.8) * 0.18;
      beacons.forEach((b) => {
        b.scale.y = aligned ? 1.25 : 0.9 + Math.sin(timeSec * 3.2) * 0.1;
      });
    },
  };
}
