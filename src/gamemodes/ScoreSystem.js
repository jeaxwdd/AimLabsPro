import { soundManager } from '../audio/SoundEngine.js';

export class ScoreSystem {
  constructor() {
    this.reset();
  }

  reset() {
    this.score = 0;
    this.hits = 0;
    this.misses = 0;
    this.totalShots = 0;
    this.headshots = 0;
    this.streak = 0;
    this.maxStreak = 0;
    this.reactionTimes = [];
    this.sessionStartTime = 0;
    this.sessionEndTime = 0;
    this.activeTime = 0; // seconds actually played (pauses excluded), fed by the game loop
    // Continuous tracking metrics
    this.trackingTimeOn = 0; // seconds on-target
    this.trackingTimeTotal = 0; // total seconds elapsed in tracking mode
  }

  startSession() {
    this.reset();
    this.sessionStartTime = performance.now();
  }

  endSession() {
    this.sessionEndTime = performance.now();
  }

  recordHit(scoreGain, reactionTimeMs, isCrit = false) {
    this.hits++;
    this.totalShots++;
    this.streak++;
    if (this.streak > this.maxStreak) {
      this.maxStreak = this.streak;
    }

    if (isCrit) {
      this.headshots++;
    }

    if (reactionTimeMs > 0) {
      this.reactionTimes.push(reactionTimeMs);
    }

    // Streak bonus multiplier
    const multiplier = 1 + Math.min(this.streak * 0.05, 1.5);
    this.score += Math.round(scoreGain * multiplier);
  }

  recordMiss(penalty = 150) {
    this.misses++;
    this.totalShots++;
    this.streak = 0;
    this.score = Math.max(0, this.score - penalty);
    soundManager.playMissSound();
  }

  // Continuous tracking frame update (called every frame for tracking modes)
  recordTrackingTick(delta, isOnTarget, isCrit = false) {
    this.trackingTimeTotal += delta;
    if (isOnTarget) {
      this.trackingTimeOn += delta;
      this.streak += delta; // streak in seconds for tracking
      if (this.streak > this.maxStreak) {
        this.maxStreak = this.streak;
      }
      if (isCrit) {
        this.headshots++;
      }
      // Points scale smoothly with time-on-target + streak bonus
      const streakBonus = 1 + Math.min(this.streak * 0.15, 2.0);
      const points = 100 * delta * streakBonus;
      this.score += Math.round(points);
    } else {
      this.streak = 0;
    }
  }

  getAccuracy() {
    if (this.trackingTimeTotal > 0.5) {
      return (this.trackingTimeOn / this.trackingTimeTotal) * 100;
    }
    if (this.totalShots === 0) return 100;
    return (this.hits / this.totalShots) * 100;
  }

  getAverageReactionTime() {
    if (this.reactionTimes.length === 0) return 0;
    const sum = this.reactionTimes.reduce((a, b) => a + b, 0);
    return Math.round(sum / this.reactionTimes.length);
  }

  getStatsSummary() {
    const elapsed = Math.max(1, this.activeTime);
    const isTrackingMode = this.trackingTimeTotal > 0;
    const accuracyVal = this.getAccuracy().toFixed(1);
    return {
      score: this.score,
      hits: isTrackingMode ? Math.round(this.trackingTimeOn * 10) / 10 : this.hits,
      misses: isTrackingMode ? Math.round((this.trackingTimeTotal - this.trackingTimeOn) * 10) / 10 : this.misses,
      totalShots: this.totalShots,
      accuracy: accuracyVal,
      avgReactionTime: this.getAverageReactionTime(),
      maxStreak: isTrackingMode ? `${(Math.round(this.maxStreak * 10) / 10).toFixed(1)}s` : this.maxStreak,
      headshots: this.headshots,
      kps: (this.hits / elapsed).toFixed(2),
      isTrackingMode: isTrackingMode,
      trackingTimeOn: this.trackingTimeOn.toFixed(1),
      trackingPercent: accuracyVal
    };
  }
}
