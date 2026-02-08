import * as THREE from 'three';

// Procedural humanoid character built from primitives
// Shared geometries and materials for performance

// Shared geometries (created once, reused)
let _sharedGeos = null;
function getSharedGeos() {
  if (_sharedGeos) return _sharedGeos;
  _sharedGeos = {
    head: new THREE.SphereGeometry(0.22, 8, 6),
    body: new THREE.CapsuleGeometry(0.18, 0.35, 4, 8),
    arm: new THREE.CapsuleGeometry(0.06, 0.25, 3, 6),
    leg: new THREE.CapsuleGeometry(0.07, 0.28, 3, 6),
    hand: new THREE.SphereGeometry(0.06, 5, 4),
    foot: new THREE.BoxGeometry(0.1, 0.06, 0.15),
    // Accessories
    goggles: new THREE.TorusGeometry(0.1, 0.025, 6, 12),
    goggleLens: new THREE.CircleGeometry(0.08, 8),
    floatRing: new THREE.TorusGeometry(0.35, 0.08, 8, 16),
    cap: new THREE.SphereGeometry(0.24, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2),
    capBrim: new THREE.CylinderGeometry(0.26, 0.26, 0.03, 8, 1, false, 0, Math.PI),
    snorkel: new THREE.CylinderGeometry(0.02, 0.02, 0.3, 4),
  };
  return _sharedGeos;
}

// Color palettes for character variety
export const PALETTES = [
  { skin: 0xffcc99, suit: 0xff4444, accent: 0xffffff, hair: 0x553311 },
  { skin: 0xeebb88, suit: 0x4444ff, accent: 0xffff00, hair: 0x222222 },
  { skin: 0xddaa77, suit: 0x44cc44, accent: 0xff8800, hair: 0x884422 },
  { skin: 0xffddbb, suit: 0xff44ff, accent: 0x44ffff, hair: 0xffcc44 },
  { skin: 0xcc9966, suit: 0xff8800, accent: 0x00ffaa, hair: 0x111111 },
  { skin: 0xeebb99, suit: 0x8844cc, accent: 0xffdd00, hair: 0x663300 },
  { skin: 0xffccaa, suit: 0x00cccc, accent: 0xff3366, hair: 0x996633 },
  { skin: 0xddbb88, suit: 0xcc2222, accent: 0x22ccff, hair: 0x443322 },
];

export const ACCESSORIES = ['none', 'goggles', 'float_ring', 'cap', 'snorkel'];

export class Character {
  constructor(paletteIndex = 0, accessoryType = 'none') {
    this.group = new THREE.Group();
    this.group.name = 'character';

    const palette = PALETTES[paletteIndex % PALETTES.length];
    this.palette = palette;
    this.accessoryType = accessoryType;

    // Materials (one set per character for palette differences)
    this.mats = {
      skin: new THREE.MeshStandardMaterial({ color: palette.skin, roughness: 0.7 }),
      suit: new THREE.MeshStandardMaterial({ color: palette.suit, roughness: 0.5 }),
      accent: new THREE.MeshStandardMaterial({ color: palette.accent, roughness: 0.4 }),
      hair: new THREE.MeshStandardMaterial({ color: palette.hair, roughness: 0.8 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.5 }),
    };

    const g = getSharedGeos();

    // Head
    this.head = new THREE.Mesh(g.head, this.mats.skin);
    this.head.position.y = 0.72;
    this.head.castShadow = true;
    this.group.add(this.head);

    // Hair (simple cap on top of head)
    const hairMesh = new THREE.Mesh(g.cap, this.mats.hair);
    hairMesh.position.y = 0.05;
    hairMesh.scale.set(1.05, 0.6, 1.05);
    this.head.add(hairMesh);

    // Eyes
    const eyeGeo = new THREE.SphereGeometry(0.04, 5, 4);
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
    const pupilGeo = new THREE.SphereGeometry(0.025, 5, 4);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(side * 0.08, 0.02, 0.18);
      this.head.add(eye);

      const pupil = new THREE.Mesh(pupilGeo, this.mats.dark);
      pupil.position.set(0, 0, 0.03);
      eye.add(pupil);
    }

    // Body
    this.body = new THREE.Mesh(g.body, this.mats.suit);
    this.body.position.y = 0.38;
    this.body.castShadow = true;
    this.group.add(this.body);

    // Arms
    this.leftArm = this._createLimb(g.arm, this.mats.skin, -0.28, 0.5, 0);
    this.rightArm = this._createLimb(g.arm, this.mats.skin, 0.28, 0.5, 0);

    // Hands
    const leftHand = new THREE.Mesh(g.hand, this.mats.skin);
    leftHand.position.y = -0.18;
    this.leftArm.add(leftHand);
    const rightHand = new THREE.Mesh(g.hand, this.mats.skin);
    rightHand.position.y = -0.18;
    this.rightArm.add(rightHand);

    // Legs
    this.leftLeg = this._createLimb(g.leg, this.mats.suit, -0.12, 0.1, 0);
    this.rightLeg = this._createLimb(g.leg, this.mats.suit, 0.12, 0.1, 0);

