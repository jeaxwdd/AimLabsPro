import './style.css';
import * as THREE from 'three';
import confetti from 'canvas-confetti';
import { soundManager } from './audio/SoundEngine.js';
import { settingsManager } from './core/SettingsManager.js';
import { ParticleSystem } from './core/ParticleSystem.js';
import { MapManager, MAP_DEFINITIONS } from './environment/MapManager.js';
import { WEAPON_DEFINITIONS } from './weapons/WeaponDefinitions.js';
import { WeaponController } from './weapons/WeaponController.js';
import { MODES_CONFIG } from './gamemodes/GameModesConfig.js';
import { TargetManager } from './gamemodes/TargetManager.js';
import { ScoreSystem } from './gamemodes/ScoreSystem.js';
import { CrosshairRenderer } from './ui/CrosshairRenderer.js';

// Expose THREE for debugging/console tooling
window.THREE = THREE;

class AimGameApp {
  constructor() {
    window.aimGameApp = this;
    try {
      this.cacheDomElements();
      this.initState();
      this.initManagers();
    } catch (err) {
      console.error('INITIALIZATION ERROR:', err);
      this.initializationError = err;
    }

    this.isPlaying = false;
    this.isPaused = false;
    this.isInspecting = false;
    this.isCountingDown = false;

    try {
      this.setupUI();
      this.setupPointerLock();
      this.renderCrosshairs();
      this.updateSensitivityDisplays();
      this.openSettingsTabFromHash();
    } catch (err) {
      console.error('UI INITIALIZATION ERROR:', err);
      this.initializationError = err;
    }

    // Start Animation Loop (always starts so the menu background is alive)
    this.lastTime = performance.now();
    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);
  }

  openSettingsTabFromHash() {
    const match = (window.location.hash || '').match(/[?&]tab=([\w-]+)/);
    if (!match) return false;
    const tabId = match[1];
    // Isolated settings entry: keep only the requested tab visible
    document.getElementById('ui-overlay')?.classList.add('settings-only');
    document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
    document.getElementById(`tab-${tabId}`)?.classList.add('active');
    document.querySelectorAll('.nav-btn').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-tab') === tabId);
    });
    return true;
  }

  cacheDomElements() {
    this.canvas = document.getElementById('viewport-canvas');
    this.crosshairCanvas = document.getElementById('crosshair-canvas');
    this.previewCanvas = document.getElementById('crosshair-preview-canvas');

    // UI Elements
    this.uiOverlay = document.getElementById('ui-overlay');
    this.gameHud = document.getElementById('game-hud');
    this.pauseModal = document.getElementById('pause-modal');
    this.gameoverModal = document.getElementById('gameover-modal');
    this.countdownOverlay = document.getElementById('countdown-overlay');
    this.countdownNumber = document.getElementById('countdown-number');
    this.sniperScope = document.getElementById('sniper-scope-overlay');
    this.hitmarker = document.getElementById('hitmarker');

    // Cached HUD value elements for high-performance zero-overhead updates
    this.hudScoreEl = document.getElementById('hud-score');
    this.hudAccuracyEl = document.getElementById('hud-accuracy');
    this.hudStreakEl = document.getElementById('hud-streak');
    this.hudKpsEl = document.getElementById('hud-kps');
    this.hudRtEl = document.getElementById('hud-rt');
    this.hudTimerEl = document.getElementById('hud-timer');
    this.ammoBoxEl = document.querySelector('.hud-ammo-box');
    this.hudStreakLabelEl = document.querySelector('.streak-box .hud-label');
    this.hudAccLabelEl = document.querySelector('.acc-box .hud-label');
    this.lastHudUpdate = 0;
  }

  initState() {
    // State
    this.isPlaying = false;
    this.isPaused = false;
    this.isInspecting = false;
    this.selectedModeId = 'gridshot';
    this.selectedWeaponId = 'ak47';
    this.selectedMapId = 'gridshot_arena';
    this.timeLeft = 60;
    this.isCountingDown = false;
    this.pausedAt = 0;

    // FPS Meter state: counts only frames actually rendered, so an FPS cap
    // is reflected exactly in the displayed value.
    this.fpsLastTime = performance.now();
    this.lastFrameRenderTime = performance.now();
    this.fpsFrames = 0;
    this.currentFps = 60;
    this.fpsElHeader = document.getElementById('fps-counter');
    this.fpsElHud = document.getElementById('hud-fps');
    this._camEuler = new THREE.Euler(0, 0, 0, 'YXZ');
    this.trackingRaycaster = new THREE.Raycaster();
    this.lastTrackingSoundTime = 0;
  }

  initManagers() {
    // Crosshair renderers
    this.hudCrosshair = new CrosshairRenderer(this.crosshairCanvas);
    this.previewCrosshair = new CrosshairRenderer(this.previewCanvas);

    // Three.js Core
    this.initThree();

    // Game Core Managers
    this.particleSystem = new ParticleSystem(this.scene);
    this.mapManager = new MapManager(this.scene);
    this.weaponController = new WeaponController(this.camera, this.scene, this.particleSystem);
    this.targetManager = new TargetManager(this.scene, this.particleSystem);
    this.scoreSystem = new ScoreSystem();

    // Connect Weapon Raycast callback
    this.weaponController.onRaycastShoot = (raycaster, muzzlePos) => this.handleShootRay(raycaster, muzzlePos);
    this.weaponController.onAmmoChange = (current, max) => this.updateAmmoHUD(current, max);

    // Load initial map
    this.mapManager.loadMap(this.selectedMapId);
    this.weaponController.setMeshHidden(true); // menu first

    // Pre-warm particle/tracer shaders behind the menu so the first shot of the
    // session doesn't pay a one-time shader compile
    const far = new THREE.Vector3(0, -50, 0);
    this.particleSystem.createTargetExplosion(far, 0xffffff, 2);
    this.particleSystem.createHitSparks(far, new THREE.Vector3(0, 1, 0), 0xffffff, 2);
    this.particleSystem.createTracer(far, far.clone().setX(1));
  }

  initThree() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      powerPreference: 'high-performance',
      precision: 'highp',
      stencil: false,
      depth: true
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    
    // User configurable or optimal resolution scale
    const userScale = settingsManager.get('resolutionScale') || 1.0;
    this.renderer.setPixelRatio(userScale);
    this.renderer.toneMapping = THREE.NoToneMapping;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070a10);

    // Camera setup (Player eye position)
    const fov = settingsManager.get('fov') || 103;
    this.camera = new THREE.PerspectiveCamera(fov, window.innerWidth / window.innerHeight, 0.05, 500);
    this.camera.position.set(0, 1.8, 2); // 1.8m eye level
    this.scene.add(this.camera);

    // Camera Light so weapon and player view are always crisply illuminated
    const playerLight = new THREE.DirectionalLight(0xffffff, 1.2);
    playerLight.position.set(0, 0.5, 1);
    this.camera.add(playerLight);

    // Camera rotation angles
    this.cameraPitch = 0; // vertical (up/down)
    this.cameraYaw = 0;   // horizontal (left/right)

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  // Raw input = Chromium's unadjustedMovement (bypasses OS mouse acceleration),
  // with a plain pointer lock fallback where it is not supported.
  lockPointer() {
    if (document.pointerLockElement === this.canvas) return;
    const raw = settingsManager.get('rawInput') !== false;
    const plain = () => { try { this.canvas.requestPointerLock()?.catch?.(() => {}); } catch (e) {} };
    try {
      const req = this.canvas.requestPointerLock(raw ? { unadjustedMovement: true } : undefined);
      if (req?.catch) req.catch(() => { if (raw) plain(); });
    } catch (e) {
      plain();
    }
  }

  setupPointerLock() {
    this.canvas.addEventListener('click', () => {
      if (this.isInspecting || (this.isPlaying && !this.isPaused)) this.lockPointer();
    });

    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.canvas;
      if (locked && this.isPaused) {
        this.resumeGame();
      } else if (!locked && this.isPlaying && !this.isPaused) {
        // Browsers swallow the ESC that releases the pointer, so losing the
        // lock mid-drill IS the pause signal (also covers alt-tab).
        this.pauseGame();
      }
    });

    document.addEventListener('pointerlockerror', () => {
      console.warn('Pointer lock failed or was not allowed yet (user interaction needed).');
    });

    document.addEventListener('mousemove', (e) => {
      if (this.isInspecting) {
        const radPerCount = settingsManager.getRadiansPerCount(false);
        const deltaX = e.movementX !== undefined ? e.movementX : 0;
        const deltaY = e.movementY !== undefined ? e.movementY : 0;
        this.cameraYaw -= deltaX * radPerCount;
        this.cameraPitch -= deltaY * radPerCount;
        const maxPitch = (Math.PI / 2) - 0.02;
        this.cameraPitch = Math.max(-maxPitch, Math.min(maxPitch, this.cameraPitch));
        this.updateCameraRotation();
        return;
      }

      if (!this.isPlaying || this.isPaused) return;

      const radPerCount = settingsManager.getRadiansPerCount(this.weaponController.isAds);
      const invertY = settingsManager.get('invertY') ? -1 : 1;

      // Raw pointer lock deltas
      const rawDeltaX = e.movementX !== undefined ? e.movementX : 0;
      const rawDeltaY = e.movementY !== undefined ? e.movementY : 0;

      // Prevent abnormal pointer lock teleports (> 1500px), but NEVER drop fast flicks or swipes
      const deltaX = Math.sign(rawDeltaX) * Math.min(Math.abs(rawDeltaX), 1500);
      const deltaY = Math.sign(rawDeltaY) * Math.min(Math.abs(rawDeltaY), 1500);

      // Mouse sway on weapon (visual only)
      this.weaponController.addMouseSway(deltaX, deltaY);

      // Camera Yaw and Pitch - direct 1:1 raw mouse input
      this.cameraYaw -= deltaX * radPerCount;
      this.cameraPitch -= deltaY * radPerCount * invertY;

      // Clamp vertical pitch (-89 to +89 degrees)
      const maxPitch = (Math.PI / 2) - 0.02;
      this.cameraPitch = Math.max(-maxPitch, Math.min(maxPitch, this.cameraPitch));

      this.updateCameraRotation();
    });

    // Mouse buttons
    window.addEventListener('mousedown', (e) => {
      if (!this.isPlaying || this.isPaused) return;

      // Ensure pointer lock is maintained when aiming or shooting so aim never hits monitor edges
      this.lockPointer();

      if (e.button === 0) {
        // Left Click: Shoot
        this.weaponController.startShooting();
      } else if (e.button === 2) {
        // Right Click: ADS
        this.toggleADS(true);
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        this.weaponController.stopShooting();
      } else if (e.button === 2) {
        this.toggleADS(false);
      }
    });

    // Disable context menu so right click ADS works seamlessly
    window.addEventListener('contextmenu', (e) => e.preventDefault());

    // Keyboard controls
    window.addEventListener('keydown', (e) => {
      // Never hijack typing inside settings fields
      if (e.code !== 'Escape' && e.target.closest?.('input, select, textarea')) return;
      if (e.repeat && e.code !== 'KeyR') return;

      // 1-9: quick weapon swap mid-drill
      const digit = e.code.startsWith('Digit') ? parseInt(e.code.slice(5), 10) : 0;
      const weaponIds = Object.keys(WEAPON_DEFINITIONS);
      if (digit >= 1 && digit <= weaponIds.length && this.isPlaying && !this.isPaused) {
        this.selectWeapon(weaponIds[digit - 1]);
        return;
      }

      if (e.code === 'KeyR' && this.isPlaying && !this.isPaused) {
        this.weaponController.reload();
      }
      if (e.code === 'KeyC') {
        // Toggle Infinite Ammo anytime (works in menu and in game)
        e.preventDefault();
        this.toggleInfiniteAmmo();
      }
      if (e.code === 'KeyM') {
        // Toggle Mute Audio anytime (works in menu and in game)
        e.preventDefault();
        this.toggleMuteAudio();
      }
      if (e.code === 'Escape') {
        if (this.isInspecting) {
          this.exitArenaInspect();
          return;
        }
        if (this.isPlaying) {
          if (this.isPaused) {
            // Ignore the same ESC press that just released the pointer lock
            if (performance.now() - this.pausedAt < 300) return;
            this.resumeGame();
          } else {
            this.pauseGame();
          }
        }
      }
    });
  }

  toggleADS(enable) {
    this.weaponController.setADS(enable);
    const def = this.weaponController.currentDef;

    if (enable) {
      if (!this.isPlaying || this.isPaused) return;
      if (def.scopeType === 'sniper') {
        this.sniperScope.classList.remove('hidden');
        if (this.crosshairCanvas) this.crosshairCanvas.style.opacity = '0';
        if (this.weaponController.weaponMesh) this.weaponController.weaponMesh.visible = false;
      }
      this.camera.fov = (settingsManager.get('fov') || 103) / def.adsZoom;
    } else {
      this.sniperScope.classList.add('hidden');
      if (this.crosshairCanvas) this.crosshairCanvas.style.opacity = '1';
      if (this.weaponController.weaponMesh) {
        this.weaponController.weaponMesh.visible = true;
      }
      this.camera.fov = settingsManager.get('fov') || 103;
    }
    this.camera.updateProjectionMatrix();
  }

  toggleInfiniteAmmo() {
    const next = !this.weaponController.infiniteAmmo;
    this.weaponController.setInfiniteAmmo(next);
    settingsManager.set('infiniteAmmo', next);
    soundManager.playUIClick();
    this.updateInfiniteAmmoHUD();
  }

  toggleMuteAudio() {
    const isMuted = soundManager.toggleMute();
    settingsManager.set('isMuted', isMuted);
    this.updateMuteUI();
  }

  updateMuteUI() {
    const isMuted = !!soundManager.isMuted;
    const btnHeader = document.getElementById('btn-mute-toggle');
    const pillHud = document.getElementById('hud-mute-pill');
    const stateHud = document.getElementById('hud-mute-state');

    if (btnHeader) {
      btnHeader.textContent = isMuted ? '🔇' : '🔊';
      btnHeader.title = isMuted ? 'Unmute Audio (M)' : 'Mute Audio (M)';
      btnHeader.classList.toggle('is-muted', isMuted);
    }
    if (pillHud) {
      pillHud.classList.toggle('active', isMuted);
    }
    if (stateHud) {
      stateHud.textContent = isMuted ? 'OFF' : 'ON';
    }
  }

  updateInfiniteAmmoHUD() {
    const enabled = !!this.weaponController.infiniteAmmo;
    const pill = document.getElementById('hud-infinite-ammo');
    const state = document.getElementById('hud-inf-ammo-state');
    if (pill) pill.classList.toggle('active', enabled);
    if (state) state.textContent = enabled ? 'ON' : 'OFF';

    const ammoEl = document.getElementById('hud-ammo-current');
    if (ammoEl) {
      ammoEl.classList.toggle('is-infinite', enabled);
      ammoEl.textContent = enabled ? '\u221E' : this.weaponController.currentAmmo;
    }
  }

  updateCameraRotation() {
    this._camEuler.x = this.cameraPitch + this.weaponController.recoilPitch;
    this._camEuler.y = this.cameraYaw + this.weaponController.recoilYaw;
    this.camera.quaternion.setFromEuler(this._camEuler);
  }

  handleShootRay(raycaster, muzzlePos) {
    const targetMeshes = this.targetManager.getTargetMeshes();
    const mapColliders = this.mapManager.colliders;
    const modeDef = MODES_CONFIG[this.selectedModeId];

    // Tracking drills score by time-on-target; shots are purely cosmetic there
    if (modeDef.isContinuousTracking) {
      const hit = raycaster.intersectObjects([...targetMeshes, ...mapColliders], false)[0];
      const end = hit ? hit.point : raycaster.ray.at(40, new THREE.Vector3());
      if (settingsManager.get('bulletTracers')) this.particleSystem.createTracer(muzzlePos, end);
      return;
    }

    // Check hit on targets first
    const targetIntersects = raycaster.intersectObjects(targetMeshes, false);

    if (targetIntersects.length > 0) {
      const hit = targetIntersects[0];
      const targetData = this.targetManager.getTargetDataByMesh(hit.object);

      if (targetData) {
        const reactionTimeMs = Math.round(performance.now() - targetData.spawnTime);
        // Crit = the shot line passes through the inner 45% of the target
        const isCrit = targetData.isHumanoid
          ? hit.object === targetData.head
          : raycaster.ray.distanceToPoint(targetData.group.position) <= targetData.radius * 0.45;

        // Record Score
        this.scoreSystem.recordHit(modeDef.scorePerHit, reactionTimeMs, isCrit);

        // Target Manager handle hit explosion & respawn
        this.targetManager.onTargetHit(targetData, isCrit);

        // Tracer line to hit
        if (settingsManager.get('bulletTracers')) {
          this.particleSystem.createTracer(muzzlePos, hit.point);
        }

        // Show Hitmarker
        this.showHitMarker(isCrit);

        // Update HUD
        this.updateStatsHUD();
        return;
      }
    }

    // Check hit on arena walls/floor
    const wallIntersects = raycaster.intersectObjects(mapColliders, false);
    if (wallIntersects.length > 0) {
      const hit = wallIntersects[0];

      this.scoreSystem.recordMiss(modeDef.penaltyPerMiss || 150);

      if (settingsManager.get('bulletTracers')) {
        this.particleSystem.createTracer(muzzlePos, hit.point);
      }

      // Spark particles
      this.particleSystem.createHitSparks(hit.point, hit.face ? hit.face.normal : new THREE.Vector3(0, 0, 1), 0xffaa44, 14);

      // Bullet hole decal
      if (settingsManager.get('bulletHoles') && hit.face) {
        this.particleSystem.createBulletHole(hit.point, hit.face.normal);
      }

      this.updateStatsHUD();
    } else {
      // Missed into void
      this.scoreSystem.recordMiss(modeDef.penaltyPerMiss || 150);
      const farPoint = new THREE.Vector3().copy(raycaster.ray.origin).add(raycaster.ray.direction.clone().multiplyScalar(40));
      if (settingsManager.get('bulletTracers')) {
        this.particleSystem.createTracer(muzzlePos, farPoint);
      }
      this.updateStatsHUD();
    }
  }

  // Update Continuous Tracking mode: check whether the crosshair is currently locked on target
  updateContinuousTracking(delta, now) {
    this.camera.updateMatrixWorld();
    this.trackingRaycaster.setFromCamera({ x: 0, y: 0 }, this.camera);
    const targetMeshes = this.targetManager.getTargetMeshes();
    const intersects = this.trackingRaycaster.intersectObjects(targetMeshes, false);

    let isOnTarget = false;
    let isCrit = false;

    if (intersects.length > 0) {
      const hit = intersects[0];
      const targetData = this.targetManager.getTargetDataByMesh(hit.object);
      if (targetData) {
        isOnTarget = true;
        // Crit if hitting head or close to head center
        isCrit = hit.object === targetData.core || hit.object === targetData.head;

        // Visual lock feedback on humanoid
        targetData.isLocked = true;

        // Subtle electric spark / beam lock effect at hit point (throttled to max 10 per second)
        if (now - this.lastTrackingSoundTime > 95) {
          this.lastTrackingSoundTime = now;
          soundManager.playTrackingTick(isCrit);

          this.particleSystem.createHitSparks(
            hit.point,
            new THREE.Vector3(0, 0, 1),
            isCrit ? 0xff0055 : 0x00f0ff,
            4
          );
        }

        // Dynamic crosshair glow / hitmarker pulse
        this.showHitMarker(isCrit);
      }
    }

    // Reset lock flag on target if not hit
    if (!isOnTarget) {
      this.targetManager.targets.forEach(t => {
        t.isLocked = false;
      });
    }

    this.scoreSystem.recordTrackingTick(delta, isOnTarget, isCrit);
    this.updateStatsHUD();
  }

  showHitMarker(isCrit = false) {
    this.hitmarker.classList.remove('hitmarker-hidden');
    // Using simple box-shadow or direct color class instead of heavy CSS drop-shadow filter
    this.hitmarker.style.boxShadow = isCrit ? '0 0 10px #ff0055' : '0 0 8px #00f0ff';

    clearTimeout(this.hitmarkerTimeout);
    this.hitmarkerTimeout = setTimeout(() => {
      this.hitmarker.classList.add('hitmarker-hidden');
      this.hitmarker.style.boxShadow = '';
    }, 80);
  }

  updateStatsHUD(force = false) {
    const now = performance.now();
    // Throttle HUD updates to max 20Hz (every 50ms) during continuous tracking to eliminate DOM layout thrashing / drops
    if (!force && now - this.lastHudUpdate < 50) return;
    this.lastHudUpdate = now;

    const stats = this.scoreSystem.getStatsSummary();
    const modeDef = MODES_CONFIG[this.selectedModeId];

    if (this.hudScoreEl) this.hudScoreEl.textContent = stats.score.toLocaleString();
    if (this.hudAccuracyEl) this.hudAccuracyEl.textContent = `${stats.accuracy}%`;

    if (modeDef?.isContinuousTracking) {
      if (this.hudStreakLabelEl && this.hudStreakLabelEl.textContent !== 'LOCK TIME') {
        this.hudStreakLabelEl.textContent = 'LOCK TIME';
      }
      if (this.hudAccLabelEl && this.hudAccLabelEl.textContent !== 'ON-TARGET %') {
        this.hudAccLabelEl.textContent = 'ON-TARGET %';
      }
      if (this.hudStreakEl) {
        this.hudStreakEl.textContent = typeof stats.maxStreak === 'string' ? stats.maxStreak : `${stats.maxStreak}s`;
      }
    } else {
      if (this.hudStreakLabelEl && this.hudStreakLabelEl.textContent !== 'STREAK') {
        this.hudStreakLabelEl.textContent = 'STREAK';
      }
      if (this.hudAccLabelEl && this.hudAccLabelEl.textContent !== 'ACCURACY') {
        this.hudAccLabelEl.textContent = 'ACCURACY';
      }
      if (this.hudStreakEl) {
        this.hudStreakEl.textContent = `${stats.maxStreak}x`;
      }
    }
    if (this.hudKpsEl) this.hudKpsEl.textContent = stats.kps;
    if (this.hudRtEl) this.hudRtEl.textContent = `${stats.avgReactionTime}ms`;
  }

  updateAmmoHUD(current, max) {
    const ammoEl = document.getElementById('hud-ammo-current');
    const maxEl = document.getElementById('hud-ammo-max');
    const infinite = !!this.weaponController?.infiniteAmmo;
    if (ammoEl) {
      ammoEl.classList.toggle('is-infinite', infinite);
      ammoEl.textContent = infinite ? '\u221E' : current;
    }
    if (maxEl) maxEl.textContent = max;
  }

  setupUI() {
    // Navigation Tabs
    const navButtons = document.querySelectorAll('.nav-btn');
    const tabPanes = document.querySelectorAll('.tab-pane');

    navButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        soundManager.playUIClick();
        navButtons.forEach(b => b.classList.remove('active'));
        tabPanes.forEach(p => p.classList.remove('active'));

        btn.classList.add('active');
        const targetTab = btn.getAttribute('data-tab');
        const pane = document.getElementById(`tab-${targetTab}`);
        if (pane) pane.classList.add('active');
      });
    });

    // Populate Modes Grid
    this.populateModes();

    // Populate Weapons Grid
    this.populateWeapons();

    // Populate Maps Grid
    this.populateMaps();

    // Settings Listeners
    this.setupSettingsListeners();

    // Infinite Ammo Toggle (C key) — restore saved preference
    this.weaponController.setInfiniteAmmo(settingsManager.get('infiniteAmmo') === true);
    this.updateInfiniteAmmoHUD();
    const ammoPill = document.getElementById('hud-infinite-ammo');
    if (ammoPill) {
      ammoPill.addEventListener('click', () => this.toggleInfiniteAmmo());
    }

    // Audio Mute Toggle (M key or header button) — restore saved preference
    const savedMute = settingsManager.get('isMuted') === true;
    soundManager.setMuted(savedMute);
    this.updateMuteUI();

    const muteBtn = document.getElementById('btn-mute-toggle');
    if (muteBtn) {
      muteBtn.addEventListener('click', () => this.toggleMuteAudio());
    }
    const mutePill = document.getElementById('hud-mute-pill');
    if (mutePill) {
      mutePill.addEventListener('click', () => this.toggleMuteAudio());
    }

    // Action Buttons
    document.getElementById('btn-start-game').addEventListener('click', () => {
      soundManager.playUIClick();
      this.startCountdownAndGame();
    });

    document.getElementById('btn-resume-game').addEventListener('click', () => {
      soundManager.playUIClick();
      this.resumeGame();
    });

    document.getElementById('btn-restart-game').addEventListener('click', () => {
      soundManager.playUIClick();
      this.pauseModal.classList.add('hidden');
      this.startCountdownAndGame();
    });

    document.getElementById('btn-pause-to-menu').addEventListener('click', () => {
      soundManager.playUIClick();
      this.returnToMenu();
    });

    document.getElementById('btn-play-again').addEventListener('click', () => {
      soundManager.playUIClick();
      this.gameoverModal.classList.add('hidden');
      this.startCountdownAndGame();
    });

    document.getElementById('btn-back-menu').addEventListener('click', () => {
      soundManager.playUIClick();
      this.gameoverModal.classList.add('hidden');
      this.returnToMenu();
    });

    // Fullscreen
    document.getElementById('btn-fullscreen-toggle').addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen();
      } else {
        document.exitFullscreen();
      }
    });

    // Test Hit sound
    document.getElementById('btn-test-hitsound').addEventListener('click', () => {
      soundManager.playHitSound(true);
    });
  }

  populateModes() {
    const container = document.getElementById('modes-grid-container');
    container.innerHTML = '';

    const diffMap = {
      gridshot: { label: 'MED', cls: 'diff-orta' },
      spidershot: { label: 'HARD', cls: 'diff-zor' },
      microshot: { label: 'EXPERT', cls: 'diff-pro' },
      tracking: { label: 'MED', cls: 'diff-orta' },
      strafe_tracker: { label: 'DYNAMIC', cls: 'diff-zor' },
      reflex360: { label: 'EXPERT', cls: 'diff-pro' },
      strafing: { label: 'HARD', cls: 'diff-zor' }
    };

    Object.values(MODES_CONFIG).forEach(mode => {
      const card = document.createElement('div');
      card.className = `card-item ${mode.id === this.selectedModeId ? 'selected' : ''}`;
      const diff = diffMap[mode.id] || { label: 'MED', cls: 'diff-orta' };

      card.innerHTML = `
        <div class="card-top-row">
          <span class="card-header-badge">${mode.category}</span>
          <span class="diff-badge ${diff.cls}">${diff.label}</span>
        </div>
        <h3 class="card-title-text">${mode.name}</h3>
        <p class="card-body-desc">${mode.description}</p>
        <div class="card-specs-row">
          <div>TIME: <span class="spec-val">${mode.duration}s</span></div>
          <div>TARGETS: <span class="spec-val">${mode.maxTargets}</span></div>
          <div>BEST: <span class="spec-val neon-yellow">${(settingsManager.get('bests')?.[mode.id] || 0).toLocaleString()}</span></div>
        </div>
        <div class="card-bottom-actions">
          <button type="button" class="btn-card-action btn-quick-play" data-mode="${mode.id}">
            ⚡ PLAY DRILL
          </button>
        </div>
      `;

      card.addEventListener('click', (e) => {
        if (e.target.closest('.btn-quick-play')) return; // handled by button
        soundManager.playUIClick();
        document.querySelectorAll('#modes-grid-container .card-item').forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
        this.selectedModeId = mode.id;
      });

      const playBtn = card.querySelector('.btn-quick-play');
      playBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        soundManager.playUIClick();
        document.querySelectorAll('#modes-grid-container .card-item').forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
        this.selectedModeId = mode.id;
        this.startCountdownAndGame();
      });

      container.appendChild(card);
    });
  }

  populateWeapons() {
    const container = document.getElementById('weapons-grid-container');
    container.innerHTML = '';

    Object.values(WEAPON_DEFINITIONS).forEach(weapon => {
      const card = document.createElement('div');
      const isSelected = weapon.id === this.selectedWeaponId;
      card.className = `card-item ${isSelected ? 'selected' : ''}`;

      const dmgPct = Math.min(100, Math.round((weapon.damage / 200) * 100));
      const ratePct = Math.min(100, Math.round((weapon.fireRate / 650) * 100));
      const magPct = Math.min(100, Math.round((weapon.magSize / 30) * 100));
      const recoilPct = Math.min(100, Math.round(weapon.recoilAmount * 1100));

      card.innerHTML = `
        <div class="card-top-row">
          <span class="card-header-badge">${weapon.category}</span>
          <span class="diff-badge diff-orta">${weapon.automatic ? 'FULL-AUTO' : 'SEMI-AUTO'}</span>
        </div>
        <h3 class="card-title-text">${weapon.name} <span class="key-chip">${Object.keys(WEAPON_DEFINITIONS).indexOf(weapon.id) + 1}</span></h3>
        
        <div class="weapon-stat-bars">
          <div class="stat-meter-row">
            <span class="stat-meter-label">DAMAGE</span>
            <div class="stat-meter-track"><div class="stat-meter-fill fill-damage" style="width: ${dmgPct}%"></div></div>
            <span class="stat-meter-val">${weapon.damage} HP</span>
          </div>
          <div class="stat-meter-row">
            <span class="stat-meter-label">FIRE RATE</span>
            <div class="stat-meter-track"><div class="stat-meter-fill fill-rate" style="width: ${ratePct}%"></div></div>
            <span class="stat-meter-val">${weapon.fireRate} RPM</span>
          </div>
          <div class="stat-meter-row">
            <span class="stat-meter-label">MAGAZINE</span>
            <div class="stat-meter-track"><div class="stat-meter-fill fill-mag" style="width: ${magPct}%"></div></div>
            <span class="stat-meter-val">${weapon.magSize} Rnds</span>
          </div>
          <div class="stat-meter-row">
            <span class="stat-meter-label">RECOIL</span>
            <div class="stat-meter-track"><div class="stat-meter-fill fill-recoil" style="width: ${recoilPct}%"></div></div>
            <span class="stat-meter-val">${recoilPct > 55 ? 'High' : (recoilPct > 30 ? 'Medium' : 'Low')}</span>
          </div>
        </div>

        <div class="card-specs-row">
          <div>RELOAD: <span class="spec-val">${weapon.reloadTime}s</span></div>
          <div>OPTIC: <span class="spec-val">${weapon.scopeType === 'sniper' ? 'Sniper Scope' : (weapon.adsZoom > 1.1 ? 'Holo Sight' : 'Iron Sights')}</span></div>
        </div>

        <div class="card-bottom-actions">
          <button type="button" class="btn-card-sound btn-weapon-sound" title="Play weapon audio sample">
            🔊 AUDIO TEST
          </button>
          <button type="button" class="btn-card-action btn-weapon-equip">
            ${isSelected ? 'EQUIPPED ✓' : 'EQUIP WEAPON'}
          </button>
        </div>
      `;

      card.dataset.weapon = weapon.id;
      const selectWeapon = () => {
        soundManager.playUIClick();
        this.selectWeapon(weapon.id);
      };

      card.addEventListener('click', (e) => {
        if (e.target.closest('.btn-weapon-sound')) return;
        selectWeapon();
      });

      const soundBtn = card.querySelector('.btn-weapon-sound');
      soundBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        soundBtn.classList.add('playing');
        soundManager.playGunshot(weapon.id);
        setTimeout(() => soundBtn.classList.remove('playing'), 350);
      });

      const equipBtn = card.querySelector('.btn-weapon-equip');
      equipBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        selectWeapon();
      });

      container.appendChild(card);
    });
  }

  selectWeapon(id) {
    const weapon = WEAPON_DEFINITIONS[id];
    if (!weapon) return;
    const wasAds = this.weaponController.isAds;
    if (wasAds) this.toggleADS(false);
    this.selectedWeaponId = id;
    this.weaponController.initWeapon(id);
    document.getElementById('hud-weapon-name').textContent = weapon.name;
    document.getElementById('hud-weapon-category').textContent = weapon.category;
    document.querySelectorAll('#weapons-grid-container .card-item').forEach(c => {
      const on = c.dataset.weapon === id;
      c.classList.toggle('selected', on);
      const btn = c.querySelector('.btn-weapon-equip');
      if (btn) btn.textContent = on ? 'EQUIPPED ✓' : 'EQUIP WEAPON';
    });
  }

  populateMaps() {
    const container = document.getElementById('maps-grid-container');
    container.innerHTML = '';

    Object.values(MAP_DEFINITIONS).forEach(map => {
      const card = document.createElement('div');
      const isSelected = map.id === this.selectedMapId;
      card.className = `card-item ${isSelected ? 'selected' : ''}`;
      
      card.innerHTML = `
        <div class="card-top-row">
          <span class="card-header-badge">${map.theme.toUpperCase()} ARENA</span>
          <span class="diff-badge diff-orta">${map.roomDimensions.width}x${map.roomDimensions.depth}m</span>
        </div>
        <h3 class="card-title-text">${map.name}</h3>
        <p class="card-body-desc">${map.description}</p>
        <div class="card-specs-row">
          <div>DISTANCE: <span class="spec-val">${map.spawnDistance}m</span></div>
          <div>LIGHTING: <span class="spec-val">${map.theme === 'aimlabs' ? 'Neon Grid' : (map.theme === 'cyberpunk' ? 'Cyber Neon' : (map.theme === 'synthwave' ? 'Synthwave Glow' : (map.theme === 'arctic' ? 'Arctic Cryo' : 'Daylight')))}</span></div>
        </div>
        <div class="card-bottom-actions">
          <button type="button" class="btn-card-sound btn-map-inspect" title="Freely inspect arena in 360°">
            👁️ INSPECT ARENA
          </button>
          <button type="button" class="btn-card-action btn-map-select">
            ${isSelected ? 'SELECTED ✓' : 'SELECT ARENA'}
          </button>
        </div>
      `;

      const selectMap = () => {
        soundManager.playUIClick();
        document.querySelectorAll('#maps-grid-container .card-item').forEach(c => {
          c.classList.remove('selected');
          const selBtn = c.querySelector('.btn-map-select');
          if (selBtn) selBtn.textContent = 'SELECT ARENA';
        });
        card.classList.add('selected');
        const selBtn = card.querySelector('.btn-map-select');
        if (selBtn) selBtn.textContent = 'SELECTED ✓';

        this.selectedMapId = map.id;
        this.mapManager.loadMap(map.id);
      };

      card.addEventListener('click', (e) => {
        if (e.target.closest('.btn-map-inspect')) return;
        selectMap();
      });

      const inspectBtn = card.querySelector('.btn-map-inspect');
      inspectBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        selectMap();
        this.inspectArenaMode();
      });

      const selectBtn = card.querySelector('.btn-map-select');
      selectBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        selectMap();
      });

      container.appendChild(card);
    });
  }

  setupSettingsListeners() {
    const dpiInput = document.getElementById('setting-dpi');
    const sourceSelect = document.getElementById('setting-game-source');
    const sensRange = document.getElementById('setting-sens');
    const sensNum = document.getElementById('setting-sens-num');
    const scopedRange = document.getElementById('setting-scoped-sens');
    const invertY = document.getElementById('setting-invert-y');
    const fovRange = document.getElementById('setting-fov');
    const hitSoundSelect = document.getElementById('setting-hitsound');
    const masterVol = document.getElementById('setting-volume-master');
    const sfxVol = document.getElementById('setting-volume-sfx');

    // Crosshair inputs
    const chStyle = document.getElementById('ch-style');
    const chColor = document.getElementById('ch-color');
    const chSize = document.getElementById('ch-size');
    const chThickness = document.getElementById('ch-thickness');
    const chGap = document.getElementById('ch-gap');
    const chDot = document.getElementById('ch-dot');
    const chOutline = document.getElementById('ch-outline');

    // Bind current settings to UI
    dpiInput.value = settingsManager.get('dpi');
    sourceSelect.value = settingsManager.get('gameSource');
    sensRange.value = settingsManager.get('inGameSens');
    sensNum.value = settingsManager.get('inGameSens');
    scopedRange.value = settingsManager.get('scopedSensMultiplier');
    invertY.checked = settingsManager.get('invertY');
    fovRange.value = settingsManager.get('fov');
    hitSoundSelect.value = settingsManager.get('hitSound');
    soundManager.hitSoundType = settingsManager.get('hitSound');
    document.getElementById('val-scoped-sens').textContent = `${Number(scopedRange.value).toFixed(2)}x`;
    document.getElementById('val-fov').textContent = `${fovRange.value}°`;

    // Restore saved volumes (UI + engine)
    masterVol.value = settingsManager.get('masterVolume');
    sfxVol.value = settingsManager.get('sfxVolume');
    document.getElementById('val-volume-master').textContent = `${masterVol.value}%`;
    document.getElementById('val-volume-sfx').textContent = `${sfxVol.value}%`;
    soundManager.masterVolume = masterVol.value / 100;
    soundManager.sfxVolume = sfxVol.value / 100;
    soundManager.updateVolumes();

    // Raw input (unadjustedMovement) toggle
    const rawInput = document.getElementById('setting-raw-input');
    if (rawInput) {
      rawInput.checked = settingsManager.get('rawInput') !== false;
      rawInput.addEventListener('change', (e) => settingsManager.set('rawInput', e.target.checked));
    }

    // DPI & presets
    dpiInput.addEventListener('input', (e) => {
      settingsManager.set('dpi', parseInt(e.target.value) || 800);
      this.updateSensitivityDisplays();
    });

    document.querySelectorAll('[data-set-dpi]').forEach(btn => {
      btn.addEventListener('click', () => {
        const val = parseInt(btn.getAttribute('data-set-dpi'));
        dpiInput.value = val;
        settingsManager.set('dpi', val);
        this.updateSensitivityDisplays();
      });
    });

    // Sensitivity Sync
    sensRange.addEventListener('input', (e) => this.setSensitivity(e.target.value));
    sensNum.addEventListener('change', (e) => this.setSensitivity(e.target.value));
    const pauseSens = document.getElementById('pause-sens');
    if (pauseSens) pauseSens.addEventListener('change', (e) => this.setSensitivity(e.target.value));
    document.querySelectorAll('[data-sens-step]').forEach(btn => {
      btn.addEventListener('click', () => {
        const next = settingsManager.get('inGameSens') * parseFloat(btn.dataset.sensStep);
        this.setSensitivity(next.toFixed(3));
      });
    });

    sourceSelect.addEventListener('change', (e) => {
      settingsManager.set('gameSource', e.target.value);
      this.updateSensitivityDisplays();
    });

    scopedRange.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      document.getElementById('val-scoped-sens').textContent = `${val.toFixed(2)}x`;
      settingsManager.set('scopedSensMultiplier', val);
    });

    invertY.addEventListener('change', (e) => {
      settingsManager.set('invertY', e.target.checked);
    });

    fovRange.addEventListener('input', (e) => {
      const val = parseInt(e.target.value);
      document.getElementById('val-fov').textContent = `${val}°`;
      settingsManager.set('fov', val);
      this.camera.fov = val;
      this.camera.updateProjectionMatrix();
    });

    hitSoundSelect.addEventListener('change', (e) => {
      settingsManager.set('hitSound', e.target.value);
      soundManager.hitSoundType = e.target.value;
    });

    masterVol.addEventListener('input', (e) => {
      const val = parseInt(e.target.value);
      document.getElementById('val-volume-master').textContent = `${val}%`;
      settingsManager.set('masterVolume', val);
      soundManager.masterVolume = val / 100;
      soundManager.updateVolumes();
    });

    sfxVol.addEventListener('input', (e) => {
      const val = parseInt(e.target.value);
      document.getElementById('val-volume-sfx').textContent = `${val}%`;
      settingsManager.set('sfxVolume', val);
      soundManager.sfxVolume = val / 100;
      soundManager.updateVolumes();
    });

    // Enhanced visual, performance & target settings
    const targetSizeMult = document.getElementById('setting-target-size-mult');
    const targetColorCustom = document.getElementById('setting-target-color-custom');
    const graphicsQuality = document.getElementById('setting-graphics-quality');
    const bulletTracersCheck = document.getElementById('setting-bullet-tracers');
    const bulletHolesCheck = document.getElementById('setting-bullet-holes');
    const fpsLimitSelect = document.getElementById('setting-fps-limit');
    const showFpsCheck = document.getElementById('setting-show-fps');
    const bulletHolesSelect = document.getElementById('setting-bullet-holes-select');
    const btnFullscreenG = document.getElementById('btn-fullscreen-graphics');

    if (fpsLimitSelect) {
      fpsLimitSelect.value = settingsManager.get('maxFps') || 'unlimited';
      fpsLimitSelect.addEventListener('change', (e) => {
        settingsManager.set('maxFps', e.target.value);
      });
    }

    if (showFpsCheck) {
      showFpsCheck.checked = settingsManager.get('showFps') !== false;
      showFpsCheck.addEventListener('change', (e) => {
        settingsManager.set('showFps', e.target.checked);
        if (this.fpsElHeader) this.fpsElHeader.style.display = e.target.checked ? '' : 'none';
      });
    }

    if (bulletHolesSelect) {
      bulletHolesSelect.value = String(this.particleSystem.maxDecals);
      bulletHolesSelect.addEventListener('change', (e) => {
        const val = parseInt(e.target.value, 10);
        settingsManager.set('maxDecals', val);
        settingsManager.set('bulletHoles', val > 0);
        this.particleSystem.maxDecals = val;
        if (val === 0) this.particleSystem.clearBulletHoles();
      });
    }

    if (btnFullscreenG) {
      btnFullscreenG.addEventListener('click', () => {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(() => {});
        } else {
          document.exitFullscreen().catch(() => {});
        }
      });
    }

    document.querySelectorAll('[data-set-res]').forEach(btn => {
      btn.addEventListener('click', () => {
        const scale = parseFloat(btn.getAttribute('data-set-res'));
        if (resScale) resScale.value = scale;
        document.getElementById('val-resolution-scale').textContent = `${Math.round(scale * 100)}%`;
        settingsManager.set('resolutionScale', scale);
        this.renderer.setPixelRatio(scale);
      });
    });

    if (targetSizeMult) {
      targetSizeMult.value = settingsManager.get('targetSizeMult') || 1.0;
      document.getElementById('val-target-size-mult').textContent = `${parseFloat(targetSizeMult.value).toFixed(1)}x`;
      targetSizeMult.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        document.getElementById('val-target-size-mult').textContent = `${val.toFixed(1)}x`;
        settingsManager.set('targetSizeMult', val);
      });
    }

    if (targetColorCustom) {
      const hexLabel = document.getElementById('val-target-color-hex');
      const saved = settingsManager.get('targetColor');
      targetColorCustom.value = saved || '#00f0ff';
      hexLabel.textContent = saved || 'Drill default';
      targetColorCustom.addEventListener('input', (e) => {
        hexLabel.textContent = e.target.value;
        settingsManager.set('targetColor', e.target.value);
      });
      document.getElementById('btn-target-color-reset')?.addEventListener('click', () => {
        settingsManager.set('targetColor', '');
        hexLabel.textContent = 'Drill default';
      });
    }

    const resScale = document.getElementById('setting-resolution-scale');
    const particleDensity = document.getElementById('setting-particle-density');

    const applyGraphicsPreset = (q) => {
      if (q === 'ultra') {
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
        if (resScale) { resScale.value = 1.25; document.getElementById('val-resolution-scale').textContent = '125%'; }
        if (particleDensity) particleDensity.value = 'full';
        settingsManager.set('particleDensity', 'full');
        settingsManager.set('resolutionScale', 1.25);
      } else if (q === 'high') {
        this.renderer.setPixelRatio(1.0);
        if (resScale) { resScale.value = 1.0; document.getElementById('val-resolution-scale').textContent = '100%'; }
        if (particleDensity) particleDensity.value = 'full';
        settingsManager.set('particleDensity', 'full');
        settingsManager.set('resolutionScale', 1.0);
      } else if (q === 'medium') {
        this.renderer.setPixelRatio(0.85);
        if (resScale) { resScale.value = 0.85; document.getElementById('val-resolution-scale').textContent = '85%'; }
        if (particleDensity) particleDensity.value = 'reduced';
        settingsManager.set('particleDensity', 'reduced');
        settingsManager.set('resolutionScale', 0.85);
      } else if (q === 'low') {
        this.renderer.setPixelRatio(0.75);
        if (resScale) { resScale.value = 0.75; document.getElementById('val-resolution-scale').textContent = '75%'; }
        if (particleDensity) particleDensity.value = 'reduced';
        settingsManager.set('particleDensity', 'reduced');
        settingsManager.set('resolutionScale', 0.75);
      } else if (q === 'potato') {
        this.renderer.setPixelRatio(0.6);
        if (resScale) { resScale.value = 0.6; document.getElementById('val-resolution-scale').textContent = '60%'; }
        if (particleDensity) particleDensity.value = 'off';
        settingsManager.set('particleDensity', 'off');
        settingsManager.set('resolutionScale', 0.6);
      }
    };

    if (graphicsQuality) {
      graphicsQuality.value = settingsManager.get('graphicsQuality') || 'high';
      graphicsQuality.addEventListener('change', (e) => {
        const q = e.target.value;
        settingsManager.set('graphicsQuality', q);
        applyGraphicsPreset(q);
      });
    }

    if (resScale) {
      resScale.value = settingsManager.get('resolutionScale') || 1.0;
      document.getElementById('val-resolution-scale').textContent = `${Math.round(resScale.value * 100)}%`;
      resScale.addEventListener('input', (e) => {
        const scale = parseFloat(e.target.value);
        document.getElementById('val-resolution-scale').textContent = `${Math.round(scale * 100)}%`;
        settingsManager.set('resolutionScale', scale);
        this.renderer.setPixelRatio(scale);
      });
    }

    if (particleDensity) {
      particleDensity.value = settingsManager.get('particleDensity') || 'full';
      particleDensity.addEventListener('change', (e) => {
        settingsManager.set('particleDensity', e.target.value);
      });
    }

    if (bulletTracersCheck) {
      bulletTracersCheck.checked = settingsManager.get('bulletTracers');
      bulletTracersCheck.addEventListener('change', (e) => {
        settingsManager.set('bulletTracers', e.target.checked);
      });
    }

    if (bulletHolesCheck) {
      bulletHolesCheck.checked = settingsManager.get('bulletHoles');
      bulletHolesCheck.addEventListener('change', (e) => {
        settingsManager.set('bulletHoles', e.target.checked);
      });
    }

    // Crosshair Settings: restore saved values into the controls first
    const savedCH = settingsManager.get('crosshair');
    chStyle.value = savedCH.style;
    chColor.value = savedCH.color;
    chSize.value = savedCH.size;
    chThickness.value = savedCH.thickness;
    chGap.value = savedCH.gap;
    chDot.checked = savedCH.dot;
    chOutline.checked = savedCH.outline;
    document.getElementById('val-ch-size').textContent = `${savedCH.size}px`;
    document.getElementById('val-ch-thickness').textContent = `${savedCH.thickness}px`;
    document.getElementById('val-ch-gap').textContent = `${savedCH.gap}px`;
    document.getElementById('ch-color-hex').textContent = savedCH.color;

    const updateCH = () => {
      const ch = settingsManager.get('crosshair');
      ch.style = chStyle.value;
      ch.color = chColor.value;
      ch.size = parseInt(chSize.value);
      ch.thickness = parseInt(chThickness.value);
      ch.gap = parseInt(chGap.value);
      ch.dot = chDot.checked;
      ch.outline = chOutline.checked;

      document.getElementById('val-ch-size').textContent = `${ch.size}px`;
      document.getElementById('val-ch-thickness').textContent = `${ch.thickness}px`;
      document.getElementById('val-ch-gap').textContent = `${ch.gap}px`;
      document.getElementById('ch-color-hex').textContent = ch.color;

      settingsManager.set('crosshair', ch);
      this.renderCrosshairs();
    };

    chStyle.addEventListener('change', updateCH);
    chColor.addEventListener('input', updateCH);
    chSize.addEventListener('input', updateCH);
    chThickness.addEventListener('input', updateCH);
    chGap.addEventListener('input', updateCH);
    chDot.addEventListener('change', updateCH);
    chOutline.addEventListener('change', updateCH);

    // Crosshair Presets
    document.querySelectorAll('[data-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        const type = btn.getAttribute('data-preset');
        const ch = settingsManager.get('crosshair');

        if (type === 'cs_green') {
          ch.style = 'cross';
          ch.color = '#00ff66';
          ch.size = 11;
          ch.thickness = 2;
          ch.gap = 4;
          ch.dot = false;
          ch.outline = true;
        } else if (type === 'val_cyan') {
          ch.style = 'cross';
          ch.color = '#00f0ff';
          ch.size = 8;
          ch.thickness = 2;
          ch.gap = 3;
          ch.dot = true;
          ch.outline = true;
        } else if (type === 'micro_dot') {
          ch.style = 'dot';
          ch.color = '#ff0055';
          ch.dot = true;
          ch.dotSize = 4;
          ch.outline = true;
        } else if (type === 'circle_holo') {
          ch.style = 'circle';
          ch.color = '#00ffcc';
          ch.size = 10;
          ch.thickness = 2;
          ch.gap = 5;
          ch.dot = true;
          ch.outline = true;
        }

        chStyle.value = ch.style;
        chColor.value = ch.color;
        chSize.value = ch.size;
        chThickness.value = ch.thickness;
        chGap.value = ch.gap;
        chDot.checked = ch.dot;
        chOutline.checked = ch.outline;

        updateCH();
      });
    });
  }

  setSensitivity(raw) {
    const val = Math.min(20, Math.max(0.01, parseFloat(raw) || 1));
    settingsManager.set('inGameSens', val);
    for (const id of ['setting-sens', 'setting-sens-num', 'pause-sens']) {
      const el = document.getElementById(id);
      if (el && document.activeElement !== el) el.value = val;
    }
    this.updateSensitivityDisplays();
  }

  updateSensitivityDisplays() {
    const curSource = settingsManager.get('gameSource');
    const sens = settingsManager.get('inGameSens');
    const cm360 = settingsManager.calculateCmPer360();

    document.getElementById('quick-cm360').textContent = `${cm360} cm / 360°`;
    const pauseCm = document.getElementById('pause-cm360');
    if (pauseCm) pauseCm.textContent = `${cm360} cm/360°`;
    document.getElementById('conv-cm').textContent = `${cm360} cm / 360°`;

    document.getElementById('conv-cs2').textContent = settingsManager.convertSens(curSource, 'cs2', sens);
    document.getElementById('conv-val').textContent = settingsManager.convertSens(curSource, 'valorant', sens);
    document.getElementById('conv-ow').textContent = settingsManager.convertSens(curSource, 'overwatch', sens);
  }

  renderCrosshairs() {
    const config = settingsManager.get('crosshair');
    this.hudCrosshair.render(config);
    if (this.previewCrosshair) this.previewCrosshair.render(config);
  }

  startCountdownAndGame() {
    if (this.isCountingDown) return;
    soundManager.ensureContext();
    this.isCountingDown = true;
    this.setMenuMode(false);
    // Fully stop any previous run (restart from pause / play again)
    this.isPlaying = false;
    this.isPaused = false;
    this.weaponController.stopShooting();
    if (this.weaponController.isAds) this.toggleADS(false);
    this.weaponController.initWeapon(this.selectedWeaponId); // fresh magazine
    this.particleSystem.clearAll();
    // Lock now, while we still have the click's user activation
    this.lockPointer();
    this.uiOverlay.classList.add('hidden');
    this.pauseModal.classList.add('hidden');
    this.gameoverModal.classList.add('hidden');
    this.gameHud.classList.remove('hidden');

    // Reset camera orientation
    this.cameraPitch = 0;
    this.cameraYaw = 0;
    this.updateCameraRotation();

    // Prepare map and targets
    const mapDef = MAP_DEFINITIONS[this.selectedMapId];
    const modeDef = MODES_CONFIG[this.selectedModeId];
    this.targetManager.setMode(modeDef, mapDef.spawnDistance);

    // Show countdown overlay
    this.countdownOverlay.classList.remove('hidden');
    let count = 3;
    this.countdownNumber.textContent = count;
    soundManager.playCountdown();

    clearInterval(this.countInterval);
    const countInterval = this.countInterval = setInterval(() => {
      count--;
      if (count > 0) {
        this.countdownNumber.textContent = count;
        soundManager.playCountdown();
      } else if (count === 0) {
        this.countdownNumber.textContent = 'GO!';
        soundManager.playCountdownStart();
      } else {
        clearInterval(countInterval);
        this.isCountingDown = false;
        this.countdownOverlay.classList.add('hidden');
        this.startGameplay();
      }
    }, 850);
  }

  startGameplay() {
    this.isPlaying = true;
    this.isPaused = false;
    this.lockPointer();

    const modeDef = MODES_CONFIG[this.selectedModeId];
    this.timeLeft = modeDef.duration;
    this.hudTimerEl.textContent = this.timeLeft.toFixed(1);

    this.scoreSystem.startSession();
    this.targetManager.populateTargets();
    this.updateStatsHUD(true);
    // The timer itself runs in animate(): frame-accurate and frozen while paused
  }

  tickTimer(delta) {
    this.scoreSystem.activeTime += delta;
    this.timeLeft = Math.max(0, this.timeLeft - delta);
    const shown = this.timeLeft.toFixed(1);
    if (this.hudTimerEl.textContent !== shown) this.hudTimerEl.textContent = shown;
    this.hudTimerEl.classList.toggle('timer-low', this.timeLeft <= 5);
    if (this.timeLeft <= 0) this.endGame();
  }

  pauseGame() {
    this.isPaused = true;
    this.pausedAt = performance.now();
    this.weaponController.stopShooting();
    if (this.weaponController.isAds) this.toggleADS(false);
    const pauseSens = document.getElementById('pause-sens');
    if (pauseSens) pauseSens.value = settingsManager.get('inGameSens');
    this.updateSensitivityDisplays();
    this.pauseModal.classList.remove('hidden');
  }

  resumeGame() {
    this.isPaused = false;
    this.pauseModal.classList.add('hidden');
    this.lockPointer();
  }

  endGame() {
    this.isPlaying = false;
    this.isPaused = false;
    this.weaponController.stopShooting();
    if (this.weaponController.isAds) this.toggleADS(false);
    if (document.exitPointerLock) document.exitPointerLock();

    soundManager.playGameOver();
    this.scoreSystem.endSession();
    this.targetManager.clearAllTargets();

    const stats = this.scoreSystem.getStatsSummary();
    const mode = MODES_CONFIG[this.selectedModeId];

    document.getElementById('summary-mode-name').textContent = mode.name;
    document.getElementById('summary-score').textContent = stats.score.toLocaleString();
    document.getElementById('summary-accuracy').textContent = `${stats.accuracy}%`;

    // Dynamic stats label adaptation for tracking vs click drills
    const hmCell = document.querySelector('.stats-matrix .stat-cell:nth-child(2) .stat-name');
    const hmVal = document.getElementById('summary-hits-misses');
    const streakCell = document.querySelector('.stats-matrix .stat-cell:nth-child(4) .stat-name');
    if (mode?.isContinuousTracking) {
      if (hmCell) hmCell.textContent = 'Track On / Off (sec)';
      if (hmVal) hmVal.textContent = `${stats.trackingTimeOn}s / ${(mode.duration - parseFloat(stats.trackingTimeOn)).toFixed(1)}s`;
      if (streakCell) streakCell.textContent = 'Max Lock Streak';
      document.getElementById('summary-streak').textContent = typeof stats.maxStreak === 'string' ? stats.maxStreak : `${stats.maxStreak}s`;
    } else {
      if (hmCell) hmCell.textContent = 'Hits / Misses';
      if (hmVal) hmVal.textContent = `${stats.hits} / ${stats.misses}`;
      if (streakCell) streakCell.textContent = 'Max Streak';
      document.getElementById('summary-streak').textContent = `${stats.maxStreak}x`;
    }

    document.getElementById('summary-reaction').textContent = `${stats.avgReactionTime}ms`;
    document.getElementById('summary-kps').textContent = stats.kps;
    document.getElementById('summary-weapon').textContent = WEAPON_DEFINITIONS[this.selectedWeaponId].name;

    // Personal best per drill
    const bests = settingsManager.get('bests') || {};
    const prevBest = bests[mode.id] || 0;
    const isNewBest = stats.score > prevBest;
    if (isNewBest) {
      settingsManager.set('bests', { ...bests, [mode.id]: stats.score });
      this.populateModes();
    }
    const bestEl = document.getElementById('summary-best');
    if (bestEl) {
      bestEl.textContent = isNewBest
        ? (prevBest ? `NEW PERSONAL BEST! (+${(stats.score - prevBest).toLocaleString()})` : 'FIRST RECORD SET!')
        : `Personal best: ${prevBest.toLocaleString()}`;
      bestEl.classList.toggle('is-new-best', isNewBest);
    }

    this.gameHud.classList.add('hidden');
    this.gameoverModal.classList.remove('hidden');
    this.setMenuMode(true);

    if (isNewBest && stats.score > 0) {
      confetti({
        particleCount: 120,
        spread: 70,
        origin: { y: 0.6 }
      });
    }
  }

  returnToMenu() {
    this.isPlaying = false;
    this.isPaused = false;
    this.isInspecting = false;
    this.weaponController.stopShooting();
    if (document.exitPointerLock) document.exitPointerLock();

    const pill = document.getElementById('inspect-arena-bar');
    if (pill) pill.classList.add('hidden');

    this.targetManager.clearAllTargets();
    this.particleSystem.clearAll();
    this.gameHud.classList.add('hidden');
    this.pauseModal.classList.add('hidden');
    this.gameoverModal.classList.add('hidden');
    this.uiOverlay.classList.remove('hidden');
    this.setMenuMode(true);
  }

  // Menus: no crosshair, no viewmodel. Inspect mode keeps the crosshair as a look-dot.
  setMenuMode(on, keepCrosshair = false) {
    document.body.classList.toggle('in-menu', on && !keepCrosshair);
    this.weaponController.setMeshHidden(on);
  }

  inspectArenaMode() {
    this.isInspecting = true;
    this.setMenuMode(true, true);
    this.uiOverlay.classList.add('hidden');
    let pill = document.getElementById('inspect-arena-bar');
    if (!pill) {
      pill = document.createElement('div');
      pill.id = 'inspect-arena-bar';
      pill.className = 'inspect-arena-bar';
      pill.innerHTML = `
        <div class="inspect-text">👁️ <b>Arena Free-Look Mode:</b> Click canvas to look around freely.</div>
        <button type="button" id="btn-close-inspect" class="btn-primary-action" style="padding: 7px 18px; font-size: 13px;">
          RETURN TO MENU (ESC)
        </button>
      `;
      document.body.appendChild(pill);
      document.getElementById('btn-close-inspect').addEventListener('click', () => {
        this.exitArenaInspect();
      });
    }
    pill.classList.remove('hidden');
    this.lockPointer();
  }

  exitArenaInspect() {
    this.isInspecting = false;
    const pill = document.getElementById('inspect-arena-bar');
    if (pill) pill.classList.add('hidden');
    this.uiOverlay.classList.remove('hidden');
    this.setMenuMode(true);
    if (document.exitPointerLock) document.exitPointerLock();
  }

  animate() {
    requestAnimationFrame(this.animate);

    const now = performance.now();

    // User Configurable FPS Cap
    let fpsLimit = settingsManager.get('maxFps') || 'unlimited';
    // Menus don't need 1000+ FPS (desktop build runs without vsync): save power
    if (!this.isPlaying && !this.isInspecting && (fpsLimit === 'unlimited' || +fpsLimit > 60)) fpsLimit = '60';
    if (fpsLimit !== 'unlimited') {
      const targetFps = parseInt(fpsLimit, 10);
      if (targetFps > 0 && this.lastFrameRenderTime) {
        // Short-circuit this rAF tick whenever we are ahead of the frame budget.
        // (±1ms tolerance keeps 60Hz monitors from halving to 30 FPS.)
        const minFrameInterval = 1000 / targetFps;
        if (now - this.lastFrameRenderTime < minFrameInterval - 1.0) {
          return; // Skip rendering this frame to honor FPS limit
        }
      }
    }

    // Reset the measurement window anchor for the frame counter
    this.lastFrameRenderTime = now;
    this.fpsFrames++;

    const delta = Math.min((now - this.lastTime) / 1000, 0.1);
    this.lastTime = now;

    if (this.isPlaying && !this.isPaused) {
      this.targetManager.update(delta);
      this.weaponController.update(delta);
      this.particleSystem.update(delta);
      this.updateCameraRotation();

      // Continuous tracking mode live raycast logic
      const modeDef = MODES_CONFIG[this.selectedModeId];
      if (modeDef?.isContinuousTracking) {
        this.updateContinuousTracking(delta, now);
      }

      const reloading = this.weaponController.isReloading;
      if (reloading !== this._wasReloading) {
        this._wasReloading = reloading;
        this.ammoBoxEl?.classList.toggle('is-reloading', reloading);
      }

      this.tickTimer(delta);
    } else {
      // Gentle idle scene rotation on menu (not while inspecting / counting down)
      if (!this.isPlaying && !this.isInspecting && !this.isCountingDown) {
        this.cameraYaw += delta * 0.04;
        this.updateCameraRotation();
      }
      this.particleSystem.update(delta);
    }

    // Accurate Live FPS update every 500ms (average of rendered frames)
    if (now - this.fpsLastTime >= 500) {
      const elapsedMs = now - this.fpsLastTime;
      if (this.fpsFrames > 0 && elapsedMs > 0) {
        this.currentFps = Math.round((this.fpsFrames * 1000) / elapsedMs);
      }
      this.fpsFrames = 0;
      this.fpsLastTime = now;
      const showFps = settingsManager.get('showFps') !== false;
      if (this.fpsElHeader) {
        this.fpsElHeader.textContent = `${this.currentFps} FPS`;
        this.fpsElHeader.style.display = showFps ? '' : 'none';
      }
      if (this.fpsElHud) {
        this.fpsElHud.textContent = this.currentFps;
      }
    }

    this.particleSystem.pointScale.value = this.canvas.height / 2; // follows resize / render scale
    this.renderer.render(this.scene, this.camera);
  }
}

// Instantiate on load (also re-triggered on DOM ready as a safety net)
function initApp() {
  if (window.aimGameApp) return;
  try {
    window.aimGameApp = new AimGameApp();
  } catch (err) {
    console.error('ERROR IN AimGameApp CONSTRUCTOR:', err);
  }
}

initApp();
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp, { once: true });
}
