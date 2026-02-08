import * as THREE from 'three';

// Generates the 3D mesh for the water slide track

export class TrackMesh {
  constructor(trackData) {
    this.trackData = trackData;
    this.group = new THREE.Group();
    this.group.name = 'track';
    this.slideMeshes = []; // for raycasting

    this._buildMainSlide();
    this._buildShortcut();
    this._buildWalls();
    this._buildStartFinish();
    this._buildSupports();
    this._buildWaterPool();
  }

  _createSlideMaterial() {
    return new THREE.MeshStandardMaterial({
      color: 0x00bbff,
      roughness: 0.3,
      metalness: 0.1,
      side: THREE.DoubleSide,
    });
  }

  _createWallMaterial() {
    return new THREE.MeshStandardMaterial({
      color: 0x0088cc,
      roughness: 0.4,
      metalness: 0.05,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
    });
  }

  _buildMainSlide() {
    const samples = this.trackData.samples;
    const geo = this._buildSlideGeometry(samples);
    const mat = this._createSlideMaterial();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.name = 'mainSlide';
    this.group.add(mesh);
    this.slideMeshes.push(mesh);
  }

  _buildShortcut() {
    const samples = this.trackData.shortcutSamples.filter(s => !s.isGap);
    if (samples.length < 2) return;

    // Split into segments before and after gap
    const beforeGap = [];
    const afterGap = [];
    let inAfter = false;
    for (const s of this.trackData.shortcutSamples) {
      if (s.isGap) { inAfter = true; continue; }
      if (inAfter) afterGap.push(s);
      else beforeGap.push(s);
    }

    const mat = new THREE.MeshStandardMaterial({
      color: 0x00ddaa,
      roughness: 0.3,
      metalness: 0.1,
      side: THREE.DoubleSide,
    });

    for (const seg of [beforeGap, afterGap]) {
      if (seg.length < 2) continue;
      const geo = this._buildSlideGeometry(seg);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      mesh.name = 'shortcutSlide';
      this.group.add(mesh);
      this.slideMeshes.push(mesh);
    }
  }

  _buildSlideGeometry(samples) {
    const vertices = [];
    const indices = [];
    const normals = [];
    const uvs = [];

    const CROSS_SEGMENTS = 8; // Cross-section resolution for the U-shape

    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      const halfW = s.width / 2;
      const uStep = 1 / CROSS_SEGMENTS;

      for (let j = 0; j <= CROSS_SEGMENTS; j++) {
        const u = j / CROSS_SEGMENTS;        // 0..1 across width
        const lateralT = (u - 0.5) * 2;      // -1..1

        // U-shape profile: parabolic curve for the slide bottom
        const lateralOffset = lateralT * halfW;
        const heightOffset = 0.3 * lateralT * lateralT * halfW; // Curved bottom

        const pos = s.pos.clone()
          .add(s.right.clone().multiplyScalar(lateralOffset))
          .add(s.normal.clone().multiplyScalar(heightOffset));

        vertices.push(pos.x, pos.y, pos.z);

        // Normal: blend between surface normal and slight inward pointing
        const n = s.normal.clone()
          .add(s.right.clone().multiplyScalar(-lateralT * 0.5))
          .normalize();
        normals.push(n.x, n.y, n.z);

        uvs.push(u, i / (samples.length - 1) * 10);
      }
    }

