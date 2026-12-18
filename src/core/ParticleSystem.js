import * as THREE from 'three';
import { settingsManager } from './SettingsManager.js';

export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.bulletTracers = [];
    this.bulletHoles = [];

    // Shared geometry & materials for high FPS (no clone per explosion to prevent garbage collection spikes)
    this.sparkMaterial = new THREE.PointsMaterial({
      size: 0.10,
      vertexColors: true,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    this.explosionMaterial = new THREE.PointsMaterial({
      size: 0.14,
      vertexColors: true,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    // Max Decal limits based on settings (high performance)
    this.maxDecals = settingsManager.get('maxDecals') ?? 35;
    this.holeGeom = new THREE.CircleGeometry(0.045, 12);
    this.holeMat = new THREE.MeshBasicMaterial({
      color: 0x111111,
      polygonOffset: true,
      polygonOffsetFactor: -1.0,
      polygonOffsetUnits: -4.0,
      side: THREE.DoubleSide
    });
  }

  // Create hit sparks when shooting target or wall
  createHitSparks(pos, normal, color = 0x00f0ff, count = 18) {
    const density = settingsManager.get('particleDensity') || 'full';
    if (density === 'off') return;
    if (density === 'reduced') count = Math.round(count * 0.4);

    const pGroup = {
      positions: [],
      velocities: [],
      lifespans: [],
      maxLifespan: 0.45,
      mesh: null,
      colors: []
    };

    const c = new THREE.Color(color);

    for (let i = 0; i < count; i++) {
      pGroup.positions.push(pos.x, pos.y, pos.z);
      // Scatter mainly around surface normal
      const randDir = new THREE.Vector3(
        (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 2
      ).normalize();

      const speed = 4 + Math.random() * 8;
      const velocity = new THREE.Vector3()
        .copy(normal)
        .multiplyScalar(speed * 0.7)
        .add(randDir.multiplyScalar(speed * 0.5));

      pGroup.velocities.push(velocity);
      pGroup.lifespans.push(0);

      // Tint variance
      const pc = c.clone().offsetHSL(0, 0, (Math.random() - 0.5) * 0.2);
      pGroup.colors.push(pc.r, pc.g, pc.b);
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(pGroup.positions, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(pGroup.colors, 3));

    // Per-burst clone (same shader program, own opacity) - safe to dispose later
    const pPoints = new THREE.Points(geom, this.sparkMaterial.clone());
    this.scene.add(pPoints);
    pGroup.mesh = pPoints;

    this.particles.push(pGroup);
  }

  // Target shatter explosion
  createTargetExplosion(pos, color = 0x00ffff, count = 28) {
    const density = settingsManager.get('particleDensity') || 'full';
    if (density === 'off') return;
    if (density === 'reduced') count = Math.round(count * 0.4);

    const pGroup = {
      positions: [],
      velocities: [],
      lifespans: [],
      maxLifespan: 0.55,
      mesh: null,
      colors: []
    };

    const c = new THREE.Color(color);

    for (let i = 0; i < count; i++) {
      pGroup.positions.push(pos.x, pos.y, pos.z);
      const randDir = new THREE.Vector3(
        (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 2
      ).normalize();

      const speed = 5 + Math.random() * 10;
      const velocity = randDir.multiplyScalar(speed);

      pGroup.velocities.push(velocity);
      pGroup.lifespans.push(0);

      const pc = c.clone().offsetHSL(0, 0, (Math.random() - 0.5) * 0.3);
      pGroup.colors.push(pc.r, pc.g, pc.b);
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(pGroup.positions, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(pGroup.colors, 3));

    const pPoints = new THREE.Points(geom, this.explosionMaterial.clone());
    this.scene.add(pPoints);
    pGroup.mesh = pPoints;

    this.particles.push(pGroup);
  }

  // Bullet tracer line from muzzle to hit position
  createTracer(from, to, tracerColor = 0xffe680) {
    const geom = new THREE.BufferGeometry().setFromPoints([from, to]);
    const mat = new THREE.LineBasicMaterial({
      color: tracerColor,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending
    });
    const line = new THREE.Line(geom, mat);
    this.scene.add(line);

    this.bulletTracers.push({
      mesh: line,
      life: 0,
      maxLife: 0.08
    });
  }

  // Bullet hole decal on walls
  createBulletHole(pos, normal) {
    if (!this.maxDecals) return;
    const hole = new THREE.Mesh(this.holeGeom, this.holeMat);
    hole.position.copy(pos).add(normal.clone().multiplyScalar(0.005));
    hole.lookAt(pos.clone().add(normal));
    this.scene.add(hole);

    this.bulletHoles.push({
      mesh: hole,
      created: performance.now()
    });

    // Optimization: Recycle and limit active decals for maximum frame rate
    while (this.bulletHoles.length > this.maxDecals) {
      this.scene.remove(this.bulletHoles.shift().mesh);
    }
  }

  update(delta) {
    // Update Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      let allDead = true;
      const positions = p.mesh.geometry.attributes.position.array;

      for (let j = 0; j < p.velocities.length; j++) {
        p.lifespans[j] += delta;
        if (p.lifespans[j] < p.maxLifespan) {
          allDead = false;
          // Apply velocity and gravity
          p.velocities[j].y -= 9.8 * delta;
          positions[j * 3] += p.velocities[j].x * delta;
          positions[j * 3 + 1] += p.velocities[j].y * delta;
          positions[j * 3 + 2] += p.velocities[j].z * delta;
        }
      }

      p.mesh.geometry.attributes.position.needsUpdate = true;
      // Fade out
      const progress = p.lifespans[0] / p.maxLifespan;
      p.mesh.material.opacity = Math.max(0, 1 - progress);

      if (allDead || progress >= 1) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
      }
    }

    // Update Tracers
    for (let i = this.bulletTracers.length - 1; i >= 0; i--) {
      const tr = this.bulletTracers[i];
      tr.life += delta;
      const t = tr.life / tr.maxLife;
      tr.mesh.material.opacity = Math.max(0, 1 - t);
      if (t >= 1) {
        this.scene.remove(tr.mesh);
        tr.mesh.geometry.dispose();
        tr.mesh.material.dispose();
        this.bulletTracers.splice(i, 1);
      }
    }
  }

  clearAll() {
    this.particles.forEach(p => {
      this.scene.remove(p.mesh);
      p.mesh.geometry.dispose();
      p.mesh.material.dispose();
    });
    this.particles = [];

    this.bulletTracers.forEach(tr => {
      this.scene.remove(tr.mesh);
      tr.mesh.geometry.dispose();
      tr.mesh.material.dispose();
    });
    this.bulletTracers = [];

    this.clearBulletHoles();
  }

  clearBulletHoles() {
    this.bulletHoles.forEach(h => this.scene.remove(h.mesh));
    this.bulletHoles = [];
  }
}
