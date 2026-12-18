export const MODES_CONFIG = {
  gridshot: {
    id: 'gridshot',
    name: 'Gridshot (Ultimate)',
    category: 'Flick / Speed',
    duration: 60,
    maxTargets: 3,
    targetRadius: 0.65,
    targetColor: 0x00f0ff,
    respawnInstantly: true,
    scorePerHit: 1000,
    penaltyPerMiss: 150,
    isTracking: false,
    moving: false,
    description: 'Aimlabs classic! 3 static targets constantly respawn. Maximize speed and consistency.'
  },
  spidershot: {
    id: 'spidershot',
    name: 'Spidershot (Precision)',
    category: 'Flick / Range',
    duration: 60,
    maxTargets: 1, // Central to outer flick
    targetRadius: 0.5,
    targetColor: 0xff0077,
    respawnInstantly: true,
    scorePerHit: 1200,
    penaltyPerMiss: 200,
    isTracking: false,
    moving: false,
    spiderPattern: true,
    description: 'Rapid flick training from center to random outer points. Develops reflex and spatial accuracy.'
  },
  microshot: {
    id: 'microshot',
    name: 'Microshot (Micro-Adjustment)',
    category: 'Precision / CS2',
    duration: 60,
    maxTargets: 2,
    targetRadius: 0.28, // Small micro targets
    targetColor: 0x00ff88,
    respawnInstantly: true,
    scorePerHit: 1500,
    penaltyPerMiss: 250,
    isTracking: false,
    moving: false,
    description: 'Small micro targets. Ideal for CS2 & Valorant headshot micro-adjustments and crosshair placement.'
  },
  tracking: {
    id: 'tracking',
    name: 'Sphere Tracking (Smoothness)',
    category: 'Tracking / Smoothness',
    duration: 60,
    maxTargets: 1,
    targetRadius: 0.7,
    targetColor: 0xffaa00,
    respawnInstantly: false,
    scorePerHit: 100, // score per second of lock
    penaltyPerMiss: 0,
    isTracking: true,
    isContinuousTracking: true, // hold the crosshair on the sphere; shooting is optional
    moving: true,
    moveSpeed: 6.5,
    description: 'Keep your crosshair smoothly locked onto the moving sphere. Trains tracking smoothness and control.'
  },
  reflex360: {
    id: 'reflex360',
    name: 'Reflex 360 (Surround)',
    category: 'Reflex / 360',
    duration: 60,
    maxTargets: 4,
    targetRadius: 0.6,
    targetColor: 0xbd00ff,
    respawnInstantly: true,
    scorePerHit: 1300,
    penaltyPerMiss: 200,
    isTracking: false,
    moving: false,
    surround360: true, // Targets appear all around 360 degrees
    description: 'Flick and eliminate targets appearing all around you in 360 degrees. Improves wide turns and awareness.'
  },
  strafing: {
    id: 'strafing',
    name: 'Strafe Targets (Dynamic)',
    category: 'Dynamic / AD Strafe',
    duration: 60,
    maxTargets: 3,
    targetRadius: 0.55,
    targetColor: 0x00e5ff,
    respawnInstantly: true,
    scorePerHit: 1100,
    penaltyPerMiss: 150,
    isTracking: false,
    moving: true,
    moveSpeed: 4.8,
    description: 'Shoot dynamic targets performing AD strafing movements. Replicates competitive CS & Valorant enemy motion.'
  },
  strafe_tracker: {
    id: 'strafe_tracker',
    name: 'AD Strafe Tracker (Humanoid)',
    category: 'Tracking / Enemy AD',
    duration: 60,
    maxTargets: 1,
    targetRadius: 1.1,
    targetDistance: 8.5, // Closer competitive duel distance (CS2 / Valorant bot range)
    targetColor: 0x00f0ff,
    respawnInstantly: true,
    scorePerHit: 100, // score per second of lock
    penaltyPerMiss: 0,
    isContinuousTracking: true, // Key flag: lock crosshair on target
    isHumanoid: true, // 3D Humanoid character (head, torso, arms, legs)
    moving: true,
    moveSpeed: 5.2,
    description: 'Track a moving humanoid enemy performing erratic A-D strafes and direction changes. Lock your crosshair on target!'
  }
};
