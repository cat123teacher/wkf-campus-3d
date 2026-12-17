import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

/**
 * External .GLB Model Registry & Scale Configuration
 * Drop your Meshy AI generated .glb files into /public/models/ with the exact filename below.
 * If a file is not present yet, the loader automatically falls back to the procedural PBR model!
 */
const BASE = import.meta.env.BASE_URL;

export const MODEL_CONFIG = {
  // Tier 1: Dedicated Dual-Protagonist Rigged Models
  student_player_boy_walk: {
    url: `${BASE}models/student_player_boy_walk.glb`,
    targetHeight: 1.30,
    scale: 1.0,
    yOffset: 0,
    rotationY: 0,
  },
  student_player_boy_run: {
    url: `${BASE}models/student_player_boy_run.glb`,
    targetHeight: 1.30,
    scale: 1.0,
    yOffset: 0,
    rotationY: 0,
  },
  student_player_boy_pe_walk: {
    url: `${BASE}models/student_player_boy_pe_walk.glb`,
    targetHeight: 1.30,
    scale: 1.0,
    yOffset: 0,
    rotationY: 0,
  },
  student_player_boy_pe_run: {
    url: `${BASE}models/student_player_boy_pe_run.glb`,
    targetHeight: 1.30,
    scale: 1.0,
    yOffset: 0,
    rotationY: 0,
  },
  student_player_girl_walk: {
    url: `${BASE}models/student_player_girl_walk.glb`,
    targetHeight: 1.25,
    scale: 1.0,
    yOffset: 0,
    rotationY: 0,
  },
  student_player_girl_run: {
    url: `${BASE}models/student_player_girl_run.glb`,
    targetHeight: 1.25,
    scale: 1.0,
    yOffset: 0,
    rotationY: 0,
  },
  // Tier 2: Shared Campus NPC Rigged Formal-Uniform Models (zero extra credits!)
  npc_boy_walk: {
    url: `${BASE}models/npcs/npc_boy_walk.glb`,
    targetHeight: 1.30,
    scale: 1.0,
    yOffset: 0,
    rotationY: 0,
  },
  npc_girl_walk: {
    url: `${BASE}models/npcs/npc_girl_walk.glb`,
    targetHeight: 1.25,
    scale: 1.0,
    yOffset: 0,
    rotationY: 0,
  },
  // Legacy / Purple PE Uniform Girl Models
  student_player_walk: {
    url: `${BASE}models/student_player_walk.glb`,
    targetHeight: 1.25,
    scale: 1.0,
    yOffset: 0,
    rotationY: 0,
  },
  student_player_run: {
    url: `${BASE}models/student_player_run.glb`,
    targetHeight: 1.25,
    scale: 1.0,
    yOffset: 0,
    rotationY: 0,
  },
  student_player_rigged: {
    url: `${BASE}models/student_player_rigged.glb`,
    targetHeight: 1.25,
    scale: 1.0,
    yOffset: 0,
    rotationY: 0,
  },
  student_player: {
    url: `${BASE}models/student_player.glb`,
    targetHeight: 1.25,
    scale: 1.0,
    yOffset: 0,
    rotationY: 0,
  },
  atrium_trophy_cabinet: {
    url: `${BASE}models/atrium_trophy_cabinet.glb`,
    targetHeight: 2.65,
    scale: 1.0,
    yOffset: 0,
    rotationY: 0,
  },
  stanchion_rope: {
    url: `${BASE}models/stanchion_rope.glb`,
    targetHeight: 0.96,
    scale: 1.0,
    yOffset: 0,
    rotationY: 0,
  },
  soccer_goal: {
    url: `${BASE}models/soccer_goal.glb`,
    targetHeight: 2.15,
    scale: 1.0,
    yOffset: 0,
    rotationY: 0,
  },
  student_desk_set: {
    url: `${BASE}models/student_desk_set.glb`,
    targetHeight: 0.82,
    scale: 1.0,
    yOffset: 0,
    rotationY: 0,
  },
  library_bookshelf: {
    url: `${BASE}models/library_bookshelf.glb`,
    targetHeight: 1.75,
    scale: 1.0,
    yOffset: 0,
    rotationY: 0,
  },
};

