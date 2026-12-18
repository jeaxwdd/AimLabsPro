import * as THREE from 'three';
import { soundManager } from '../audio/SoundEngine.js';
import { settingsManager } from '../core/SettingsManager.js';

export class TargetManager {
  constructor(scene, particleSystem) {
    this.scene = scene;
    this.particleSystem = particleSystem;
    this.targets = []; // active targets array
    this.targetGroup = new THREE.Group();
    this.scene.add(this.targetGroup);

    this.currentModeDef = null;
    this._cache = new Map();
    this.spiderToggle = false; // For spidershot center vs outer alternate
    this.spawnBounds = {
      minX: -6.5, maxX: 6.5,
      minY: 1.2, maxY: 4.8,
      z: -16.5 // wall distance
    };

    // Pre-allocated humanoid geometries to eliminate geometry instantiations on spawn
    this._humanoidGeoms = {
      head: new THREE.SphereGeometry(0.32, 14, 12),
      visor: new THREE.BoxGeometry(0.42, 0.14, 0.22),
      neck: new THREE.CylinderGeometry(0.14, 0.16, 0.16, 8),
      torso: new THREE.BoxGeometry(1.05, 1.15, 0.55),
      corePlate: new THREE.BoxGeometry(0.72, 0.65, 0.58),
      chestLight: new THREE.RingGeometry(0.16, 0.26, 20),
      shoulder: new THREE.BoxGeometry(0.34, 0.3, 0.42),
      arm: new THREE.BoxGeometry(0.28, 1.0, 0.28),
      waist: new THREE.BoxGeometry(0.9, 0.16, 0.48),
      leg: new THREE.BoxGeometry(0.34, 1.0, 0.34),
      knee: new THREE.BoxGeometry(0.24, 0.22, 0.1),
      lockRing: new THREE.RingGeometry(1.05, 1.15, 32),
      barBg: new THREE.PlaneGeometry(1.4, 0.16),
      barFill: new THREE.PlaneGeometry(1.34, 0.12)
    };

    // Pre-allocated shared humanoid materials
    this._humanoidMats = {
      bodyMat: new THREE.MeshBasicMaterial({ color: 0x182436 }),
      headMat: new THREE.MeshBasicMaterial({ color: 0xff1744 }),
      visorMat: new THREE.MeshBasicMaterial({ color: 0x00f0ff }),
      jointMat: new THREE.MeshBasicMaterial({ color: 0x0a101d }),
      chestLightMat: new THREE.MeshBasicMaterial({ color: 0x00f0ff, side: THREE.DoubleSide }),
      barBgMat: new THREE.MeshBasicMaterial({ color: 0x050a14, side: THREE.DoubleSide })
    };
  }

  setMode(modeDef, mapDistance = 16.5) {
    this.clearAllTargets();
    this.currentModeDef = modeDef;
    const dist = modeDef?.targetDistance || mapDistance;
    this.spawnBounds.z = -dist;
  }

  // Geometries/materials are cached and shared, never disposed per target:
  // disposing the last material of a shader makes three.js delete the WebGL
  // program, and the next spawn recompiles it (a visible freeze on every hit).
  cached(key, make) {
    if (!this._cache.has(key)) this._cache.set(key, make());
    return this._cache.get(key);
  }

