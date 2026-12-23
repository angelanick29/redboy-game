// test_html/js/main.js
// Three.js WebGL Game Engine for "Redboy - Chapter 1" (Mobile Chrome Landscape + Desktop fallback).
// Upgraded: True dark horror lighting, 10 warm streetlights + 50 flying moths/bugs,
// strict door-only Haveli + path-only corridor collisions, 6 patrolling village NPCs
// with mission-aware (!) indicators, roaming ghosts, healing pickups, enemy projectiles,
// camera shake, and Defeat Claim/Revive modal flow.

import * as THREE from 'three';
import { preloadAllAssets, loadAsset, makePlaceholder, makeExclamationSprite, setMaxAnisotropy, ASSET_MANIFEST } from './assets.js';
import { GameControls } from './controls.js';
import { GameLogic, INTRO_BEATS, FOG_ZONE_CONFIGS } from './gameLogic.js';
import { sfx } from './audio.js';

const $ = (id) => document.getElementById(id);

const canvas = $('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.outputColorSpace = THREE.SRGBColorSpace;
setMaxAnisotropy(renderer.capabilities.getMaxAnisotropy());

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050916);
// Balanced linear blue-black distance fog (16m crisp near -> 56m mysterious darkness)
const fog = new THREE.Fog(0x050916, 16, 56);
scene.fog = fog;

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.2, 145);

// Cool indigo-blue moonlight (#5c78b8) + subtle back-rim silhouette light
const hemiLight = new THREE.HemisphereLight(0x5c78b8, 0x0d121d, 0.34);
scene.add(hemiLight);

const moonLight = new THREE.DirectionalLight(0x5c78b8, 0.42);
moonLight.position.set(18, 34, 22);
scene.add(moonLight);

const rimLight = new THREE.DirectionalLight(0x6d8fd4, 0.35);
rimLight.position.set(-16, 14, -18);
scene.add(rimLight);

// Punchy warm-white SpotLight for Redboy's Torch + soft visible volumetric light-cone mesh!
const torchLight = new THREE.SpotLight(0xfff1cc, 108, 48, Math.PI / 4.6, 0.32, 1.15);
const torchTarget = new THREE.Object3D();
scene.add(torchLight);
scene.add(torchTarget);
torchLight.target = torchTarget;

const torchConeGeo = new THREE.ConeGeometry(2.6, 10.5, 14, 1, true);
torchConeGeo.translate(0, -5.25, 0);
torchConeGeo.rotateX(-Math.PI / 2);
const torchConeMat = new THREE.MeshBasicMaterial({
  color: 0xffe8b3,
  transparent: true,
  opacity: 0.095,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending
});
const torchConeMesh = new THREE.Mesh(torchConeGeo, torchConeMat);
scene.add(torchConeMesh);

// ---------- 1. STREETLIGHTS, WARM LANTERN POOLS & FLYING BUGS / MOTHS ----------
const STREETLIGHT_SPOTS = [
  { x: 2.6, z: 1.2, col: 0xffaa33, light: true },      // Gaon Chowk East
  { x: -2.6, z: -5.2, col: 0xffaa33, light: true },    // Gaon Chowk North
  { x: 3.1, z: -15.0, col: 0xff9e2c, light: true },    // Haveli Gate Right
  { x: -3.1, z: -15.0, col: 0xff9e2c, light: false },  // Haveli Gate Left (halo only for mobile perf)
  { x: 23.0, z: 14.5, col: 0xffa838, light: true },    // Baba's Hut / Ashram
  { x: 34.5, z: 0.5, col: 0xffb347, light: false },    // Funny Atma Clearing
  { x: 50.0, z: -4.0, col: 0xffaa33, light: true },    // Central Chauraha
  { x: 63.5, z: -14.5, col: 0xffbb55, light: true },   // Mandir Trail / Shrine
  { x: -19.5, z: -1.8, col: 0xffb24a, light: true },   // Theater Road East
  { x: -28.0, z: 2.0, col: 0xff6e9c, light: false }    // Theater Road West (vintage tint)
];

const bugParticles = []; // { mesh, cx, cy, cz, phase, speed, radius }
const postMat = new THREE.MeshBasicMaterial({ color: 0x1e1a18 });
const bugGeo = new THREE.BoxGeometry(0.055, 0.055, 0.055);
const bugMatLight = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
const bugMatDark = new THREE.MeshBasicMaterial({ color: 0x453b2e });

STREETLIGHT_SPOTS.forEach((s, idx) => {
  const grp = new THREE.Group();
  grp.position.set(s.x, 0, s.z);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 3.8, 6), postMat);
  pole.position.y = 1.9;
  grp.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.07, 0.07), postMat);
  arm.position.set(0.24, 3.75, 0);
  grp.add(arm);

  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 8, 6),
    new THREE.MeshBasicMaterial({ color: s.col })
  );
  bulb.position.set(0.46, 3.56, 0);
  grp.add(bulb);

  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(0.46, 8, 6),
    new THREE.MeshBasicMaterial({ color: s.col, transparent: true, opacity: 0.16, depthWrite: false })
  );
  halo.position.copy(bulb.position);
  grp.add(halo);

  if (s.light) {
    const pl = new THREE.PointLight(s.col, 24, 20, 1.5);
    pl.position.set(0.46, 3.4, 0);
    grp.add(pl);
  }

  scene.add(grp);

  // 5 animated tiny flying moths/bugs orbiting erratically right underneath each bulb!
  const bx = s.x + 0.46;
  const bz = s.z;
  for (let b = 0; b < 5; b++) {
    const m = new THREE.Mesh(bugGeo, b % 2 === 0 ? bugMatLight : bugMatDark);
    scene.add(m);
    bugParticles.push({
      mesh: m,
      cx: bx,
      cy: 3.05 + (b % 3) * 0.16,
      cz: bz,
      phase: idx * 1.7 + b * 1.35,
      speed: 2.2 + (b % 3) * 0.9,
      radius: 0.25 + (b % 4) * 0.12
    });
  }
});

// Subtle crimson glow at Final Boss Arena
const arenaGlow = new THREE.PointLight(0xff2a4b, 30, 28, 1.5);
arenaGlow.position.set(74, 4.2, 18.0);
scene.add(arenaGlow);

// Floating golden guidance beacon
const beaconMesh = new THREE.Mesh(
  new THREE.OctahedronGeometry(0.42, 0),
  new THREE.MeshBasicMaterial({ color: 0xfbbf24, wireframe: true })
);
scene.add(beaconMesh);

// Boss red telegraph ring + projectile orb
const telegraphRing = new THREE.Mesh(
  new THREE.RingGeometry(1.5, 2.35, 24),
  new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
);
telegraphRing.rotation.x = -Math.PI / 2;
telegraphRing.visible = false;
scene.add(telegraphRing);

