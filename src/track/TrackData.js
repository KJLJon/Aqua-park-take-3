import * as THREE from 'three';
import { catmullRomPoint, catmullRomTangent, lerp } from '../utils/math.js';

// Track definition: control points, widths, banking, special zones
// The track descends from a high starting platform down a water slide

export const TRACK_WIDTH_DEFAULT = 6.0;
export const TRACK_WALL_HEIGHT = 1.2;
export const TOTAL_RACERS = 13;

// Control points for the main track path
// Y is height (descending), X/Z are horizontal
const CONTROL_POINTS = [
  // Start platform - flat
  { x: 0, y: 80, z: 0, width: 10, bank: 0 },
  { x: 0, y: 78, z: -15, width: 8, bank: 0 },

  // First descent - straight drop
  { x: 0, y: 70, z: -35, width: 7, bank: 0 },
  { x: 0, y: 58, z: -60, width: 6, bank: 0 },

  // Turn 1 - banked right
  { x: 15, y: 50, z: -80, width: 7, bank: 0.4 },
  { x: 35, y: 44, z: -85, width: 7, bank: 0.5 },
  { x: 50, y: 38, z: -75, width: 6, bank: 0.3 },

  // Ramp 1
  { x: 58, y: 35, z: -60, width: 6, bank: 0, ramp: true },
  { x: 60, y: 34, z: -48, width: 6, bank: 0 },

  // Turn 2 - banked left with descent
  { x: 55, y: 30, z: -30, width: 7, bank: -0.4 },
  { x: 40, y: 26, z: -18, width: 7, bank: -0.5 },
  { x: 25, y: 22, z: -20, width: 6, bank: -0.3 },

  // Shortcut gap area — main path goes right, shortcut jumps left
  { x: 15, y: 18, z: -30, width: 6, bank: 0, decision: true },
  { x: 5, y: 15, z: -45, width: 7, bank: 0 },

  // Turn 3 - tight banked right
  { x: -5, y: 12, z: -60, width: 7, bank: 0.5 },
  { x: -20, y: 9, z: -65, width: 7, bank: 0.6 },
  { x: -35, y: 7, z: -55, width: 6, bank: 0.4 },

  // Ramp 2
  { x: -40, y: 5, z: -40, width: 6, bank: 0, ramp: true },
  { x: -38, y: 4, z: -30, width: 6, bank: 0 },

  // Final descent
  { x: -30, y: 2, z: -15, width: 7, bank: -0.2 },
  { x: -20, y: 1, z: -5, width: 8, bank: 0 },

  // Finish area - wide and flat
  { x: -15, y: 0.5, z: 10, width: 10, bank: 0 },
  { x: -15, y: 0.3, z: 25, width: 12, bank: 0, finish: true },
  { x: -15, y: 0.2, z: 40, width: 12, bank: 0 },
];

// Shortcut path that branches off
const SHORTCUT_POINTS = [
  { x: 15, y: 18, z: -30, width: 4, bank: 0 },     // same as decision point
  { x: 8, y: 16.5, z: -34, width: 4, bank: 0 },     // gap start - must jump
  // gap here (no surface for ~8 units)
  { x: -5, y: 12, z: -46, width: 4.5, bank: 0 },    // landing
  { x: -5, y: 12, z: -55, width: 5, bank: 0 },       // merges back
];

export class TrackData {
  constructor() {
    this.samples = [];
    this.totalLength = 0;
    this.shortcutSamples = [];
    this.shortcutStartS = 0;
    this.shortcutEndS = 0;
    this.checkpoints = [];
    this.finishS = 0;
    this._buildSamples();
  }

  _buildSamples() {
    const cp = CONTROL_POINTS.map(p => ({
      pos: new THREE.Vector3(p.x, p.y, p.z),
      width: p.width || TRACK_WIDTH_DEFAULT,
      bank: p.bank || 0,
      ramp: p.ramp || false,
      decision: p.decision || false,
      finish: p.finish || false,
    }));

    const SAMPLES_PER_SEG = 15;
    const n = cp.length;
    let cumDist = 0;
    let prevPos = null;

    for (let i = 0; i < n - 1; i++) {
      const i0 = Math.max(0, i - 1);
      const i1 = i;
      const i2 = Math.min(n - 1, i + 1);
      const i3 = Math.min(n - 1, i + 2);

      const steps = (i === n - 2) ? SAMPLES_PER_SEG + 1 : SAMPLES_PER_SEG;
      for (let j = 0; j < steps; j++) {
        const t = j / SAMPLES_PER_SEG;
        const pos = catmullRomPoint(cp[i0].pos, cp[i1].pos, cp[i2].pos, cp[i3].pos, t);
        const tangent = catmullRomTangent(cp[i0].pos, cp[i1].pos, cp[i2].pos, cp[i3].pos, t);
        const width = lerp(cp[i1].width, cp[i2].width, t);
        const bank = lerp(cp[i1].bank, cp[i2].bank, t);
        const isRamp = (cp[i1].ramp && t < 0.5) || (cp[i2].ramp && t >= 0.3);
        const isDecision = cp[i1].decision && t < 0.3;
        const isFinish = cp[i2].finish && t > 0.7;

        if (prevPos) {
          cumDist += pos.distanceTo(prevPos);
        }

        // Compute normal (up direction considering banking)
        const worldUp = new THREE.Vector3(0, 1, 0);
        const right = new THREE.Vector3().crossVectors(tangent, worldUp).normalize();
        const normal = new THREE.Vector3().crossVectors(right, tangent).normalize();

        // Apply banking rotation around tangent
        if (Math.abs(bank) > 0.001) {
          const bankQuat = new THREE.Quaternion().setFromAxisAngle(tangent, bank);
          normal.applyQuaternion(bankQuat);
          right.crossVectors(tangent, normal).normalize().negate();
        }

        this.samples.push({
          pos: pos.clone(),
          tangent: tangent.clone(),
          normal: normal.clone(),
          right: right.clone(),
          width,
          bank,
          s: cumDist,
          ramp: isRamp,
          decision: isDecision,
          finish: isFinish,
        });

        if (isFinish && this.finishS === 0) {
          this.finishS = cumDist;
        }

        prevPos = pos.clone();
      }
    }

    this.totalLength = cumDist;

    // Set up checkpoints every ~20% of track
    const checkpointCount = 5;
    for (let i = 0; i <= checkpointCount; i++) {
      const targetS = (i / checkpointCount) * this.totalLength;
      const sample = this.getSampleAtS(targetS);
      this.checkpoints.push({ s: targetS, pos: sample.pos.clone() });
    }

    // Build shortcut samples
    this._buildShortcut();
  }

