// test_html/js/main.js
// Three.js WebGL Game Engine for "Redboy - Chapter 1" (Mobile Chrome Landscape + Desktop fallback).

import * as THREE from 'three';
import { preloadAllAssets, loadAsset, makePlaceholder, ASSET_MANIFEST } from './assets.js';
import { GameControls } from './controls.js';
import { GameLogic, INTRO_BEATS, FOG_ZONE_CONFIGS } from './gameLogic.js';
import { sfx } from './audio.js';

const $ = (id) => document.getElementById(id);

const canvas = $('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x090f20);
const fog = new THREE.FogExp2(0x0b1224, 0.012);
scene.fog = fog;

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.2, 160);

// Android-safe static ambient/moonlight hemisphere light
const hemiLight = new THREE.HemisphereLight(0x8bb2e8, 0x1d2432, 0.88);
scene.add(hemiLight);

const moonLight = new THREE.DirectionalLight(0xaac7ff, 0.72);
moonLight.position.set(18, 34, 22);
scene.add(moonLight);

// 1 real-time SpotLight for Redboy's toggleable Torch
const torchLight = new THREE.SpotLight(0xffe6b3, 48, 38, Math.PI / 5.0, 0.45, 1.3);
const torchTarget = new THREE.Object3D();
scene.add(torchLight);
scene.add(torchTarget);
torchLight.target = torchTarget;

// Soft warm accent lights on major landmarks
[
  [25, 3.2, 14.5, 0xffaa33, 20, 22],   // Baba Hut bonfire
  [70, 3.2, -18.5, 0xffbe55, 22, 22],  // Jungle Mandir
  [-24, 4.5, -6.0, 0xff3b8d, 18, 22],  // Theater Marquee
  [-14.8, 3.5, 0.2, 0xff2244, 16, 18], // Theater Peepal Tree
  [74, 4.0, 18.0, 0xff2a4b, 26, 26],   // Boss Arena
  [0, 3.0, -16.0, 0xffaa44, 18, 20]    // Haveli Gate
].forEach(([x, y, z, col, intensity, dist]) => {
  const pl = new THREE.PointLight(col, intensity, dist, 1.5);
  pl.position.set(x, y, z);
  scene.add(pl);
});

// Floating golden guidance beacon pointing at current mission target
const beaconMesh = new THREE.Mesh(
  new THREE.OctahedronGeometry(0.42, 0),
  new THREE.MeshBasicMaterial({ color: 0xfbbf24, wireframe: true })
);
scene.add(beaconMesh);

// Boss red telegraph ring around Chudail / active boss
const telegraphRing = new THREE.Mesh(
  new THREE.RingGeometry(1.4, 2.2, 24),
  new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
);
telegraphRing.rotation.x = -Math.PI / 2;
telegraphRing.visible = false;
scene.add(telegraphRing);

// Fog Barrier visual walls (fade/disappear when unlocked!)
const barrierMeshes = {};
function makeFogBarrier(x, z, w, h, rotY, color) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.34, side: THREE.DoubleSide })
  );
  m.position.set(x, h * 0.5, z);
  m.rotation.y = rotY;
  scene.add(m);
  return m;
}
barrierMeshes[2] = makeFogBarrier(46, -2, 14, 5, Math.PI / 2, 0x3b82f6);
barrierMeshes[3] = makeFogBarrier(-11, -2, 14, 5, Math.PI / 2, 0x9333ea);
barrierMeshes[4] = makeFogBarrier(60, 10, 14, 5, -Math.PI / 4, 0xef4444);

// World entities container
let playerObj = null;
const playerPos = new THREE.Vector3(0, 0, 2.5);
let playerYaw = Math.PI;
const interactables = {};
const coins = [];
let ladkiRestoredObj = null;
let nearTargetId = null;
let worldReady = false;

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
    if (barrierMeshes[zoneNum]) {
      barrierMeshes[zoneNum].visible = false;
    }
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
    $('hp-fill').style.width = `${(state.hp / state.maxHp) * 100}%`;
    $('hp-text').textContent = Math.round(state.hp);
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
    if (!logic.state.started || logic.state.currentDialogue || logic.state.ended) return;

    if (action === 'torch') {
      const on = logic.toggleTorch();
      torchLight.visible = on;
      $('btn-torch').classList.toggle('active', on);
      $('btn-torch').querySelector('small').textContent = on ? 'ON' : 'OFF';
      if (on && isNearActiveBoss(13)) {
        logic.damageActiveEnemy(18, 'torch', 1.4);
        logic.hooks.onToast('Torch beam stunned the spirit!');
      }
    } else if (action === 'dodge') {
      if (logic.triggerDodge()) {
        const fwd = new THREE.Vector3(Math.sin(playerYaw), 0, Math.cos(playerYaw));
        playerPos.addScaledVector(fwd, 3.2);
      }
    } else if (action === 'rakh') {
      if (isNearActiveBoss(15)) logic.damageActiveEnemy(34, 'rakh', 0.9);
      else logic.hooks.onToast('Move closer to a dark spirit to throw Rakh!');
    } else if (action === 'paani') {
      if (isNearActiveBoss(15)) logic.damageActiveEnemy(30, 'paani', 1.1);
      else logic.hooks.onToast('Move closer to a dark spirit to sprinkle Paani!');
    } else if (action === 'chant') {
      logic.performChant();
    } else if (action === 'interact') {
      if (nearTargetId) logic.interactWith(nearTargetId);
    }
  }
});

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

