// test_html/js/assets.js
// Bulletproof GLTFLoader wrapper for Mobile Chrome & Python http.server:
// - Batched concurrency (4 at a time so single-threaded HTTP servers never choke)
// - Per-asset fetch() with AbortController timeout (6s) + loader.parse()
// - Labeled 3D placeholder mesh + exact console.error() on any failure/timeout
// - Top-level ASSET_BASE config pointing to ./assets/ (relative to test_html/)

import * as THREE from 'three';
import { GLTFLoader } from '../vendor/three/loaders/GLTFLoader.js';

export const ASSET_BASE = './assets/';
const ASSET_TIMEOUT_MS = 6000;
const BATCH_SIZE = 4;

export const ASSET_MANIFEST = {
  // Environments
  env_gaon_chowk: 'environments/env_gaon_chowk.glb',
  env_haveli: 'environments/env_haveli.glb',
  env_jungle_chauraha: 'environments/env_jungle_chauraha.glb',
  env_theater_rasta: 'environments/env_theater_rasta.glb',
  // Main Characters
  char_redboy: 'characters/char_redboy.glb',
  char_ladki_normal: 'characters/char_ladki_normal.glb',
  char_ladki_possessed: 'characters/char_ladki_possessed.glb',
  char_baba: 'characters/char_baba.glb',
  char_main_chudail: 'characters/char_main_chudail.glb',
  char_psychic_dost: 'characters/char_psychic_dost.glb',
  // Side NPCs
  npc_saheli: 'characters/npc_saheli.glb',
  npc_seth: 'characters/npc_seth.glb',
  npc_gaon_01: 'characters/npc_gaon_01.glb',
  npc_gaon_02: 'characters/npc_gaon_02.glb',
  npc_gaon_03: 'characters/npc_gaon_03.glb',
  // Ghosts & Bosses
  boss_sub_01: 'ghosts/boss_sub_01.glb',
  boss_sub_02: 'ghosts/boss_sub_02.glb',
  ghost_funny_01: 'ghosts/ghost_funny_01.glb',
  ghost_funny_02: 'ghosts/ghost_funny_02.glb',
  ghost_funny_03: 'ghosts/ghost_funny_03.glb',
  ghost_main_info: 'ghosts/ghost_main_info.glb',
  // Props & Signboards
  prop_torch: 'props/prop_torch.glb',
  prop_diary: 'props/prop_diary.glb',
  prop_photo_frame: 'props/prop_photo_frame.glb',
  prop_mantra_book: 'props/prop_mantra_book.glb',
  prop_coin: 'props/prop_coin.glb',
  prop_locket_material_01: 'props/prop_locket_material_01.glb',
  prop_locket_stone: 'props/prop_locket_stone.glb',
  prop_locket_final_redboy: 'props/prop_locket_final_redboy.glb',
  prop_diya: 'props/prop_diya.glb',
  prop_paani_lota: 'props/prop_paani_lota.glb',
  prop_signboard_01_gaon_baba: 'props/prop_signboard_01_gaon_baba.glb',
  prop_signboard_02_chauraha: 'props/prop_signboard_02_chauraha.glb',
  prop_signboard_03_deep_jungle: 'props/prop_signboard_03_deep_jungle.glb'
};

const loader = new GLTFLoader();
const cache = new Map();
export const failedAssets = [];
let maxAnisotropy = 4;

export function setMaxAnisotropy(val) {
  maxAnisotropy = Math.max(1, Number(val) || 4);
}