const projectiles = []; // { mesh, vel, life, damage }
const projGeo = new THREE.SphereGeometry(0.28, 8, 6);
const projMat = new THREE.MeshBasicMaterial({ color: 0xff2a55 });

// Hit-spark / particle burst pool (Torch / Rakh / Paani / Chant juice!)
const sparkParticles = [];
const sparkGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
function spawnHitSparks(worldPos, colorHex, count = 10) {
  const mat = new THREE.MeshBasicMaterial({ color: colorHex });
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(sparkGeo, mat);
    m.position.set(worldPos.x, (worldPos.y || 1.2), worldPos.z);
    const ang = Math.random() * Math.PI * 2;
    const spd = 2.5 + Math.random() * 4.5;
    scene.add(m);
    sparkParticles.push({
      mesh: m,
      vel: new THREE.Vector3(Math.cos(ang) * spd, 2.2 + Math.random() * 3.5, Math.sin(ang) * spd),
      life: 0.42 + Math.random() * 0.2
    });
  }
}

// Floating screen-space damage / coin / heal numbers
function spawnFloatingNumber(worldPos, text, kind = 'dmg') {
  const container = $('floating-numbers');
  if (!container) return;
  const v = new THREE.Vector3(worldPos.x, (worldPos.y || 1.8) + 0.8, worldPos.z);
  v.project(camera);
  if (v.z > 1) return;
  const sx = (v.x * 0.5 + 0.5) * window.innerWidth;
  const sy = (-v.y * 0.5 + 0.5) * window.innerHeight;
  const el = document.createElement('div');
  el.className = `float-num ${kind}`;
  el.textContent = text;
  el.style.left = `${sx}px`;
  el.style.top = `${sy}px`;
  container.appendChild(el);
  setTimeout(() => el.remove(), 880);
}

function spawnEnemyProjectile(fromPos, toPos, damage) {
  const m = new THREE.Mesh(projGeo, projMat);
  m.position.set(fromPos.x, 1.35, fromPos.z);
  const dir = new THREE.Vector3(toPos.x - fromPos.x, 0, toPos.z - fromPos.z).normalize();
  scene.add(m);
  projectiles.push({ mesh: m, vel: dir.multiplyScalar(14.0), life: 1.6, damage });
}

// Fog Barrier visual walls
const barrierMeshes = {};
function makeFogBarrier(x, z, w, h, rotY, color) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.36, side: THREE.DoubleSide })
  );
  m.position.set(x, h * 0.5, z);
  m.rotation.y = rotY;
  scene.add(m);
  return m;
}
barrierMeshes[2] = makeFogBarrier(46, -2, 14, 5, Math.PI / 2, 0x3b82f6);
barrierMeshes[3] = makeFogBarrier(-11, -2, 14, 5, Math.PI / 2, 0x9333ea);
barrierMeshes[4] = makeFogBarrier(60, 10, 14, 5, -Math.PI / 4, 0xef4444);

// ---------- 2. STRICT BOUNDARY COLLISIONS (DOOR-ONLY HAVELI + PATH-ONLY UNION) ----------
// Walkable shapes in world XZ — every road, clearing, coin pocket, and Haveli doorway!
const WALK_RECTS = [
  // Gaon Chowk roads & central plaza
  { minX: -2.4, maxX: 2.4, minZ: -16.8, maxZ: 12.2 },    // N-S village lane straight to Haveli door!
  { minX: -12.5, maxX: 14.0, minZ: -4.8, maxZ: 1.4 },    // E-W lane (Theater <-> Jungle)
  { minX: -5.5, maxX: 5.5, minZ: -5.0, maxZ: 4.4 },      // Village central square
  // Haveli Interior ONLY (exterior walls strictly sealed except the open doorway X:[-1.9,1.9], Z:-16!)
  { minX: -7.1, maxX: 7.1, minZ: -27.2, maxZ: -16.7 },   // Inside Aangan courtyard & clue table
  { minX: -1.9, maxX: 1.9, minZ: -17.2, maxZ: -14.8 },   // Main open arched gate doorway!
  // Theater Road & Peepal clearing
  { minX: -28.0, maxX: -10.5, minZ: -5.4, maxZ: 5.2 },
  { minX: -28.0, maxX: -20.0, minZ: -7.0, maxZ: 8.5 },
  // Baba's Hut safe clearing (Zone A)
  { minX: 18.0, maxX: 32.0, minZ: 7.5, maxZ: 19.2 }
];

const WALK_CIRCLES = [
  { x: 37.0, z: 1.0, r: 7.4 },     // Funny Atma clearing
  { x: 50.0, z: -4.0, r: 8.6 },    // Central Chauraha
  { x: 69.0, z: -19.0, r: 9.8 },   // Mandir & Ratna Shrine clearing
  { x: 74.0, z: 18.0, r: 10.6 }    // Final Boss circular arena
];

// Capsule corridors connecting every trail tightly (hugging trees & bushes!)
const WALK_SEGMENTS = [
  { ax: 11.5, az: -1.5, bx: 24.5, bz: 9.5, r: 3.6 },     // Gaon East -> Baba's Hut
  { ax: 25.0, az: 14.5, bx: 37.0, bz: 1.0, r: 3.8 },     // Baba's Hut -> Funny Atma
  { ax: 37.0, az: 1.0, bx: 50.0, bz: -4.0, r: 3.6 },     // Funny Atma -> Chauraha
  { ax: 50.0, az: -4.0, bx: 43.2, bz: -24.5, r: 3.1 },   // Branch A (Blocked hint trail)
  { ax: 50.0, az: -4.0, bx: 69.0, bz: -19.0, r: 3.6 },   // Branch B (Mandir trail)
  { ax: 50.0, az: -4.0, bx: 74.0, bz: 18.0, r: 3.7 }     // Branch D (Final Boss trail)
];

// Solid obstacle circles inside walkable zones (well, Mandir walls, Haveli home mandir block)
const SOLID_CIRCLES = [
  { x: 0.0, z: -2.0, r: 1.25 },      // Gaon Chowk stone well
  { x: 70.0, z: -21.5, r: 2.3 },     // Jungle Mandir solid building core
  { x: 4.6, z: -22.8, r: 1.45 }      // Haveli interior home Mandir block
];

// Procedural raised visual road/trail strips & earthen border curbs matching WALK_SEGMENTS!
const roadSurfMat = new THREE.MeshStandardMaterial({ color: 0x4b3f33, roughness: 0.92, metalness: 0.02 });
const curbMat = new THREE.MeshStandardMaterial({ color: 0x2a231c, roughness: 0.95, metalness: 0.02 });
const stoneBorderMat = new THREE.MeshStandardMaterial({ color: 0x625d56, roughness: 0.88, metalness: 0.04 });
const stoneBorderGeo = new THREE.BoxGeometry(0.48, 0.14, 0.34);

