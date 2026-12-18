import * as THREE from 'three';
import { WEAPON_DEFINITIONS } from './WeaponDefinitions.js';
import { WeaponMeshBuilder } from './WeaponMeshBuilder.js';
import { soundManager } from '../audio/SoundEngine.js';

export class WeaponController {
  constructor(camera, scene, particleSystem) {
    this.camera = camera;
    this.scene = scene;
    this.particleSystem = particleSystem;

    this.currentWeaponId = 'ak47';
    this.currentDef = WEAPON_DEFINITIONS.ak47;
    this.weaponMesh = null;
    this.weaponRoot = new THREE.Group();
    this.camera.add(this.weaponRoot);

    // Subtle viewmodel fill light so FPS gun is crisp in every arena
    const gunLight = new THREE.PointLight(0xffffff, 1.2, 3);
    gunLight.position.set(0.2, 0.2, -0.2);
    this.weaponRoot.add(gunLight);

    // One permanent muzzle light, flashed via intensity. Never hidden/removed:
    // changing the scene's light count makes every lit shader switch programs.
    this.muzzleLight = new THREE.PointLight(0xffaa33, 0, 4);
    this.weaponRoot.add(this.muzzleLight);
    this.meshHidden = false;

    // Ammo state
    this.currentAmmo = this.currentDef.magSize;
    this.isReloading = false;
    this.reloadProgress = 0;

    // Firing state
    this.lastShootTime = 0;
    this.isTriggerDown = false;
    this.isAds = false; // Aim Down Sights (Right click)
    this.infiniteAmmo = false; // Toggled with C key

    // Recoil and sway
    this.recoilPitch = 0; // Vertical climb
    this.recoilYaw = 0;   // Horizontal kick
    this.currentSway = new THREE.Vector2(0, 0);
    this.targetSway = new THREE.Vector2(0, 0);

    // Gun kickback animation
    this.gunRecoilOffset = new THREE.Vector3(0, 0, 0);
    this.gunRecoilRot = new THREE.Vector3(0, 0, 0);

    // Callbacks
    this.onAmmoChange = null;
    this.onHit = null;
    this.onMiss = null;

    this.initWeapon('ak47');
  }

  initWeapon(weaponId) {
    if (!WEAPON_DEFINITIONS[weaponId]) return;
    this.currentWeaponId = weaponId;
    this.currentDef = WEAPON_DEFINITIONS[weaponId];
    this.currentAmmo = this.currentDef.magSize;
    this.isReloading = false;

    // Remove existing weapon mesh (materials are left to GC so their shader
    // programs stay cached for the next weapon)
    if (this.weaponMesh) {
      this.weaponRoot.remove(this.weaponMesh);
      this.weaponMesh.traverse(o => o.geometry?.dispose());
      this.weaponMesh = null;
    }

    // Build 3D weapon
    this.weaponMesh = WeaponMeshBuilder.createWeaponMesh(weaponId, this.currentDef);
    this.weaponRoot.add(this.weaponMesh);

    this.muzzleFlash = this.weaponMesh.getObjectByName('muzzleFlash');
    this.weaponMesh.visible = !this.meshHidden;
    this.muzzleLight.color.setHex(this.currentDef.flashColor);

    // Position weapon in FPS view
    this.weaponMesh.position.set(
      this.currentDef.viewOffset.x,
      this.currentDef.viewOffset.y,
      this.currentDef.viewOffset.z
    );

    this.muzzleLight.position.copy(this.weaponMesh.position).add(this.muzzleFlash.position);

    if (this.onAmmoChange) {
      this.onAmmoChange(this.currentAmmo, this.currentDef.magSize);
    }
  }

  // Menus hide the gun model only; lights stay so shaders never switch
  setMeshHidden(hidden) {
    this.meshHidden = hidden;
    if (this.weaponMesh) this.weaponMesh.visible = !hidden;
  }

  setADS(enable) {
    this.isAds = enable;
  }

  startShooting() {
    this.isTriggerDown = true;
    this.shoot();
  }

  stopShooting() {
    this.isTriggerDown = false;
  }

  canShoot() {
    if (this.infiniteAmmo) {
      const minIntervalInf = (60 / this.currentDef.fireRate) * 1000;
      return performance.now() - this.lastShootTime >= minIntervalInf;
    }
    if (this.isReloading) return false;
    if (this.currentAmmo <= 0) return false;
    const minInterval = (60 / this.currentDef.fireRate) * 1000;
    return performance.now() - this.lastShootTime >= minInterval;
  }

  shoot() {
    if (!this.canShoot()) {
      if (this.currentAmmo <= 0 && !this.isReloading) {
        soundManager.playDryFire();
        this.reload();
      }
      return;
    }

    this.lastShootTime = performance.now();
    if (!this.infiniteAmmo) this.currentAmmo--;

    if (this.onAmmoChange) {
      this.onAmmoChange(this.currentAmmo, this.currentDef.magSize);
    }

    // Play gunshot sound
    soundManager.playGunshot(this.currentWeaponId);

    // Show Muzzle Flash
    this.triggerMuzzleFlash();

    // Gun Kickback
    this.gunRecoilOffset.z += 0.08;
    this.gunRecoilOffset.y += 0.015;
    this.gunRecoilRot.x += 0.12;
    this.gunRecoilRot.y += (Math.random() - 0.5) * this.currentDef.horizontalRecoil * 6;

    // Apply Camera Recoil (CS2 & Valorant style: vertical climb only, zero random horizontal camera snap)
    this.recoilPitch += this.currentDef.recoilAmount * (this.isAds ? 0.35 : 0.65);
    // Note: Do NOT add horizontal camera angle displacement, which causes the sudden left-right camera snapping!
    // Horizontal recoil is visualized purely on the gun model sway.

    // Raycast bullet shot
    this.executeBulletHit();

    // Auto reload if empty (skipped while infinite ammo is enabled)
    if (this.currentAmmo <= 0 && !this.infiniteAmmo) {
      this.reload();
    }
  }

