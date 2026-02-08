import * as THREE from 'three';
import { TrackData, TOTAL_RACERS } from './track/TrackData.js';
import { TrackMesh } from './track/TrackMesh.js';
import { Character, PALETTES, ACCESSORIES } from './racer/Character.js';
import { Racer, RacerState } from './racer/Racer.js';
import { NpcAI } from './racer/NpcAI.js';
import { InputManager } from './ui/Input.js';
import { HUD } from './ui/HUD.js';
import { ScreenManager } from './ui/Screens.js';
import { getSettings, saveSettings, getBestTime, saveBestTime, saveBestPlacement, getCosmetics, saveCosmetics } from './utils/storage.js';
import { clamp, lerp } from './utils/math.js';

// ─── Game State ──────────────────────────────────────────────
const GameState = {
  MENU: 'menu',
  COUNTDOWN: 'countdown',
  RACING: 'racing',
  PAUSED: 'paused',
  FELL: 'fell',
  RESULTS: 'results',
};

class Game {
  constructor() {
    this.state = GameState.MENU;
    this.settings = getSettings();
    this.cosmetics = getCosmetics();

    // Three.js
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.clock = new THREE.Clock();

    // Game objects
    this.trackData = null;
    this.trackMesh = null;
    this.racers = [];
    this.npcAIs = [];
    this.player = null;

    // UI
    this.input = null;
    this.hud = null;
    this.screens = null;

    // Race state
    this.raceTime = 0;
    this.practiceMode = this.settings.practiceMode;

    // Camera
    this.cameraTarget = new THREE.Vector3();
    this.cameraPos = new THREE.Vector3();
    this.cameraLookTarget = new THREE.Vector3();
    this.cameraInitialized = false;

    // VFX
    this.splashParticles = [];

    // Results guard
    this._resultsShown = false;
    this._resultsTimer = 0;

    this._init();
  }

  _init() {
    const container = document.getElementById('app');

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: this.settings.graphicsQuality !== 'low',
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setClearColor(0x87CEEB);
    this._applyQualitySettings();
    container.appendChild(this.renderer.domElement);

    // Scene
    this.scene = new THREE.Scene();

    // Camera
    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.5, 500);
    this.camera.position.set(0, 90, 20);
    this.camera.lookAt(0, 80, -10);

    // Lighting
    this._setupLighting();

    // Sky/Fog
    this._setupEnvironment();

    // Track
    this.trackData = new TrackData();
    this.trackMesh = new TrackMesh(this.trackData);
    this.scene.add(this.trackMesh.group);

    // UI
    this.input = new InputManager(container);
    this.input.sensitivity = this.settings.sensitivity;
    this.input.setLeftHanded(this.settings.leftHanded);
    this.input.setVisible(false);

    this.hud = new HUD(container);
    this.hud.setVisible(false);

    this.screens = new ScreenManager(container);
    this._bindScreenEvents();

    // Create racers
    this._createRacers();

    // Resize handler
    window.addEventListener('resize', () => this._onResize());
    this._onResize();

    // Hide loading screen
    const loadingEl = document.getElementById('loading');
    if (loadingEl) {
      loadingEl.classList.add('hidden');
      setTimeout(() => loadingEl.remove(), 500);
    }

    // Show menu
    this.screens.showMainMenu(this.settings);

    // Start loop
    this._loop();

