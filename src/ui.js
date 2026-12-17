import * as THREE from 'three';
import { HOTSPOTS, TELEPORT_POINTS, getZoneName } from './campusConfig.js';
import { GRADE_HEIGHT_SPECS, PLAYER_BUILD_SPECS, clampGrade, normalizeBuildId } from './heightScale.js';

/**
 * Manages all HUD controls, Teleport Menu, Floor Visibility, Glowing 3D Hotspots,
 * Info Cards, and Native Mobile Virtual Joystick.
 */
export class CampusUI {
  constructor({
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
  }) {
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
    this.player = playerController;
    this.gfGroup = gfGroup;
    this.f1Group = f1Group;
    this.upperGroup = upperGroup;
    this.npcManager = npcManager;
    this.virtualJoystick = virtualJoystick;
    this.gameState = gameState;
    this.elevatorSystem = elevatorSystem;
    this.questManager = questManager;
    this.miniGames = miniGames;
    this.npcDialogue = npcDialogue;
    this.voice = voiceManager;
    this.interactiveProps = interactiveProps;
    this.flagCeremony = flagCeremony;
    this.npcVignettes = npcVignettes;

    this.hotspotMeshes = [];
    this.activeHotspotId = null;
    this.dismissedHotspotId = null;

    // DOM Elements
    this.floorBadgeEl = document.getElementById('current-floor-badge');
    this.zoneLabelEl = document.getElementById('current-zone-label');
    this.infoCardEl = document.getElementById('info-card');
    this.infoFloorEl = document.getElementById('info-card-floor');
    this.infoTitleEl = document.getElementById('info-card-title');
    this.infoDescEl = document.getElementById('info-card-desc');
    this.infoFactsEl = document.getElementById('info-card-facts');
    this.hotspotPillEl = document.getElementById('hotspot-pill');
    this.hotspotPillTextEl = document.getElementById('hotspot-pill-text');

    // Unified Mutually Exclusive Panel Manager (ensures only 1 overlay panel is ever open!)
    this.panelManager = this._initPanelManager();

    this._buildTeleportMenu();
    this._bindTimeWeatherPanel();
    this._bindBottomDock();
    this._bindCharacterSelectModal();
    this._bindInfoCard();
    this._bindQuickActions();
    this._bindPhotoMode();
    this._create3DHotspots();
    this._setupVirtualJoystick();
  }

  _initPanelManager() {
    const registry = new Map();
    const mgr = {
      activePanel: null,
      register(id, closeFn) {
        registry.set(id, closeFn);
      },
      open(id) {
        for (const [otherId, closeFn] of registry.entries()) {
          if (otherId !== id) {
            try {
              closeFn();
            } catch {
              // ignore
            }
          }
        }
        this.activePanel = id;
      },
      close(id) {
        const fn = registry.get(id);
        if (fn) fn();
        if (this.activePanel === id) this.activePanel = null;
      },
      closeAll() {
        for (const closeFn of registry.values()) {
          try {
            closeFn();
          } catch {
            // ignore
          }
        }
        this.activePanel = null;
      },
    };
    window.__wkfPanelManager = mgr;
    return mgr;
  }

