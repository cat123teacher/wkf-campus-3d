import * as THREE from 'three';
import { isMobileDevice } from './scene.js';

/**
 * 10 Heartwarming NPC-to-NPC Interactive Campus Vignettes Director (src/npcVignettes.js)
 * - Borrows existing idle .glb NPCs from npcManager (ZERO extra SkinnedMesh created!)
 * - Mobile runs 3-4 simultaneous vignettes; Desktop runs 6-8; each lasts 20-26s then rotates cleanly
 * - Lightweight shared props (castShadow = false): foil cards, snack box, chalk hopscotch, dropped books
 * - Player wave bonus: pressing 👋 within 4.5m makes the vignette pair wave & greet the player!
 */

const VIGNETTE_CATALOG = [
  {
    id: 'shoelace',
    title: '暖心等綁鞋帶',
    floor: 'GF',
    posA: [-8.2, 0, 35.8],
    posB: [-7.0, 0, 35.8],
    roles: ['student', 'student'],
    anim: 'crouchA',
    lines: [
      { who: 0, text: '哎呀，鞋帶鬆咗添！' },
      { who: 1, text: '唔使急，我幫你睇住個書包先！' },
    ],
  },
  {
    id: 'cards',
    title: '交換閃卡與貼紙',
    floor: '1F',
    posA: [16.5, 4.2, -29.2],
    posB: [17.7, 4.2, -29.2],
    roles: ['student', 'student'],
    anim: 'leanBoth',
    prop: 'cards',
    lines: [
      { who: 0, text: '嘩！你抽中呢張閃卡呀？' },
      { who: 1, text: '我用兩張可愛貼紙同你換好唔好？' },
    ],
  },
  {
    id: 'snacks',
    title: '小息分享小食',
    floor: 'GF',
    posA: [21.9, 0, -20.0],
    posB: [23.15, 0, -20.0],
    roles: ['student', 'student'],
    anim: 'nodBoth',
    prop: 'snackBox',
    lines: [
      { who: 0, text: '請你食一塊曲奇餅呀！' },
      { who: 1, text: '多謝你，香噴噴好好味呀！' },
    ],
  },
  {
    id: 'rps',
    title: '同學互猜包剪揼',
    floor: 'GF',
    posA: [27.5, 0, -25.2],
    posB: [28.8, 0, -25.2],
    roles: ['student', 'student'],
    anim: 'rpsBounce',
    lines: [
      { who: 0, text: '包、剪、揼！耶！今次我贏咗！' },
      { who: 1, text: '唔算呀，再猜多局！' },
    ],
  },
  {
    id: 'stairs_buddy',
    title: '高年級帶低年級行樓梯',
    floor: 'GF',
    posA: [-11.9, 0, 32.8],
    posB: [-10.65, 0, 32.8],
    roles: ['student', 'student'],
    anim: 'nodBoth',
    lines: [
      { who: 0, text: '行樓梯要扶好扶手呀，跟我慢慢行！' },
      { who: 1, text: '知道，多謝大哥哥大姐姐！' },
    ],
  },
  {
    id: 'butterflies',
    title: '齊齊俯身觀察花槽蝴蝶',
    floor: 'GF',
    posA: [-16.2, 0, 34.6],
    posB: [-17.4, 0, 34.6],
    roles: ['student', 'student'],
    anim: 'leanBoth',
    lines: [
      { who: 0, text: '噓！細聲啲，隻蝴蝶停咗喺朵花度呀！' },
      { who: 1, text: '哇，佢對翼真係好靚呀！' },
    ],
  },
  {
    id: 'hopscotch',
    title: '迷你跳格子遊戲',
    floor: 'GF',
    posA: [33.5, 0, -25.0],
    posB: [34.8, 0, -25.0],
    roles: ['student', 'student'],
    anim: 'hopTurn',
    prop: 'hopscotch',
    lines: [
      { who: 0, text: '一、二、三、跳！好嘢無踩界！' },
      { who: 1, text: '到我啦，睇我一跳過晒！' },
    ],
  },
  {
    id: 'dropped_books',
    title: '熱心幫手執起跌落嘅書',
    floor: '1F',
    posA: [19.8, 4.2, -30.0],
    posB: [21.1, 4.2, -30.0],
    roles: ['student', 'student'],
    anim: 'crouchBoth',
    prop: 'books',
    lines: [
      { who: 0, text: '哎呀唔好意思，啲書跌晒出嚟！' },
      { who: 1, text: '唔緊要，我幫你一齊執返啦！' },
    ],
  },
  {
    id: 'teacher_cheer',
    title: '老師輕聲鼓勵與打氣',
    floor: '1F',
    posA: [13.5, 4.2, -8.5],
    posB: [14.8, 4.2, -8.5],
    roles: ['teacher', 'student'],
    anim: 'nodBoth',
    lines: [
      { who: 0, text: '今日畫畫好用心喎，唔使緊張，慢慢嚟就得！' },
      { who: 1, text: '多謝老師，我會繼續加油架！' },
    ],
  },
  {
    id: 'stretch_cheer',
    title: '跑道拉筋與看台一齊打氣',
    floor: 'GF',
    posA: [19.2, 0, 14.2],
    posB: [19.2, 0, 15.6],
    roles: ['student', 'student'],
    anim: 'stretchSync',
    lines: [
      { who: 0, text: '一、二、三、四！拉完筋再跑！' },
      { who: 1, text: '好球呀！快啲射門！' },
    ],
  },
];

