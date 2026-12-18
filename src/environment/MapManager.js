import * as THREE from 'three';

export const MAP_DEFINITIONS = {
  gridshot_arena: {
    id: 'gridshot_arena',
    name: 'Aim Arena (Aimlabs Pro)',
    theme: 'aimlabs',
    description: 'High-contrast, professional neon grid arena. Optimized for maximum FPS, speed and reflex clarity.',
    wallColor: 0x111625,
    floorColor: 0x090d16,
    gridColor: 0x00f0ff,
    pillarColor: 0x00ffff,
    spawnDistance: 12, // Distance to target wall
    roomDimensions: { width: 34, height: 18, depth: 36 },
    ambientIntensity: 0.8,
    spotLightColor: 0x00f0ff
  },
  cyberpunk_warehouse: {
    id: 'cyberpunk_warehouse',
    name: 'Cyberpunk Neon Bay',
    theme: 'cyberpunk',
    description: 'Neon highlights, dark metallic industrial panels, and futuristic cyber atmosphere.',
    wallColor: 0x150b24,
    floorColor: 0x0e0618,
    gridColor: 0xff0055,
    pillarColor: 0xbd00ff,
    spawnDistance: 13,
    roomDimensions: { width: 36, height: 20, depth: 40 },
    ambientIntensity: 0.9,
    spotLightColor: 0xff0077
  },
  cs_courtyard: {
    id: 'cs_courtyard',
    name: 'Dust II / Mirage Courtyard',
    theme: 'cs',
    description: 'Classic CS sandstone masonry, bright desert sky, and competitive tactical shooter environment.',
    wallColor: 0xc8b598,
    floorColor: 0xb5a07c,
    gridColor: 0x947c59,
    pillarColor: 0x614f3b,
    spawnDistance: 14,
    roomDimensions: { width: 38, height: 22, depth: 42 },
    ambientIntensity: 1.2,
    spotLightColor: 0xfffaed
  },
  scifi_hangar: {
    id: 'scifi_hangar',
    name: 'Valorant Training Facility',
    theme: 'valorant',
    description: 'Valorant Range-inspired clean white ceramics, wood accents, and synthetic turf details.',
    wallColor: 0xd8dde6,
    floorColor: 0x222a35,
    gridColor: 0x00f59b,
    pillarColor: 0xff4655,
    spawnDistance: 12,
    roomDimensions: { width: 36, height: 18, depth: 38 },
    ambientIntensity: 1.1,
    spotLightColor: 0x00f59b
  },
  neon_tokyo: {
    id: 'neon_tokyo',
    name: 'Neo Tokyo Synthwave',
    theme: 'synthwave',
    description: 'Retro synthwave aesthetic with deep midnight violet floor, cyan laser grids, and hot pink sunset horizon.',
    wallColor: 0x1f082e,
    floorColor: 0x0a0314,
    gridColor: 0x00f0ff,
    pillarColor: 0xff0077,
    spawnDistance: 13,
    roomDimensions: { width: 36, height: 20, depth: 40 },
    ambientIntensity: 1.0,
    spotLightColor: 0xff00aa
  },
  icebox_hangar: {
    id: 'icebox_hangar',
    name: 'Icebox Arctic Base',
    theme: 'arctic',
    description: 'Sub-zero military research base with frosted metallic plating, glacial blue lighting, and extreme visibility.',
    wallColor: 0x9fbcd1,
    floorColor: 0x1e2e3d,
    gridColor: 0x64d8ff,
    pillarColor: 0x3a82b8,
    spawnDistance: 13.5,
    roomDimensions: { width: 38, height: 19, depth: 40 },
    ambientIntensity: 1.25,
    spotLightColor: 0x7ae5ff
  }
};

export class MapManager {
  constructor(scene) {
    this.scene = scene;
    this.currentMapId = 'gridshot_arena';
    this.mapObjectsGroup = new THREE.Group();
    this.scene.add(this.mapObjectsGroup);
    this.colliders = [];
  }