  _bindTimeWeatherPanel() {
    const pillBtn = document.getElementById('btn-time-weather-pill');
    const backdrop = document.getElementById('time-weather-backdrop');
    const closeBtn = document.getElementById('tw-panel-close');
    if (!pillBtn || !backdrop) return;

    const closeTW = () => backdrop.classList.add('hidden');
    this.panelManager.register('timeWeather', closeTW);

    pillBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    pillBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = backdrop.classList.contains('hidden');
      if (willOpen) {
        this.panelManager.open('timeWeather');
        backdrop.classList.remove('hidden');
      } else {
        this.panelManager.close('timeWeather');
      }
    });

    closeBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.panelManager.close('timeWeather');
    });
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.panelManager.close('timeWeather');
    });
  }

  _bindQuickActions() {
    const btnWave = document.getElementById('btn-action-wave');
    const btnJump = document.getElementById('btn-action-jump');
    const btnSit = document.getElementById('btn-action-sit');
    this.btnSitEl = btnSit;

    const stopDown = (e) => e.stopPropagation();

    if (btnWave) {
      btnWave.addEventListener('pointerdown', stopDown);
      btnWave.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.player.triggerWave()) {
          const replied = this.npcManager?.respondToPlayerWave(this.player.playerGroup.position) || 0;
          this.npcVignettes?.respondToPlayerWave(this.player.playerGroup.position);
          if (replied > 0) {
            this.gameState?.collectStamp('polite_greeting');
          }
        }
      });
    }

    if (btnJump) {
      btnJump.addEventListener('pointerdown', stopDown);
      btnJump.addEventListener('click', (e) => {
        e.stopPropagation();
        this.player.triggerJump();
      });
    }

    if (btnSit) {
      btnSit.addEventListener('pointerdown', stopDown);
      btnSit.addEventListener('click', (e) => {
        e.stopPropagation();
        this.player.toggleSit();
      });
    }
  }

  _playShutterSound() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!this._shutterCtx) this._shutterCtx = new AudioCtx();
      if (this._shutterCtx.state === 'suspended') this._shutterCtx.resume().catch(() => {});
      const ctx = this._shutterCtx;
      const now = ctx.currentTime;

      // Crisp short mechanical shutter click (filtered white noise burst)
      const bufferSize = Math.floor(ctx.sampleRate * 0.065);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1800, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);
    } catch {
      // Ignore audio errors on mobile
    }
  }

  _bindPhotoMode() {
    const btnOpen = document.getElementById('btn-photo-mode');
    const photoBar = document.getElementById('photo-mode-bar');
    const btnExit = document.getElementById('btn-photo-exit');
    const btnShutter = document.getElementById('btn-photo-shutter');
    const flashEl = document.getElementById('photo-flash-overlay');

    if (!btnOpen || !photoBar) return;

    const enterPhotoMode = () => {
      this.panelManager?.closeAll();
      document.body.classList.add('photo-mode');
      photoBar.classList.remove('hidden');
    };

    const exitPhotoMode = () => {
      document.body.classList.remove('photo-mode');
      photoBar.classList.add('hidden');
    };

    btnOpen.addEventListener('click', (e) => {
      e.stopPropagation();
      enterPhotoMode();
    });
    document.getElementById('btn-photo-mode-top')?.addEventListener('click', (e) => {
      e.stopPropagation();
      enterPhotoMode();
    });

    btnExit?.addEventListener('pointerdown', (e) => e.stopPropagation());
    btnExit?.addEventListener('click', (e) => {
      e.stopPropagation();
      exitPhotoMode();
    });

    btnShutter?.addEventListener('pointerdown', (e) => e.stopPropagation());
    btnShutter?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._playShutterSound();

      // White shutter flash animation
      if (flashEl) {
        flashEl.classList.add('flash');
        requestAnimationFrame(() => {
          requestAnimationFrame(() => flashEl.classList.remove('flash'));
        });
      }

      // Immediately render current frame before capture to guarantee non-black PNG!
      if (this.renderer && this.scene && this.camera) {
        try {
          this.renderer.render(this.scene, this.camera);
          const glCanvas = this.renderer.domElement;
          const out = document.createElement('canvas');
          out.width = glCanvas.width;
          out.height = glCanvas.height;
          const ctx = out.getContext('2d');
          ctx.drawImage(glCanvas, 0, 0);

          // Stamp clean watermark in bottom-right corner
          const fontSize = Math.max(16, Math.round(out.width * 0.019));
          ctx.font = `700 ${fontSize}px "Noto Sans TC", system-ui, sans-serif`;
          const text = 'HKBUAS WKF 3D 校園留念';
          const padX = Math.round(fontSize * 0.75);
          const padY = Math.round(fontSize * 0.45);
          const metrics = ctx.measureText(text);
          const boxW = metrics.width + padX * 2;
          const boxH = fontSize + padY * 2;
          const margin = Math.round(out.width * 0.022);
          const bx = out.width - boxW - margin;
          const by = out.height - boxH - margin;

          ctx.fillStyle = 'rgba(15, 23, 42, 0.58)';
          ctx.beginPath();
          ctx.roundRect(bx, by, boxW, boxH, Math.round(boxH / 2));
          ctx.fill();

          ctx.fillStyle = '#ffffff';
          ctx.textBaseline = 'middle';
          ctx.fillText(text, bx + padX, by + boxH / 2 + 1);

          const triggerDownload = (href, revokeLater = false) => {
            const a = document.createElement('a');
            a.href = href;
            a.download = 'wkf-campus-photo.png';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            if (revokeLater) setTimeout(() => URL.revokeObjectURL(href), 4000);
          };

          if (out.toBlob) {
            out.toBlob((blob) => {
              if (!blob) return;
              const url = URL.createObjectURL(blob);
              triggerDownload(url, true);
            }, 'image/png');
          } else {
            triggerDownload(out.toDataURL('image/png'), false);
          }

          this.gameState?.collectStamp('first_campus_photo');
        } catch (err) {
          console.error('[PhotoMode Capture Failed]', err);
        }
      }
    });

    // ESC exits photo mode on desktop
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && document.body.classList.contains('photo-mode')) {
        exitPhotoMode();
      }
    });
  }

  _bindCharacterSelectModal() {
    const modal = document.getElementById('char-select-modal');
    const switchBtn = document.getElementById('btn-switch-char');
    const startBtn = document.getElementById('btn-start-campus');
    const nameInput = document.getElementById('player-name-input');
    const charCards = Array.from(document.querySelectorAll('.char-card'));
    const uniformBtns = Array.from(document.querySelectorAll('.uniform-btn'));
    const gradeBtns = Array.from(document.querySelectorAll('.grade-btn'));
    const buildBtns = Array.from(document.querySelectorAll('.build-btn'));
    const gradeHintEl = document.getElementById('grade-height-hint');
    const previewBoy = document.getElementById('preview-boy');
    const previewGirl = document.getElementById('preview-girl');
    const subBoy = document.getElementById('sub-boy');
    const subGirl = document.getElementById('sub-girl');

    if (!modal) return;

    // Load last saved profile from localStorage
    let saved = { gender: 'girl', uniform: 'formal', grade: 3, build: 'standard', name: '' };
    try {
      const raw = localStorage.getItem('wkf_player_profile');
      if (raw) saved = { ...saved, ...JSON.parse(raw) };
    } catch {
      // ignore storage errors
    }

    let selectedGender = saved.gender === 'boy' ? 'boy' : 'girl';
    let selectedUniform = saved.uniform === 'pe' ? 'pe' : 'formal';
    let selectedGrade = clampGrade(saved.grade ?? 3);
    let selectedBuild = normalizeBuildId(saved.build ?? 'standard');
    if (nameInput && saved.name) nameInput.value = saved.name;

    const syncModalUI = () => {
      charCards.forEach((c) => c.classList.toggle('active', c.dataset.gender === selectedGender));
      uniformBtns.forEach((b) => b.classList.toggle('active', b.dataset.uniform === selectedUniform));
      gradeBtns.forEach((b) => b.classList.toggle('active', Number(b.dataset.grade) === selectedGrade));
      buildBtns.forEach((b) => b.classList.toggle('active', b.dataset.build === selectedBuild));
      if (gradeHintEl) {
        const spec = GRADE_HEIGHT_SPECS[selectedGrade];
        const bSpec = PLAYER_BUILD_SPECS[selectedBuild];
        gradeHintEl.textContent = `${spec.zh} · ${spec.base.toFixed(2)}m · ${bSpec.label}`;
      }

      const isPE = selectedUniform === 'pe';
      previewBoy?.classList.toggle('pe-mode', isPE);
      previewGirl?.classList.toggle('pe-mode', isPE);
      if (subBoy) {
        subBoy.textContent = isPE ? '紫色運動服（深藍短褲・白波鞋）' : '正式校服（白恤衫・橙紋領帶）';
      }
      if (subGirl) {
        subGirl.textContent = isPE ? '紫色運動服（深藍短褲・白波鞋）' : '正式校服（藍綠格仔裙・蝴蝶結）';
      }
    };
    syncModalUI();

    for (const card of charCards) {
      card.addEventListener('click', () => {
        selectedGender = card.dataset.gender;
        syncModalUI();
      });
    }
    for (const btn of uniformBtns) {
      btn.addEventListener('click', () => {
        selectedUniform = btn.dataset.uniform;
        syncModalUI();
      });
    }
    for (const btn of gradeBtns) {
      btn.addEventListener('click', () => {
        selectedGrade = clampGrade(btn.dataset.grade);
        syncModalUI();
      });
    }
    for (const btn of buildBtns) {
      btn.addEventListener('click', () => {
        selectedBuild = normalizeBuildId(btn.dataset.build);
        syncModalUI();
      });
    }

    const applyAndClose = async () => {
      this.voice?.unlock();
      const playerName = (nameInput?.value || '').trim();
      try {
        localStorage.setItem(
          'wkf_player_profile',
          JSON.stringify({
            gender: selectedGender,
            uniform: selectedUniform,
            grade: selectedGrade,
            build: selectedBuild,
            name: playerName,
          })
        );
      } catch {
        // ignore
      }
      modal.classList.add('hidden');
      await this.player.switchPlayerCharacter(selectedGender, selectedUniform, selectedGrade, selectedBuild);
      if (this.npcManager) {
        this.npcManager.setPlayerName(playerName);
      }
      window.dispatchEvent(
        new CustomEvent('wkf:profile-updated', {
          detail: {
            gender: selectedGender,
            uniform: selectedUniform,
            grade: selectedGrade,
            build: selectedBuild,
            name: playerName,
          },
        })
      );
    };

    startBtn?.addEventListener('click', applyAndClose);

    // Bottom dock & top-row "🔄" buttons open Character Select modal for in-place seamless swap
    const openCharModal = () => {
      this.panelManager?.closeAll();
      syncModalUI();
      modal.classList.remove('hidden');
    };
    switchBtn?.addEventListener('click', openCharModal);
    document.getElementById('btn-switch-char-top')?.addEventListener('click', (e) => {
      e.stopPropagation();
      openCharModal();
    });

    this.openCharacterSelect = () => {
      syncModalUI();
      modal.classList.remove('hidden');
    };
  }

  _buildTeleportMenu() {
    const gfList = document.getElementById('nav-gf-list');
    const f1List = document.getElementById('nav-1f-list');
    const toggleBtn = document.getElementById('nav-toggle-btn');
    const navBackdrop = document.getElementById('nav-backdrop');
    const navCloseBtn = document.getElementById('nav-close-btn');

    const closeNav = () => {
      navBackdrop?.classList.add('hidden');
      toggleBtn?.setAttribute('aria-expanded', 'false');
    };
    this.panelManager.register('nav', closeNav);
    closeNav(); // Always collapsed on startup on both mobile & desktop!

    toggleBtn?.addEventListener('pointerdown', (e) => e.stopPropagation());
    toggleBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = navBackdrop?.classList.contains('hidden');
      if (willOpen) {
        this.panelManager.open('nav');
        navBackdrop?.classList.remove('hidden');
        toggleBtn.setAttribute('aria-expanded', 'true');
      } else {
        this.panelManager.close('nav');
      }
    });

    navCloseBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.panelManager.close('nav');
    });
    navBackdrop?.addEventListener('click', (e) => {
      if (e.target === navBackdrop) this.panelManager.close('nav');
    });

    for (const pt of TELEPORT_POINTS) {
      const btn = document.createElement('button');
      btn.className = 'nav-item-btn';
      btn.textContent = pt.name;
      btn.addEventListener('click', () => {
        // Ensure target floor is visible if user was hiding it
        if (pt.floor === '1F' && !this.f1Group.visible) {
          this.setFloorMode('both');
        }
        this.player.teleportTo(pt.pos, pt.lookAt);
        // Auto-collapse menu after selecting any teleport point!
        this.panelManager.close('nav');
      });
      if (pt.floor === 'GF') gfList.appendChild(btn);
      else f1List.appendChild(btn);
    }
  }

  _bindBottomDock() {
    const btnFollow = document.getElementById('btn-cam-follow');
    const btnOverview = document.getElementById('btn-cam-overview');

    btnFollow.addEventListener('click', () => {
      this.player.setCameraMode('follow');
      btnFollow.classList.add('active');
      btnOverview.classList.remove('active');
    });

    btnOverview.addEventListener('click', () => {
      this.player.setCameraMode('overview');
      btnOverview.classList.add('active');
      btnFollow.classList.remove('active');
    });

    const floorBtns = [
      document.getElementById('btn-floor-both'),
      document.getElementById('btn-floor-gf'),
      document.getElementById('btn-floor-1f'),
    ];
    for (const btn of floorBtns) {
      btn.addEventListener('click', () => {
        this.setFloorMode(btn.dataset.mode);
      });
    }

    // Toggle Roaming Campus NPCs button
    const btnNpcs = document.getElementById('btn-toggle-npcs');
    if (btnNpcs && this.npcManager) {
      let showNpcs = true;
      btnNpcs.addEventListener('click', () => {
        showNpcs = !showNpcs;
        this.npcManager.setVisible(showNpcs);
        btnNpcs.classList.toggle('active', showNpcs);
      });
    }

    // Toggle 360° Virtual Joystick button ("🕹️ 方向桿")
    const btnJoy = document.getElementById('btn-toggle-joystick');
    if (btnJoy && this.virtualJoystick) {
      let showJoy = true;
      btnJoy.addEventListener('click', () => {
        showJoy = !showJoy;
        this.virtualJoystick.setVisible(showJoy);
        btnJoy.classList.toggle('active', showJoy);
      });
    }

    // Controls help toggle
    const hintEl = document.getElementById('controls-hint');
    const helpBtn = document.getElementById('btn-help');
    const closeHintBtn = document.getElementById('btn-close-hint');
    helpBtn.addEventListener('click', () => hintEl.classList.toggle('hidden'));
    closeHintBtn.addEventListener('click', () => hintEl.classList.add('hidden'));
  }

  setFloorMode(mode) {
    const floorBtns = document.querySelectorAll('#bottom-dock [data-mode]');
    floorBtns.forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));

    if (mode === 'both') {
      this.gfGroup.visible = true;
      this.f1Group.visible = true;
      this.upperGroup.visible = true;
    } else if (mode === 'gf') {
      this.gfGroup.visible = true;
      this.f1Group.visible = false;
      this.upperGroup.visible = false;
    } else if (mode === '1f') {
      this.gfGroup.visible = true;
      this.f1Group.visible = true;
      this.upperGroup.visible = false;
    }

    if (this.npcManager) {
      this.npcManager.setFloorMode(mode);
    }
  }

  _bindInfoCard() {
    document.getElementById('info-card-close').addEventListener('click', () => {
      this.voice?.stop();
      this.infoCardEl.classList.add('hidden');
      this.dismissedHotspotId = this.activeHotspotId;
    });

    document.getElementById('btn-info-read')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const title = this.infoTitleEl?.textContent || '';
      const desc = this.infoDescEl?.textContent || '';
      this.voice?.speak(`${title}。${desc}`, 'narrator', true);
    });

    document.getElementById('btn-toast-read')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const t = document.getElementById('discovery-toast-title')?.textContent || '';
      const d = document.getElementById('discovery-toast-desc')?.textContent || '';
      this.voice?.speak(`${t}。${d}`, 'narrator', true);
    });

    this.hotspotPillEl.addEventListener('click', () => {
      if (this.activeHotspotId) {
        const hs = HOTSPOTS.find((h) => h.id === this.activeHotspotId);
        if (hs) {
          this.dismissedHotspotId = null;
          this._showInfoCard(hs);
        }
      }
    });
  }

  _showInfoCard(hs) {
    this.infoFloorEl.textContent = hs.floorLabel;
    this.infoTitleEl.textContent = hs.title;
    this.infoDescEl.textContent = hs.desc;
    this.infoFactsEl.innerHTML = '';
    for (const f of hs.facts) {
      const chip = document.createElement('span');
      chip.className = 'info-fact-chip';
      chip.textContent = f;
      this.infoFactsEl.appendChild(chip);
    }
    this.infoCardEl.classList.remove('hidden');
  }

  /**
   * Create glowing animated 3D check-in rings on G/F & 1/F
   */
  _create3DHotspots() {
    for (const hs of HOTSPOTS) {
      const g = new THREE.Group();
      g.position.set(hs.pos[0], hs.pos[1], hs.pos[2]);

      const outerRing = new THREE.Mesh(
        new THREE.RingGeometry(0.95, 1.25, 36),
        new THREE.MeshBasicMaterial({
          color: 0xffd43b,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.88,
        })
      );
      outerRing.rotation.x = -Math.PI / 2;
      g.add(outerRing);

      const innerDisc = new THREE.Mesh(
        new THREE.CircleGeometry(0.85, 32),
        new THREE.MeshBasicMaterial({
          color: 0x3b82f6,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.25,
        })
      );
      innerDisc.rotation.x = -Math.PI / 2;
      innerDisc.position.y = 0.01;
      g.add(innerDisc);

      // Floating glowing beacon crystal above ring
      const beacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 0),
        new THREE.MeshStandardMaterial({
          color: 0xffd43b,
          emissive: 0xffb703,
          emissiveIntensity: 0.8,
          roughness: 0.2,
          metalness: 0.4,
        })
      );
      beacon.position.y = 1.15;
      g.add(beacon);

      const parentGroup = hs.floor === '1F' ? this.f1Group : this.gfGroup;
      parentGroup.add(g);
      this.hotspotMeshes.push({ hs, group: g, outerRing, beacon });
    }
  }

  _setupVirtualJoystick() {
    // Handled by dedicated src/joystick.js (VirtualJoystick) for desktop + multi-touch support
  }

  /**
   * Per-frame UI update: animate 3D hotspots, detect proximity, update Floor & Zone HUD
   */
  update(elapsed) {
    const p = this.player.playerGroup.position;

    // 1. Update Floor Pill & Zone Label
    if (p.y > 0.3 && p.y < 3.9) {
      this.floorBadgeEl.textContent = '斜大樓梯';
      this.floorBadgeEl.className = 'floor-pill stairs';
    } else if (p.y >= 3.9) {
      this.floorBadgeEl.textContent = '一樓 1/F';
      this.floorBadgeEl.className = 'floor-pill f1';
    } else {
      this.floorBadgeEl.textContent = '地下 G/F';
      this.floorBadgeEl.className = 'floor-pill';
    }
    this.zoneLabelEl.textContent = getZoneName(p.x, p.y, p.z);

    // 2. Animate Hotspots & Check Proximity
    let nearest = null;
    for (const item of this.hotspotMeshes) {
      const pulse = 1 + Math.sin(elapsed * 3.5) * 0.1;
      item.outerRing.scale.set(pulse, pulse, 1);
      item.beacon.rotation.y = elapsed * 1.8;
      item.beacon.position.y = 1.15 + Math.sin(elapsed * 3.0) * 0.12;

      const dx = p.x - item.hs.pos[0];
      const dy = p.y - item.hs.pos[1];
      const dz = p.z - item.hs.pos[2];
      const horizDist = Math.hypot(dx, dz);
      if (horizDist <= item.hs.radius && Math.abs(dy) <= 1.8) {
        nearest = item.hs;
      }
    }

    if (nearest) {
      if (this.activeHotspotId !== nearest.id) {
        this.activeHotspotId = nearest.id;
        this.dismissedHotspotId = null;
        this._showInfoCard(nearest);
        this.gameState?.collectStamp(nearest.id);
      }
      this.hotspotPillTextEl.textContent = `打卡點：${nearest.title}`;
      this.hotspotPillEl.classList.remove('hidden');
    } else {
      if (this.activeHotspotId !== null) {
        this.activeHotspotId = null;
        this.dismissedHotspotId = null;
        this.infoCardEl.classList.add('hidden');
        this.hotspotPillEl.classList.add('hidden');
      }
    }

    // 3. Sync Sit Button Highlight (lights up when within 2.0m of an empty classroom chair or bench!)
    const nearSeat = !this.player.isSitting ? this.player.getNearestSeat(2.0) : null;
    if (this.btnSitEl) {
      this.btnSitEl.classList.toggle('active', !!this.player.isSitting);
      this.btnSitEl.classList.toggle('seat-ready', !!nearSeat);
      const hintBadge = document.getElementById('sit-ready-hint');
      if (hintBadge) {
        if (this.player.isSitting) {
          hintBadge.textContent = '起身';
          hintBadge.classList.remove('hidden');
        } else if (nearSeat) {
          hintBadge.textContent =
            nearSeat.type === 'classroom_chair' || nearSeat.type === 'teacher_chair'
              ? '坐低上堂'
              : '坐低休息';
          hintBadge.classList.remove('hidden');
        } else {
          hintBadge.classList.add('hidden');
        }
      }
    }

    if (this.gameState) {
      let bestInteract = null;
      const ceremonyCandidate = this.flagCeremony?.getInteractCandidate(p);
      const elevCandidate = this.elevatorSystem?.getInteractCandidate(p);
      const miniCandidate = this.miniGames?.getInteractCandidate(p);
      const questCandidate = this.questManager?.getInteractCandidate(p);
      const propCandidate = this.interactiveProps?.getInteractCandidate(p);
      const talkCandidate = this.npcDialogue?.getInteractCandidate(p);
      if (ceremonyCandidate) {
        bestInteract = ceremonyCandidate;
      } else if (elevCandidate) {
        bestInteract = elevCandidate;
      } else if (miniCandidate) {
        bestInteract = miniCandidate;
      } else if (questCandidate) {
        bestInteract = questCandidate;
      } else if (propCandidate) {
        bestInteract = propCandidate;
      } else if (talkCandidate) {
        bestInteract = talkCandidate;
      } else if (nearSeat) {
        const verb =
          nearSeat.type === 'classroom_chair' || nearSeat.type === 'teacher_chair'
            ? '坐低上堂'
            : '坐下';
        bestInteract = {
          id: nearSeat.id,
          label: `🪑 ${verb}（${nearSeat.label}）`,
          onInteract: () => this.player.sitAt(nearSeat),
        };
      }
      this.gameState.setActiveInteract(bestInteract);
    }
  }
}