function buildVisualRoadMesh() {
  const roadGrp = new THREE.Group();
  roadGrp.name = 'visual_roads_overlay';
  for (const seg of WALK_SEGMENTS) {
    const dx = seg.bx - seg.ax;
    const dz = seg.bz - seg.az;
    const len = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    const mx = (seg.ax + seg.bx) * 0.5;
    const mz = (seg.az + seg.bz) * 0.5;
    const width = Math.max(3.6, seg.r * 1.15);

    const strip = new THREE.Mesh(new THREE.BoxGeometry(width, 0.06, len), roadSurfMat);
    strip.position.set(mx, 0.08, mz);
    strip.rotation.y = yaw;
    roadGrp.add(strip);

    // Raised earthen border curbs on both sides + scattered edge stones
    [-1, 1].forEach((side) => {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.15, len), curbMat);
      curb.position.set(mx + Math.cos(yaw) * (width * 0.5 + 0.12) * side, 0.11, mz - Math.sin(yaw) * (width * 0.5 + 0.12) * side);
      curb.rotation.y = yaw;
      roadGrp.add(curb);

      const nStones = Math.max(2, Math.floor(len / 4.2));
      for (let i = 1; i < nStones; i++) {
        const t = i / nStones;
        const sx = seg.ax + dx * t + Math.cos(yaw) * (width * 0.5 + 0.25) * side;
        const sz = seg.az + dz * t - Math.sin(yaw) * (width * 0.5 + 0.25) * side;
        const st = new THREE.Mesh(stoneBorderGeo, stoneBorderMat);
        st.position.set(sx, 0.14, sz);
        st.rotation.y = yaw + (i % 2 === 0 ? 0.2 : -0.2);
        roadGrp.add(st);
      }
    });
  }
  scene.add(roadGrp);
}
buildVisualRoadMesh();

function pointToSegDist(px, pz, ax, az, bx, bz) {
  const vx = bx - ax, vz = bz - az;
  const wx = px - ax, wz = pz - az;
  const len2 = vx * vx + vz * vz || 1;
  const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / len2));
  return Math.hypot(px - (ax + t * vx), pz - (az + t * vz));
}

function isWalkable(x, z) {
  // Check locked fog barriers first
  if (logic.state.fogZoneUnlocked < 2 && x > 45.2 && x < 56 && z > -10 && z < 6) return false;
  if (logic.state.fogZoneUnlocked < 3 && x < -10.6) return false;
  if (logic.state.fogZoneUnlocked < 4 && x > 59 && z > 10) return false;

  // Reject solid obstacles inside clearings
  for (const s of SOLID_CIRCLES) {
    if (Math.hypot(x - s.x, z - s.z) < s.r) return false;
  }
  // Must lie inside at least one walkable road / clearing / Haveli room!
  for (const r of WALK_RECTS) {
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) return true;
  }
  for (const c of WALK_CIRCLES) {
    if (Math.hypot(x - c.x, z - c.z) <= c.r) return true;
  }
  for (const seg of WALK_SEGMENTS) {
    if (pointToSegDist(x, z, seg.ax, seg.az, seg.bx, seg.bz) <= seg.r) return true;
  }
  return false;
}

// ---------- WORLD ENTITIES ----------
let playerObj = null;
const playerPos = new THREE.Vector3(0, 0, 2.5);
let playerYaw = Math.PI;
const interactables = {};
const coins = [];
const healthPickups = [];
const roamingNpcs = []; // { id, obj, waypoints, wpIdx, wait, speed, missionStep, missionPos, exclaim }
const roamingGhosts = []; // { id, obj, home, radius, speed, phase }
let ladkiRestoredObj = null;
let nearTargetId = null;
let worldReady = false;
let shakeTime = 0;

