import * as THREE from 'three';
import { clamp, lerp } from '../utils/math.js';

// Racer states
export const RacerState = {
  WAITING: 'waiting',
  SLIDING: 'sliding',
  AIRBORNE: 'airborne',
  FALLING: 'falling',
  FINISHED: 'finished',
};

// Track-constraint based racer physics
export class Racer {
  constructor(trackData, character, index = 0) {
    this.trackData = trackData;
    this.character = character;
    this.index = index;
    this.isPlayer = false;

    // Track-space state
    this.s = 2; // distance along centerline
    this.u = 0; // lateral offset from centerline
    this.speed = 0;
    this.verticalVelocity = 0;
    this.lateralInput = 0; // -1..1

    // World position (computed from s, u)
    this.worldPos = new THREE.Vector3();
    this.worldRotation = new THREE.Quaternion();

    // State
    this.state = RacerState.WAITING;
    this.airTime = 0;
    this.fallDistance = 0;
    this.graceTimer = 0; // Grace period before falling when near edge

    // Shortcut tracking
    this.onShortcut = false;
    this.shortcutProgress = 0;

    // Race stats
    this.placement = index + 1;
    this.finishTime = 0;
    this.progress = 0;
    this.lastCheckpointS = 0;

    // Physics tuning
    this.gravity = 25;
    this.baseAccel = 12;
    this.maxSpeed = 28;
    this.friction = 0.3;
    this.steerSpeed = 8;
    this.airSteerSpeed = 2;
    this.jumpImpulse = 10;
    this.edgeGraceDuration = 0.15;

    // Raycasting
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 5;

    // Splash effect placeholder position
    this.splashPos = null;
    this.justLanded = false;
  }

  reset() {
    // Stagger start positions
    const row = Math.floor(this.index / 3);
    const col = this.index % 3;
    this.s = 1 + row * 1.5;
    this.u = (col - 1) * 2;
    this.speed = 0;
    this.verticalVelocity = 0;
    this.state = RacerState.WAITING;
    this.airTime = 0;
    this.graceTimer = 0;
    this.onShortcut = false;
    this.shortcutProgress = 0;
    this.finishTime = 0;
    this.progress = 0;
    this.lastCheckpointS = 0;
    this.lateralInput = 0;
    this.splashPos = null;
    this.justLanded = false;
    this._updateWorldPosition();
  }

  start() {
    if (this.state === RacerState.WAITING) {
      this.state = RacerState.SLIDING;
    }
  }

  jump() {
    if (this.state === RacerState.SLIDING) {
      this.verticalVelocity = this.jumpImpulse;
      this.state = RacerState.AIRBORNE;
      this.airTime = 0;
    }
  }