function tuneMaterials(root, key) {
  const isGhost = key.startsWith('ghost_') || key.startsWith('boss_') || key === 'char_main_chudail';
  const isEmissiveProp = key.includes('locket') || key.includes('coin') || key.includes('diya') || key.includes('mantra');
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = false;
    obj.receiveShadow = false;
    const mat = obj.material;
    if (!mat) return;
    if (obj.geometry && obj.geometry.attributes.color) {
      mat.vertexColors = true;
    }
    mat.side = THREE.DoubleSide;
    // Matte-stylized Vice City crispness (0.7 - 0.85 roughness, no blurry cheap plastic)
    mat.roughness = isGhost ? 0.68 : 0.78;
    mat.metalness = key.includes('coin') || key.includes('locket') ? 0.38 : 0.06;
    if (mat.map) { mat.map.anisotropy = maxAnisotropy; mat.map.needsUpdate = true; }
    if (mat.emissiveMap) { mat.emissiveMap.anisotropy = maxAnisotropy; mat.emissiveMap.needsUpdate = true; }
    if (mat.roughnessMap) { mat.roughnessMap.anisotropy = maxAnisotropy; mat.roughnessMap.needsUpdate = true; }
    if (isGhost) {
      mat.emissive = new THREE.Color(
        key === 'char_main_chudail' ? 0x3b0614
        : key === 'boss_sub_01' ? 0x381506
        : key === 'boss_sub_02' ? 0x162b1a
        : key === 'ghost_main_info' ? 0x10284a
        : 0x1e293b
      );
      mat.emissiveIntensity = 0.55;
    } else if (isEmissiveProp) {
      mat.emissive = new THREE.Color(0x3a260a);
      mat.emissiveIntensity = 0.48;
    }
    mat.needsUpdate = true;
  });
}

export function makeExclamationSprite() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(245, 158, 11, 0.95)';
  ctx.beginPath();
  ctx.arc(32, 32, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fffbeb';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#1f0b05';
  ctx.font = 'bold 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('!', 32, 34);
  const tex = new THREE.CanvasTexture(c);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  sp.scale.set(0.75, 0.75, 1);
  return sp;
}

function makeLabelSprite(text) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(10, 14, 26, 0.85)';
  ctx.fillRect(4, 8, 248, 48);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 8, 248, 48);
  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.slice(0, 20), 128, 32);
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(2.4, 0.6, 1);
  return sp;
}

export function makePlaceholder(key) {
  const grp = new THREE.Group();
  grp.name = `placeholder_${key}`;
  const col = key.startsWith('env_') ? 0x334155 : key.startsWith('ghost_') ? 0x22d3ee : 0xf59e0b;
  const h = key.startsWith('env_') ? 0.5 : key.startsWith('prop_') ? 0.65 : 1.7;
  const w = key.startsWith('env_') ? 16 : 0.75;
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, w),
    new THREE.MeshStandardMaterial({ color: col, wireframe: key.startsWith('env_') })
  );
  mesh.position.y = h * 0.5;
  grp.add(mesh);

  const label = makeLabelSprite(key);
  label.position.y = h + 0.55;
  grp.add(label);
  return grp;
}

async function fetchWithTimeout(url, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { signal: controller.signal, cache: 'default' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status} ${resp.statusText}`);
    return await resp.arrayBuffer();
  } finally {
    clearTimeout(timer);
  }
}

export async function loadAsset(key) {
  if (cache.has(key)) return cache.get(key).clone(true);
  const rel = ASSET_MANIFEST[key];
  if (!rel) return makePlaceholder(key);

  const url = `${ASSET_BASE}${rel}`;
  try {
    const buffer = await fetchWithTimeout(url, ASSET_TIMEOUT_MS);
    const gltf = await new Promise((resolve, reject) => {
      loader.parse(buffer, `${ASSET_BASE}`, resolve, reject);
    });
    const root = gltf.scene;
    if (!key.startsWith('env_') && !key.startsWith('prop_signboard_')) {
      root.traverse((c) => {
        if (c.isMesh) {
          c.position.set(0, 0, 0);
          c.rotation.set(0, 0, 0);
          c.scale.set(1, 1, 1);
        }
      });
    }
    tuneMaterials(root, key);
    cache.set(key, root);
    return root.clone(true);
  } catch (err) {
    const msg = `[Assets] Failed to load "${key}" at "${url}": ${err?.message || err}`;
    console.error(msg);
    if (!failedAssets.includes(url)) failedAssets.push(url);
    const ph = makePlaceholder(key);
    cache.set(key, ph);
    return ph.clone(true);
  }
}

export async function preloadAllAssets(onProgress) {
  const keys = Object.keys(ASSET_MANIFEST);
  const out = {};
  let done = 0;

  for (let i = 0; i < keys.length; i += BATCH_SIZE) {
    const slice = keys.slice(i, i + BATCH_SIZE);
    await Promise.all(slice.map(async (k) => {
      out[k] = await loadAsset(k);
      done++;
      if (onProgress) onProgress(done, keys.length, k, failedAssets.length);
    }));
  }
  return out;
}