  loadMap(mapId) {
    this.clearMap();
    const def = MAP_DEFINITIONS[mapId] || MAP_DEFINITIONS.gridshot_arena;
    this.currentMapId = def.id;
    const theme = THEMES[def.theme] || THEMES.aimlabs;
    const { width, height, depth } = def.roomDimensions;

    this.buildRoom(def, theme);
    theme.extras?.(this, def, width, height, depth);

    // Front wall base trim (frames the target area)
    this.add(new THREE.Mesh(new THREE.BoxGeometry(width, 0.12, 0.2), new THREE.MeshBasicMaterial({ color: def.gridColor })), 0, 0.06, -depth / 2 + 0.1);

    // Lighting
    (theme.spots || []).forEach(([color, intensity, x, zFromFront]) => {
      const spot = new THREE.SpotLight(color, intensity, 50, Math.PI / 3, 0.45);
      spot.position.set(x, height - 2.5, zFromFront);
      spot.target.position.set(0, height / 2, -depth / 2);
      this.mapObjectsGroup.add(spot, spot.target);
    });
    if (theme.sun) {
      const sun = new THREE.DirectionalLight(theme.sun, 2.2);
      sun.position.set(10, 25, 15);
      this.mapObjectsGroup.add(sun);
    }
    this.mapObjectsGroup.add(new THREE.AmbientLight(theme.ambient[0], theme.ambient[1]));

    // Subtle depth fog in the arena's own color
    this.scene.fog = new THREE.Fog(theme.fog, 28, 95);
    this.scene.background = new THREE.Color(theme.fog);

    return def;
  }

  add(mesh, x, y, z, collider = false) {
    mesh.position.set(x, y, z);
    this.mapObjectsGroup.add(mesh);
    if (collider) this.colliders.push(mesh);
    return mesh;
  }

  buildRoom(def, theme) {
    const { width, height, depth } = def.roomDimensions;
    const [fGrid, fBg, fLine, fDiv, fTile, fRough, fMetal] = theme.floor;
    const [wGrid, wBg, wLine, wDiv, wRough, wMetal] = theme.wall;

    const floorTex = this.createProceduralGridTexture(fGrid, fBg, fLine, 512, fDiv);
    floorTex.repeat.set(width / fTile, depth / fTile);
    const floor = this.add(new THREE.Mesh(new THREE.PlaneGeometry(width, depth),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: fRough, metalness: fMetal })), 0, 0, 0, true);
    floor.rotation.x = -Math.PI / 2;

    const ceilMat = theme.skyCeiling
      ? new THREE.MeshBasicMaterial({ color: theme.ceiling })
      : new THREE.MeshStandardMaterial({ color: theme.ceiling, roughness: 0.8 });
    const ceil = this.add(new THREE.Mesh(new THREE.PlaneGeometry(width, depth), ceilMat), 0, height, 0, true);
    ceil.rotation.x = Math.PI / 2;

    const wallTex = this.createProceduralGridTexture(wGrid, wBg, wLine, 512, wDiv);
    wallTex.repeat.set(width / 4, height / 4);
    this.add(new THREE.Mesh(new THREE.PlaneGeometry(width, height),
      new THREE.MeshStandardMaterial({ map: wallTex, roughness: wRough, metalness: wMetal })), 0, height / 2, -depth / 2, true);

    // Side/back walls: same grid language as the target wall, but quieter
    const [sColor, sRough, sMetal] = theme.side;
    const sideTex = this.createProceduralGridTexture(wGrid, sColor, 1, 256, 8);
    sideTex.repeat.set(depth / 6, height / 6);
    const sideMat = new THREE.MeshStandardMaterial({ map: sideTex, roughness: sRough, metalness: sMetal });
    const back = this.add(new THREE.Mesh(new THREE.PlaneGeometry(width, height), sideMat), 0, height / 2, depth / 2, true);
    back.rotation.y = Math.PI;
    const left = this.add(new THREE.Mesh(new THREE.PlaneGeometry(depth, height), sideMat), -width / 2, height / 2, 0, true);
    left.rotation.y = Math.PI / 2;
    const right = this.add(new THREE.Mesh(new THREE.PlaneGeometry(depth, height), sideMat), width / 2, height / 2, 0, true);
    right.rotation.y = -Math.PI / 2;
    this.sideMat = sideMat;
  }

  clearMap() {
    const geos = new Set();
    const mats = new Set();
    this.mapObjectsGroup.traverse(o => {
      if (o.geometry) geos.add(o.geometry);
      if (o.material) [].concat(o.material).forEach(m => mats.add(m));
    });
    geos.forEach(g => g.dispose());
    mats.forEach(m => { m.map?.dispose(); m.dispose(); });
    this.mapObjectsGroup.clear();
    this.colliders = [];
  }

  createProceduralGridTexture(gridColorHex, bgColorHex, lineThickness = 2, size = 256, divisions = 16) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#' + new THREE.Color(bgColorHex).getHexString();
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = '#' + new THREE.Color(gridColorHex).getHexString();
    ctx.lineWidth = lineThickness;
    const step = size / divisions;

    for (let i = 0; i <= size; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }

    const texture = new THREE.CanvasTexture(canvas);
    // Keep flipY off so WebGL never tries a FLIP_Y upload for procedural textures.
    texture.flipY = false;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 4; // keeps the floor grid crisp at grazing angles
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    return texture;
  }
}

