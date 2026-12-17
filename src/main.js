import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createMaterialLibrary } from './materials.js';
import { CampusModelLoader } from './modelLoader.js';
import { createCampusScene } from './scene.js';
import { buildCampusGF } from './campusGF.js';
import { buildCampus1F } from './campus1F.js';
import { CampusPlayerController } from './player.js';
import { CampusUI } from './ui.js';
import { CampusNPCManager } from './npcManager.js';
import { SchoolScheduleManager } from './schoolSchedule.js';
import { VirtualJoystick } from './joystick.js';
import { CampusGameState } from './gameState.js';
import { CampusElevatorSystem } from './elevator.js';
import { CampusPassportSystem } from './passport.js';
import { CampusQuestManager } from './questManager.js';
import { CampusAccessorySystem } from './accessories.js';
import { CampusMiniGames } from './miniGames.js';
import { CampusTrafficSystem } from './trafficSystem.js';
import { CampusWeatherSystem } from './weatherSystem.js';
import { CampusMiniMap } from './minimap.js';
import { CampusNPCDialogue } from './npcDialogue.js';
import { CampusVoiceManager } from './voiceManager.js';
import { CampusInteractiveProps } from './interactiveProps.js';
import { CampusFlagCeremony } from './flagCeremony.js';
import { CampusCozyAtmosphere } from './cozyAtmosphere.js';
import { CampusNPCVignettes } from './npcVignettes.js';
import { CampusChatRoom } from './chatRoom.js';

function showErrorBanner(msg) {
  const banner = document.getElementById('error-banner');
  const textEl = document.getElementById('error-banner-text');
  if (!banner || !textEl) return;
  textEl.textContent = `⚠️ ${msg}`;
  banner.classList.remove('hidden');
}

document.getElementById('error-banner-close')?.addEventListener('click', () => {
  document.getElementById('error-banner')?.classList.add('hidden');
});

window.addEventListener('error', (e) => {
  showErrorBanner(e.message || '發生未知腳本錯誤');
});
window.addEventListener('unhandledrejection', (e) => {
  const reason = e.reason?.message || String(e.reason || '非同步載入失敗');
  showErrorBanner(reason);
});

function setProgress(pct, text) {
  const bar = document.getElementById('loader-bar');
  const status = document.getElementById('loader-status');
  if (bar) bar.style.width = `${pct}%`;
  if (status) status.textContent = text;
}

