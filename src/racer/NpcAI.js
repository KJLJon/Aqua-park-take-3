import { RacerState } from './Racer.js';
import { clamp, lerp } from '../utils/math.js';

// NPC personality parameters and decision-making

const NPC_PERSONALITIES = [
  { name: 'Speedy', skill: 0.9, risk: 0.7, aggression: 0.8 },
  { name: 'Steady', skill: 0.7, risk: 0.3, aggression: 0.4 },
  { name: 'Daredevil', skill: 0.6, risk: 0.95, aggression: 0.9 },
  { name: 'Careful', skill: 0.8, risk: 0.1, aggression: 0.2 },
  { name: 'Zigzag', skill: 0.5, risk: 0.5, aggression: 0.7 },
  { name: 'Smooth', skill: 0.85, risk: 0.4, aggression: 0.3 },
  { name: 'Reckless', skill: 0.4, risk: 0.85, aggression: 0.95 },
  { name: 'Pro', skill: 0.95, risk: 0.6, aggression: 0.5 },
  { name: 'Rookie', skill: 0.3, risk: 0.2, aggression: 0.3 },
  { name: 'Wild', skill: 0.55, risk: 0.8, aggression: 0.85 },
  { name: 'Cruiser', skill: 0.65, risk: 0.25, aggression: 0.15 },
  { name: 'Chaser', skill: 0.75, risk: 0.5, aggression: 0.7 },
];

export class NpcAI {
  constructor(racer, personalityIndex) {
    this.racer = racer;
    const p = NPC_PERSONALITIES[personalityIndex % NPC_PERSONALITIES.length];
    this.personality = { ...p };
    this.name = p.name;

    // Internal state
    this.targetU = 0;
    this.wobblePhase = Math.random() * Math.PI * 2;
    this.wobbleFreq = 0.5 + Math.random() * 1.5;
    this.wobbleAmp = (1 - p.skill) * 2;
    this.decisionMade = {};

    // Speed modifiers based on skill
    this.speedMod = 0.7 + p.skill * 0.35;
    this.steerAccuracy = p.skill;

    // Timer-based jump delay (replaces setTimeout)
    this.pendingJumpTimer = 0;
    this.pendingJumpBadChance = 0;
  }

  reset() {
    this.targetU = 0;
    this.wobblePhase = Math.random() * Math.PI * 2;
    this.decisionMade = {};
    this.pendingJumpTimer = 0;
    this.pendingJumpBadChance = 0;
  }

  update(dt, racers, trackData) {
    const racer = this.racer;

    if (racer.state === RacerState.WAITING ||
        racer.state === RacerState.FINISHED ||
        racer.state === RacerState.FALLING) {
      racer.lateralInput = 0;
      return;
    }

    this.wobblePhase += dt * this.wobbleFreq;

    const sample = trackData.getSampleAtS(racer.s);
    const halfWidth = sample.width / 2;

    // Handle pending jump timer
    if (this.pendingJumpTimer > 0) {
      this.pendingJumpTimer -= dt;
      if (this.pendingJumpTimer <= 0) {
        this.pendingJumpTimer = 0;
        if (racer.state === RacerState.SLIDING) {
          racer.jump();
          if (Math.random() > this.pendingJumpBadChance) {
            racer.verticalVelocity *= 0.5;
          }
        }
      }
    }

    // Base steering: follow centerline with target offset
    const wobble = Math.sin(this.wobblePhase) * this.wobbleAmp;
    const targetU = this.targetU + wobble;

    // Steer toward target lateral position
    const uError = targetU - racer.u;
    const steerStrength = clamp(uError * 2, -1, 1);
    racer.lateralInput = lerp(racer.lateralInput, steerStrength * this.steerAccuracy, Math.min(1, dt * 5));

    // Speed modification based on personality
    racer.maxSpeed = 28 * this.speedMod;
    racer.baseAccel = 12 * this.speedMod;

    // Decision points: shortcut attempts
    if (sample.decision && !this.decisionMade[Math.floor(racer.s)]) {
      this.decisionMade[Math.floor(racer.s)] = true;

      const tryShortcut = Math.random() < this.personality.risk;
      if (tryShortcut) {
        this.targetU = -2;
        // Schedule a jump via timer instead of setTimeout
        this.pendingJumpTimer = 0.2 + (1 - this.personality.skill) * 0.4;
        this.pendingJumpBadChance = this.personality.skill * 0.8;
      }
    }

    // Ramp handling - jump at ramps
    if (sample.ramp && racer.state === RacerState.SLIDING) {
      if (this.personality.risk > 0.5 && Math.random() < 0.3 * dt * 60) {
        racer.jump();
      }
    }

    // Aggression: try to overtake when behind
    if (this.personality.aggression > 0.5) {
      for (const other of racers) {
        if (other === racer) continue;
        if (other.state === RacerState.FALLING || other.state === RacerState.FINISHED) continue;
        const dist = other.s - racer.s;
        if (dist > 0 && dist < 10) {
          if (Math.abs(other.u - racer.u) < 1.5) {
            const avoidDir = racer.u > other.u ? 1 : -1;
            this.targetU = other.u + avoidDir * 2;
          }
        }
      }
    }

    // Safety: steer back toward center if near edge
    if (Math.abs(racer.u) > halfWidth * 0.7) {
      this.targetU = 0;
      racer.lateralInput = racer.u > 0 ? -0.8 : 0.8;
    }

    // Clamp target
    this.targetU = clamp(this.targetU, -halfWidth * 0.6, halfWidth * 0.6);

    // Random target drift
    if (Math.random() < dt * 0.5) {
      this.targetU = (Math.random() - 0.5) * halfWidth * this.personality.aggression;
    }
  }
}