/**
 * Centralized v2 Campus Prop Placements (1 Unit = 1 Meter)
 * Strictly aligned with v2 G/F & 1/F floor plans:
 * - SE Soccer Pitch center: (X = +35.0, Z = +17.0), pitch 20m(E-W) x 34m(N-S)
 * - NE Atrium Plaza: X = +12..+48, Z = -30.5..-18.0 (Y = 0)
 * - NE 1/F Classrooms 101-104 South Corridor: X = +12..+48, Z = -10.4..-7.0 (Y = 4.2)
 * - NE 1/F North Wing Primary Library: X = +12..+29, Z = -40.5..-31.0 (Y = 4.2)
 */
export const PROP_PLACEMENTS = {
  // SE Soccer Pitch Goals (North & South goal lines, grounded on pitch Y = 0.065)
  soccer_goal: [
    { x: 35.0, y: 0.065, z: 0.75, rotationY: 0 },
    { x: 35.0, y: 0.065, z: 33.25, rotationY: Math.PI },
  ],
  // NE Atrium Trophy Cabinets (against North wall of NE Atrium Plaza, Y = 0.06)
  atrium_trophy_cabinet: [
    { x: 20.0, y: 0.06, z: -30.35, rotationY: 0 },
    { x: 34.0, y: 0.06, z: -30.35, rotationY: 0 },
  ],
  // NE Atrium Silver Stanchions with Golden Velvet Ropes (Y = 0.06)
  stanchion_rope: [
    { x: 22.5, y: 0.06, z: -24.0, rotationY: 0 },
    { x: 25.5, y: 0.06, z: -24.0, rotationY: 0 },
    { x: 28.5, y: 0.06, z: -24.0, rotationY: 0 },
    { x: 31.5, y: 0.06, z: -24.0, rotationY: 0 },
  ],
  // NE 1/F Classrooms 101-104 Corridor Student Desk Sets (Y = 4.2)
  student_desk_set: [
    { x: 20.5, y: 4.2, z: -9.4, rotationY: 0 },
    { x: 30.5, y: 4.2, z: -9.4, rotationY: 0 },
    { x: 40.5, y: 4.2, z: -9.4, rotationY: 0 },
  ],
  // NE 1/F North Wing Primary School Library Bookshelves (inside Library X:12..29, Z:-40.5..-31, Y = 4.2)
  library_bookshelf: [
    { x: 15.2, y: 4.2, z: -34.4, rotationY: 0 },
    { x: 15.2, y: 4.2, z: -38.2, rotationY: 0 },
    { x: 25.8, y: 4.2, z: -34.4, rotationY: Math.PI },
    { x: 25.8, y: 4.2, z: -38.2, rotationY: Math.PI },
  ],
};

export class CampusModelLoader {
  constructor() {
    this.gltfLoader = new GLTFLoader();
    this.dracoLoader = new DRACOLoader();
    // Local Draco decoder copied into /public/draco/ (100% compatible with GitHub Pages subpath!)
    this.dracoLoader.setDecoderPath(`${BASE}draco/`);
    this.gltfLoader.setDRACOLoader(this.dracoLoader);
    this.gltfLoader.setMeshoptDecoder(MeshoptDecoder);
    this.rgbeLoader = new RGBELoader();
    this._cache = new Map();
  }

  /**
   * Attempt to load an optional HDRI environment map from /models/sky_hk.hdr.
   * Returns null quietly if not present so procedural sky PMREM can be used.
   */
  async tryLoadHDRI(url = `${BASE}models/sky_hk.hdr`) {
    try {
      const head = await fetch(url, { method: 'HEAD' });
      const ct = head.headers.get('content-type') || '';
      if (!head.ok || ct.includes('text/html')) return null;
      return await new Promise((resolve, reject) => {
        this.rgbeLoader.load(
          url,
          (tex) => {
            tex.mapping = THREE.EquirectangularReflectionMapping;
            resolve(tex);
          },
          undefined,
          reject
        );
      });
    } catch {
      return null;
    }
  }