// Game Logic Hooks
const logic = new GameLogic({
  onToast(msg) {
    const el = $('game-toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.add('hidden'), 2600);
  },
  onDialogue(dlg) {
    const box = $('dialogue-box');
    if (!dlg) {
      box.classList.add('hidden');
      box.classList.remove('emotional');
      return;
    }
    box.classList.remove('hidden');
    box.classList.toggle('emotional', Boolean(dlg.emotional));
    $('dialogue-photo-preview').classList.toggle('hidden', !dlg.emotional);
    $('dialogue-speaker').textContent = dlg.speaker;
    $('dialogue-text').textContent = dlg.text;
  },
  onFogUnlock(zoneNum) {
    if (barrierMeshes[zoneNum]) barrierMeshes[zoneNum].visible = false;
  },
  onHit(dmg) {
    shakeTime = 0.3;
    spawnFloatingNumber(playerPos, `-${dmg}`, 'player-dmg');
    spawnHitSparks(playerPos, 0xef4444, 8);
    const flash = $('danger-flash');
    flash.classList.remove('hidden');
    flash.classList.add('hit');
    setTimeout(() => flash.classList.remove('hit'), 190);
  },
  onDefeat() {
    $('screen-defeat').classList.remove('hidden');
    const coinBtn = $('btn-revive-coins');
    coinBtn.disabled = logic.state.inventory.coins < 2;
  },
  onRevive(mode) {
    $('screen-defeat').classList.add('hidden');
    // Push nearby active enemy back cleanly so player has breathing room!
    const activeId = logic.state.step === 'meet_info_atma' ? 'ghost_main_info'
      : logic.state.step === 'boss_sub_01' ? 'boss_sub_01'
      : logic.state.step === 'boss_sub_02' ? 'boss_sub_02'
      : logic.state.step === 'boss_chudail' ? 'char_main_chudail'
      : null;
    if (activeId && interactables[activeId]) {
      const e = interactables[activeId];
      const away = e.pos.clone().sub(playerPos).setY(0).normalize();
      if (away.lengthSq() > 0.01) e.pos.addScaledVector(away, 5.5);
      logic.state.enemies[activeId].stun = 1.6;
      logic.state.enemies[activeId].telegraph = 0;
    }
    for (const pr of projectiles) scene.remove(pr.mesh);
    projectiles.length = 0;
  },
  onEnding() {
    $('hud').classList.add('hidden');
    $('screen-ending').classList.remove('hidden');
    if (interactables.char_main_chudail) interactables.char_main_chudail.obj.visible = false;
    if (ladkiRestoredObj) {
      ladkiRestoredObj.visible = true;
      ladkiRestoredObj.position.set(playerPos.x + 1.4, 0, playerPos.z + 0.8);
    }
  },
  onUiSync(state, obj) {
    const pct = Math.max(0, (state.hp / state.maxHp) * 100);
    $('hp-fill').style.width = `${pct}%`;
    $('hp-fill').classList.toggle('low', state.hp <= 30);
    $('hp-text').textContent = `${Math.round(state.hp)}/${state.maxHp}`;
    $('mission-label').textContent = obj.mission;
    $('objective-text').textContent = obj.text;
    $('inv-coins').textContent = state.inventory.coins;
    $('inv-rakh').textContent = state.inventory.rakh;
    $('inv-paani').textContent = state.inventory.paani;
    $('btn-rakh-sub').textContent = state.inventory.rakh;
    $('btn-paani-sub').textContent = state.inventory.paani;

    const unlockChip = (id, yes) => {
      const el = $(id);
      el.classList.toggle('locked', !yes);
      el.classList.toggle('unlocked', Boolean(yes));
    };
    unlockChip('chip-diary', state.inventory.diary);
    unlockChip('chip-mat', state.inventory.material01);
    unlockChip('chip-ratna', state.inventory.ratna);
    unlockChip('chip-mantra', state.inventory.mantraBook);
    unlockChip('chip-locket', state.inventory.lockets);

    const bossId = state.step === 'meet_info_atma' ? 'ghost_main_info'
      : state.step === 'boss_sub_01' ? 'boss_sub_01'
      : state.step === 'boss_sub_02' ? 'boss_sub_02'
      : state.step === 'boss_chudail' ? 'char_main_chudail'
      : null;
    const bossHud = $('boss-hud');
    if (bossId && state.enemies[bossId]?.alive) {
      const e = state.enemies[bossId];
      bossHud.classList.remove('hidden');
      $('boss-name').textContent = e.name;
      $('boss-hp-fill').style.width = `${(e.hp / e.maxHp) * 100}%`;
      $('boss-status').textContent = e.stun > 0 ? 'STUNNED!' : e.telegraph > 0 ? 'DODGE!' : '';
      const isChudail = bossId === 'char_main_chudail';
      $('chant-bar-wrap').classList.toggle('hidden', !isChudail);
      $('btn-chant').classList.toggle('hidden', !isChudail);
      $('chant-fill').style.width = `${(state.chantCount / 10) * 100}%`;
      $('chant-count').textContent = `${state.chantCount} / 10`;
      $('btn-chant-sub').textContent = state.chantReadyToSeal ? 'SEAL!' : `${state.chantCount}/10`;
    } else {
      bossHud.classList.add('hidden');
      $('btn-chant').classList.add('hidden');
    }

    if (interactables.prop_diary) interactables.prop_diary.obj.visible = !state.inventory.diary;
    if (interactables.prop_locket_material_01) interactables.prop_locket_material_01.obj.visible = state.step === 'pickup_material';
    if (interactables.prop_locket_stone) interactables.prop_locket_stone.obj.visible = !state.inventory.ratna;
    if (interactables.prop_mantra_book) interactables.prop_mantra_book.obj.visible = !state.inventory.mantraBook;
    if (interactables.ghost_main_info) interactables.ghost_main_info.obj.visible = state.enemies.ghost_main_info.alive;
    if (interactables.boss_sub_01) interactables.boss_sub_01.obj.visible = state.enemies.boss_sub_01.alive && state.fogZoneUnlocked >= 4;
    if (interactables.boss_sub_02) interactables.boss_sub_02.obj.visible = state.enemies.boss_sub_02.alive && state.fogZoneUnlocked >= 4;
    if (interactables.char_main_chudail) interactables.char_main_chudail.obj.visible = state.fogZoneUnlocked >= 4 && !state.ended;
  }
});

// Controls
const controls = new GameControls({
  onAction(action) {
    sfx.unlock();
    if (!logic.state.started || logic.state.currentDialogue || logic.state.ended || logic.state.defeated) return;

    if (action === 'torch') {
      const on = logic.toggleTorch();
      torchLight.visible = on;
      torchConeMesh.visible = on;
      $('btn-torch').classList.toggle('active', on);
      $('btn-torch').querySelector('small').textContent = on ? 'ON' : 'OFF';
      const bossEnt = getActiveBossEntry();
      if (on && bossEnt && playerPos.distanceTo(bossEnt.pos) <= 14) {
        logic.damageActiveEnemy(20, 'torch', 1.5);
        spawnHitSparks(bossEnt.pos, 0xfef08a, 12);
        spawnFloatingNumber(bossEnt.pos, '-20 STUN!', 'crit');
        sfx.hitSpark();
        logic.hooks.onToast('Torch beam stunned the spirit!');
      }
    } else if (action === 'dodge') {
      if (logic.triggerDodge()) {
        const fwd = new THREE.Vector3(Math.sin(playerYaw), 0, Math.cos(playerYaw));
        const dest = playerPos.clone().addScaledVector(fwd, 3.0);
        if (isWalkable(dest.x, dest.z)) playerPos.copy(dest);
        spawnHitSparks(playerPos, 0x22d3ee, 6);
      }
    } else if (action === 'rakh') {
      const bossEnt = getActiveBossEntry();
      if (bossEnt && playerPos.distanceTo(bossEnt.pos) <= 16 && logic.damageActiveEnemy(38, 'rakh', 0.9)) {
        spawnHitSparks(bossEnt.pos, 0xf97316, 14);
        spawnFloatingNumber(bossEnt.pos, '-38 RAKH', 'dmg');
      } else if (!bossEnt || playerPos.distanceTo(bossEnt.pos) > 16) {
        logic.hooks.onToast('Move closer to a dark spirit to throw Rakh!');
      }
    } else if (action === 'paani') {
      const bossEnt = getActiveBossEntry();
      if (bossEnt && playerPos.distanceTo(bossEnt.pos) <= 16 && logic.damageActiveEnemy(34, 'paani', 1.1)) {
        spawnHitSparks(bossEnt.pos, 0x38bdf8, 14);
        spawnFloatingNumber(bossEnt.pos, '-34 PAANI', 'crit');
      } else if (!bossEnt || playerPos.distanceTo(bossEnt.pos) > 16) {
        logic.hooks.onToast('Move closer to a dark spirit to sprinkle Paani!');
      }
    } else if (action === 'chant') {
      const bossEnt = getActiveBossEntry();
      if (logic.performChant() && bossEnt) {
        spawnHitSparks(bossEnt.pos, 0xfbbf24, 10);
        spawnFloatingNumber(bossEnt.pos, `CHANT ${logic.state.chantCount}/10`, 'crit');
      }
    } else if (action === 'interact') {
      if (nearTargetId) logic.interactWith(nearTargetId);
    }
  }
});

function getActiveBossEntry() {
  const s = logic.state;
  const id = s.step === 'meet_info_atma' ? 'ghost_main_info'
    : s.step === 'boss_sub_01' ? 'boss_sub_01'
    : s.step === 'boss_sub_02' ? 'boss_sub_02'
    : s.step === 'boss_chudail' ? 'char_main_chudail'
    : null;
  return id ? interactables[id] : null;
}

function isNearActiveBoss(maxDist) {
  const s = logic.state;
  const id = s.step === 'meet_info_atma' ? 'ghost_main_info'
    : s.step === 'boss_sub_01' ? 'boss_sub_01'
    : s.step === 'boss_sub_02' ? 'boss_sub_02'
    : s.step === 'boss_chudail' ? 'char_main_chudail'
    : null;
  if (!id || !interactables[id]) return false;
  return playerPos.distanceTo(interactables[id].pos) <= maxDist;
}

function unlockPlayButtons(statusMsg) {
  if (worldReady) return;
  worldReady = true;
  $('load-fill').style.width = '100%';
  $('load-text').textContent = statusMsg || 'Ready to play!';
  $('btn-play-fs').disabled = false;
  $('btn-skip-intro').disabled = false;
}

const safetyTimer = setTimeout(() => {
  if (!worldReady) {
    console.error('[Main] Loading exceeded 12s safety timeout — unlocking Play.');
    if (!playerObj) {
      playerObj = makePlaceholder('char_redboy');
      playerObj.position.copy(playerPos);
      scene.add(playerObj);
    }
    unlockPlayButtons('Loaded with timeout fallback — Tap Play!');
  }
}, 12000);

// ---------- BUILD WORLD ----------
async function buildWorld() {
  if (location.protocol === 'file:') {
    $('load-text').textContent = 'Run START_GAME.bat (http://localhost:8000) — file:// blocks 3D GLBs!';
    return;
  }
  try {
    const assets = await preloadAllAssets((done, total, key, failCount) => {
      $('load-fill').style.width = `${Math.round((done / total) * 100)}%`;
      $('load-text').textContent = `Loaded ${done}/${total} assets (${key})${failCount ? ` • ${failCount} fallback` : ''}`;
    });

    ['env_gaon_chowk', 'env_haveli', 'env_jungle_chauraha', 'env_theater_rasta',
      'prop_signboard_01_gaon_baba', 'prop_signboard_02_chauraha', 'prop_signboard_03_deep_jungle'
    ].forEach((k) => { if (assets[k]) scene.add(assets[k]); });

    // Player (Redboy)
    playerObj = assets.char_redboy || makePlaceholder('char_redboy');
    playerObj.position.copy(playerPos);
    const handTorch = assets.prop_torch || makePlaceholder('prop_torch');
    handTorch.scale.setScalar(0.85);
    handTorch.position.set(0.45, 0.72, 0.14);
    playerObj.add(handTorch);
    scene.add(playerObj);

    ladkiRestoredObj = assets.char_ladki_normal || makePlaceholder('char_ladki_normal');
    ladkiRestoredObj.visible = false;
    scene.add(ladkiRestoredObj);

    // Decorative glowing diyas at Haveli gate & Jungle Mandir
    for (const spot of [[1.8, 0.25, -14.8], [-1.8, 0.25, -14.8], [69, 0.35, -16.8], [71, 0.35, -16.8]]) {
      const diya = await loadAsset('prop_diya');
      diya.position.set(...spot);
      scene.add(diya);
    }

    const place = (key, pos, rotY = 0, radius = 3.8, addExclaim = false) => {
      const obj = assets[key] || makePlaceholder(key);
      obj.position.set(...pos);
      obj.rotation.y = rotY;
      scene.add(obj);
      let exclaim = null;
      if (addExclaim) {
        exclaim = makeExclamationSprite();
        exclaim.position.set(0, 2.55, 0);
        exclaim.visible = false;
        obj.add(exclaim);
      }
      interactables[key] = { obj, pos: new THREE.Vector3(...pos), radius, exclaim };
      return obj;
    };

    // Mission NPCs with floating (!) mission indicators & smart patrol/snap
    const babaObj = place('char_baba', [25, 0, 14.5], Math.PI, 4.2, true);
    const saheliObj = place('npc_saheli', [3.5, 0, 2.2], -Math.PI * 0.6, 3.8, true);
    const sethObj = place('npc_seth', [-3.5, 0, -1.8], Math.PI * 0.4, 3.8, false);
    const psychicObj = place('char_psychic_dost', [-19.5, 0, 2.0], Math.PI * 0.5, 4.2, true);
    place('char_ladki_possessed', [-16.2, 0, 0.5], Math.PI * 0.35, 3.5);

    // Extra Living Village NPCs (total 6 patrolling villagers in Gaon Chowk!)
    const g1 = assets.npc_gaon_01 || makePlaceholder('npc_gaon_01');
    const g2 = assets.npc_gaon_02 || makePlaceholder('npc_gaon_02');
    const g3 = assets.npc_gaon_03 || makePlaceholder('npc_gaon_03');
    const g4 = await loadAsset('npc_gaon_01');
    [g1, g2, g3, g4].forEach((o) => scene.add(o));

    roamingNpcs.push(
      { id: 'npc_saheli', obj: saheliObj, waypoints: [[3.5, 2.2], [4.2, -2.5], [1.8, -3.8]], wpIdx: 0, wait: 0, speed: 1.5, missionSteps: ['talk_saheli'], missionPos: [3.5, 2.2], exclaim: interactables.npc_saheli.exclaim },
      { id: 'npc_seth', obj: sethObj, waypoints: [[-3.5, -1.8], [-3.8, 2.6], [-1.5, 3.5]], wpIdx: 0, wait: 0, speed: 1.2, missionSteps: [], missionPos: [-3.5, -1.8], exclaim: null },
      { id: 'npc_gaon_01', obj: g1, waypoints: [[2.0, -7.2], [2.0, -11.5], [-1.8, -11.5]], wpIdx: 0, wait: 0.4, speed: 1.35, missionSteps: [], exclaim: null },
      { id: 'npc_gaon_02', obj: g2, waypoints: [[-8.5, -1.8], [-4.5, -1.8], [-4.8, -3.6]], wpIdx: 0, wait: 1.1, speed: 1.15, missionSteps: [], exclaim: null },
      { id: 'npc_gaon_03', obj: g3, waypoints: [[5.2, -2.2], [9.5, -2.2], [9.5, -0.5]], wpIdx: 0, wait: 0.6, speed: 1.4, missionSteps: [], exclaim: null },
      { id: 'npc_gaon_01_b', obj: g4, waypoints: [[-1.6, 4.0], [-1.6, 9.2], [1.6, 9.2]], wpIdx: 0, wait: 0.8, speed: 1.25, missionSteps: [], exclaim: null },
      { id: 'char_baba', obj: babaObj, waypoints: [[25, 14.5], [22.8, 12.8], [26.8, 13.0]], wpIdx: 0, wait: 1.2, speed: 1.0, missionSteps: ['talk_baba_1', 'return_baba_ratna', 'return_baba_lockets'], missionPos: [25, 14.5], exclaim: interactables.char_baba.exclaim },
      { id: 'char_psychic_dost', obj: psychicObj, waypoints: [[-19.5, 2.0], [-22.5, 1.5], [-21.0, -2.2]], wpIdx: 0, wait: 1.0, speed: 1.1, missionSteps: ['talk_psychic'], missionPos: [-19.5, 2.0], exclaim: interactables.char_psychic_dost.exclaim }
    );

    // Friendly & Enemy Roaming Ghosts
    place('ghost_funny_01', [34, 0, 2], -0.4, 3.8);
    place('ghost_funny_02', [39, 0, 3.5], -0.8, 3.8);
    place('ghost_funny_03', [36.5, 0, -2.5], 0.3, 3.8);
    place('ghost_main_info', [44, 0, -2], -Math.PI * 0.5, 5.2);
    place('boss_sub_01', [71, 0, 16], -Math.PI * 0.6, 4.5);
    place('boss_sub_02', [77, 0, 16], -Math.PI * 0.7, 4.5);
    place('char_main_chudail', [74, 0, 20.5], Math.PI, 5.5);

    ['ghost_funny_01', 'ghost_funny_02', 'ghost_funny_03'].forEach((id, i) => {
      const ent = interactables[id];
      roamingGhosts.push({ id, ent, home: ent.pos.clone(), radius: 2.2 + i * 0.3, speed: 0.75 + i * 0.18, phase: i * 2.1 });
    });

    // Mission Props
    place('prop_diary', [-4.4, 1.05, -25.2], 0, 3.8);
    place('prop_locket_material_01', [44, 0.55, -2], 0, 4.0);
    place('prop_locket_stone', [64.5, 1.35, -20.2], 0, 4.0);
    place('prop_mantra_book', [70, 0.9, -18.5], 0, 4.0);

    // Collectible Coins along paths
    const coinSpots = [
      [2, 0.6, -9.5], [13.5, 0.6, -0.5], [22, 0.6, 10], [32, 0.6, 4.2],
      [42, 0.6, -1], [52, 0.6, -6], [62, 0.6, -14], [-8, 0.6, -1.5],
      [-17, 0.6, -2.5], [0, 0.6, -20]
    ];
    for (const spot of coinSpots) {
      const cObj = await loadAsset('prop_coin');
      cObj.position.set(...spot);
      scene.add(cObj);
      coins.push({ obj: cObj, pos: new THREE.Vector3(...spot), collected: false });
    }

    // 3 Collectible Healing Pickups (Prasad / Healing Water)
    const healSpots = [
      { pos: [29, 0.65, 9], amount: 45, label: 'Healing Water' },
      { pos: [62, 0.65, -14], amount: 45, label: 'Mandir Prasad' },
      { pos: [66, 0.65, 11], amount: 50, label: 'Sacred Water' }
    ];
    for (const h of healSpots) {
      const hObj = await loadAsset('prop_paani_lota');
      hObj.scale.setScalar(1.15);
      hObj.position.set(...h.pos);
      const glow = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.25 })
      );
      glow.position.y = 0.25;
      hObj.add(glow);
      scene.add(hObj);
      healthPickups.push({ obj: hObj, pos: new THREE.Vector3(...h.pos), amount: h.amount, label: h.label, collected: false });
    }

    clearTimeout(safetyTimer);
    unlockPlayButtons(`Loaded ${Object.keys(ASSET_MANIFEST).length} assets — Ready to play!`);
    logic._syncUi();
  } catch (err) {
    console.error('[Main] buildWorld error:', err);
    clearTimeout(safetyTimer);
    if (!playerObj) {
      playerObj = makePlaceholder('char_redboy');
      playerObj.position.copy(playerPos);
      scene.add(playerObj);
    }
    unlockPlayButtons('Fallback mode ready — Tap Play!');
  }
}