  triggerMuzzleFlash() {
    const flash = this.muzzleFlash;
    if (!flash) return;
    flash.visible = true;
    flash.rotation.z = Math.random() * Math.PI * 2;
    this.muzzleLight.intensity = 2;
    this.flashTimer = 0.04;
  }

  executeBulletHit() {
    // Raycaster from screen center (crosshair)
    const raycaster = new THREE.Raycaster();
    const center = new THREE.Vector2(0, 0);
    // Use the orientation from the latest mouse input, not the last rendered frame
    this.camera.updateMatrixWorld();
    raycaster.setFromCamera(center, this.camera);

    // Calculate tracer start (world position of gun muzzle)
    const muzzlePos = new THREE.Vector3();
    if (this.muzzleFlash) {
      this.muzzleFlash.getWorldPosition(muzzlePos);
    } else {
      muzzlePos.copy(this.camera.position);
    }

    // Hit targets and arena walls
    if (this.onRaycastShoot) {
      this.onRaycastShoot(raycaster, muzzlePos);
    }
  }

  reload() {
    if (this.infiniteAmmo) return;
    if (this.isReloading || this.currentAmmo === this.currentDef.magSize) return;
    this.isReloading = true;
    this.reloadProgress = 0;
    soundManager.playReload(this.currentDef.reloadTime);
  }

  setInfiniteAmmo(enabled) {
    this.infiniteAmmo = enabled;
    if (enabled) {
      // Cancel any pending reload and instantly fill the magazine
      this.isReloading = false;
      this.reloadProgress = 0;
      this.currentAmmo = this.currentDef.magSize;
    }
    if (this.onAmmoChange) {
      this.onAmmoChange(this.currentAmmo, this.currentDef.magSize);
    }
  }

  addMouseSway(deltaX, deltaY) {
    this.targetSway.x -= deltaX * 0.0003;
    this.targetSway.y -= deltaY * 0.0003;
    this.targetSway.x = THREE.MathUtils.clamp(this.targetSway.x, -0.04, 0.04);
    this.targetSway.y = THREE.MathUtils.clamp(this.targetSway.y, -0.04, 0.04);
  }

  update(delta) {
    // Continuous automatic fire
    if (this.isTriggerDown && this.currentDef.automatic) {
      if (this.canShoot()) {
        this.shoot();
      }
    }

    if (this.flashTimer > 0) {
      this.flashTimer -= delta;
      if (this.flashTimer <= 0 && this.muzzleFlash) {
        this.muzzleFlash.visible = false;
        this.muzzleLight.intensity = 0;
      }
    }

    // Reload timer
    if (this.isReloading) {
      this.reloadProgress += delta;
      if (this.reloadProgress >= this.currentDef.reloadTime) {
        this.currentAmmo = this.currentDef.magSize;
        this.isReloading = false;
        if (this.onAmmoChange) {
          this.onAmmoChange(this.currentAmmo, this.currentDef.magSize);
        }
      }
    }

    // Weapon Sway interpolation (frame-rate independent factors, clamped to 1)
    this.targetSway.multiplyScalar(Math.max(0, 1 - delta * 8));
    this.currentSway.lerp(this.targetSway, Math.min(1, delta * 15));

    // Gun kickback recovery
    const recover = Math.max(0, 1 - delta * 12);
    this.gunRecoilOffset.multiplyScalar(recover);
    this.gunRecoilRot.multiplyScalar(recover);

    // Positioning: Normal vs ADS
    if (this.weaponMesh) {
      const targetPos = this.isAds ? this.currentDef.adsOffset : this.currentDef.viewOffset;
      const speed = Math.min(1, delta * 14);

      // Base target position + sway + kick
      const finalX = targetPos.x + this.currentSway.x + this.gunRecoilOffset.x;
      const finalY = targetPos.y + this.currentSway.y + this.gunRecoilOffset.y;
      const finalZ = targetPos.z + this.gunRecoilOffset.z;

      this.weaponMesh.position.x += (finalX - this.weaponMesh.position.x) * speed;
      this.weaponMesh.position.y += (finalY - this.weaponMesh.position.y) * speed;
      this.weaponMesh.position.z += (finalZ - this.weaponMesh.position.z) * speed;

      // Weapon rotation sway & kick
      this.weaponMesh.rotation.x = this.gunRecoilRot.x + this.currentSway.y * 0.5;
      this.weaponMesh.rotation.y = this.currentSway.x * 0.8 + this.gunRecoilRot.y;
      this.weaponMesh.rotation.z = -this.currentSway.x * 0.4;

      // Reload drop animation
      if (this.isReloading) {
        const p = this.reloadProgress / this.currentDef.reloadTime;
        const dip = Math.sin(p * Math.PI) * 0.15;
        this.weaponMesh.position.y -= dip;
        this.weaponMesh.rotation.z += Math.sin(p * Math.PI) * 0.25;
      }
    }

    // Camera recoil decay
    const decay = Math.max(0, 1 - delta * this.currentDef.recoilRecovery);
    this.recoilPitch *= decay;
    this.recoilYaw *= decay;
  }
}
