import * as THREE from 'three';
import { settingsManager } from './SettingsManager.js';

export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.bulletTracers = [];
    this.bulletHoles = [];

    // Point size scale (drawing-buffer height / 2), shared by all particle materials
    this.pointScale = { value: 450 };

    // Particle motion runs in the vertex shader (start + v*t + gravity), so a burst
    // uploads its buffers once and never again. Updating vertex buffers every frame
    // stalled the GPU pipeline and cost ~75% of the frame rate while shooting.
    const particleShader = {
      vertexShader: `
        attribute vec3 velocity;
        attribute vec3 tint;
        uniform float uTime;
        uniform float uSize;
        uniform float uScale;
        varying vec3 vTint;
        void main() {
          vec3 p = position + velocity * uTime + vec3(0.0, -4.9 * uTime * uTime, 0.0);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = uSize * uScale / -mv.z;
          gl_Position = projectionMatrix * mv;
          vTint = tint;
        }`,
      fragmentShader: `
        uniform float uOpacity;
        varying vec3 vTint;
        void main() {
          if (length(gl_PointCoord - 0.5) > 0.5) discard; // round sparks
          gl_FragColor = vec4(vTint, uOpacity);
        }`
    };
    const makePoints = (size) => () => new THREE.ShaderMaterial({
      ...particleShader,
      uniforms: { uTime: { value: 0 }, uOpacity: { value: 1 }, uSize: { value: size }, uScale: this.pointScale },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const tracerTemplate = new THREE.LineBasicMaterial({
      color: 0xffe680,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending
    });

    // Material pools. Never dispose these: when the last material using a shader
    // is disposed, three.js deletes the WebGL program and the NEXT shot recompiles
    // it (~200ms freeze). Recycling keeps the program alive forever.
    this.makers = { spark: makePoints(0.10), explosion: makePoints(0.14), tracer: () => tracerTemplate.clone() };
    this.pools = { spark: [], explosion: [], tracer: [] };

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

  acquire(kind) {
    const mat = this.pools[kind].pop() || this.makers[kind]();
    mat.userData.kind = kind;
    return mat;
  }

  release(mat) {
    this.pools[mat.userData.kind].push(mat);
  }

  // Spawn a burst of `count` points; dirFn(out) fills each particle's velocity
  spawnBurst(kind, pos, color, count, life, lightVar, dirFn) {
    const density = settingsManager.get('particleDensity') || 'full';
    if (density === 'off') return;
    if (density === 'reduced') count = Math.round(count * 0.4);

    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const tints = new Float32Array(count * 3);
    const base = new THREE.Color(color);
    const c = new THREE.Color();
    const v = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      pos.toArray(positions, i * 3);
      dirFn(v).toArray(velocities, i * 3);
      c.copy(base).offsetHSL(0, 0, (Math.random() - 0.5) * lightVar).toArray(tints, i * 3);
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('velocity', new THREE.BufferAttribute(velocities, 3));
    geom.setAttribute('tint', new THREE.BufferAttribute(tints, 3));
    const mat = this.acquire(kind);
    mat.uniforms.uTime.value = 0;
    mat.uniforms.uOpacity.value = 1;
    const points = new THREE.Points(geom, mat);
    points.frustumCulled = false; // positions move in the shader
    this.scene.add(points);
    this.particles.push({ mesh: points, life: 0, maxLife: life });
  }

  // Hit sparks on walls / tracking targets: sprayed out along the surface normal
  createHitSparks(pos, normal, color = 0x00f0ff, count = 18) {
    const rand = new THREE.Vector3();
    this.spawnBurst('spark', pos, color, count, 0.45, 0.2, (out) => {
      const speed = 4 + Math.random() * 8;
      rand.randomDirection().multiplyScalar(speed * 0.5);
      return out.copy(normal).multiplyScalar(speed * 0.7).add(rand);
    });
  }

  // Target shatter explosion: uniform sphere burst
  createTargetExplosion(pos, color = 0x00ffff, count = 28) {
    this.spawnBurst('explosion', pos, color, count, 0.55, 0.3, (out) =>
      out.randomDirection().multiplyScalar(5 + Math.random() * 10));
  }

  // Bullet tracer line from muzzle to hit position
  createTracer(from, to) {
    const geom = new THREE.BufferGeometry().setFromPoints([from, to]);
    const mat = this.acquire('tracer');
    mat.opacity = 0.95;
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
    // Update Particles (just a clock + fade per burst; motion is in the shader)
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += delta;
      const u = p.mesh.material.uniforms;
      u.uTime.value = p.life;
      u.uOpacity.value = Math.max(0, 1 - p.life / p.maxLife);
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        this.release(p.mesh.material);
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
        this.release(tr.mesh.material);
        this.bulletTracers.splice(i, 1);
      }
    }
  }

  clearAll() {
    this.particles.forEach(p => {
      this.scene.remove(p.mesh);
      p.mesh.geometry.dispose();
      this.release(p.mesh.material);
    });
    this.particles = [];

    this.bulletTracers.forEach(tr => {
      this.scene.remove(tr.mesh);
      tr.mesh.geometry.dispose();
      this.release(tr.mesh.material);
    });
    this.bulletTracers = [];

    this.clearBulletHoles();
  }

  clearBulletHoles() {
    this.bulletHoles.forEach(h => this.scene.remove(h.mesh));
    this.bulletHoles = [];
  }
}
