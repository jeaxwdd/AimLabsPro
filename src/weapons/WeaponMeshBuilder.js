import * as THREE from 'three';

export class WeaponMeshBuilder {
  static createWeaponMesh(weaponId, def) {
    const group = new THREE.Group();
    group.name = `weapon_${weaponId}`;

    const metalMaterial = new THREE.MeshStandardMaterial({
      color: def.gunColor,
      metalness: 0.85,
      roughness: 0.25
    });

    const accentMaterial = new THREE.MeshStandardMaterial({
      color: def.accentColor,
      metalness: 0.3,
      roughness: 0.6
    });

    const darkMaterial = new THREE.MeshStandardMaterial({
      color: 0x111113,
      metalness: 0.9,
      roughness: 0.3
    });

    switch (weaponId) {
      case 'ak47':
        this.buildAK47(group, metalMaterial, accentMaterial, darkMaterial);
        break;
      case 'm4a1':
        this.buildM4A1(group, metalMaterial, accentMaterial, darkMaterial);
        break;
      case 'vandal':
        this.buildVandal(group, metalMaterial, accentMaterial, darkMaterial);
        break;
      case 'awp':
        this.buildAWP(group, metalMaterial, accentMaterial, darkMaterial);
        break;
      case 'phantom':
        this.buildPhantom(group, metalMaterial, accentMaterial, darkMaterial);
        break;
      case 'mp9':
        this.buildMP9(group, metalMaterial, accentMaterial, darkMaterial);
        break;
      case 'deagle':
        this.buildDeagle(group, metalMaterial, accentMaterial, darkMaterial);
        break;
      case 'usps':
        this.buildUSPS(group, metalMaterial, accentMaterial, darkMaterial);
        break;
      case 'glock':
      default:
        this.buildGlock(group, metalMaterial, accentMaterial, darkMaterial);
        break;
    }

    // Add Muzzle Flash light and mesh
    const flashGroup = new THREE.Group();
    flashGroup.name = 'muzzleFlash';
    flashGroup.visible = false;

    // Flash geometry (star shape cross)
    const flashGeom = new THREE.ConeGeometry(0.04 * def.flashSize, 0.12 * def.flashSize, 6);
    flashGeom.rotateX(Math.PI / 2);
    const flashMat = new THREE.MeshBasicMaterial({
      color: def.flashColor,
      transparent: true,
      opacity: 0.9
    });
    const flashMesh = new THREE.Mesh(flashGeom, flashMat);
    flashGroup.add(flashMesh);

    const flashLight = new THREE.PointLight(def.flashColor, 2, 4);
    flashGroup.add(flashLight);

    // Muzzle tip = front-most point of the model, at barrel height
    const box = new THREE.Box3().setFromObject(group);
    flashGroup.position.set(0, def.muzzleY ?? 0.02, box.min.z - 0.03);
    group.add(flashGroup);

    return group;
  }