  createTargetMesh(radius, colorHex) {
    const group = new THREE.Group();
    const c = new THREE.Color(colorHex).getHex();

    // Lambert + emissive: readable 3D shading that stays bright in dark arenas
    const mainSphere = new THREE.Mesh(
      this.cached(`sphere:${radius}`, () => new THREE.SphereGeometry(radius, 20, 14)),
      this.cached(`mat:${c}`, () => new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: 0.45 }))
    );
    group.add(mainSphere);

    // Bullseye core (raycast proxy for the crit zone)
    const core = new THREE.Mesh(
      this.cached(`core:${radius}`, () => new THREE.SphereGeometry(radius * 0.42, 8, 8)),
      this.cached('mat:core', () => new THREE.MeshBasicMaterial({ color: 0xffffff }))
    );
    group.add(core);

    // Outer rim ring
    const ring = new THREE.Mesh(
      this.cached(`ring:${radius}`, () => new THREE.RingGeometry(radius * 0.98, radius * 1.05, 14)),
      this.cached('mat:ring', () => new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }))
    );
    ring.position.z = 0.01;
    group.add(ring);

    // Spawn Animation Scale
    group.scale.set(0.01, 0.01, 0.01);
    return { group, mainSphere, core, radius, isHumanoid: false };
  }

  // Create a stylized 3D Humanoid character (head, torso, arms, legs, glowing visor, health bar)
  createHumanoidMesh(colorHex) {
    const group = new THREE.Group();
    const g = this._humanoidGeoms;
    const m = this._humanoidMats;

    // Per-instance armor material (can be colored by settings)
    const armorMat = new THREE.MeshBasicMaterial({ color: colorHex });

    // Head (Headshot crit zone - radius 0.32, y = 2.45)
    const head = new THREE.Mesh(g.head, m.headMat);
    head.position.y = 2.45;
    group.add(head);

    // Glowing Helmet Visor (Front face)
    const visor = new THREE.Mesh(g.visor, m.visorMat);
    visor.position.set(0, 2.48, 0.24);
    group.add(visor);

    // Neck
    const neck = new THREE.Mesh(g.neck, m.jointMat);
    neck.position.y = 2.22;
    group.add(neck);

    // Torso (center y = 1.62, height 1.15)
    const torso = new THREE.Mesh(g.torso, armorMat);
    torso.position.y = 1.62;
    group.add(torso);

    // Chest Plate Core (Tactical detail)
    const corePlate = new THREE.Mesh(g.corePlate, m.bodyMat);
    corePlate.position.y = 1.72;
    group.add(corePlate);

    // Glowing Reactor Core (Chest Center Ring)
    const chestLight = new THREE.Mesh(g.chestLight, m.chestLightMat);
    chestLight.position.set(0, 1.72, 0.31);
    group.add(chestLight);

    // Shoulders
    const leftShoulder = new THREE.Mesh(g.shoulder, armorMat);
    leftShoulder.position.set(-0.72, 2.05, 0);
    group.add(leftShoulder);

    const rightShoulder = new THREE.Mesh(g.shoulder, armorMat);
    rightShoulder.position.set(0.72, 2.05, 0);
    group.add(rightShoulder);

    // Arms
    const leftArm = new THREE.Mesh(g.arm, m.bodyMat);
    leftArm.position.set(-0.72, 1.48, 0);
    group.add(leftArm);

    const rightArm = new THREE.Mesh(g.arm, m.bodyMat);
    rightArm.position.set(0.72, 1.48, 0);
    group.add(rightArm);

    // Belt / Waist joint
    const waist = new THREE.Mesh(g.waist, m.jointMat);
    waist.position.y = 1.02;
    group.add(waist);

    // Legs
    const leftLeg = new THREE.Mesh(g.leg, m.bodyMat);
    leftLeg.position.set(-0.3, 0.5, 0);
    group.add(leftLeg);

    const rightLeg = new THREE.Mesh(g.leg, m.bodyMat);
    rightLeg.position.set(0.3, 0.5, 0);
    group.add(rightLeg);

    // Knee Armor Plates (Glow highlights)
    const leftKnee = new THREE.Mesh(g.knee, armorMat);
    leftKnee.position.set(-0.3, 0.52, 0.2);
    group.add(leftKnee);

    const rightKnee = new THREE.Mesh(g.knee, armorMat);
    rightKnee.position.set(0.3, 0.52, 0.2);
    group.add(rightKnee);

    // Sci-Fi Tracking Lock Ring (Hovers around Torso)
    const lockRingMat = new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85
    });
    const lockRing = new THREE.Mesh(g.lockRing, lockRingMat);
    lockRing.position.set(0, 1.62, 0.25);
    group.add(lockRing);

    // Lock Progress Bar above head (Shows live tracking quality: RED -> YELLOW -> GREEN)
    const barBg = new THREE.Mesh(g.barBg, m.barBgMat);
    barBg.position.set(0, 2.95, 0.05);
    group.add(barBg);

    const barFillMat = new THREE.MeshBasicMaterial({ color: 0x00ff66, side: THREE.DoubleSide });
    const barFill = new THREE.Mesh(g.barFill, barFillMat);
    barFill.position.set(0, 2.95, 0.06);
    group.add(barFill);

    // Hit-box / Raycast proxy meshes
    const hitMeshes = [head, torso, corePlate, leftShoulder, rightShoulder, leftArm, rightArm, leftLeg, rightLeg];

    group.scale.set(0.01, 0.01, 0.01);
    return {
      group,
      mainSphere: torso, // main body reference
      core: head, // headshot crit reference
      head,
      torso,
      hitMeshes,
      lockRing,
      barFill,
      armorMat,
      radius: 1.1,
      isHumanoid: true
    };
  }

  spawnTarget() {
    if (!this.currentModeDef) return;

    const sizeMult = settingsManager.get('targetSizeMult') || 1.0;
    const customColor = settingsManager.get('targetColor');
    const color = customColor || this.currentModeDef.targetColor;

    let targetObj;
    if (this.currentModeDef.isHumanoid) {
      targetObj = this.createHumanoidMesh(color);
    } else {
      const r = this.currentModeDef.targetRadius * sizeMult;
      targetObj = this.createTargetMesh(r, color);
    }

    // Spidershot alternates center <-> outer flick
    const toCenter = this.currentModeDef.spiderPattern && this.spiderToggle;
    if (this.currentModeDef.spiderPattern) this.spiderToggle = !this.spiderToggle;

    // Retry a few times so new targets never overlap existing ones
    const minGap = targetObj.radius * 2.6;
    let pos;
    for (let attempt = 0; attempt < 12; attempt++) {
      pos = this.pickSpawnPosition(toCenter);
      if (toCenter || this.targets.every(t => t.group.position.distanceTo(pos) > minGap)) break;
    }
    const { x, y, z } = pos;

    targetObj.group.position.set(x, y, z);
    if (this.currentModeDef.surround360) {
      targetObj.group.lookAt(0, y, 0);
    }

    this.targetGroup.add(targetObj.group);

    const initialSpeed = this.currentModeDef.moveSpeed || 4;
    const targetData = {
      ...targetObj,
      spawnTime: performance.now(),
      targetScale: 1.0,
      currentScale: 0.01,
      isDying: false,
      color: color,
      // Humanoid A-D strafe specific timers
      strafeDirection: Math.random() > 0.5 ? 1 : -1,
      strafeTimer: 0,
      nextStrafeChange: 0.6 + Math.random() * 0.8, // erratic direction flip
      isLocked: false,
      lockRatio: 0,
      // Movement variables
      velocity: new THREE.Vector3(
        this.currentModeDef.moving ? (Math.random() > 0.5 ? 1 : -1) * initialSpeed : 0,
        this.currentModeDef.isHumanoid ? 0 : (this.currentModeDef.moving ? (Math.random() - 0.5) * 2 : 0),
        0
      )
    };

    this.targets.push(targetData);
    return targetData;
  }

  pickSpawnPosition(toCenter) {
    const m = this.currentModeDef;
    const b = this.spawnBounds;
    if (m.isHumanoid) {
      // Humanoid stands on the floor
      return new THREE.Vector3((Math.random() - 0.5) * 6.0, 0, b.z);
    }
    if (m.surround360) {
      const angle = Math.random() * Math.PI * 2;
      const distance = 9 + Math.random() * 4;
      return new THREE.Vector3(Math.sin(angle) * distance, 1.2 + Math.random() * 2.8, Math.cos(angle) * distance);
    }
    if (m.spiderPattern) {
      return toCenter
        ? new THREE.Vector3(0, 2.4, b.z)
        : new THREE.Vector3((Math.random() - 0.5) * 11, 1.2 + Math.random() * 3.4, b.z);
    }
    return new THREE.Vector3(
      b.minX + Math.random() * (b.maxX - b.minX),
      b.minY + Math.random() * (b.maxY - b.minY),
      b.z
    );
  }

  populateTargets() {
    if (!this.currentModeDef) return;
    while (this.targets.length < this.currentModeDef.maxTargets) {
      this.spawnTarget();
    }
  }

  onTargetHit(targetData, isCrit = false) {
    if (targetData.isDying) return;
    targetData.isDying = true;

    // Trigger hit sound
    soundManager.playHitSound(isCrit);

    // Particle explosion
    this.particleSystem.createTargetExplosion(
      targetData.group.position,
      targetData.color,
      targetData.isHumanoid ? 45 : 35
    );

    this.disposeTarget(targetData);

    // Remove from active array
    const idx = this.targets.indexOf(targetData);
    if (idx !== -1) {
      this.targets.splice(idx, 1);
    }

    // Respawn if mode dictates (or if tracking mode where target was destroyed)
    if (this.currentModeDef.respawnInstantly || this.currentModeDef.isContinuousTracking) {
      this.spawnTarget();
    }
  }

  update(delta) {
    const now = performance.now();

    for (let i = this.targets.length - 1; i >= 0; i--) {
      const t = this.targets[i];

      // Spawn pop-in animation
      if (t.currentScale < t.targetScale) {
        t.currentScale = Math.min(t.targetScale, t.currentScale + delta * 9);
        t.group.scale.set(t.currentScale, t.currentScale, t.currentScale);
      }

      // Moving targets update
      if (this.currentModeDef.moving && !t.isDying) {
        if (this.currentModeDef.isHumanoid) {
          // Humanoid erratic A-D strafe logic
          t.strafeTimer += delta;
          if (t.strafeTimer >= t.nextStrafeChange) {
            t.strafeTimer = 0;
            // 75% chance to flip direction, 25% to change speed slightly
            t.strafeDirection *= -1;
            t.nextStrafeChange = 0.35 + Math.random() * 0.9; // realistic human counter-strafe interval
            const baseSpd = this.currentModeDef.moveSpeed || 5.5;
            t.velocity.x = t.strafeDirection * (baseSpd * (0.8 + Math.random() * 0.4));
          }

          t.group.position.x += t.velocity.x * delta;

          // Wall boundary clamp
          const boundX = 6.2;
          if (t.group.position.x > boundX) {
            t.group.position.x = boundX;
            t.strafeDirection = -1;
            t.velocity.x = -Math.abs(t.velocity.x);
          } else if (t.group.position.x < -boundX) {
            t.group.position.x = -boundX;
            t.strafeDirection = 1;
            t.velocity.x = Math.abs(t.velocity.x);
          }

          // Subtle natural breathing / running bob
          t.group.position.y = Math.abs(Math.sin(now * 0.008)) * 0.08;

          // Face slightly in movement direction (realistic turning)
          t.group.rotation.y = THREE.MathUtils.lerp(
            t.group.rotation.y,
            t.strafeDirection > 0 ? 0.2 : -0.2,
            delta * 8
          );

          // Animate the tracking lock ring spin
          if (t.lockRing) {
            t.lockRing.rotation.z += delta * (t.isLocked ? 6.0 : 1.5);
            // Lock ring pulse color
            if (t.lockRing.material) {
              t.lockRing.material.color.setHex(t.isLocked ? 0x00ff66 : 0x00f0ff);
              t.lockRing.material.opacity = t.isLocked ? 1.0 : 0.6;
            }
          }

          // Update lock ratio progress bar above head
          if (t.barFill) {
            t.lockRatio = THREE.MathUtils.lerp(t.lockRatio || 0, t.isLocked ? 1 : 0, delta * 6);
            t.barFill.scale.x = Math.max(0.01, t.lockRatio);
            if (t.barFill.material) {
              t.barFill.material.color.setHex(t.isLocked ? 0x00ff66 : 0xffaa00);
            }
          }
        } else {
          t.group.position.x += t.velocity.x * delta;
          t.group.position.y += t.velocity.y * delta;

          // Bounce within bounds
          const boundX = this.currentModeDef.surround360 ? 10 : 7.5;
          if (t.group.position.x > boundX) {
            t.group.position.x = boundX;
            t.velocity.x *= -1;
          } else if (t.group.position.x < -boundX) {
            t.group.position.x = -boundX;
            t.velocity.x *= -1;
          }

          if (t.group.position.y > 6.2) {
            t.group.position.y = 6.2;
            t.velocity.y *= -1;
          } else if (t.group.position.y < 1.4) {
            t.group.position.y = 1.4;
            t.velocity.y *= -1;
          }

          // Slight organic curve oscillation
          if (this.currentModeDef.isTracking) {
            t.group.position.y += Math.sin(now * 0.003) * 0.015;
          }
        }
      }
    }
  }

  disposeTarget(t) {
    // Shared geometries/materials stay alive (see cached()); per-instance humanoid
    // materials are simply dropped and garbage-collected.
    this.targetGroup.remove(t.group);
  }

  clearAllTargets() {
    this.targets.forEach(t => this.disposeTarget(t));
    this.targets = [];
    this.spiderToggle = false;
  }

  getTargetMeshes() {
    const list = [];
    for (let i = 0; i < this.targets.length; i++) {
      const t = this.targets[i];
      if (t.hitMeshes && t.hitMeshes.length > 0) {
        // Humanoid: return all body part meshes for raycasting
        for (let j = 0; j < t.hitMeshes.length; j++) {
          list.push(t.hitMeshes[j]);
        }
      } else {
        if (t.mainSphere) list.push(t.mainSphere);
        if (t.core) list.push(t.core);
      }
    }
    return list;
  }

  getTargetDataByMesh(mesh) {
    return this.targets.find(t => {
      if (t.hitMeshes && t.hitMeshes.includes(mesh)) return true;
      return t.mainSphere === mesh || t.core === mesh;
    });
  }
}