function createHopscotchGrid() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 256);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 5;
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const cells = [
    [34, 198, 60, 48, '1'],
    [34, 150, 60, 48, '2'],
    [8, 102, 54, 48, '3'],
    [66, 102, 54, 48, '4'],
    [34, 54, 60, 48, '5'],
    [34, 6, 60, 48, '★'],
  ];
  for (const [x, y, w, h, lbl] of cells) {
    ctx.strokeRect(x, y, w, h);
    ctx.fillText(lbl, x + w / 2, y + h / 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 3.0),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(34.1, 0.04, -25.0);
  mesh.visible = false;
  return mesh;
}

export class CampusNPCVignettes {
  constructor({ gfGroup, f1Group, npcManager }) {
    this.gfGroup = gfGroup;
    this.f1Group = f1Group;
    this.npcManager = npcManager;
    this.isMobile = isMobileDevice();

    this.maxConcurrent = this.isMobile ? 3 : 6;
    this.activeVignettes = [];
    this.nextCatalogIdx = 0;
    this.spawnCooldown = 2.0;

    this._buildSharedProps();
  }

  _buildSharedProps() {
    this.props = {};

    // 1. Foil Cards (1/F)
    const cards = new THREE.Group();
    const cardMatA = new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide });
    const cardMatB = new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide });
    const c1 = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.24), cardMatA);
    c1.position.set(17.1, 4.2 + 0.92, -29.2);
    c1.rotation.y = 0.4;
    const c2 = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.24), cardMatB);
    c2.position.set(17.25, 4.2 + 0.94, -29.15);
    c2.rotation.y = -0.3;
    cards.add(c1, c2);
    cards.visible = false;
    this.f1Group.add(cards);
    this.props.cards = cards;

    // 2. Mini Snack Box (G/F)
    const snackBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.14, 0.18),
      new THREE.MeshStandardMaterial({ color: 0xfb923c, roughness: 0.5 })
    );
    snackBox.position.set(22.55, 0.86, -20.0);
    snackBox.visible = false;
    this.gfGroup.add(snackBox);
    this.props.snackBox = snackBox;

    // 3. Chalk Hopscotch Grid (G/F NE Atrium)
    const hopscotch = createHopscotchGrid();
    this.gfGroup.add(hopscotch);
    this.props.hopscotch = hopscotch;

    // 4. Dropped Colorful Books outside 1/F Library
    const books = new THREE.Group();
    const bColors = [0xef4444, 0x3b82f6, 0x22c55e];
    for (let i = 0; i < 3; i++) {
      const bk = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.05, 0.18),
        new THREE.MeshStandardMaterial({ color: bColors[i], roughness: 0.5 })
      );
      bk.position.set(20.2 + i * 0.28, 4.24, -30.0 + (i % 2) * 0.24);
      bk.rotation.y = i * 0.7;
      books.add(bk);
    }
    books.visible = false;
    this.f1Group.add(books);
    this.props.books = books;
  }

  _canRunNow() {
    const p = this.npcManager.currentPeriod;
    return p === 'RECESS' || p === 'MORNING' || p === 'DISMISSAL';
  }

  _borrowNpc(roleType, usedSet, gradeRange = null) {
    const pool = roleType === 'teacher' ? this.npcManager.teachers : this.npcManager.students;
    for (const npc of pool) {
      if (!npc || !npc.active || !npc.root.visible) continue;
      if (npc.dialoguePaused || npc.vignetteLocked || usedSet.has(npc)) continue;
      // Don't interrupt active tag-chase or soccer players
      if (npc.state === 'STATE_RUN_CHASE' || npc.state === 'STATE_FOOTBALL') continue;
      if (gradeRange && roleType === 'student') {
        const g = npc.grade || 3;
        if (g < gradeRange[0] || g > gradeRange[1]) continue;
      }
      return npc;
    }
    return null;
  }

  _releaseVignette(v) {
    for (const npc of v.npcs) {
      npc.vignetteLocked = false;
      if (npc.model) {
        npc.model.position.y = npc.baseModelY ?? 0;
        npc.model.rotation.x = 0;
      }
    }
    if (v.spec.prop && this.props[v.spec.prop]) {
      this.props[v.spec.prop].visible = false;
    }
  }

  clearAll() {
    for (const v of this.activeVignettes) {
      this._releaseVignette(v);
    }
    this.activeVignettes = [];
  }

  _trySpawnOne() {
    if (this.activeVignettes.length >= this.maxConcurrent) return;
    const activeIds = new Set(this.activeVignettes.map((v) => v.spec.id));

    for (let attempt = 0; attempt < VIGNETTE_CATALOG.length; attempt++) {
      const spec = VIGNETTE_CATALOG[(this.nextCatalogIdx + attempt) % VIGNETTE_CATALOG.length];
      if (activeIds.has(spec.id)) continue;

      const used = new Set();
      // For "stairs_buddy" (高年級帶低年級行樓梯), strictly pair Grade 5/6 senior with Grade 1/2 junior!
      const rangeA = spec.id === 'stairs_buddy' ? [5, 6] : null;
      const rangeB = spec.id === 'stairs_buddy' ? [1, 2] : null;
      const npcA = this._borrowNpc(spec.roles[0], used, rangeA);
      if (!npcA) continue;
      used.add(npcA);
      const npcB = this._borrowNpc(spec.roles[1], used, rangeB);
      if (!npcB) continue;

      this.nextCatalogIdx = (this.nextCatalogIdx + attempt + 1) % VIGNETTE_CATALOG.length;

      // Position pair facing each other
      npcA.vignetteLocked = true;
      npcB.vignetteLocked = true;
      npcA.root.position.set(spec.posA[0], spec.posA[1], spec.posA[2]);
      npcB.root.position.set(spec.posB[0], spec.posB[1], spec.posB[2]);
      npcA.root.rotation.y = Math.atan2(spec.posB[0] - spec.posA[0], spec.posB[2] - spec.posA[2]);
      npcB.root.rotation.y = Math.atan2(spec.posA[0] - spec.posB[0], spec.posA[2] - spec.posB[2]);
      npcA.activityDesc = `正在進行校園互動：${spec.title}`;
      npcB.activityDesc = `正在進行校園互動：${spec.title}`;

      if (spec.prop && this.props[spec.prop]) {
        this.props[spec.prop].visible = true;
      }

      this.activeVignettes.push({
        spec,
        npcs: [npcA, npcB],
        duration: 20 + Math.random() * 6,
        elapsed: 0,
        lineStep: 0,
        lineTimer: 0.6,
      });
      return;
    }
  }

  /**
   * Bonus: When player waves 👋 within 4.5m of an active vignette, they greet the player!
   */
  respondToPlayerWave(playerPos) {
    if (!playerPos) return;
    for (const v of this.activeVignettes) {
      const np = v.npcs[0].root.position;
      if (Math.abs(playerPos.y - np.y) <= 1.8 && Math.hypot(playerPos.x - np.x, playerPos.z - np.z) <= 4.5) {
        for (const npc of v.npcs) {
          npc.root.rotation.y = Math.atan2(playerPos.x - npc.root.position.x, playerPos.z - npc.root.position.z);
        }
        this.npcManager._say(v.npcs[0], '哈囉！一齊嚟玩啦！', 4.0);
      }
    }
  }

  update(dt, elapsed) {
    if (!this._canRunNow()) {
      if (this.activeVignettes.length > 0) this.clearAll();
      return;
    }

    // Spawn new vignettes up to concurrency cap
    this.spawnCooldown -= dt;
    if (this.spawnCooldown <= 0 && this.activeVignettes.length < this.maxConcurrent) {
      this._trySpawnOne();
      this.spawnCooldown = 2.2;
    }

    // Update active vignettes
    for (let i = this.activeVignettes.length - 1; i >= 0; i--) {
      const v = this.activeVignettes[i];
      v.elapsed += dt;

      // Release if completed or if either NPC entered direct RPG dialogue
      if (v.elapsed >= v.duration || v.npcs.some((n) => n.dialoguePaused || !n.active)) {
        this._releaseVignette(v);
        this.activeVignettes.splice(i, 1);
        continue;
      }

      const [a, b] = v.npcs;
      // Alternating Q&A Cantonese speech bubbles
      v.lineTimer -= dt;
      if (v.lineTimer <= 0) {
        const line = v.spec.lines[v.lineStep % v.spec.lines.length];
        this.npcManager._say(v.npcs[line.who], line.text, 4.2);
        v.lineStep += 1;
        v.lineTimer = 4.6;
      }

      // Subtle expressive micro-animations
      const anim = v.spec.anim;
      if (anim === 'crouchA' && a.model) {
        a.model.position.y = -0.22 + Math.sin(elapsed * 3) * 0.03;
      } else if (anim === 'crouchBoth') {
        if (a.model) a.model.position.y = -0.18 + Math.sin(elapsed * 4) * 0.04;
        if (b.model) b.model.position.y = -0.18 + Math.cos(elapsed * 4) * 0.04;
      } else if (anim === 'leanBoth') {
        if (a.model) a.model.rotation.x = 0.16 + Math.sin(elapsed * 3) * 0.04;
        if (b.model) b.model.rotation.x = 0.16 + Math.cos(elapsed * 3) * 0.04;
      } else if (anim === 'rpsBounce') {
        if (a.model) a.model.position.y = Math.abs(Math.sin(elapsed * 6.5)) * 0.14;
        if (b.model) b.model.position.y = Math.abs(Math.sin(elapsed * 6.5 + 0.2)) * 0.08;
      } else if (anim === 'hopTurn') {
        const turnA = Math.floor(elapsed / 2.2) % 2 === 0;
        if (a.model) a.model.position.y = turnA ? Math.abs(Math.sin(elapsed * 7.5)) * 0.28 : 0;
        if (b.model) b.model.position.y = !turnA ? Math.abs(Math.sin(elapsed * 7.5)) * 0.28 : 0;
      } else if (anim === 'stretchSync') {
        const st = Math.abs(Math.sin(elapsed * 3.2)) * 0.1;
        if (a.model) a.model.position.y = st;
        if (b.model) b.model.position.y = st;
      }
    }
  }
}