    // Register service worker
    this._registerSW();
  }

  _setupLighting() {
    // Hemisphere light for ambient
    const hemi = new THREE.HemisphereLight(0x88ccff, 0x446633, 0.8);
    this.scene.add(hemi);

    // Directional (sun) light
    this.sunLight = new THREE.DirectionalLight(0xffffff, 1.2);
    this.sunLight.position.set(50, 100, 30);
    this.sunLight.castShadow = this.settings.shadows;
    if (this.settings.shadows) {
      this.sunLight.shadow.mapSize.set(1024, 1024);
      this.sunLight.shadow.camera.near = 1;
      this.sunLight.shadow.camera.far = 200;
      this.sunLight.shadow.camera.left = -80;
      this.sunLight.shadow.camera.right = 80;
      this.sunLight.shadow.camera.top = 80;
      this.sunLight.shadow.camera.bottom = -80;
    }
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
  }

  _setupEnvironment() {
    // Fog
    this.scene.fog = new THREE.FogExp2(0x87CEEB, 0.003);

    // Sky gradient (simple large sphere)
    const skyGeo = new THREE.SphereGeometry(300, 16, 12);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: {
        topColor: { value: new THREE.Color(0x0077ff) },
        bottomColor: { value: new THREE.Color(0x87CEEB) },
        offset: { value: 20 },
        exponent: { value: 0.4 },
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPos.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        uniform float offset;
        uniform float exponent;
        varying vec3 vWorldPosition;
        void main() {
          float h = normalize(vWorldPosition + offset).y;
          gl_FragColor = vec4(mix(bottomColor, topColor, max(pow(max(h, 0.0), exponent), 0.0)), 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(sky);

    // Ground plane
    const groundGeo = new THREE.PlaneGeometry(600, 600);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x338844,
      roughness: 0.9,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.5;
    ground.receiveShadow = true;
    this.scene.add(ground);
  }

  _createRacers() {
    // Clear existing
    for (const r of this.racers) {
      this.scene.remove(r.character.group);
      r.character.dispose();
    }
    this.racers = [];
    this.npcAIs = [];

    const accessoryTypes = ACCESSORIES;

    for (let i = 0; i < TOTAL_RACERS; i++) {
      const isPlayer = i === 0;
      const paletteIdx = isPlayer ? this.cosmetics.palette : (i % PALETTES.length);
      const accIdx = isPlayer ? this.cosmetics.accessory : (i % accessoryTypes.length);
      const accType = accessoryTypes[accIdx];

      const character = new Character(paletteIdx, accType);
      const racer = new Racer(this.trackData, character, i);
      racer.isPlayer = isPlayer;

      this.scene.add(character.group);
      this.racers.push(racer);

      if (!isPlayer) {
        const ai = new NpcAI(racer, i - 1);
        this.npcAIs.push(ai);
      } else {
        this.player = racer;
      }
    }
  }

  _bindScreenEvents() {
    this.screens.on('startRace', () => this._startRace());
    this.screens.on('retry', () => this._startRace());
    this.screens.on('backToMenu', () => this._goToMenu());
    this.screens.on('respawn', () => this._respawnPlayer());
    this.screens.on('resume', () => this._resumeRace());
    this.screens.on('openSettings', () => {
      this.screens.showSettings(this.settings, (newSettings) => {
        this.settings = newSettings;
        saveSettings(newSettings);
        this._applySettings();
        if (this.state === GameState.PAUSED) {
          this.screens.showPause();
        } else {
          this.screens.showMainMenu(this.settings);
        }
      });
    });
    this.screens.on('openCosmetics', () => {
      this.screens.showCosmetics(this.cosmetics.palette, this.cosmetics.accessory, (pal, acc) => {
        this.cosmetics.palette = pal;
        this.cosmetics.accessory = acc;
        saveCosmetics(pal, acc);
        this._createRacers(); // Recreate with new cosmetics
        this.screens.showMainMenu(this.settings);
      });
    });
    this.screens.on('togglePractice', (enabled) => {
      this.practiceMode = enabled;
      this.settings.practiceMode = enabled;
      saveSettings(this.settings);
    });

    this.hud.onPause = () => {
      if (this.state === GameState.RACING) {
        this._pauseRace();
      }
    };
  }

  _startRace() {
    // Reset all racers
    for (const r of this.racers) r.reset();
    for (const ai of this.npcAIs) ai.reset();
    this.raceTime = 0;
    this.cameraInitialized = false;
    this._resultsShown = false;
    this._resultsTimer = 0;

    this.screens.showCountdown(() => {
      // GO!
      this.state = GameState.RACING;
      this.input.setVisible(true);
      this.hud.setVisible(true);
      for (const r of this.racers) r.start();
    });

    this.state = GameState.COUNTDOWN;
    this.input.setVisible(false);
    this.hud.setVisible(true);
  }

  _pauseRace() {
    this.state = GameState.PAUSED;
    this.input.setVisible(false);
    this.screens.showPause();
  }

  _resumeRace() {
    this.state = GameState.RACING;
    this.input.setVisible(true);
    this.screens.hide();
  }

  _respawnPlayer() {
    this.player.respawnAtCheckpoint();
    this.state = GameState.RACING;
    this.input.setVisible(true);
    this.screens.hide();
    this.hud.setVisible(true);
  }

  _goToMenu() {
    this.state = GameState.MENU;
    this.input.setVisible(false);
    this.hud.setVisible(false);
    this.screens.showMainMenu(this.settings);
    // Reset camera to overview
    this.cameraInitialized = false;
  }

  _showResults() {
    this.state = GameState.RESULTS;
    this.input.setVisible(false);

    // Build leaderboard from all racers sorted by progress/finish time
    const sorted = [...this.racers].sort((a, b) => {
      if (a.state === RacerState.FINISHED && b.state !== RacerState.FINISHED) return -1;
      if (b.state === RacerState.FINISHED && a.state !== RacerState.FINISHED) return 1;
      if (a.state === RacerState.FINISHED && b.state === RacerState.FINISHED) return a.finishTime - b.finishTime;
      return b.progress - a.progress;
    });

    const leaderboard = sorted.map((r, i) => ({
      placement: i + 1,
      name: r.isPlayer ? 'You' : (this.npcAIs.find(ai => ai.racer === r)?.name || `Racer ${r.index + 1}`),
      time: r.finishTime,
      finished: r.state === RacerState.FINISHED,
      isPlayer: r.isPlayer,
    }));

    const playerEntry = leaderboard.find(e => e.isPlayer);
    const playerPlacement = playerEntry ? playerEntry.placement : TOTAL_RACERS;
    const playerTime = this.player.finishTime || this.raceTime;

    const isNewBest = saveBestTime('default', playerTime);
    saveBestPlacement('default', playerPlacement);

    this.screens.showResults(playerPlacement, playerTime, leaderboard, isNewBest);
  }

  _applyQualitySettings() {
    const q = this.settings.graphicsQuality;
    let pixelRatio = Math.min(window.devicePixelRatio, this.settings.maxPixelRatio || 1.5);
    if (q === 'low') pixelRatio = Math.min(pixelRatio, 1.0);
    if (q === 'high') pixelRatio = Math.min(window.devicePixelRatio, 2.0);
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.shadowMap.enabled = this.settings.shadows;
    if (this.settings.shadows) {
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
  }

  _applySettings() {
    this._applyQualitySettings();
    this.input.sensitivity = this.settings.sensitivity;
    this.input.setLeftHanded(this.settings.leftHanded);
    if (this.sunLight) {
      this.sunLight.castShadow = this.settings.shadows;
    }
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;

    // Adapt FOV for portrait vs landscape
    const isPortrait = h > w;
    this.camera.fov = isPortrait ? 70 : 55;
    this.camera.updateProjectionMatrix();
  }

  _updateCamera(dt) {
    if (!this.player) return;

    const sample = this.trackData.getSampleAtS(this.player.s);
    const isPortrait = window.innerHeight > window.innerWidth;

    // Chase camera parameters
    const followDist = isPortrait ? 10 : 12;
    const followHeight = isPortrait ? 6 : 5;
    const lookAhead = isPortrait ? 6 : 8;

    // Target position: behind and above the player
    const behind = sample.tangent.clone().multiplyScalar(-followDist);
    const up = new THREE.Vector3(0, followHeight, 0);

    const targetCamPos = this.player.worldPos.clone().add(behind).add(up);

    // Look-at target: ahead of the player
    const aheadSample = this.trackData.getSampleAtS(this.player.s + lookAhead);
    const targetLook = aheadSample.pos.clone();
    targetLook.y += 1;

    if (!this.cameraInitialized) {
      this.cameraPos.copy(targetCamPos);
      this.cameraLookTarget.copy(targetLook);
      this.cameraInitialized = true;
    }

    // Smooth follow
    const followSpeed = 4;
    this.cameraPos.lerp(targetCamPos, Math.min(1, followSpeed * dt));
    this.cameraLookTarget.lerp(targetLook, Math.min(1, followSpeed * dt));

    this.camera.position.copy(this.cameraPos);
    this.camera.lookAt(this.cameraLookTarget);

    // Move sun shadow camera with player for better shadow quality
    if (this.sunLight && this.settings.shadows) {
      this.sunLight.target.position.copy(this.player.worldPos);
      this.sunLight.position.copy(this.player.worldPos).add(new THREE.Vector3(50, 100, 30));
    }
  }

  _updateRacePlacements() {
    // Sort racers by progress for live placement
    const sorted = [...this.racers].sort((a, b) => {
      if (a.state === RacerState.FINISHED && b.state !== RacerState.FINISHED) return -1;
      if (b.state === RacerState.FINISHED && a.state !== RacerState.FINISHED) return 1;
      if (a.state === RacerState.FINISHED && b.state === RacerState.FINISHED) return a.finishTime - b.finishTime;
      if (Math.abs(a.progress - b.progress) < 0.001) return b.speed - a.speed;
      return b.progress - a.progress;
    });

    for (let i = 0; i < sorted.length; i++) {
      sorted[i].placement = i + 1;
    }
  }

  _updateSplashParticles(dt) {
    for (let i = this.splashParticles.length - 1; i >= 0; i--) {
      const p = this.splashParticles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        this.splashParticles.splice(i, 1);
        continue;
      }
      p.vel.y -= 15 * dt;
      p.mesh.position.add(p.vel.clone().multiplyScalar(dt));
      p.mesh.material.opacity = p.life / p.maxLife;
      p.mesh.scale.setScalar(1 - (1 - p.life / p.maxLife) * 0.5);
    }
  }

  _spawnSplash(pos) {
    if (!this.settings.vfxSplash) return;
    const count = 8;
    const geo = new THREE.SphereGeometry(0.15, 4, 3);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x88ddff,
      transparent: true,
      opacity: 0.8,
    });

    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, mat.clone());
      mesh.position.copy(pos);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const speed = 3 + Math.random() * 5;
      const vel = new THREE.Vector3(
        Math.cos(angle) * speed,
        5 + Math.random() * 5,
        Math.sin(angle) * speed
      );
      const life = 0.5 + Math.random() * 0.5;
      this.scene.add(mesh);
      this.splashParticles.push({ mesh, vel, life, maxLife: life });
    }
  }

  _loop() {
    requestAnimationFrame(() => this._loop());

    const dt = Math.min(this.clock.getDelta(), 1 / 30); // Cap dt

    // Update input
    this.input.update();

    if (this.state === GameState.RACING) {
      this.raceTime += dt;

      // Player input
      this.player.lateralInput = this.input.steerX;
      if (this.input.jumpJustPressed) {
        this.player.jump();
      }

      // Update all racers
      for (const racer of this.racers) {
        racer.update(dt, this.trackMesh.slideMeshes, this.raceTime);

        // Check for splash on landing
        if (racer.justLanded && racer.splashPos) {
          this._spawnSplash(racer.splashPos);
          racer.justLanded = false;
        }
      }

      // Update NPCs
      for (const ai of this.npcAIs) {
        ai.update(dt, this.racers, this.trackData);
      }

      // Check player state
      if (this.player.state === RacerState.FALLING) {
        if (this.player.fallDistance > 5) {
          this.state = GameState.FELL;
          this.input.setVisible(false);
          this._spawnSplash(this.player.worldPos);
          this.screens.showFellScreen(this.practiceMode);
        }
      }

      // Check if player finished — start a delay timer before showing results
      if (this.player.state === RacerState.FINISHED && !this._resultsShown) {
        if (this._resultsTimer === 0) this._resultsTimer = 1.5; // seconds delay
        this._resultsTimer -= dt;
        if (this._resultsTimer <= 0) {
          this._resultsShown = true;
          this._showResults();
        }
      }

      // Update placements
      this._updateRacePlacements();

      // Update HUD
      const positions = this.racers.map(r => ({
        progress: r.progress,
        isPlayer: r.isPlayer,
        u: r.u,
      }));
      this.hud.update(
        this.player.placement,
        TOTAL_RACERS,
        this.raceTime,
        this.player.speed,
        this.player.progress,
        positions
      );
    } else if (this.state === GameState.COUNTDOWN) {
      // During countdown, keep camera on player
      this._updateCamera(dt);
    } else if (this.state === GameState.MENU) {
      // Slowly orbit camera around the track for menu
      const t = this.clock.elapsedTime * 0.1;
      this.camera.position.set(
        Math.cos(t) * 80,
        60 + Math.sin(t * 0.5) * 10,
        Math.sin(t) * 80
      );
      this.camera.lookAt(0, 30, -30);
    }

    // Update splash particles
    this._updateSplashParticles(dt);

    // Update camera during racing
    if (this.state === GameState.RACING || this.state === GameState.FELL || this.state === GameState.RESULTS) {
      this._updateCamera(dt);
    }

    // Render
    this.renderer.render(this.scene, this.camera);
  }

  async _registerSW() {
    if ('serviceWorker' in navigator) {
      try {
        const basePath = import.meta.env.BASE_URL || '/Aqua-park-take-3/';
        const reg = await navigator.serviceWorker.register(basePath + 'sw.js', {
          scope: basePath,
        });
        console.log('SW registered:', reg.scope);
      } catch (e) {
        console.warn('SW registration failed:', e);
      }
    }
  }
}

// Start
new Game();