  _buildShortcut() {
    const cp = SHORTCUT_POINTS.map(p => ({
      pos: new THREE.Vector3(p.x, p.y, p.z),
      width: p.width || 4,
      bank: p.bank || 0,
    }));

    // Find the s-value where the shortcut branches off (decision point on main track)
    for (const sample of this.samples) {
      if (sample.decision) {
        this.shortcutStartS = sample.s;
        break;
      }
    }

    const SAMPLES_PER_SEG = 10;
    const n = cp.length;
    let cumDist = 0;
    let prevPos = null;

    for (let i = 0; i < n - 1; i++) {
      const i0 = Math.max(0, i - 1);
      const i1 = i;
      const i2 = Math.min(n - 1, i + 1);
      const i3 = Math.min(n - 1, i + 2);

      const steps = (i === n - 2) ? SAMPLES_PER_SEG + 1 : SAMPLES_PER_SEG;
      for (let j = 0; j < steps; j++) {
        const t = j / SAMPLES_PER_SEG;
        const pos = catmullRomPoint(cp[i0].pos, cp[i1].pos, cp[i2].pos, cp[i3].pos, t);
        const tangent = catmullRomTangent(cp[i0].pos, cp[i1].pos, cp[i2].pos, cp[i3].pos, t);
        const width = lerp(cp[i1].width, cp[i2].width, t);
        const bank = lerp(cp[i1].bank, cp[i2].bank, t);

        if (prevPos) cumDist += pos.distanceTo(prevPos);

        const worldUp = new THREE.Vector3(0, 1, 0);
        const right = new THREE.Vector3().crossVectors(tangent, worldUp).normalize();
        const normal = new THREE.Vector3().crossVectors(right, tangent).normalize();

        // Mark gap zone (between index 1 and 2 of shortcut = the jump gap)
        const gapStart = 0.25;
        const gapEnd = 0.65;
        const progress = (i * SAMPLES_PER_SEG + j) / ((n - 1) * SAMPLES_PER_SEG);
        const isGap = progress > gapStart && progress < gapEnd;

        this.shortcutSamples.push({
          pos: pos.clone(),
          tangent: tangent.clone(),
          normal: normal.clone(),
          right: right.clone(),
          width,
          bank,
          s: cumDist,
          isGap,
        });

        prevPos = pos.clone();
      }
    }

    // shortcutEndS: find nearest main track s for the end of shortcut
    const lastShortcutPos = this.shortcutSamples[this.shortcutSamples.length - 1].pos;
    let bestDist = Infinity;
    for (const sample of this.samples) {
      const d = sample.pos.distanceTo(lastShortcutPos);
      if (d < bestDist) {
        bestDist = d;
        this.shortcutEndS = sample.s;
      }
    }
  }

  getSampleAtS(s) {
    s = Math.max(0, Math.min(this.totalLength, s));
    // Binary search for the right segment
    let lo = 0, hi = this.samples.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (this.samples[mid].s <= s) lo = mid;
      else hi = mid;
    }

    const a = this.samples[lo];
    const b = this.samples[hi];
    if (Math.abs(b.s - a.s) < 0.0001) return { ...a };

    const t = (s - a.s) / (b.s - a.s);
    return {
      pos: new THREE.Vector3().lerpVectors(a.pos, b.pos, t),
      tangent: new THREE.Vector3().lerpVectors(a.tangent, b.tangent, t).normalize(),
      normal: new THREE.Vector3().lerpVectors(a.normal, b.normal, t).normalize(),
      right: new THREE.Vector3().lerpVectors(a.right, b.right, t).normalize(),
      width: lerp(a.width, b.width, t),
      bank: lerp(a.bank, b.bank, t),
      s,
      ramp: t < 0.5 ? a.ramp : b.ramp,
      decision: t < 0.5 ? a.decision : b.decision,
      finish: t < 0.5 ? a.finish : b.finish,
    };
  }

  getProgress(s) {
    return Math.max(0, Math.min(1, s / this.totalLength));
  }

  getLastCheckpoint(s) {
    let best = this.checkpoints[0];
    for (const cp of this.checkpoints) {
      if (cp.s <= s) best = cp;
      else break;
    }
    return best;
  }
}