    // Feet
    const leftFoot = new THREE.Mesh(g.foot, this.mats.dark);
    leftFoot.position.set(0, -0.2, 0.04);
    this.leftLeg.add(leftFoot);
    const rightFoot = new THREE.Mesh(g.foot, this.mats.dark);
    rightFoot.position.set(0, -0.2, 0.04);
    this.rightLeg.add(rightFoot);

    // Accessory
    this._addAccessory(accessoryType);

    // Animation state
    this.animTime = 0;
    this.leanAngle = 0;
    this.isAirborne = false;
    this.speed = 0;
  }

  _createLimb(geo, mat, x, y, z) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    this.group.add(mesh);
    return mesh;
  }

  _addAccessory(type) {
    const g = getSharedGeos();

    switch (type) {
      case 'goggles': {
        const strap = new THREE.Mesh(g.goggles, this.mats.accent);
        strap.rotation.y = Math.PI / 2;
        strap.position.set(0, 0.02, 0.05);
        this.head.add(strap);

        // Lenses
        for (const side of [-1, 1]) {
          const lens = new THREE.Mesh(g.goggleLens,
            new THREE.MeshStandardMaterial({ color: 0x88ccff, transparent: true, opacity: 0.6 }));
          lens.position.set(side * 0.08, 0.02, 0.2);
          this.head.add(lens);
        }
        break;
      }
      case 'float_ring': {
        const ring = new THREE.Mesh(g.floatRing, this.mats.accent);
        ring.position.y = 0.35;
        ring.rotation.x = Math.PI / 2;
        this.group.add(ring);
        break;
      }
      case 'cap': {
        const cap = new THREE.Mesh(g.cap, this.mats.accent);
        cap.position.y = 0.1;
        cap.scale.set(1.1, 0.5, 1.1);
        this.head.add(cap);

        const brim = new THREE.Mesh(g.capBrim, this.mats.accent);
        brim.position.set(0, 0.08, 0.15);
        brim.rotation.x = Math.PI / 2;
        this.head.add(brim);
        break;
      }
      case 'snorkel': {
        const tube = new THREE.Mesh(g.snorkel, this.mats.accent);
        tube.position.set(0.2, 0.1, 0);
        this.head.add(tube);

        const mouthpiece = new THREE.Mesh(
          new THREE.SphereGeometry(0.03, 4, 4),
          this.mats.accent
        );
        mouthpiece.position.set(0.12, -0.05, 0.15);
        this.head.add(mouthpiece);
        break;
      }
    }
  }

  update(dt, lateralInput, speed, isAirborne, isFalling) {
    this.animTime += dt * speed * 0.3;
    this.speed = speed;
    this.isAirborne = isAirborne;

    // Lean into turns
    const targetLean = -lateralInput * 0.4;
    this.leanAngle += (targetLean - this.leanAngle) * Math.min(1, dt * 8);
    this.body.rotation.z = this.leanAngle;
    this.head.rotation.z = this.leanAngle * 0.5;

    if (isFalling) {
      // Flailing animation
      this.leftArm.rotation.z = Math.sin(this.animTime * 15) * 1.5;
      this.rightArm.rotation.z = -Math.sin(this.animTime * 15 + 1) * 1.5;
      this.leftLeg.rotation.x = Math.sin(this.animTime * 12) * 0.8;
      this.rightLeg.rotation.x = -Math.sin(this.animTime * 12) * 0.8;
      this.body.rotation.x = Math.sin(this.animTime * 8) * 0.3;
      return;
    }

    if (isAirborne) {
      // Jump pose: arms up, legs tucked
      this.leftArm.rotation.z = -2.5;
      this.leftArm.rotation.x = 0;
      this.rightArm.rotation.z = 2.5;
      this.rightArm.rotation.x = 0;
      this.leftLeg.rotation.x = 0.5;
      this.rightLeg.rotation.x = 0.5;
      this.body.rotation.x = -0.2;
    } else {
      // Sliding animation: subtle bob and arm movement
      const bob = Math.sin(this.animTime * 3) * 0.03;
      this.body.position.y = 0.38 + bob;
      this.head.position.y = 0.72 + bob;

      // Arms relax with slight movement
      this.leftArm.rotation.z = -0.15 + Math.sin(this.animTime * 2) * 0.1;
      this.leftArm.rotation.x = -0.3 + Math.sin(this.animTime * 2.5) * 0.1;
      this.rightArm.rotation.z = 0.15 - Math.sin(this.animTime * 2 + 0.5) * 0.1;
      this.rightArm.rotation.x = -0.3 - Math.sin(this.animTime * 2.5 + 0.5) * 0.1;

      // Legs slightly apart, subtle sway
      this.leftLeg.rotation.x = -0.1 + Math.sin(this.animTime * 2) * 0.05;
      this.rightLeg.rotation.x = -0.1 - Math.sin(this.animTime * 2) * 0.05;

      this.body.rotation.x = -0.1; // Slight forward lean
    }

    // Head look direction based on lean
    this.head.rotation.y = -this.leanAngle * 0.3;
  }

  dispose() {
    // Materials are per-character, dispose them
    Object.values(this.mats).forEach(m => m.dispose());
    // Geometries are shared, don't dispose
  }
}