// ---------- UI FLOW BUTTONS ----------
function tryEnterFullscreen() {
  const el = document.documentElement;
  if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
  if (screen.orientation && screen.orientation.lock) {
    screen.orientation.lock('landscape').catch(() => {});
  }
}

function startActiveGame() {
  sfx.unlock();
  $('screen-start').classList.add('hidden');
  $('screen-intro').classList.add('hidden');
  $('hud').classList.remove('hidden');
  logic.state.started = true;
  logic._syncUi();
}

let introIdx = 0;
function showIntro() {
  introIdx = 0;
  $('screen-start').classList.add('hidden');
  $('screen-intro').classList.remove('hidden');
  $('intro-step').textContent = `1 / ${INTRO_BEATS.length}`;
  $('intro-text').textContent = INTRO_BEATS[0];
}

$('btn-play-fs').addEventListener('click', () => { sfx.unlock(); tryEnterFullscreen(); showIntro(); });
$('btn-skip-intro').addEventListener('click', () => { sfx.unlock(); tryEnterFullscreen(); startActiveGame(); });
$('btn-intro-skip').addEventListener('click', startActiveGame);
$('btn-intro-next').addEventListener('click', () => {
  introIdx++;
  if (introIdx >= INTRO_BEATS.length) startActiveGame();
  else {
    $('intro-step').textContent = `${introIdx + 1} / ${INTRO_BEATS.length}`;
    $('intro-text').textContent = INTRO_BEATS[introIdx];
  }
});
$('btn-dialogue-next').addEventListener('click', () => logic.advanceDialogue());
$('btn-revive-free').addEventListener('click', () => logic.reviveFree());
$('btn-revive-coins').addEventListener('click', () => logic.reviveWithCoins());
$('btn-restart-mission').addEventListener('click', () => logic.restartCurrentMission());
$('btn-ending-next').addEventListener('click', () => {
  $('ending-tease').classList.remove('hidden');
  $('btn-ending-next').classList.add('hidden');
  $('btn-play-again').classList.remove('hidden');
  sfx.horrorThud();
});
$('btn-play-again').addEventListener('click', () => window.location.reload());

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function detectFogZone(pos) {
  if (pos.x > 58 && pos.z > 6) return 4;
  if (pos.x < -11 || (pos.x > 46 && pos.z < -8)) return 3;
  if (pos.x > 30) return 2;
  return 1;
}