async function bootstrap() {
  const container = document.getElementById('canvas-container');
  const modelLoader = new CampusModelLoader();

  setProgress(18, '初始化超真實感日光與 HDRI 反射環境...');
  const { scene, camera, renderer, sunLight, skyDome, setQualityMode, getQualityMode } =
    await createCampusScene(container, modelLoader);

  setProgress(38, '生成建築 PBR 材質與紋理...');
  const mats = createMaterialLibrary();

  setProgress(58, '建構地下層 G/F（正門門樓、東南足球場、西面迴旋處、東北中庭）...');
  const { gfGroup, upperGroup, walkableMeshes: gfWalkable } = await buildCampusGF(mats, modelLoader);
  scene.add(gfGroup);
  scene.add(upperGroup);

  setProgress(76, '建構一樓 1/F（Grade 1–6 六間課室 192 位學生、中庭環形走廊與圖書館）...');
  const { f1Group, walkableMeshes: f1Walkable, classroomsSystem } = await buildCampus1F(
    mats,
    modelLoader,
    upperGroup
  );
  scene.add(f1Group);

  // Performance Optimization:
  // 1) Disable shadow-map pass on tiny non-structural meshes (< 3.5m^3)
  // 2) Batch static non-walkable architectural/tree/fence meshes by material via mergeGeometries
  //    (preserves shared seasonal materials & all walkable raycast targets, slashes ~900+ Draw Calls!)
  const tmpBox = new THREE.Box3();
  const tmpSize = new THREE.Vector3();
  for (const grp of [gfGroup, f1Group, upperGroup]) {
    grp.traverse((obj) => {
      if (obj.isMesh && obj.castShadow && !obj.isInstancedMesh && !obj.isSkinnedMesh) {
        obj.geometry.computeBoundingBox();
        if (obj.geometry.boundingBox) {
          tmpBox.copy(obj.geometry.boundingBox);
          tmpBox.getSize(tmpSize);
          const vol = tmpSize.x * tmpSize.y * tmpSize.z * Math.abs(obj.scale.x * obj.scale.y * obj.scale.z);
          if (vol < 3.5) obj.castShadow = false;
        }
      }
    });
  }

  const walkableSet = new Set([...gfWalkable, ...f1Walkable]);
  const batchStaticGroup = (rootGroup) => {
    rootGroup.updateMatrixWorld(true);
    const buckets = new Map();
    const toRemove = [];
    rootGroup.traverse((obj) => {
      if (
        !obj.isMesh ||
        obj.isInstancedMesh ||
        obj.isSkinnedMesh ||
        walkableSet.has(obj) ||
        obj.userData?.walkableFloor ||
        Array.isArray(obj.material) ||
        !obj.geometry?.attributes?.position
      ) {
        return;
      }
      const hasUV = !!obj.geometry.attributes.uv;
      const key = `${obj.material.uuid}_${obj.castShadow ? 1 : 0}_${obj.receiveShadow ? 1 : 0}_${hasUV ? 1 : 0}`;
      if (!buckets.has(key)) {
        buckets.set(key, { mat: obj.material, cast: obj.castShadow, receive: obj.receiveShadow, geos: [] });
      }
      let g = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
      g.applyMatrix4(obj.matrixWorld);
      if (!g.attributes.normal) g.computeVertexNormals();
      // Keep only position, normal (+ uv if bucket has uv) so mergeGeometries never mismatches attributes
      for (const attr of Object.keys(g.attributes)) {
        if (attr !== 'position' && attr !== 'normal' && !(hasUV && attr === 'uv')) {
          g.deleteAttribute(attr);
        }
      }
      buckets.get(key).geos.push(g);
      toRemove.push(obj);
    });

    for (const b of buckets.values()) {
      if (b.geos.length < 2) {
        b.geos.forEach((g) => g.dispose());
        continue;
      }
      const merged = mergeGeometries(b.geos, false);
      b.geos.forEach((g) => g.dispose());
      if (merged) {
        const m = new THREE.Mesh(merged, b.mat);
        m.castShadow = b.cast;
        m.receiveShadow = b.receive;
        rootGroup.add(m);
      }
    }
    // Remove only meshes whose bucket actually merged (>= 2)
    for (const obj of toRemove) {
      const hasUV = !!obj.geometry.attributes.uv;
      const key = `${obj.material.uuid}_${obj.castShadow ? 1 : 0}_${obj.receiveShadow ? 1 : 0}_${hasUV ? 1 : 0}`;
      if ((buckets.get(key)?.geos.length || 0) >= 2 && obj.parent) {
        obj.parent.remove(obj);
      }
    }
  };
  batchStaticGroup(gfGroup);
  batchStaticGroup(upperGroup);

  setProgress(88, '載入主角與全校 37 位自由行走 AI 師生...');
  const walkableMeshes = [...gfWalkable, ...f1Walkable];
  const playerController = new CampusPlayerController({
    scene,
    camera,
    domElement: renderer.domElement,
    modelLoader,
    walkableMeshes,
  });
  if (classroomsSystem?.interactiveSeats?.length) {
    playerController.registerInteractiveSeats(classroomsSystem.interactiveSeats);
  }

  // Load previously saved character preference from localStorage (defaults to girl formal G3 standard)
  let savedProfile = { gender: 'girl', uniform: 'formal', grade: 3, build: 'standard', name: '' };
  try {
    const raw = localStorage.getItem('wkf_player_profile');
    if (raw) savedProfile = { ...savedProfile, ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  await playerController.initModel(
    savedProfile.gender,
    savedProfile.uniform,
    savedProfile.grade ?? 3,
    savedProfile.build ?? 'standard'
  );

  const npcManager = new CampusNPCManager(scene);
  await npcManager.init();
  classroomsSystem?.attachCachedTeacherGLBs?.(npcManager);
  classroomsSystem?.attachRealSeatedStudents?.(npcManager);
  if (savedProfile.name) npcManager.setPlayerName(savedProfile.name);

  // Phase 4 & 5: Realistic Road Traffic Fleet (Private Cars, Red Taxi & School Buses) + 10-Weather / 4-Season Ecosystem
  let scheduleManager = null;
  let flagCeremony = null;
  const trafficSystem = new CampusTrafficSystem({
    gfGroup,
    playerController,
    npcManager,
    isMutedFn: () => !!scheduleManager?.muted,
  });
  const weatherSystem = new CampusWeatherSystem({
    scene,
    sunLight,
    skyDome,
    mats,
    isMutedFn: () => !!scheduleManager?.muted,
    onWeatherChange: (weatherId) => {
      npcManager.setWeather(weatherId);
    },
    onSeasonChange: (seasonId) => {
      npcManager.setSeason(seasonId);
    },
  });

  // Living Campus Schedule Manager (MORNING / CLASS / RECESS / DISMISSAL + Web Audio Bell)
  scheduleManager = new SchoolScheduleManager({
    sunLight,
    renderer,
    onPeriodChange: (periodId) => {
      classroomsSystem?.setSchedulePeriod(periodId);
      npcManager.setSchedulePeriod(periodId);
      trafficSystem.setSchedulePeriod(periodId);
      flagCeremony?.setSchedulePeriod(periodId);
      if (periodId !== 'ASSEMBLY' && (weatherSystem.currentMode.id === 'RAIN' || weatherSystem.currentMode.id === 'STORM')) {
        npcManager.setWeather(weatherSystem.currentMode.id);
      }
    },
  });

  // Click-to-Inspect NPC Mini Status Card
  const npcCardEl = document.getElementById('npc-status-card');
  const npcMetaEl = document.getElementById('npc-card-meta');
  const npcTitleEl = document.getElementById('npc-card-title');
  const npcDescEl = document.getElementById('npc-card-desc');
  document.getElementById('npc-card-close')?.addEventListener('click', () => {
    npcCardEl?.classList.add('hidden');
  });

  let npcDialogue = null;
  let interactiveProps = null;
  const inspectRaycaster = new THREE.Raycaster();
  let inspectDown = { x: 0, y: 0 };
  renderer.domElement.addEventListener('pointerdown', (e) => {
    inspectDown = { x: e.clientX, y: e.clientY };
  });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - inspectDown.x, e.clientY - inspectDown.y) >= 6) return;
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    inspectRaycaster.setFromCamera(ndc, camera);
    const tappedNpc = npcManager.pickNPCRecord(inspectRaycaster);
    if (tappedNpc && npcDialogue) {
      npcDialogue.handleDirectTapNPC(tappedNpc);
    } else if (interactiveProps && interactiveProps.handleDirectTap(inspectRaycaster, playerController.playerGroup.position)) {
      // Triggered an interactive 3D campus prop directly!
    } else {
      const info = npcManager.pickNPC(inspectRaycaster);
      if (info && npcCardEl) {
        npcMetaEl.textContent = `${info.floorLabel} · ${info.roleLabel}`;
        npcTitleEl.textContent = info.title;
        npcDescEl.textContent = info.activityDesc;
        npcCardEl.classList.remove('hidden');
      }
    }
  });

  // 360° Analog Virtual Joystick (Mouse & Multi-Touch)
  const virtualJoystick = new VirtualJoystick({
    zoneEl: document.getElementById('joystick-zone'),
    baseEl: document.getElementById('joystick-base'),
    knobEl: document.getElementById('joystick-knob'),
    deadzone: 0.12,
    onChange: (x, y, magnitude) => {
      playerController.setJoystick(x, y, magnitude);
    },
  });

  // Phase 1: Shared Game State (⭐ Stars, Stamps, Dynamic Interact Button) & Rideable Elevators L1/L2
  const gameState = new CampusGameState();
  let ui = null;
  const elevatorSystem = new CampusElevatorSystem({
    gfGroup,
    f1Group,
    playerController,
    gameState,
    onEnsureFloorVisible: (floorKey) => {
      if (floorKey === '1F' && !f1Group.visible) {
        ui?.setFloorMode('both');
      }
    },
  });

  // Phase 2: 8-Landmark Stamp Passport, NPC Helper Quests & Star Accessories Shop
  const passportSystem = new CampusPassportSystem({
    scene,
    gfGroup,
    f1Group,
    gameState,
    getPlayerName: () => npcManager.playerName || '',
  });

  const questManager = new CampusQuestManager({
    scene,
    npcManager,
    playerController,
    gameState,
  });

  const accessorySystem = new CampusAccessorySystem({
    scene,
    playerController,
    gameState,
  });

  // Cantonese Web Speech API Voice Manager (synced with global mute button)
  const voiceManager = new CampusVoiceManager({
    isGlobalMutedFn: () => !!scheduleManager?.muted,
  });
  document.getElementById('btn-schedule-mute')?.addEventListener('click', () => {
    setTimeout(() => {
      if (scheduleManager?.muted) voiceManager.stop();
    }, 0);
  });

  // Phase 3: 4 Zone-Specific Mini-Games (Soccer Penalty, Grade 1-6 Quiz, Piano, Library Riddles)
  const miniGames = new CampusMiniGames({
    scene,
    gfGroup,
    f1Group,
    playerController,
    gameState,
    voiceManager,
  });

  // RPG-Style NPC Dialogue & Deep Interaction System
  npcDialogue = new CampusNPCDialogue({
    scene,
    npcManager,
    playerController,
    gameState,
    scheduleManager,
    weatherSystem,
    questManager,
    voiceManager,
    isMutedFn: () => !!scheduleManager?.muted,
  });

  // 8 Interactive Animated, Musical & Bilingual Campus Props
  interactiveProps = new CampusInteractiveProps({
    scene,
    gfGroup,
    f1Group,
    playerController,
    gameState,
    voiceManager,
    isMutedFn: () => !!scheduleManager?.muted,
  });

  // Daily 08:05 Whole-School Flag-Raising Ceremony System
  flagCeremony = new CampusFlagCeremony({
    gfGroup,
    camera,
    playerController,
    npcManager,
    gameState,
    voiceManager,
    weatherSystem,
    scheduleManager,
    isMutedFn: () => !!scheduleManager?.muted,
  });

  // Cozy Sunlight Atmosphere (Butterflies, Sunbeam Dust & Distant Birdsong) + 10 NPC Vignettes Director
  const cozyAtmosphere = new CampusCozyAtmosphere({
    scene,
    gfGroup,
    weatherSystem,
    voiceManager,
    flagCeremony,
    isMutedFn: () => !!scheduleManager?.muted,
  });

  const npcVignettes = new CampusNPCVignettes({
    gfGroup,
    f1Group,
    npcManager,
  });

  // Phase 5: RPG-Style Translucent Mini Site Map (2D Canvas, 0 extra WebGL Draw Calls)
  const miniMap = new CampusMiniMap({
    playerController,
    npcManager,
    passportSystem,
    questManager,
    trafficSystem,
    gameState,
    flagCeremony,
  });

  ui = new CampusUI({
    scene,
    camera,
    renderer,
    playerController,
    gfGroup,
    f1Group,
    upperGroup,
    npcManager,
    virtualJoystick,
    gameState,
    elevatorSystem,
    questManager,
    miniGames,
    npcDialogue,
    voiceManager,
    interactiveProps,
    flagCeremony,
    npcVignettes,
  });

  // Real-Time Campus Chat Room (Firebase RTDB: Text + Voice Messages)
  const chatRoom = new CampusChatRoom({
    playerController,
    voiceManager,
    isMutedFn: () => !!scheduleManager?.muted,
    getZoneLabelFn: () => {
      const floor = document.getElementById('current-floor-badge')?.textContent?.trim() || '';
      const zone = document.getElementById('current-zone-label')?.textContent?.trim() || '';
      return zone ? `${floor} ${zone}`.trim() : floor;
    },
  });
  window.addEventListener('wkf:profile-updated', (e) => {
    chatRoom.syncProfile(e.detail);
  });

  // Quality Mode Toggle Button (✨ 寫實標準 [Mobile Default] / 🌟 電影高清 [Desktop Default])
  const btnQuality = document.getElementById('btn-quality-mode');
  if (btnQuality) {
    const syncQualityBtn = () => {
      const mode = getQualityMode();
      btnQuality.textContent = mode === 'cinema' ? '🌟 電影高清' : '✨ 寫實標準';
      btnQuality.classList.toggle('active', mode === 'cinema');
    };
    syncQualityBtn();
    btnQuality.addEventListener('click', (e) => {
      e.stopPropagation();
      const next = getQualityMode() === 'cinema' ? 'standard' : 'cinema';
      setQualityMode(next);
      syncQualityBtn();
    });
  }

  setProgress(100, '準備完成！歡迎進入王錦輝中小學 3D 校園');
  const loadingScreen = document.getElementById('loading-screen');
  setTimeout(() => {
    loadingScreen?.classList.add('fade-out');
    // Show kid-friendly Character Select Modal right after loading completes
    ui.openCharacterSelect?.();
  }, 300);

  // Performance Monitor HUD (Toggle visibility with 'P' key)
  const perfHud = document.getElementById('perf-hud');
  const perfFpsEl = document.getElementById('perf-fps');
  const perfCallsEl = document.getElementById('perf-calls');
  const perfTrisEl = document.getElementById('perf-tris');
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.code === 'KeyP' && !e.repeat && perfHud) {
      perfHud.classList.toggle('hidden');
    }
  });

  // Main Animation Loop
  const clock = new THREE.Clock();
  let loggedTelemetry = false;
  let frameCount = 0;
  let perfAccum = 0;

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.getElapsedTime();

    scheduleManager.update(dt);
    elevatorSystem.update(dt);
    playerController.update(dt, elapsed);
    passportSystem.update(dt, elapsed, playerController.playerGroup.position);
    questManager.update(dt, elapsed, camera, playerController.playerGroup.position);
    accessorySystem.update(dt, elapsed);
    miniGames.update(dt);
    trafficSystem.update(dt, elapsed);
    weatherSystem.update(dt, camera);
    cozyAtmosphere.update(dt, elapsed);
    npcVignettes.update(dt, elapsed);
    npcDialogue.update(dt, elapsed);
    interactiveProps.update(dt, elapsed, playerController.playerGroup.position);
    flagCeremony.update(dt, elapsed);
    miniMap.update(performance.now());
    classroomsSystem?.update(playerController.playerGroup.position, elapsed, camera);
    npcManager.update(dt, elapsed, camera, playerController.playerGroup.position, playerController.cameraMode);
    ui.update(elapsed);

    renderer.render(scene, camera);

    // Update Lightweight Performance HUD every 0.35s
    frameCount += 1;
    perfAccum += dt;
    if (perfAccum >= 0.35) {
      const fps = Math.round(frameCount / perfAccum);
      const { calls, triangles } = renderer.info.render;
      if (perfFpsEl) perfFpsEl.textContent = String(fps);
      if (perfCallsEl) perfCallsEl.textContent = String(calls);
      if (perfTrisEl) perfTrisEl.textContent = `${(triangles / 1000).toFixed(1)}k`;
      frameCount = 0;
      perfAccum = 0;
    }

    if (!loggedTelemetry && classroomsSystem) {
      loggedTelemetry = true;
      const { calls, triangles } = renderer.info.render;
      const s = classroomsSystem.stats;
      console.log('📊 [WKF 3D Campus 效能與課室驗收統計]');
      console.log(`   • Draw Calls: ${calls} | Triangles: ${triangles.toLocaleString()}`);
      console.log(
        `   • 課室數量: ${s.classrooms} 間 (Grade 1–6) | 書桌椅總數: ${s.totalDesks} 套 (InstancedMesh)`
      );
      console.log(
        `   • 學生總人數: ${s.totalStudents} 人 (${s.boys} 男 / ${s.girls} 女，每班嚴格 16 男 16 女)`
      );
      console.table(s.tableRows);
    }
  }
  animate();
}

bootstrap().catch((err) => {
  console.error('Campus 3D initialization error:', err);
  setProgress(100, `初始化失敗：${err.message}`);
});