// Per-theme look. floor: [grid, bg, line, divisions, tileMeters, roughness, metalness]
// wall: [grid, bg, line, divisions, roughness, metalness]; side: [color, roughness, metalness]
// spots: [color, intensity, x, z]
const THEMES = {
  aimlabs: {
    floor: [0x00f0ff, 0x090d16, 2, 16, 4, 0.2, 0.7],
    wall: [0x00f0ff, 0x141a29, 1, 16, 0.4, 0.5],
    side: [0x101624, 0.7, 0.3],
    ceiling: 0x05070c,
    spots: [[0x00f0ff, 2.8, 0, 0]],
    ambient: [0x182438, 0.8],
    fog: 0x070a12,
    extras(m) {
      // Player platform
      const platform = new THREE.Mesh(new THREE.BoxGeometry(10, 0.2, 8),
        new THREE.MeshStandardMaterial({ color: 0x141b29, metalness: 0.8, roughness: 0.3 }));
      m.add(platform, 0, 0.1, 2, true);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(10.05, 0.05, 8.05),
        new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.25 }));
      m.add(edge, 0, 0.02, 2);
    }
  },
  cyberpunk: {
    floor: [0xff0055, 0x100618, 2, 12, 3, 0.25, 0.8],
    wall: [0xbd00ff, 0x180b2a, 1.5, 16, 0.3, 0.6],
    side: [0x120822, 0.6, 0.5],
    ceiling: 0x080210,
    spots: [[0xff0077, 3.5, -8, 4], [0x00f0ff, 3.5, 8, 4]],
    ambient: [0x280e3b, 1.0],
    fog: 0x0b0414,
    extras(m, def, width, height, depth) {
      const neonPink = new THREE.MeshBasicMaterial({ color: 0xff0077 });
      [-width / 2 + 2, width / 2 - 2].forEach(x => {
        m.add(new THREE.Mesh(new THREE.BoxGeometry(1.2, height, 1.2), m.sideMat), x, height / 2, -depth / 2 + 5, true);
        m.add(new THREE.Mesh(new THREE.BoxGeometry(0.15, height * 0.8, 0.15), neonPink), x, height / 2, -depth / 2 + 5.7);
      });
    }
  },
  cs: {
    floor: [0xa69374, 0xc2af8e, 2, 8, 3, 0.9, 0.05],
    wall: [0x8a7250, 0xd0be9e, 1.5, 10, 0.85, 0.05],
    side: [0xc4b292, 0.9, 0.05],
    ceiling: 0x7eb8e8,
    skyCeiling: true,
    sun: 0xfffaed,
    ambient: [0xedd4b6, 0.9],
    fog: 0xcfc2a8,
    extras(m, def, width, height, depth) {
      const crateMat = new THREE.MeshStandardMaterial({ color: 0x7a5230, roughness: 0.8 });
      const trimMat = new THREE.MeshStandardMaterial({ color: 0x5a3b20, roughness: 0.9 });
      [[-width / 2 + 4, 2.4, 5], [width / 2 - 4, 2, 6], [-width / 2 + 6.6, 1.4, 5.6]].forEach(([x, s, dz]) => {
        m.add(new THREE.Mesh(new THREE.BoxGeometry(s, s, s), crateMat), x, s / 2, -depth / 2 + dz, true);
        m.add(new THREE.Mesh(new THREE.BoxGeometry(s + 0.04, 0.12, s + 0.04), trimMat), x, s * 0.8, -depth / 2 + dz);
      });
    }
  },
  valorant: {
    floor: [0x00f59b, 0x1f2733, 2, 14, 4, 0.3, 0.5],
    wall: [0x40556e, 0xecf0f5, 1, 16, 0.2, 0.4],
    side: [0xdde3ed, 0.3, 0.1],
    ceiling: 0x181e26,
    spots: [[0x00f59b, 2.5, 0, 2]],
    ambient: [0xffffff, 1.2],
    fog: 0x1a2029,
    extras(m, def, width, height, depth) {
      const red = new THREE.MeshBasicMaterial({ color: 0xff4655 });
      const mint = new THREE.MeshBasicMaterial({ color: 0x00f59b });
      m.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, height, 0.3), red), -width / 2 + 0.2, height / 2, -depth / 2 + 0.2);
      m.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, height, 0.3), mint), width / 2 - 0.2, height / 2, -depth / 2 + 0.2);
    }
  },
  synthwave: {
    floor: [0x00f0ff, 0x0a0314, 2, 16, 4, 0.15, 0.85],
    wall: [0xff00aa, 0x180628, 2, 16, 0.25, 0.75],
    side: [0x120420, 0.4, 0.6],
    ceiling: 0x05020a,
    spots: [[0xff00aa, 3.5, 0, 5]],
    ambient: [0x2d083d, 1.1],
    fog: 0x10041c,
    extras(m, def, width, height, depth) {
      // Striped synthwave sun behind the targets
      const sun = new THREE.Mesh(new THREE.CircleGeometry(4.5, 48), new THREE.MeshBasicMaterial({ color: 0xff0077 }));
      m.add(sun, 0, height * 0.55, -depth / 2 + 0.1);
      const stripe = new THREE.MeshBasicMaterial({ color: 0x180628 });
      for (let i = 0; i < 4; i++) {
        const dy = 0.6 + i * 0.9; // below the sun's center
        const chord = 2 * Math.sqrt(4.5 * 4.5 - dy * dy); // stripe stays inside the disc
        m.add(new THREE.Mesh(new THREE.PlaneGeometry(chord, 0.18 + i * 0.08), stripe), 0, height * 0.55 - dy, -depth / 2 + 0.12);
      }
      const cyan = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
      const pink = new THREE.MeshBasicMaterial({ color: 0xff0077 });
      [-width / 2 + 3, width / 2 - 3].forEach((x, i) => {
        m.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, height, 0.2), i === 0 ? cyan : pink), x, height / 2, -depth / 2 + 4);
      });
    }
  },
  arctic: {
    floor: [0x64d8ff, 0x182838, 2, 12, 3, 0.25, 0.8],
    wall: [0x90e0ef, 0x0d1b2a, 1.5, 14, 0.2, 0.7],
    side: [0x415a77, 0.4, 0.6],
    ceiling: 0x1b263b,
    spots: [[0x7ae5ff, 3.2, 0, 4]],
    ambient: [0xd0ebff, 1.35],
    fog: 0x16222f,
    extras(m, def, width, height, depth) {
      const containerMat = new THREE.MeshStandardMaterial({ color: 0x0077b6, roughness: 0.3, metalness: 0.8 });
      const stripeMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
      [-width / 2 + 3.5, width / 2 - 3.5].forEach(x => {
        m.add(new THREE.Mesh(new THREE.BoxGeometry(2.5, 3.5, 2.5), containerMat), x, 1.75, -depth / 2 + 5, true);
        m.add(new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.15, 2.52), stripeMat), x, 2.9, -depth / 2 + 5);
      });
    }
  }
};