    // Build triangle indices
    for (let i = 0; i < samples.length - 1; i++) {
      for (let j = 0; j < CROSS_SEGMENTS; j++) {
        const a = i * (CROSS_SEGMENTS + 1) + j;
        const b = a + 1;
        const c = a + (CROSS_SEGMENTS + 1);
        const d = c + 1;
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  }

  _buildWalls() {
    const samples = this.trackData.samples;
    const wallH = 1.2;
    const mat = this._createWallMaterial();

    // Left and right walls
    for (const side of [-1, 1]) {
      const vertices = [];
      const indices = [];
      const normals = [];

      for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        const halfW = s.width / 2;
        const lateralOffset = side * halfW;
        const heightOffset = 0.3 * halfW; // Top of the U-shape at edges

        const basePos = s.pos.clone()
          .add(s.right.clone().multiplyScalar(lateralOffset))
          .add(s.normal.clone().multiplyScalar(heightOffset));

        const topPos = basePos.clone()
          .add(s.normal.clone().multiplyScalar(wallH));

        vertices.push(basePos.x, basePos.y, basePos.z);
        vertices.push(topPos.x, topPos.y, topPos.z);

        const n = s.right.clone().multiplyScalar(side);
        normals.push(n.x, n.y, n.z);
        normals.push(n.x, n.y, n.z);
      }

      for (let i = 0; i < samples.length - 1; i++) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        if (side > 0) {
          indices.push(a, c, b);
          indices.push(b, c, d);
        } else {
          indices.push(a, b, c);
          indices.push(b, d, c);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geo.setIndex(indices);

      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = 'wall';
      this.group.add(mesh);
    }
  }

  _buildStartFinish() {
    // Start line marker
    const startSample = this.trackData.samples[0];
    const startGeo = new THREE.PlaneGeometry(startSample.width, 1);
    const startMat = new THREE.MeshStandardMaterial({
      color: 0x00ff44,
      emissive: 0x00ff44,
      emissiveIntensity: 0.3,
      side: THREE.DoubleSide,
    });
    const startMesh = new THREE.Mesh(startGeo, startMat);
    startMesh.position.copy(startSample.pos);
    startMesh.position.y += 0.05;
    const startQ = new THREE.Quaternion();
    const startUp = startSample.normal.clone();
    const startFwd = startSample.tangent.clone();
    const startMatrix = new THREE.Matrix4().makeBasis(
      new THREE.Vector3().crossVectors(startUp, startFwd).normalize(),
      startUp,
      startFwd
    );
    startMesh.quaternion.setFromRotationMatrix(startMatrix);
    this.group.add(startMesh);

    // Finish line marker
    const finishSample = this.trackData.getSampleAtS(this.trackData.finishS);
    const finishGeo = new THREE.PlaneGeometry(finishSample.width, 2);
    const finishMat = new THREE.MeshStandardMaterial({
      color: 0xff4400,
      emissive: 0xff4400,
      emissiveIntensity: 0.5,
      side: THREE.DoubleSide,
    });
    const finishMesh = new THREE.Mesh(finishGeo, finishMat);
    finishMesh.position.copy(finishSample.pos);
    finishMesh.position.y += 0.05;
    const finishMatrix = new THREE.Matrix4().makeBasis(
      new THREE.Vector3().crossVectors(finishSample.normal, finishSample.tangent).normalize(),
      finishSample.normal,
      finishSample.tangent
    );
    finishMesh.quaternion.setFromRotationMatrix(finishMatrix);
    this.group.add(finishMesh);

    // Finish arch
    const archGeo = new THREE.TorusGeometry(finishSample.width / 2 + 1, 0.3, 8, 16, Math.PI);
    const archMat = new THREE.MeshStandardMaterial({ color: 0xff4400, emissive: 0xff2200, emissiveIntensity: 0.3 });
    const archMesh = new THREE.Mesh(archGeo, archMat);
    archMesh.position.copy(finishSample.pos);
    archMesh.position.y += 0.5;
    archMesh.quaternion.setFromRotationMatrix(finishMatrix);
    archMesh.rotateX(Math.PI / 2);
    this.group.add(archMesh);
  }

  _buildSupports() {
    // Add vertical support pillars under the track at intervals
    const mat = new THREE.MeshStandardMaterial({ color: 0x888899, roughness: 0.6 });
    const pillarGeo = new THREE.CylinderGeometry(0.3, 0.4, 1, 6);

    for (let i = 0; i < this.trackData.samples.length; i += 20) {
      const sample = this.trackData.samples[i];
      if (sample.pos.y < 2) continue;

      const height = sample.pos.y;
      const pillar = new THREE.Mesh(pillarGeo, mat);
      pillar.scale.y = height;
      pillar.position.copy(sample.pos);
      pillar.position.y = height / 2;
      pillar.castShadow = true;
      this.group.add(pillar);

      // Cross beams
      if (height > 10) {
        const beamGeo = new THREE.CylinderGeometry(0.15, 0.15, sample.width * 0.8, 4);
        const beam = new THREE.Mesh(beamGeo, mat);
        beam.position.copy(sample.pos);
        beam.position.y = height * 0.5;
        beam.rotation.z = Math.PI / 2;
        const fwd = sample.tangent.clone();
        beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), sample.right);
        this.group.add(beam);
      }
    }
  }

  _buildWaterPool() {
    // Pool at the bottom/finish area
    const poolGeo = new THREE.CircleGeometry(25, 32);
    const poolMat = new THREE.MeshStandardMaterial({
      color: 0x0066aa,
      roughness: 0.1,
      metalness: 0.2,
      transparent: true,
      opacity: 0.6,
    });
    const pool = new THREE.Mesh(poolGeo, poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(-15, 0.1, 25);
    this.group.add(pool);
  }

  dispose() {
    this.group.traverse(child => {
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
        else child.material.dispose();
      }
    });
  }
}