  update(dt, slideMeshes, raceTime) {
    if (this.state === RacerState.WAITING || this.state === RacerState.FINISHED) {
      this._updateWorldPosition();
      this.character.update(dt, 0, 0, false, false);
      return;
    }

    if (this.state === RacerState.FALLING) {
      this.verticalVelocity -= this.gravity * dt;
      this.worldPos.y += this.verticalVelocity * dt;
      this.fallDistance += Math.abs(this.verticalVelocity * dt);
      this.character.update(dt, 0, this.speed, false, true);
      this.character.group.position.copy(this.worldPos);
      return;
    }

    const sample = this.trackData.getSampleAtS(this.s);
    const halfWidth = sample.width / 2;
    const margin = 0.5;

    // Forward movement
    if (this.state === RacerState.SLIDING) {
      // Gravity-assisted acceleration based on slope
      const slope = -sample.tangent.y; // Positive when going downhill
      const accel = this.baseAccel + slope * 20;
      this.speed += accel * dt;
      this.speed -= this.speed * this.friction * dt;
      this.speed = clamp(this.speed, 0, this.maxSpeed);

      // Steering
      this.u += this.lateralInput * this.steerSpeed * dt;

      // Banking effect
      this.u += sample.bank * 3 * dt;

      // Ramp auto-jump
      if (sample.ramp && this.speed > 8) {
        this.verticalVelocity = this.jumpImpulse * 0.7;
        this.state = RacerState.AIRBORNE;
        this.airTime = 0;
      }

      // Edge checking
      if (Math.abs(this.u) > halfWidth - margin) {
        this.graceTimer += dt;
        if (this.graceTimer > this.edgeGraceDuration) {
          // Player raycasts for accurate fall detection; NPCs use simpler check
          const onSlide = this.isPlayer ? this._raycastSlide(slideMeshes) : true;
          if (!onSlide) {
            this.state = RacerState.FALLING;
            this.verticalVelocity = 2;
            this.fallDistance = 0;
            this.splashPos = this.worldPos.clone();
          }
        }
        // Push back from edge
        this.u = clamp(this.u, -(halfWidth - margin * 0.3), halfWidth - margin * 0.3);
      } else {
        this.graceTimer = 0;
      }

    } else if (this.state === RacerState.AIRBORNE) {
      // Air physics
      this.verticalVelocity -= this.gravity * dt;
      this.airTime += dt;

      // Limited air steering
      this.u += this.lateralInput * this.airSteerSpeed * dt;

      // Forward movement continues
      this.speed -= this.speed * this.friction * 0.3 * dt;

      // Check for landing — NPCs auto-land after short air time; player raycasts
      const hitSlide = this.isPlayer ? this._raycastSlide(slideMeshes) : (this.airTime > 0.3);
      if (hitSlide && this.verticalVelocity < 0 && this.airTime > 0.1) {
        // Check if landing position is on track
        if (Math.abs(this.u) < halfWidth - margin * 0.5) {
          this.state = RacerState.SLIDING;
          this.verticalVelocity = 0;
          this.airTime = 0;
          this.justLanded = true;
          this.splashPos = this.worldPos.clone();
        }
      }

      // Fall check
      if (this.airTime > 3.0 || this.worldPos.y < -20) {
        this.state = RacerState.FALLING;
        this.fallDistance = 0;
      }
    }

    // Advance along track
    this.s += this.speed * dt;

    // Finish check
    if (this.s >= this.trackData.finishS && this.state !== RacerState.FINISHED) {
      this.state = RacerState.FINISHED;
      this.finishTime = raceTime;
      this.speed *= 0.5;
    }

    // Update progress
    this.progress = this.trackData.getProgress(this.s);

    // Checkpoint tracking
    const cp = this.trackData.getLastCheckpoint(this.s);
    this.lastCheckpointS = cp.s;

    // Update world position
    this._updateWorldPosition();

    // Animate character
    this.character.update(
      dt,
      this.lateralInput,
      this.speed,
      this.state === RacerState.AIRBORNE,
      this.state === RacerState.FALLING
    );
  }

  _updateWorldPosition() {
    const sample = this.trackData.getSampleAtS(this.s);

    // Base position: centerline + lateral offset
    this.worldPos.copy(sample.pos);
    this.worldPos.add(sample.right.clone().multiplyScalar(this.u));

    // For airborne, add vertical offset
    if (this.state === RacerState.AIRBORNE) {
      this.worldPos.y += this.verticalVelocity * 0.05; // Visual offset
    }

    // Character orientation: face along tangent, up along normal
    const matrix = new THREE.Matrix4();
    const right = sample.right.clone();
    const up = sample.normal.clone();
    const forward = sample.tangent.clone();

    matrix.makeBasis(right, up, forward);
    this.worldRotation.setFromRotationMatrix(matrix);

    // Apply to character
    this.character.group.position.copy(this.worldPos);
    this.character.group.quaternion.copy(this.worldRotation);
  }

  _raycastSlide(slideMeshes) {
    if (!slideMeshes || slideMeshes.length === 0) return true;

    const origin = this.worldPos.clone();
    origin.y += 2;
    this.raycaster.set(origin, new THREE.Vector3(0, -1, 0));

    const hits = this.raycaster.intersectObjects(slideMeshes, false);
    return hits.length > 0 && hits[0].distance < 4;
  }

  respawnAtCheckpoint() {
    const cp = this.trackData.getLastCheckpoint(this.s);
    this.s = cp.s + 2;
    this.u = 0;
    this.speed = 5;
    this.verticalVelocity = 0;
    this.state = RacerState.SLIDING;
    this.airTime = 0;
    this.graceTimer = 0;
    this._updateWorldPosition();
  }
}