// ---------- MAIN GAME LOOP ----------
const clock = new THREE.Clock();
let time = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  time += dt;

  // Animate flying moths/bugs underneath every streetlight always
  for (const b of bugParticles) {
    const a = time * b.speed + b.phase;
    b.mesh.position.set(
      b.cx + Math.cos(a) * b.radius + Math.sin(a * 2.7) * 0.08,
      b.cy + Math.sin(a * 1.9) * 0.22,
      b.cz + Math.sin(a) * b.radius
    );
  }

  const s = logic.state;
  if (s.started && !s.ended && !s.defeated) {
    if (s.dodgeTimer > 0) s.dodgeTimer -= dt;
    if (s.dodgeCooldown > 0) s.dodgeCooldown -= dt;
    if (s.invulnTimer > 0) s.invulnTimer -= dt;

    // Player movement with STRICT path-only + Haveli door-only sliding collision!
    if (!s.currentDialogue && playerObj) {
      const mv = controls.getMoveVector(dt);
      if (Math.hypot(mv.x, mv.y) > 0.08) {
        const speed = s.dodgeTimer > 0 ? 15.0 : 8.5;
        const forward = new THREE.Vector3(-Math.sin(controls.camYaw), 0, -Math.cos(controls.camYaw));
        const right = new THREE.Vector3(Math.cos(controls.camYaw), 0, -Math.sin(controls.camYaw));
        const dir = new THREE.Vector3().addScaledVector(forward, mv.y).addScaledVector(right, mv.x).normalize();

        const nx = playerPos.x + dir.x * speed * dt;
        const nz = playerPos.z + dir.z * speed * dt;
        if (isWalkable(nx, nz)) {
          playerPos.x = nx; playerPos.z = nz;
        } else if (isWalkable(nx, playerPos.z)) {
          playerPos.x = nx;
        } else if (isWalkable(playerPos.x, nz)) {
          playerPos.z = nz;
        }

        playerYaw = Math.atan2(dir.x, dir.z);
        playerObj.position.set(playerPos.x, Math.sin(time * 12) * 0.06, playerPos.z);
        playerObj.rotation.y = playerYaw;
      } else {
        playerObj.position.set(playerPos.x, 0, playerPos.z);
      }
    }

    // Living Village NPCs patrol + mission-aware snapping & (!) icon
    for (const n of roamingNpcs) {
      const isMissionActive = n.missionSteps.includes(s.step);
      if (n.exclaim) {
        n.exclaim.visible = isMissionActive;
        if (isMissionActive) n.exclaim.position.y = 2.55 + Math.sin(time * 4.5) * 0.14;
      }
      if (isMissionActive && n.missionPos) {
        n.obj.position.lerp(new THREE.Vector3(n.missionPos[0], 0, n.missionPos[1]), Math.min(1, dt * 4));
        const ang = Math.atan2(playerPos.x - n.obj.position.x, playerPos.z - n.obj.position.z);
        n.obj.rotation.y = ang;
        if (interactables[n.id]) interactables[n.id].pos.copy(n.obj.position);
      } else {
        if (n.wait > 0) {
          n.wait -= dt;
        } else {
          const wp = n.waypoints[n.wpIdx];
          const dx = wp[0] - n.obj.position.x;
          const dz = wp[1] - n.obj.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.25) {
            n.wpIdx = (n.wpIdx + 1) % n.waypoints.length;
            n.wait = 1.4 + Math.random() * 1.2;
          } else {
            n.obj.position.x += (dx / dist) * n.speed * dt;
            n.obj.position.z += (dz / dist) * n.speed * dt;
            n.obj.rotation.y = Math.atan2(dx, dz);
          }
          if (interactables[n.id]) interactables[n.id].pos.copy(n.obj.position);
        }
      }
    }

    // Roaming friendly ghosts patrol circles inside Funny Atma clearing
    for (const g of roamingGhosts) {
      const ang = time * g.speed + g.phase;
      g.ent.pos.set(
        g.home.x + Math.cos(ang) * g.radius,
        0,
        g.home.z + Math.sin(ang * 0.9) * (g.radius * 0.8)
      );
      g.ent.obj.position.set(g.ent.pos.x, Math.sin(time * 2.4 + g.phase) * 0.25, g.ent.pos.z);
      g.ent.obj.rotation.y = -ang;
    }

    // Enemy spirits gentle bob
    ['ghost_main_info', 'boss_sub_01', 'boss_sub_02', 'char_main_chudail'].forEach((id, i) => {
      const ent = interactables[id];
      if (ent && ent.obj.visible) {
        ent.obj.position.set(ent.pos.x, Math.sin(time * 2.2 + i) * 0.24, ent.pos.z);
      }
    });

    // Coins & Healing Pickups
    for (const c of coins) {
      if (c.collected) continue;
      c.obj.rotation.y += dt * 2.4;
      c.obj.position.y = c.pos.y + Math.sin(time * 3 + c.pos.x) * 0.14;
      if (playerPos.distanceTo(c.pos) < 1.9) {
        c.collected = true; c.obj.visible = false; logic.collectCoin();
        spawnFloatingNumber(c.pos, '+1 🪙', 'coin');
        spawnHitSparks(c.pos, 0xfacc15, 7);
      }
    }
    for (const h of healthPickups) {
      if (h.collected) continue;
      h.obj.rotation.y += dt * 1.8;
      h.obj.position.y = h.pos.y + Math.sin(time * 2.6 + h.pos.x) * 0.16;
      if (playerPos.distanceTo(h.pos) < 2.0 && s.hp < s.maxHp) {
        h.collected = true; h.obj.visible = false; logic.healPlayer(h.amount, h.label);
        spawnFloatingNumber(h.pos, `+${h.amount} HP`, 'heal');
        spawnHitSparks(h.pos, 0x34d399, 10);
      }
    }

    // Stamina / Dodge recharge bar on HUD
    const stmPct = s.dodgeCooldown > 0 ? Math.max(0, (1 - s.dodgeCooldown / 0.9) * 100) : 100;
    const stmFill = $('stamina-fill');
    if (stmFill) stmFill.style.width = `${stmPct}%`;
    const stmTxt = $('stamina-text');
    if (stmTxt) stmTxt.textContent = stmPct >= 99 ? 'RDY' : `${s.dodgeCooldown.toFixed(1)}s`;

    // Nearest interactable prompt
    const objInfo = logic.getObjective();
    nearTargetId = null;
    let promptLabel = '';
    for (const [id, ent] of Object.entries(interactables)) {
      if (!ent.obj.visible) continue;
      if (playerPos.distanceTo(ent.pos) <= ent.radius) {
        const isAllowed = id.startsWith('ghost_funny_') || id === 'char_baba' || id === 'npc_seth'
          || (id === 'prop_diary' && s.step === 'find_diary')
          || (id === 'prop_locket_material_01' && s.step === 'pickup_material')
          || (id === 'prop_locket_stone' && s.step === 'pickup_ratna')
          || (id === 'prop_mantra_book' && s.step === 'pickup_mantra')
          || (id === 'npc_saheli' && s.step === 'talk_saheli')
          || (id === 'char_psychic_dost' && s.step === 'talk_psychic')
          || (id === 'char_main_chudail' && s.step === 'boss_chudail' && s.chantReadyToSeal);
        if (isAllowed) {
          nearTargetId = id;
          promptLabel = id === 'char_main_chudail' ? 'PUT LOCKET' : (id.startsWith('prop_') ? 'PICK UP' : 'TALK');
          break;
        }
      }
    }
    const interactBtn = $('btn-interact');
    interactBtn.classList.toggle('hidden', !nearTargetId);
    if (nearTargetId) interactBtn.textContent = promptLabel;

    // Active Enemy Counter-Attack (Vaar) + Projectile Orb + Telegraph!
    const bossKey = s.step === 'meet_info_atma' ? 'ghost_main_info'
      : s.step === 'boss_sub_01' ? 'boss_sub_01'
      : s.step === 'boss_sub_02' ? 'boss_sub_02'
      : s.step === 'boss_chudail' ? 'char_main_chudail'
      : null;
    let showDanger = false;
    if (bossKey && interactables[bossKey] && s.enemies[bossKey].alive && !s.currentDialogue && !s.chantReadyToSeal) {
      const e = s.enemies[bossKey];
      const ent = interactables[bossKey];
      const dist = playerPos.distanceTo(ent.pos);
      if (dist < 18) {
        ent.obj.rotation.y = Math.atan2(playerPos.x - ent.pos.x, playerPos.z - ent.pos.z);
        if (e.stun > 0) {
          e.stun -= dt;
        } else if (e.telegraph > 0) {
          e.telegraph -= dt;
          showDanger = true;
          telegraphRing.visible = true;
          telegraphRing.position.set(ent.pos.x, 0.16, ent.pos.z);
          if (e.telegraph <= 0) {
            telegraphRing.visible = false;
            spawnEnemyProjectile(ent.pos, playerPos, e.damage);
            if (dist < 5.5) logic.damagePlayer(e.damage);
            e.timer = bossKey === 'char_main_chudail' ? 1.9 : 2.3;
          }
        } else {
          // Escalating Main Chudail dash speed as Mantra Chant climbs 1/10 -> 10/10!
          const dashSpeed = bossKey === 'char_main_chudail' ? (1.55 + s.chantCount * 0.34) : 1.45;
          if (dist > 4.2 && dist < 15.5) {
            const dx = (playerPos.x - ent.pos.x) / dist;
            const dz = (playerPos.z - ent.pos.z) / dist;
            const nx = ent.pos.x + dx * dashSpeed * dt;
            const nz = ent.pos.z + dz * dashSpeed * dt;
            if (isWalkable(nx, nz)) { ent.pos.x = nx; ent.pos.z = nz; }
          }
          e.timer -= dt;
          if (e.timer <= 0) {
            e.telegraph = bossKey === 'char_main_chudail' ? Math.max(0.62, 0.98 - s.chantCount * 0.03) : 0.95;
            sfx.warningBeep();
          }
        }
      } else {
        telegraphRing.visible = false;
      }
    } else {
      telegraphRing.visible = false;
    }
    if (! $('danger-flash').classList.contains('hit')) {
      $('danger-flash').classList.toggle('hidden', !showDanger);
    }

    // Update flying enemy attack projectiles
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      p.life -= dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (Math.hypot(p.mesh.position.x - playerPos.x, p.mesh.position.z - playerPos.z) < 1.15) {
        logic.damagePlayer(p.damage);
        scene.remove(p.mesh);
        projectiles.splice(i, 1);
      } else if (p.life <= 0) {
        scene.remove(p.mesh);
        projectiles.splice(i, 1);
      }
    }

    // Guidance beacon & compass
    const tgt = new THREE.Vector3(...objInfo.target);
    beaconMesh.position.set(tgt.x, 2.35 + Math.sin(time * 3) * 0.35, tgt.z);
    beaconMesh.rotation.y += dt * 2.0;

    const toTgt = tgt.clone().sub(playerPos);
    $('guide-dist').textContent = `${Math.round(toTgt.length())}m`;
    const angToTgt = Math.atan2(toTgt.x, toTgt.z);
    $('guide-arrow').style.transform = `rotate(${THREE.MathUtils.radToDeg(controls.camYaw - angToTgt + Math.PI)}deg)`;

    // Update hit-spark particles
    for (let i = sparkParticles.length - 1; i >= 0; i--) {
      const sp = sparkParticles[i];
      sp.life -= dt;
      sp.vel.y -= 9.8 * dt;
      sp.mesh.position.addScaledVector(sp.vel, dt);
      sp.mesh.scale.setScalar(Math.max(0.01, sp.life * 2.0));
      if (sp.life <= 0) { scene.remove(sp.mesh); sparkParticles.splice(i, 1); }
    }

    // Dynamic linear blue-black distance fog (40-60m balanced -> crimson Boss Arena!)
    const zIdx = detectFogZone(playerPos);
    const zCfg = FOG_ZONE_CONFIGS[zIdx - 1];
    fog.color.lerp(new THREE.Color(s.warmEmotionShift > 0.1 ? 0x24170c : zCfg.color), dt * 1.4);
    const targetFar = s.warmEmotionShift > 0.1 ? 66 : (zIdx === 4 ? 34 : zIdx === 3 ? 42 : zIdx === 2 ? 48 : 56);
    const targetNear = s.warmEmotionShift > 0.1 ? 22 : Math.round(targetFar * 0.28);
    fog.near = THREE.MathUtils.lerp(fog.near, targetNear, dt * 1.2);
    fog.far = THREE.MathUtils.lerp(fog.far, targetFar, dt * 1.2);
    scene.background.copy(fog.color);
    $('fog-pill').textContent = `FOG: Z${zIdx}`;
    $('zone-name').textContent = zCfg.name.replace(/^Zone \d: /, '');
    if (s.warmEmotionShift > 0) s.warmEmotionShift = Math.max(0, s.warmEmotionShift - dt * 0.08);
    hemiLight.intensity = 0.34 + s.warmEmotionShift * 0.65;
  }

  // Smooth third-person camera + hit shake!
  const camDist = 7.4;
  let shakeX = 0, shakeY = 0;
  if (shakeTime > 0) {
    shakeTime = Math.max(0, shakeTime - dt);
    shakeX = (Math.random() - 0.5) * 0.45;
    shakeY = (Math.random() - 0.5) * 0.32;
  }
  const camX = playerPos.x + Math.sin(controls.camYaw) * Math.cos(controls.camPitch) * camDist + shakeX;
  const camY = playerPos.y + 2.2 + Math.sin(controls.camPitch) * camDist + shakeY;
  const camZ = playerPos.z + Math.cos(controls.camYaw) * Math.cos(controls.camPitch) * camDist;
  camera.position.lerp(new THREE.Vector3(camX, camY, camZ), Math.min(1, dt * 7.5));
  camera.lookAt(playerPos.x, playerPos.y + 1.45, playerPos.z);

  if (torchLight.visible) {
    torchLight.position.set(playerPos.x, playerPos.y + 1.38, playerPos.z);
    torchTarget.position.set(
      playerPos.x + Math.sin(playerYaw) * 16,
      playerPos.y + 0.55,
      playerPos.z + Math.cos(playerYaw) * 16
    );
    torchConeMesh.visible = true;
    torchConeMesh.position.set(playerPos.x, playerPos.y + 1.34, playerPos.z);
    torchConeMesh.lookAt(torchTarget.position);
  } else {
    torchConeMesh.visible = false;
  }

  renderer.render(scene, camera);
}

buildWorld();
animate();