// Safety fallback so loading screen can NEVER hang indefinitely
const safetyTimer = setTimeout(() => {
  if (!worldReady) {
    console.error('[Main] Loading exceeded 12s safety timeout — forcing Play buttons unlocked.');
    if (!playerObj) {
      playerObj = makePlaceholder('char_redboy');
      playerObj.position.copy(playerPos);
      scene.add(playerObj);
    }
    unlockPlayButtons('Loaded with timeout fallback — Tap Play!');
  }
}, 12000);

// ---------- LOAD ALL GLBs & BUILD WORLD ----------
async function buildWorld() {
  if (location.protocol === 'file:') {
    $('load-text').textContent = 'Run START_GAME.bat (http://localhost:8000) — file:// blocks 3D GLBs!';
    console.error('[Main] Opened via file:// protocol. Start local HTTP server inside test_html/.');
    return;
  }

  try {
    const assets = await preloadAllAssets((done, total, key, failCount) => {
      const pct = Math.round((done / total) * 100);
      $('load-fill').style.width = `${pct}%`;
      $('load-text').textContent = `Loaded ${done}/${total} assets (${key})${failCount ? ` • ${failCount} fallback` : ''}`;
    });

    ['env_gaon_chowk', 'env_haveli', 'env_jungle_chauraha', 'env_theater_rasta'].forEach((k) => {
      if (assets[k]) scene.add(assets[k]);
    });
    ['prop_signboard_01_gaon_baba', 'prop_signboard_02_chauraha', 'prop_signboard_03_deep_jungle'].forEach((k) => {
      if (assets[k]) scene.add(assets[k]);
    });

    // Player (Redboy)
    playerObj = assets.char_redboy || makePlaceholder('char_redboy');
    playerObj.position.copy(playerPos);
    const handTorch = assets.prop_torch || makePlaceholder('prop_torch');
    handTorch.scale.setScalar(0.85);
    handTorch.position.set(0.45, 0.72, 0.14);
    playerObj.add(handTorch);
    scene.add(playerObj);

    // Restored Seth ki Beti (hidden until ending)
    ladkiRestoredObj = assets.char_ladki_normal || makePlaceholder('char_ladki_normal');
    ladkiRestoredObj.visible = false;
    scene.add(ladkiRestoredObj);

    // Decorative glowing diyas at Haveli gate & Jungle Mandir
    for (const spot of [[1.8, 0.25, -14.8], [-1.8, 0.25, -14.8], [69, 0.35, -16.8], [71, 0.35, -16.8]]) {
      const diya = (await loadAsset('prop_diya'));
      diya.position.set(spot[0], spot[1], spot[2]);
      scene.add(diya);
    }

    const place = (key, pos, rotY = 0, radius = 3.8) => {
      const obj = assets[key] || makePlaceholder(key);
      obj.position.set(pos[0], pos[1], pos[2]);
      obj.rotation.y = rotY;
      scene.add(obj);
      interactables[key] = { obj, pos: new THREE.Vector3(pos[0], pos[1], pos[2]), radius };
    };

    place('char_baba', [25, 0, 14.5], Math.PI, 4.2);
    place('npc_saheli', [3.5, 0, 2.2], -Math.PI * 0.6, 3.8);
    place('npc_seth', [-3.5, 0, -1.8], Math.PI * 0.4, 3.8);
    place('char_psychic_dost', [-19.5, 0, 2.0], Math.PI * 0.5, 4.2);
    place('char_ladki_possessed', [-16.2, 0, 0.5], Math.PI * 0.35, 3.5);

    place('ghost_funny_01', [34, 0, 2], -0.4, 3.8);
    place('ghost_funny_02', [39, 0, 3.5], -0.8, 3.8);
    place('ghost_funny_03', [36.5, 0, -2.5], 0.3, 3.8);
    place('ghost_main_info', [44, 0, -2], -Math.PI * 0.5, 5.2);

    place('boss_sub_01', [71, 0, 16], -Math.PI * 0.6, 4.5);
    place('boss_sub_02', [77, 0, 16], -Math.PI * 0.7, 4.5);
    place('char_main_chudail', [74, 0, 20.5], Math.PI, 5.5);

    place('prop_diary', [-4.4, 1.05, -25.2], 0, 3.8);
    place('prop_locket_material_01', [44, 0.55, -2], 0, 4.0);
    place('prop_locket_stone', [64.5, 1.35, -20.2], 0, 4.0);
    place('prop_mantra_book', [70, 0.9, -18.5], 0, 4.0);

    const coinSpots = [
      [6, 0.6, 0.5], [14, 0.6, -1], [22, 0.6, 10], [32, 0.6, 6],
      [40, 0.6, 0.5], [52, 0.6, -5], [60, 0.6, -12], [-8, 0.6, -1.5],
      [-16, 0.6, -3], [0, 0.6, -12]
    ];
    for (const spot of coinSpots) {
      const cObj = await loadAsset('prop_coin');
      cObj.position.set(spot[0], spot[1], spot[2]);
      scene.add(cObj);
      coins.push({ obj: cObj, pos: new THREE.Vector3(...spot), collected: false });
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
    unlockPlayButtons('Fallback mode ready (check console) — Tap Play!');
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

$('btn-play-fs').addEventListener('click', () => {
  sfx.unlock();
  tryEnterFullscreen();
  showIntro();
});
$('btn-skip-intro').addEventListener('click', () => {
  sfx.unlock();
  tryEnterFullscreen();
  startActiveGame();
});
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

// ---------- ZONE COLLISION & DYNAMIC FOG ----------
function detectFogZone(pos) {
  if (pos.x > 58 && pos.z > 6) return 4;
  if (pos.x < -11 || (pos.x > 46 && pos.z < -8)) return 3;
  if (pos.x > 30) return 2;
  return 1;
}

function clampWorldBounds(pos, prev) {
  pos.x = Math.max(-36, Math.min(86, pos.x));
  pos.z = Math.max(-36, Math.min(32, pos.z));
  if (logic.state.fogZoneUnlocked < 2 && pos.x > 45.2 && pos.x < 56 && pos.z > -10 && pos.z < 6) {
    pos.x = prev.x;
  }
  if (logic.state.fogZoneUnlocked < 3 && pos.x < -10.4) {
    pos.x = prev.x;
  }
  if (logic.state.fogZoneUnlocked < 4 && pos.x > 59 && pos.z > 10) {
    pos.copy(prev);
  }
}

// ---------- MAIN GAME LOOP ----------
const clock = new THREE.Clock();
let time = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  time += dt;

  const s = logic.state;
  if (s.started && !s.ended) {
    if (s.dodgeTimer > 0) s.dodgeTimer -= dt;
    if (s.dodgeCooldown > 0) s.dodgeCooldown -= dt;
    if (s.invulnTimer > 0) s.invulnTimer -= dt;

    if (!s.currentDialogue && playerObj) {
      const mv = controls.getMoveVector(dt);
      if (Math.hypot(mv.x, mv.y) > 0.08) {
        const speed = s.dodgeTimer > 0 ? 15.0 : 8.5;
        const forward = new THREE.Vector3(-Math.sin(controls.camYaw), 0, -Math.cos(controls.camYaw));
        const right = new THREE.Vector3(Math.cos(controls.camYaw), 0, -Math.sin(controls.camYaw));
        const dir = new THREE.Vector3().addScaledVector(forward, mv.y).addScaledVector(right, mv.x).normalize();
        const prev = playerPos.clone();
        playerPos.addScaledVector(dir, speed * dt);
        clampWorldBounds(playerPos, prev);
        playerYaw = Math.atan2(dir.x, dir.z);
        playerObj.position.set(playerPos.x, Math.sin(time * 12) * 0.06, playerPos.z);
        playerObj.rotation.y = playerYaw;
      } else {
        playerObj.position.set(playerPos.x, 0, playerPos.z);
      }
    }

    for (const c of coins) {
      if (c.collected) continue;
      c.obj.rotation.y += dt * 2.4;
      c.obj.position.y = c.pos.y + Math.sin(time * 3 + c.pos.x) * 0.14;
      if (playerPos.distanceTo(c.pos) < 1.85) {
        c.collected = true;
        c.obj.visible = false;
        logic.collectCoin();
      }
    }

    ['ghost_funny_01', 'ghost_funny_02', 'ghost_funny_03', 'ghost_main_info', 'boss_sub_01', 'boss_sub_02', 'char_main_chudail'].forEach((id, i) => {
      const entry = interactables[id];
      if (entry && entry.obj.visible) {
        entry.obj.position.y = Math.sin(time * 2.2 + i) * 0.22;
      }
    });

    const objInfo = logic.getObjective();
    nearTargetId = null;
    let promptLabel = '';
    for (const [id, ent] of Object.entries(interactables)) {
      if (!ent.obj.visible) continue;
      const d = playerPos.distanceTo(ent.pos);
      if (d <= ent.radius) {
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

    const bossKey = s.step === 'meet_info_atma' ? 'ghost_main_info'
      : s.step === 'boss_sub_01' ? 'boss_sub_01'
      : s.step === 'boss_sub_02' ? 'boss_sub_02'
      : s.step === 'boss_chudail' ? 'char_main_chudail'
      : null;
    let showDanger = false;
    if (bossKey && interactables[bossKey] && s.enemies[bossKey].alive && !s.currentDialogue && !s.chantReadyToSeal) {
      const e = s.enemies[bossKey];
      const dist = playerPos.distanceTo(interactables[bossKey].pos);
      if (dist < 14) {
        if (e.stun > 0) {
          e.stun -= dt;
        } else if (e.telegraph > 0) {
          e.telegraph -= dt;
          showDanger = true;
          telegraphRing.visible = true;
          telegraphRing.position.set(interactables[bossKey].pos.x, 0.16, interactables[bossKey].pos.z);
          if (e.telegraph <= 0) {
            telegraphRing.visible = false;
            if (dist < 9.5) logic.damagePlayer(bossKey === 'char_main_chudail' ? 16 : 12);
            e.timer = bossKey === 'char_main_chudail' ? 2.5 : 3.2;
          }
        } else {
          e.timer -= dt;
          if (e.timer <= 0) e.telegraph = 1.05;
        }
      } else {
        telegraphRing.visible = false;
      }
    } else {
      telegraphRing.visible = false;
    }
    $('danger-flash').classList.toggle('hidden', !showDanger);

    const tgt = new THREE.Vector3(...objInfo.target);
    beaconMesh.position.set(tgt.x, 2.3 + Math.sin(time * 3) * 0.35, tgt.z);
    beaconMesh.rotation.y += dt * 2.0;

    const toTgt = tgt.clone().sub(playerPos);
    const distM = Math.round(toTgt.length());
    $('guide-dist').textContent = `${distM}m`;
    const angToTgt = Math.atan2(toTgt.x, toTgt.z);
    const relDeg = THREE.MathUtils.radToDeg(controls.camYaw - angToTgt + Math.PI);
    $('guide-arrow').style.transform = `rotate(${relDeg}deg)`;

    const zIdx = detectFogZone(playerPos);
    const zCfg = FOG_ZONE_CONFIGS[zIdx - 1];
    fog.color.lerp(new THREE.Color(s.warmEmotionShift > 0.1 ? 0x2b1d12 : zCfg.color), dt * 1.4);
    fog.density = THREE.MathUtils.lerp(fog.density, s.warmEmotionShift > 0.1 ? 0.009 : zCfg.density, dt * 1.2);
    scene.background.copy(fog.color);
    $('fog-pill').textContent = `FOG: Z${zIdx}`;
    $('zone-name').textContent = zCfg.name.replace(/^Zone \d: /, '');
    if (s.warmEmotionShift > 0) s.warmEmotionShift = Math.max(0, s.warmEmotionShift - dt * 0.08);
    hemiLight.intensity = 0.88 + s.warmEmotionShift * 0.55;
  }

  const camDist = 7.4;
  const camX = playerPos.x + Math.sin(controls.camYaw) * Math.cos(controls.camPitch) * camDist;
  const camY = playerPos.y + 2.2 + Math.sin(controls.camPitch) * camDist;
  const camZ = playerPos.z + Math.cos(controls.camYaw) * Math.cos(controls.camPitch) * camDist;
  camera.position.lerp(new THREE.Vector3(camX, camY, camZ), Math.min(1, dt * 7.5));
  camera.lookAt(playerPos.x, playerPos.y + 1.45, playerPos.z);

  if (torchLight.visible) {
    torchLight.position.set(playerPos.x, playerPos.y + 1.35, playerPos.z);
    torchTarget.position.set(
      playerPos.x + Math.sin(playerYaw) * 14,
      playerPos.y + 0.65,
      playerPos.z + Math.cos(playerYaw) * 14
    );
  }

  renderer.render(scene, camera);
}

buildWorld();
animate();