  static buildAK47(group, metal, wood, dark) {
    // Receiver
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.07, 0.32), dark);
    receiver.position.set(0, 0, -0.05);
    group.add(receiver);

    // Barrel
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.4, 12), metal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.38);
    group.add(barrel);

    // Gas tube (wood upper/lower handguard)
    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.055, 0.22), wood);
    handguard.position.set(0, 0.02, -0.28);
    group.add(handguard);

    // Wooden Stock
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.22), wood);
    stock.position.set(0, -0.04, 0.16);
    group.add(stock);

    // Curved Banana Magazine
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.08), metal);
    mag.rotation.x = 0.35;
    mag.position.set(0, -0.11, -0.08);
    group.add(mag);

    // Pistol Grip
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.11, 0.045), wood);
    grip.rotation.x = -0.3;
    grip.position.set(0, -0.09, 0.05);
    group.add(grip);

    // Front Iron Sight
    const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.03, 0.015), dark);
    frontSight.position.set(0, 0.048, -0.55);
    group.add(frontSight);

    // Rear Sight
    const rearSight = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.015, 0.025), dark);
    rearSight.position.set(0, 0.045, -0.16);
    group.add(rearSight);
  }

  static buildM4A1(group, metal, darkBlue, dark) {
    // Receiver
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.075, 0.34), dark);
    receiver.position.set(0, 0, -0.04);
    group.add(receiver);

    // Picatinny rail
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.012, 0.28), darkBlue);
    rail.position.set(0, 0.042, -0.05);
    group.add(rail);

    // Long Suppressor Silencer
    const silencer = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.28, 16), darkBlue);
    silencer.rotation.x = Math.PI / 2;
    silencer.position.set(0, 0.018, -0.52);
    group.add(silencer);

    // Handguard / Quad Rail
    const handguard = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.22, 8), dark);
    handguard.rotation.x = Math.PI / 2;
    handguard.position.set(0, 0.018, -0.28);
    group.add(handguard);

    // Tactical Stock
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.08, 0.24), dark);
    stock.position.set(0, -0.01, 0.2);
    group.add(stock);

    // Straight STANAG Magazine
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.15, 0.065), metal);
    mag.rotation.x = 0.15;
    mag.position.set(0, -0.1, -0.06);
    group.add(mag);

    // Modern Grip
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.11, 0.042), dark);
    grip.rotation.x = -0.28;
    grip.position.set(0, -0.08, 0.05);
    group.add(grip);
  }

  static buildVandal(group, darkMetal, redAccent, black) {
    // Angular Futuristic Receiver
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.075, 0.36), darkMetal);
    receiver.position.set(0, 0, -0.05);
    group.add(receiver);

    // Angular glowing carbon top cover
    const topCover = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.025, 0.3), redAccent);
    topCover.position.set(0, 0.042, -0.07);
    group.add(topCover);

    // Heavy segmented barrel
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.38, 6), darkMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.018, -0.38);
    group.add(barrel);

    // Sci-fi Muzzle Brake
    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.06), redAccent);
    muzzle.position.set(0, 0.018, -0.58);
    group.add(muzzle);

    // Holo sight mount
    const holo = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.035, 0.06), black);
    holo.position.set(0, 0.065, -0.08);
    group.add(holo);

    // Curved sleek magazine
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.16, 0.075), black);
    mag.rotation.x = 0.3;
    mag.position.set(0, -0.1, -0.08);
    group.add(mag);

    // Futuristic Stock
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.085, 0.22), redAccent);
    stock.position.set(0, -0.01, 0.18);
    group.add(stock);

    // Grip
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.11, 0.045), black);
    grip.rotation.x = -0.32;
    grip.position.set(0, -0.08, 0.05);
    group.add(grip);
  }

  static buildAWP(group, greenMetal, black, dark) {
    // Heavy long body
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.085, 0.5), greenMetal);
    body.position.set(0, -0.01, 0.0);
    group.add(body);

    // Huge long sniper barrel
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.65, 16), dark);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.025, -0.52);
    group.add(barrel);

    // Muzzle brake
    const brake = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.08), dark);
    brake.position.set(0, 0.025, -0.83);
    group.add(brake);

    // Sniper Scope (High Detailed Tube)
    const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.3, 16), dark);
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.085, -0.05);
    group.add(scopeTube);

    // Scope front bell
    const scopeBell = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.026, 0.08, 16), dark);
    scopeBell.rotation.x = Math.PI / 2;
    scopeBell.position.set(0, 0.085, -0.22);
    group.add(scopeBell);

    // Scope Mounts
    const mount1 = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.035, 0.03), dark);
    mount1.position.set(0, 0.055, -0.15);
    group.add(mount1);
    const mount2 = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.035, 0.03), dark);
    mount2.position.set(0, 0.055, 0.05);
    group.add(mount2);

    // Green Thumbhole Stock
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.1, 0.3), greenMetal);
    stock.position.set(0, -0.02, 0.32);
    group.add(stock);

    // Bolt Handle
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.07, 8), dark);
    bolt.rotation.z = Math.PI / 2.3;
    bolt.position.set(0.045, 0.04, 0.02);
    group.add(bolt);
  }

  static buildDeagle(group, chrome, black, dark) {
    // Massive slide
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.055, 0.28), chrome);
    slide.position.set(0, 0.03, -0.06);
    group.add(slide);

    // Lower frame
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.04, 0.24), chrome);
    frame.position.set(0, -0.01, -0.05);
    group.add(frame);

    // Distinctive Desert Eagle triangular barrel front
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.045, 0.14), chrome);
    barrel.position.set(0, 0.03, -0.24);
    group.add(barrel);

    // Black Rubber Grip
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.13, 0.055), black);
    grip.rotation.x = -0.35;
    grip.position.set(0, -0.08, 0.04);
    group.add(grip);

    // Iron Sights
    const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.015, 0.015), black);
    frontSight.position.set(0, 0.06, -0.29);
    group.add(frontSight);

    const rearSight = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.015, 0.015), black);
    rearSight.position.set(0, 0.06, 0.06);
    group.add(rearSight);
  }

  static buildUSPS(group, metal, darkBlue, dark) {
    // Pistol Slide
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.048, 0.22), metal);
    slide.position.set(0, 0.025, -0.04);
    group.add(slide);

    // Frame
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.038, 0.2), darkBlue);
    frame.position.set(0, -0.01, -0.03);
    group.add(frame);

    // Long iconic Silencer
    const silencer = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 16), dark);
    silencer.rotation.x = Math.PI / 2;
    silencer.position.set(0, 0.025, -0.25);
    group.add(silencer);

    // Ergonomic Grip
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.12, 0.048), dark);
    grip.rotation.x = -0.32;
    grip.position.set(0, -0.07, 0.04);
    group.add(grip);
  }

  static buildGlock(group, metal, black, dark) {
    // Slide (Polished black / dark metal)
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.045, 0.22), metal);
    slide.position.set(0, 0.025, -0.05);
    group.add(slide);

    // Polymer Frame
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.038, 0.2), black);
    frame.position.set(0, -0.01, -0.04);
    group.add(frame);

    // Polymer Grip
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.115, 0.048), black);
    grip.rotation.x = -0.38;
    grip.position.set(0, -0.07, 0.035);
    group.add(grip);

    // Sights
    const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.012, 0.01), metal);
    frontSight.position.set(0, 0.05, -0.14);
    group.add(frontSight);
  }

  static buildPhantom(group, metal, cyanMint, dark) {
    // Sleek Valorant angular receiver
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.076, 0.35), dark);
    receiver.position.set(0, 0, -0.04);
    group.add(receiver);

    // Top Picatinny Rail with holo mount
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.014, 0.26), cyanMint);
    rail.position.set(0, 0.042, -0.05);
    group.add(rail);

    // Integrated Silencer / Barrel Shroud
    const silencer = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.052, 0.26), metal);
    silencer.position.set(0, 0.016, -0.42);
    group.add(silencer);

    // Silencer tip ring
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.06, 12), cyanMint);
    tip.rotation.x = Math.PI / 2;
    tip.position.set(0, 0.016, -0.56);
    group.add(tip);

    // Modern Curved Magazine
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.065), dark);
    mag.rotation.x = 0.25;
    mag.position.set(0, -0.1, -0.08);
    group.add(mag);

    // Futuristic Stock
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.075, 0.2), cyanMint);
    stock.position.set(0, -0.02, 0.16);
    group.add(stock);

    // Grip
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.11, 0.045), dark);
    grip.rotation.x = -0.32;
    grip.position.set(0, -0.08, 0.06);
    group.add(grip);
  }

  static buildMP9(group, metal, orange, dark) {
    // Compact SMG Upper Receiver
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.068, 0.26), dark);
    upper.position.set(0, 0.01, -0.05);
    group.add(upper);

    // Compact Barrel
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 12), metal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.015, -0.23);
    group.add(barrel);

    // Top Rail / Cocking handle
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.012, 0.22), orange);
    topRail.position.set(0, 0.048, -0.06);
    group.add(topRail);

    // Extended Stick Magazine in Grip
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.2, 0.04), metal);
    mag.rotation.x = -0.22;
    mag.position.set(0, -0.11, 0.01);
    group.add(mag);

    // Forward Foregrip
    const foregrip = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.09, 0.035), orange);
    foregrip.rotation.x = 0.15;
    foregrip.position.set(0, -0.07, -0.14);
    group.add(foregrip);

    // Wire Folding Stock
    const wireStock = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.04, 0.16), metal);
    wireStock.position.set(0, 0.01, 0.12);
    group.add(wireStock);
  }
}