  /**
   * Load an external .glb model by registry key, or return a procedural fallback Group.
   * Never throws an error if the .glb file has not been placed into /public/models/ yet.
   *
   * @param {string} key Key from MODEL_CONFIG
   * @param {() => THREE.Object3D} fallbackFactory Procedural PBR mesh builder
   * @returns {Promise<{ object: THREE.Object3D, isExternal: boolean, animations: THREE.AnimationClip[] }>}
   */
  async loadOrFallback(key, fallbackFactory) {
    const cfg = MODEL_CONFIG[key];
    if (!cfg) {
      return { object: fallbackFactory(), isExternal: false, animations: [] };
    }

    // Check cache first (loads each GLB only once & shares GPU textures/materials)
    if (this._cache.has(key)) {
      const cached = this._cache.get(key);
      if (cached === null) {
        return { object: fallbackFactory(), isExternal: false, animations: [] };
      }
      return {
        object: SkeletonUtils.clone(cached.scene),
        isExternal: true,
        animations: cached.animations || [],
      };
    }

    try {
      // Quick HEAD check avoids noisy GLTF parse errors when Vite serves index.html for 404
      const res = await fetch(cfg.url, { method: 'HEAD' });
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || contentType.includes('text/html')) {
        console.warn('[GLB Missing -> Fallback]', key, cfg.url);
        this._cache.set(key, null);
        return { object: fallbackFactory(), isExternal: false, animations: [] };
      }

      const gltf = await new Promise((resolve, reject) => {
        this.gltfLoader.load(cfg.url, resolve, undefined, (err) => {
          console.error('[GLB Load Failed]', key, cfg.url, err);
          reject(err);
        });
      });

      const rawRoot = gltf.scene;
      rawRoot.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = false;
          child.receiveShadow = true;
          child.frustumCulled = false; // Prevents skinned meshes from disappearing when bones animate
          if (child.material && 'envMapIntensity' in child.material) {
            child.material.envMapIntensity = 0.88;
          }
        }
      });

      // Auto-normalize Meshy AI GLB scale (to targetHeight in meters) and ground bottom to Y = 0
      rawRoot.rotation.y += cfg.rotationY ?? 0;
      rawRoot.updateMatrixWorld(true);
      const preBox = new THREE.Box3().setFromObject(rawRoot);
      const preSize = new THREE.Vector3();
      preBox.getSize(preSize);

      const autoScale = cfg.targetHeight && preSize.y > 0.001 ? cfg.targetHeight / preSize.y : 1.0;
      const finalScale = autoScale * (cfg.scale ?? 1.0);
      rawRoot.scale.multiplyScalar(finalScale);
      rawRoot.updateMatrixWorld(true);

      // Recompute exact Box3 AFTER scale + rotation so bottom is guaranteed grounded at Y = 0
      const box = new THREE.Box3().setFromObject(rawRoot);
      const center = new THREE.Vector3();
      box.getCenter(center);

      const wrapper = new THREE.Group();
      rawRoot.position.set(
        rawRoot.position.x - center.x,
        rawRoot.position.y - box.min.y + (cfg.yOffset ?? 0),
        rawRoot.position.z - center.z
      );
      wrapper.add(rawRoot);

      console.log(`[GLB Loaded] ${key} (${cfg.url}) | anims: ${(gltf.animations || []).length}`);
      this._cache.set(key, { scene: wrapper, animations: gltf.animations || [] });
      return {
        object: SkeletonUtils.clone(wrapper),
        isExternal: true,
        animations: gltf.animations || [],
      };
    } catch (err) {
      console.error('[GLB Load Exception]', key, cfg.url, err);
      this._cache.set(key, null);
      return { object: fallbackFactory(), isExternal: false, animations: [] };
    }
  }

  /**
   * Load only AnimationClips from a companion animated GLB (e.g. student_player_run.glb)
   * without instantiating its mesh. Returns [] quietly if the file is missing.
   */
  async tryLoadClips(key) {
    const cfg = MODEL_CONFIG[key];
    if (!cfg) return [];
    try {
      const res = await fetch(cfg.url, { method: 'HEAD' });
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || contentType.includes('text/html')) return [];
      const gltf = await new Promise((resolve, reject) => {
        this.gltfLoader.load(cfg.url, resolve, undefined, (err) => {
          console.error('[GLB Clip Load Failed]', key, cfg.url, err);
          reject(err);
        });
      });
      console.log(`[GLB Loaded] ${key} (clips: ${(gltf.animations || []).length})`);
      return gltf.animations || [];
    } catch (err) {
      console.error('[GLB Clip Exception]', key, cfg.url, err);
      return [];
    }
  }
}
