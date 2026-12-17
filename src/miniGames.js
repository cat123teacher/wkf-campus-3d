import * as THREE from 'three';
import { CLASSROOM_SPECS } from './campusConfig.js';
import { playSoftChime } from './gameState.js';

/**
 * Phase 3: 4 Zone-Specific Interactive Mini-Games (Mobile & Desktop Friendly)
 *  1. SE Grass Soccer Pitch — Charge-Kick Penalty Goal Challenge
 *  2. 1/F Grade 1-6 Classrooms — Interactive Whiteboard Graded Quiz (36+ Questions)
 *  3. 1/F Music & VA Room — Mini 8-Note Rainbow Piano (Web Audio C4-C5 + 2 Guided Songs)
 *  4. 1/F Primary Library — Daily Story & Riddle Corner (12 Kid-Friendly Riddles/Stories)
 */

// ============================================================================
// 1. GRADE 1-6 QUIZ BANK (6 Questions per Grade = 36 Questions, Progressive!)
// ============================================================================
const QUIZ_BANK = {
  1: [
    { q: '「Apple」的中文意思是什麼？', opts: ['蘋果', '香蕉', '橙'], ans: 0 },
    { q: '心算挑戰：7 + 8 = ？', opts: ['14', '15', '16'], ans: 1 },
    { q: '以下哪個詞語配搭正確？「____ 陽光」', opts: ['溫暖的', '鹹鹹的', '方方的'], ans: 0 },
    { q: '英文生字「Library」是指學校的哪個地方？', opts: ['操場', '圖書館', '課室'], ans: 1 },
    { q: '心算挑戰：16 − 9 = ？', opts: ['6', '7', '8'], ans: 1 },
    { q: '在香港過馬路時，看見什麼燈才可以安全橫過？', opts: ['紅燈', '綠燈', '黃燈'], ans: 1 },
  ],
  2: [
    { q: '心算挑戰：4 × 6 = ？', opts: ['20', '24', '28'], ans: 1 },
    { q: '英文生字「Playground」的意思是？', opts: ['課室', '操場', '音樂室'], ans: 1 },
    { q: '「畫龍點____」應填入哪個字？', opts: ['睛', '尾', '腳'], ans: 0 },
    { q: '一年共有多少個月？', opts: ['10 個月', '12 個月', '14 個月'], ans: 1 },
    { q: '心算挑戰：35 + 27 = ？', opts: ['52', '62', '64'], ans: 1 },
    { q: '在圖書館看書時，我們應該保持怎樣的行為？', opts: ['大聲聊天', '保持安靜', '四處奔跑'], ans: 1 },
  ],
  3: [
    { q: '心算挑戰：72 ÷ 8 = ？', opts: ['8', '9', '7'], ans: 1 },
    { q: '英文生字「Environment」的意思是？', opts: ['環境', '科學', '運動'], ans: 0 },
    { q: '成語「守株待兔」勸勉我們不要怎樣？', opts: ['勤奮讀書', '不勞而獲', '幫助別人'], ans: 1 },
    { q: '香港特別行政區的區花是什麼？', opts: ['洋紫荊', '玫瑰花', '荷花'], ans: 0 },
    { q: '心算挑戰：125 + 85 = ？', opts: ['200', '210', '220'], ans: 1 },
    { q: '植物進行光合作用主要需要陽光、二氧化碳和什麼？', opts: ['沙子', '水', '鹽'], ans: 1 },
  ],
  4: [
    { q: '心算挑戰：15 × 12 = ？', opts: ['160', '180', '190'], ans: 1 },
    { q: '英文詞彙「Responsibility」最貼切的意思是？', opts: ['責任', '假期', '興趣'], ans: 0 },
    { q: '以下哪個成語形容「做事非常有恆心」？', opts: ['半途而廢', '持之以恆', '畫蛇添足'], ans: 1 },
    { q: '一個長方形長 9cm、闊 4cm，它的周界是多少？', opts: ['26cm', '36cm', '13cm'], ans: 0 },
    { q: '水在標準大氣壓下，攝氏多少度會沸騰？', opts: ['50°C', '80°C', '100°C'], ans: 2 },
    { q: '香港著名的「沙田」位於哪個分區？', opts: ['香港島', '九龍', '新界'], ans: 2 },
  ],
  5: [
    { q: '數學挑戰：3/4 轉成百分數是多少？', opts: ['65%', '75%', '80%'], ans: 1 },
    { q: '英文生字「Perseverance」的意思是？', opts: ['毅力與堅持', '好奇心', '合作'], ans: 0 },
    { q: '成語「杯弓蛇影」主要用來形容什麼情況？', opts: ['勇敢面對困難', '疑神疑鬼、自相驚擾', '動作非常敏捷'], ans: 1 },
    { q: '一個三角形底 10cm、高 6cm，面積是多少 cm²？', opts: ['30', '60', '16'], ans: 0 },
    { q: '太陽系中體積最大的行星是哪一顆？', opts: ['火星', '木星', '土星'], ans: 1 },
    { q: '香港浸會大學附屬學校王錦輝中小學位於沙田哪個區域？', opts: ['石門', '大圍', '馬鞍山'], ans: 0 },
  ],
  6: [
    { q: '數學挑戰：若 3x + 7 = 28，則 x = ？', opts: ['6', '7', '8'], ans: 1 },
    { q: '英文詞彙「Sustainability」的意思是？', opts: ['可持續發展', '數碼科技', '藝術創作'], ans: 0 },
    { q: '成語「未雨綢繆」比喻什麼道理？', opts: ['事後補救', '事先做好準備', '隨遇而安'], ans: 1 },
    { q: '光在真空中傳播的速度約為每秒多少公里？', opts: ['3 萬公里', '30 萬公里', '300 萬公里'], ans: 1 },
    { q: '心算挑戰：0.25 × 48 = ？', opts: ['12', '14', '16'], ans: 0 },
    { q: '以下哪一項屬於可再生能源？', opts: ['煤炭', '太陽能', '石油'], ans: 1 },
  ],
};

// ============================================================================
// 2. LIBRARY DAILY STORY & RIDDLE BANK (12 Kid-Friendly Riddles & Stories)
// ============================================================================
const RIDDLE_BANK = [
  {
    tag: '趣味謎語',
    q: '「有面無口，有腳無手，聽人講話，陪人食飯。」（猜一件日常家具）',
    opts: ['枱（桌子）', '電風扇', '書包'],
    ans: 0,
    exp: '桌子有「桌面」和「桌腳」，每天開飯和溫習都安靜地陪著我們！',
  },
  {
    tag: '趣味謎語',
    q: '「身穿黑白衣，愛食竹葉枝，圓圓黑眼圈，人人都鍾意。」（猜一種動物）',
    opts: ['斑馬', '大熊貓', '企鵝'],
    ans: 1,
    exp: '大熊貓最喜歡吃竹子，黑黑的眼圈非常可愛，是國家珍貴動物！',
  },
  {
    tag: '成語小故事',
    q: '古時候有位農夫覺得禾苗長得太慢，於是把禾苗一棵棵往上拔高，結果禾苗全部枯死了。這是哪個成語？',
    opts: ['揠苗助長', '亡羊補牢', '井底之蛙'],
    ans: 0,
    exp: '「揠苗助長」提醒我們學習與成長要循序漸進，急於求成反而會弄巧反拙。',
  },
  {
    tag: '趣味謎語',
    q: '「細細長長白白身，寫錯字時靠佢救，愈幫大家佢愈細。」（猜一件文具）',
    opts: ['間尺', '擦膠（橡皮擦）', '鉛筆刨'],
    ans: 1,
    exp: '橡皮擦每次幫我們擦掉錯字都會磨損一點，默默幫忙越變越小！',
  },
  {
    tag: '成語小故事',
    q: '古人匡衡家境貧窮沒有錢買油點燈，於是鑿穿牆壁借鄰居的燭光讀書。這個故事叫什麼？',
    opts: ['鑿壁偷光', '愚公移山', '掩耳盜鈴'],
    ans: 0,
    exp: '「鑿壁偷光」形容在艱苦環境下依然非常勤奮好學的精神。',
  },
  {
    tag: '趣味謎語',
    q: '「朝早向東望，中午頭頂照，傍晚西邊落，帶俾大地溫暖。」（猜自然現象）',
    opts: ['月亮', '太陽', '彩虹'],
    ans: 1,
    exp: '太陽每天東升西落，為地球帶來光和熱，讓植物茁壯成長！',
  },
  {
    tag: '成語小故事',
    q: '有隻青蛙一直住在水井裡，以為天空只有井口那麼大。這個故事比喻什麼？',
    opts: ['見識廣博', '井底之蛙（目光短淺）', '團結合作'],
    ans: 1,
    exp: '「井底之蛙」提醒我們要多看書、多探索世界，擴闊眼界！',
  },
  {
    tag: '趣味謎語',
    q: '「唔係魚但游水快，唔係鳥但有對翼，住喺南極冰天雪地。」（猜一種動物）',
    opts: ['海豚', '企鵝', '北極熊'],
    ans: 1,
    exp: '企鵝雖然不會飛，但牠的翅膀在海裡像槳一樣，是游泳高手呢！',
  },
  {
    tag: '成語小故事',
    q: '牧羊人發現羊圈破了洞跑掉一隻羊，立刻修補好破洞，之後就沒再丟過羊。這是哪個成語？',
    opts: ['亡羊補牢', '對牛彈琴', '狐假虎威'],
    ans: 0,
    exp: '「亡羊補牢，未為晚也」告訴我們發現錯誤後及時改正，永遠都不會太遲！',
  },
  {
    tag: '趣味謎語',
    q: '「千條線、萬條線，落到水裡就唔見。」（猜一種天氣現象）',
    opts: ['下雨', '起霧', '閃電'],
    ans: 0,
    exp: '雨絲像無數條細線從天上落下來，一掉進水面就融在一起看不見了。',
  },
  {
    tag: '成語小故事',
    q: '古人把鐵棒日復一日在石頭上磨，最終竟然磨成了一根細針。這個成語是？',
    opts: ['鐵杵磨針', '刻舟求劍', '畫餅充飢'],
    ans: 0,
    exp: '「只要功夫深，鐵杵磨成針」，說明只要有毅力堅持練習，難事也能成功！',
  },
  {
    tag: '趣味謎語',
    q: '「行路冇聲息，有光先至見，你大佢又大，你細佢又細。」（猜一種現象）',
    opts: ['風', '影子', '回音'],
    ans: 1,
    exp: '陽光或燈光照在身上就會投出影子，悄悄跟著你一舉一動！',
  },
];

// ============================================================================
// 3. MINI 8-KEY RAINBOW PIANO CONFIG (C4 - C5)
// ============================================================================
const PIANO_KEYS = [
  { idx: 0, note: 'Do', key: 'A', freq: 261.63, color: '#ef4444' },
  { idx: 1, note: 'Re', key: 'S', freq: 293.66, color: '#f97316' },
  { idx: 2, note: 'Mi', key: 'D', freq: 329.63, color: '#eab308' },
  { idx: 3, note: 'Fa', key: 'F', freq: 349.23, color: '#22c55e' },
  { idx: 4, note: 'Sol', key: 'G', freq: 392.0, color: '#06b6d4' },
  { idx: 5, note: 'La', key: 'H', freq: 440.0, color: '#3b82f6' },
  { idx: 6, note: 'Si', key: 'J', freq: 493.88, color: '#8b5cf6' },
  { idx: 7, note: '高Do', key: 'K', freq: 523.25, color: '#ec4899' },
];

const PIANO_SONGS = [
  {
    id: 'twinkle',
    name: '⭐ 小星星',
    notes: [0, 0, 4, 4, 5, 5, 4, 3, 3, 2, 2, 1, 1, 0],
  },
  {
    id: 'tigers',
    name: '🐯 兩隻老虎',
    notes: [0, 1, 2, 0, 0, 1, 2, 0, 2, 3, 4, 2, 3, 4],
  },
];

// Shared Web Audio synth helpers (safe try...catch)
let _mgAudioCtx = null;
function getMgAudioCtx() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!_mgAudioCtx) _mgAudioCtx = new AudioCtx();
    if (_mgAudioCtx.state === 'suspended') _mgAudioCtx.resume().catch(() => {});
    return _mgAudioCtx;
  } catch {
    return null;
  }
}

function playPianoTone(freq) {
  try {
    const ctx = getMgAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 2, now);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.18, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.24, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);

    osc1.connect(gain);
    osc2.connect(g2);
    g2.connect(gain);
    gain.connect(ctx.destination);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.75);
    osc2.stop(now + 0.75);
  } catch {
    // ignore
  }
}

function playGoalCheer() {
  try {
    const ctx = getMgAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.075);
      g.gain.setValueAtTime(0.001, now + idx * 0.075);
      g.gain.exponentialRampToValueAtTime(0.16, now + idx * 0.075 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.075 + 0.38);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + idx * 0.075);
      osc.stop(now + idx * 0.075 + 0.42);
    });
  } catch {
    // ignore
  }
}

function playWrongBuzz() {
  try {
    const ctx = getMgAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.linearRampToValueAtTime(160, now + 0.22);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  } catch {
    // ignore
  }
}

function createChallengeSoccerBallTex() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = '#111827';
  for (let y = 8; y < 64; y += 22) {
    for (let x = (y % 44 === 8 ? 8 : 20); x < 128; x += 26) {
      ctx.beginPath();
      ctx.arc(x, y, 7.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class CampusMiniGames {
  constructor({ scene, gfGroup, f1Group, playerController, gameState, voiceManager }) {
    this.scene = scene;
    this.gfGroup = gfGroup;
    this.f1Group = f1Group;
    this.player = playerController;
    this.gameState = gameState;
    this.voice = voiceManager;

    // 1. Soccer Penalty Challenge state
    this.penaltySpot = new THREE.Vector3(35.0, 0.24, 7.8);
    this.ballPos = this.penaltySpot.clone();
    this.ballVel = new THREE.Vector3();
    this.ballInFlight = false;
    this.ballResetTimer = 0;
    this.goalStreak = 0;
    this.isCharging = false;
    this.chargePower = 0;
    this.chargeDir = 1;
    this.nearSoccerBall = false;
    this.confettiPool = [];

    // 2. Active Modal state
    this.activeModal = null; // 'quiz' | 'piano' | 'riddle' | null

    // 3. Quiz state
    this.quizGrade = 1;
    this.quizQuestions = [];
    this.quizIdx = 0;
    this.quizScore = 0;

    // 4. Piano state
    this.pianoSongIdx = 0;
    this.pianoStepIdx = 0;

    // 5. Riddle state
    this.riddleIdx = 0;
    this.riddleTodayCount = this._loadDailyRiddleCount();

    this._build3DProps();
    this._bindSoccerChargeEvents();
    this._bindQuizUI();
    this._bindPianoUI();
    this._bindRiddleUI();
  }

  _loadDailyRiddleCount() {
    try {
      const todayKey = new Date().toISOString().slice(0, 10);
      const raw = JSON.parse(localStorage.getItem('wkf_riddle_daily') || '{}');
      return raw.date === todayKey ? Number(raw.count) || 0 : 0;
    } catch {
      return 0;
    }
  }

  _incDailyRiddleCount() {
    this.riddleTodayCount += 1;
    try {
      const todayKey = new Date().toISOString().slice(0, 10);
      localStorage.setItem(
        'wkf_riddle_daily',
        JSON.stringify({ date: todayKey, count: this.riddleTodayCount })
      );
    } catch {
      // ignore
    }
  }

  _build3DProps() {
    // --- A. SE Soccer Pitch Dedicated Challenge Ball + Penalty Spot Ring ---
    const ballMat = new THREE.MeshStandardMaterial({
      map: createChallengeSoccerBallTex(),
      roughness: 0.42,
    });
    this.challengeBall = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), ballMat);
    this.challengeBall.position.copy(this.penaltySpot);
    this.gfGroup.add(this.challengeBall);

    const spotRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.62, 24),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.8,
      })
    );
    spotRing.rotation.x = -Math.PI / 2;
    spotRing.position.set(this.penaltySpot.x, 0.08, this.penaltySpot.z);
    this.gfGroup.add(spotRing);

    // Pooled confetti particles for GOAL celebration (18 lightweight meshes)
    const confGeo = new THREE.BoxGeometry(0.12, 0.12, 0.03);
    const confColors = [0xfef08a, 0x38bdf8, 0x4ade80, 0xf43f5e, 0xa855f7];
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(
        confGeo,
        new THREE.MeshBasicMaterial({ color: confColors[i % confColors.length], transparent: true })
      );
      m.visible = false;
      this.scene.add(m);
      this.confettiPool.push({ mesh: m, vel: new THREE.Vector3(), life: 0 });
    }

    // --- B. 1/F Music & Visual Arts Room Upright Piano (at open front alcove X:44.5, Z:-30.5) ---
    this.pianoPos = new THREE.Vector3(44.5, 4.2, -30.5);
    const piano = new THREE.Group();
    piano.position.copy(this.pianoPos);

    const darkWood = new THREE.MeshStandardMaterial({ color: 0x2c1b12, roughness: 0.35, metalness: 0.15 });
    const ivoryMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
    const blackKeyMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.25, 0.55), darkWood);
    body.position.set(0, 0.63, 0);
    piano.add(body);

    const keyBed = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.12, 0.32), darkWood);
    keyBed.position.set(0, 0.72, 0.34);
    piano.add(keyBed);

    const whiteKeys = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.04, 0.24), ivoryMat);
    whiteKeys.position.set(0, 0.79, 0.35);
    piano.add(whiteKeys);

    for (let k = -0.5; k <= 0.5; k += 0.18) {
      const bk = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.14), blackKeyMat);
      bk.position.set(k, 0.81, 0.29);
      piano.add(bk);
    }

    const pianoRing = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 0.95, 24),
      new THREE.MeshBasicMaterial({ color: 0xa855f7, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
    );
    pianoRing.rotation.x = -Math.PI / 2;
    pianoRing.position.set(0, 0.04, 0.75);
    piano.add(pianoRing);
    this.f1Group.add(piano);

    // --- C. 1/F Primary Library Glowing Story Bookshelf (X: 23.8, Z: -36.5) ---
    this.storyShelfPos = new THREE.Vector3(23.8, 4.2, -36.5);
    const shelf = new THREE.Group();
    shelf.position.copy(this.storyShelfPos);

    const woodMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.55 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.55, 0.42), woodMat);
    frame.position.set(0, 0.78, 0);
    shelf.add(frame);

    const bookColors = [0xef4444, 0x3b82f6, 0x22c55e, 0xfacc15, 0xec4899, 0x8b5cf6];
    for (let row = 0; row < 2; row++) {
      for (let b = 0; b < 6; b++) {
        const bk = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 0.26, 0.34),
          new THREE.MeshStandardMaterial({
            color: bookColors[(b + row * 2) % bookColors.length],
            emissive: bookColors[(b + row * 2) % bookColors.length],
            emissiveIntensity: 0.22,
            roughness: 0.45,
          })
        );
        bk.position.set(-0.48 + b * 0.19, 0.5 + row * 0.48, 0.06);
        shelf.add(bk);
      }
    }

    const storyRing = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 0.95, 24),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide, transparent: true, opacity: 0.6 })
    );
    storyRing.rotation.x = -Math.PI / 2;
    storyRing.position.set(0, 0.04, 0.45);
    shelf.add(storyRing);
    this.f1Group.add(shelf);
  }

  // ============================================================================
  // GAME 1: SOCCER PENALTY CHARGE-KICK
  // ============================================================================
  _bindSoccerChargeEvents() {
    this.chargeWrapEl = document.getElementById('soccer-charge-wrap');
    this.chargeFillEl = document.getElementById('soccer-charge-fill');
    this.goalBannerEl = document.getElementById('goal-banner');
    this.interactBtnEl = document.getElementById('interact-main-btn');

    const startCharge = () => {
      if (!this.nearSoccerBall || this.ballInFlight || this.activeModal) return;
      this.isCharging = true;
      this.chargePower = 0.08;
      this.chargeDir = 1;
      this.chargeWrapEl?.classList.remove('hidden');
    };

    const releaseKick = () => {
      if (!this.isCharging) return;
      this.isCharging = false;
      this.chargeWrapEl?.classList.add('hidden');
      this._kickChallengeBall(this.chargePower);
    };

    // Hold interact button on mobile/desktop when near soccer ball
    if (this.interactBtnEl) {
      this.interactBtnEl.addEventListener('pointerdown', () => {
        if (this.nearSoccerBall && !this.ballInFlight) startCharge();
      });
      window.addEventListener('pointerup', () => {
        if (this.isCharging) releaseKick();
      });
      window.addEventListener('pointercancel', () => {
        if (this.isCharging) releaseKick();
      });
    }

    // Hold Space on desktop when near soccer ball
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && !e.repeat && this.nearSoccerBall && !this.ballInFlight && !this.activeModal) {
        e.preventDefault();
        startCharge();
      }
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space' && this.isCharging) {
        releaseKick();
      }
    });
  }

  _kickChallengeBall(power) {
    const yaw = this.player.facingYaw;
    const speed = THREE.MathUtils.lerp(8.5, 22.0, power);
    const lift = THREE.MathUtils.lerp(2.2, 6.4, power);
    this.ballVel.set(Math.sin(yaw) * speed, lift, Math.cos(yaw) * speed);
    this.ballInFlight = true;
    this.ballResetTimer = 3.0;
    this.scoredThisKick = false;
    playSoftChime(240, 180, 0.12);
  }

  _spawnConfetti(x, y, z) {
    for (const c of this.confettiPool) {
      c.mesh.position.set(x + (Math.random() - 0.5) * 2.2, y + 1.4, z);
      c.vel.set((Math.random() - 0.5) * 5.0, 2.5 + Math.random() * 3.2, (Math.random() - 0.5) * 5.0);
      c.life = 1.6;
      c.mesh.visible = true;
      c.mesh.material.opacity = 1;
    }
  }

  _onGoalScored(goalZ) {
    this.scoredThisKick = true;
    this.goalStreak += 1;
    this.gameState.addStars(5);
    this.gameState.setHighScore('soccer_streak', this.goalStreak);
    playGoalCheer();
    this._spawnConfetti(35.0, 0.5, goalZ);

    if (this.goalBannerEl) {
      const best = this.gameState.getState().highScores.soccer_streak || this.goalStreak;
      this.goalBannerEl.textContent = `⚽ GOAL！連入第 ${this.goalStreak} 球（最高 ${best} 球 · +5 ⭐）`;
      this.goalBannerEl.classList.remove('hidden');
      setTimeout(() => this.goalBannerEl?.classList.add('hidden'), 2800);
    }
  }

  // ============================================================================
  // GAME 2: GRADE 1-6 WHITEBOARD QUIZ
  // ============================================================================
  _bindQuizUI() {
    this.quizModalEl = document.getElementById('quiz-modal');
    this.quizTitleEl = document.getElementById('quiz-title');
    this.quizProgEl = document.getElementById('quiz-progress');
    this.quizQEl = document.getElementById('quiz-question');
    this.quizOptsEl = document.getElementById('quiz-options');
    this.quizFbEl = document.getElementById('quiz-feedback');
    this.quizNextBtn = document.getElementById('btn-quiz-next');

    document.getElementById('quiz-modal-close')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._closeModal();
    });

    document.getElementById('btn-quiz-read')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const item = this.quizQuestions[this.quizIdx];
      if (!item || !this.voice) return;
      const full = `${item.q}。選項 A：${item.opts[0]}；選項 B：${item.opts[1]}；選項 C：${item.opts[2]}。`;
      this.voice.speak(full, 'narrator', true);
    });

    this.quizNextBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.quizIdx += 1;
      if (this.quizIdx >= this.quizQuestions.length) {
        this._finishQuiz();
      } else {
        this._renderQuizQuestion();
      }
    });
  }

  openQuiz(grade) {
    const bank = QUIZ_BANK[grade] || QUIZ_BANK[1];
    // Pick 3 random unique questions
    const shuffled = [...bank].sort(() => Math.random() - 0.5).slice(0, 3);
    this.quizGrade = grade;
    this.quizQuestions = shuffled;
    this.quizIdx = 0;
    this.quizScore = 0;

    if (this.quizTitleEl) this.quizTitleEl.textContent = `📝 Grade ${grade} 電子白板趣味問答`;
    this._renderQuizQuestion();
    this._openModal('quiz', this.quizModalEl);
  }

  _renderQuizQuestion() {
    const item = this.quizQuestions[this.quizIdx];
    if (!item) return;
    if (this.quizProgEl) this.quizProgEl.textContent = `第 ${this.quizIdx + 1} / ${this.quizQuestions.length} 題`;
    if (this.quizQEl) this.quizQEl.textContent = item.q;
    if (this.quizFbEl) {
      this.quizFbEl.textContent = '';
      this.quizFbEl.className = 'quiz-feedback';
    }
    this.quizNextBtn?.classList.add('hidden');

    if (this.quizOptsEl) {
      this.quizOptsEl.innerHTML = '';
      item.opts.forEach((optText, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'quiz-opt-btn';
        btn.textContent = `${['A', 'B', 'C'][idx]}. ${optText}`;
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const allBtns = Array.from(this.quizOptsEl.querySelectorAll('button'));
          allBtns.forEach((b) => (b.disabled = true));

          if (idx === item.ans) {
            btn.classList.add('correct');
            this.quizScore += 1;
            this.gameState.addStars(5);
            if (this.quizFbEl) {
              this.quizFbEl.textContent = '✅ 答啱咗！做得好（+5 ⭐）';
              this.quizFbEl.className = 'quiz-feedback ok';
            }
          } else {
            btn.classList.add('wrong');
            allBtns[item.ans]?.classList.add('correct');
            playWrongBuzz();
            if (this.quizFbEl) {
              this.quizFbEl.textContent = `❌ 差少少！正確答案係「${item.opts[item.ans]}」`;
              this.quizFbEl.className = 'quiz-feedback err';
            }
          }
          if (this.quizNextBtn) {
            this.quizNextBtn.textContent =
              this.quizIdx === this.quizQuestions.length - 1 ? '查看成績 🎉' : '下一題 →';
            this.quizNextBtn.classList.remove('hidden');
          }
        });
        this.quizOptsEl.appendChild(btn);
      });
    }
  }

  _finishQuiz() {
    const perfect = this.quizScore === this.quizQuestions.length;
    if (perfect) {
      this.gameState.addStars(5);
      playGoalCheer();
    }
    if (this.quizQEl) {
      this.quizQEl.textContent = perfect
        ? `🏆 太叻喇！Grade ${this.quizGrade} 問答 3 題全對！額外送你 +5 ⭐`
        : `👏 完成 Grade ${this.quizGrade} 問答！答對 ${this.quizScore} / ${this.quizQuestions.length} 題`;
    }
    if (this.quizOptsEl) this.quizOptsEl.innerHTML = '';
    if (this.quizFbEl) this.quizFbEl.textContent = '';
    if (this.quizNextBtn) {
      this.quizNextBtn.classList.add('hidden');
    }
  }

  // ============================================================================
  // GAME 3: MINI 8-KEY RAINBOW PIANO
  // ============================================================================
  _bindPianoUI() {
    this.pianoPanelEl = document.getElementById('piano-panel');
    this.pianoKeysEl = document.getElementById('piano-keys-row');
    this.pianoHintEl = document.getElementById('piano-song-hint');
    this.pianoSongBtns = Array.from(document.querySelectorAll('.piano-song-btn'));

    document.getElementById('piano-close-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._closeModal();
    });

    this.pianoSongBtns.forEach((btn, idx) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.pianoSongIdx = idx;
        this.pianoStepIdx = 0;
        this._syncPianoGuide();
      });
    });

    if (this.pianoKeysEl) {
      this.pianoKeysEl.innerHTML = '';
      this.pianoKeyEls = PIANO_KEYS.map((k) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'piano-key';
        el.style.setProperty('--key-color', k.color);
        el.innerHTML = `<span class="pk-note">${k.note}</span><span class="pk-kbd">${k.key}</span>`;
        el.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this._pressPianoKey(k.idx);
        });
        this.pianoKeysEl.appendChild(el);
        return el;
      });
    }

    // Desktop keyboard A S D F G H J K support when piano is open
    const kbdMap = { KeyA: 0, KeyS: 1, KeyD: 2, KeyF: 3, KeyG: 4, KeyH: 5, KeyJ: 6, KeyK: 7 };
    window.addEventListener('keydown', (e) => {
      if (this.activeModal !== 'piano' || e.repeat) return;
      if (e.code in kbdMap) {
        this._pressPianoKey(kbdMap[e.code]);
      } else if (e.code === 'Escape') {
        this._closeModal();
      }
    });
  }

  openPiano() {
    this.pianoStepIdx = 0;
    this._syncPianoGuide();
    this._openModal('piano', this.pianoPanelEl);
  }

  _pressPianoKey(noteIdx) {
    const keyDef = PIANO_KEYS[noteIdx];
    if (!keyDef) return;
    playPianoTone(keyDef.freq);

    const el = this.pianoKeyEls?.[noteIdx];
    if (el) {
      el.classList.add('pressed');
      setTimeout(() => el.classList.remove('pressed'), 160);
    }

    const song = PIANO_SONGS[this.pianoSongIdx];
    if (song && song.notes[this.pianoStepIdx] === noteIdx) {
      this.pianoStepIdx += 1;
      if (this.pianoStepIdx >= song.notes.length) {
        this.gameState.addStars(10);
        playGoalCheer();
        if (this.pianoHintEl) {
          this.pianoHintEl.textContent = `🎉 恭喜彈完《${song.name}》！（+10 ⭐）可以再彈一次或切換歌曲`;
        }
        this.pianoStepIdx = 0;
        setTimeout(() => this._syncPianoGuide(), 2200);
        return;
      }
      this._syncPianoGuide();
    }
  }

  _syncPianoGuide() {
    this.pianoSongBtns.forEach((b, i) => b.classList.toggle('active', i === this.pianoSongIdx));
    const song = PIANO_SONGS[this.pianoSongIdx];
    const nextNote = song.notes[this.pianoStepIdx];
    this.pianoKeyEls?.forEach((el, idx) => {
      el.classList.toggle('guide-next', idx === nextNote);
    });
    if (this.pianoHintEl) {
      const nDef = PIANO_KEYS[nextNote];
      this.pianoHintEl.textContent = `簡譜提示（${this.pianoStepIdx + 1}/${song.notes.length}）：請按發光琴鍵「${nDef.note}」(${nDef.key})`;
    }
  }

  // ============================================================================
  // GAME 4: LIBRARY DAILY STORY & RIDDLE CORNER
  // ============================================================================
  _bindRiddleUI() {
    this.riddleModalEl = document.getElementById('riddle-modal');
    this.riddleTagEl = document.getElementById('riddle-tag');
    this.riddleDailyEl = document.getElementById('riddle-daily-count');
    this.riddleQEl = document.getElementById('riddle-question');
    this.riddleOptsEl = document.getElementById('riddle-options');
    this.riddleExpEl = document.getElementById('riddle-explain');
    this.riddleNextBtn = document.getElementById('btn-riddle-next');

    document.getElementById('riddle-modal-close')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._closeModal();
    });

    document.getElementById('btn-riddle-read')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const item = RIDDLE_BANK[this.riddleIdx];
      if (!item || !this.voice) return;
      const expShown = this.riddleExpEl && !this.riddleExpEl.classList.contains('hidden');
      const speech = expShown
        ? this.riddleExpEl.textContent
        : `${item.q}。選項 A：${item.opts[0]}；選項 B：${item.opts[1]}；選項 C：${item.opts[2]}。`;
      this.voice.speak(speech, 'narrator', true);
    });

    this.riddleNextBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.riddleIdx = (this.riddleIdx + 1) % RIDDLE_BANK.length;
      this._renderRiddle();
    });
  }

  openRiddle() {
    this.riddleIdx = Math.floor(Math.random() * RIDDLE_BANK.length);
    this._renderRiddle();
    this._openModal('riddle', this.riddleModalEl);
  }

  _renderRiddle() {
    const item = RIDDLE_BANK[this.riddleIdx];
    if (this.riddleTagEl) this.riddleTagEl.textContent = `📖 ${item.tag}`;
    if (this.riddleDailyEl) this.riddleDailyEl.textContent = `今日已完成 ${this.riddleTodayCount} 題`;
    if (this.riddleQEl) this.riddleQEl.textContent = item.q;
    if (this.riddleExpEl) {
      this.riddleExpEl.textContent = '';
      this.riddleExpEl.classList.add('hidden');
    }
    this.riddleNextBtn?.classList.add('hidden');

    if (this.riddleOptsEl) {
      this.riddleOptsEl.innerHTML = '';
      item.opts.forEach((opt, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'quiz-opt-btn';
        btn.textContent = `${['A', 'B', 'C'][idx]}. ${opt}`;
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const allBtns = Array.from(this.riddleOptsEl.querySelectorAll('button'));
          allBtns.forEach((b) => (b.disabled = true));

          if (idx === item.ans) {
            btn.classList.add('correct');
            this.gameState.addStars(5);
            this._incDailyRiddleCount();
            if (this.riddleDailyEl) this.riddleDailyEl.textContent = `今日已完成 ${this.riddleTodayCount} 題`;
            if (this.riddleExpEl) {
              this.riddleExpEl.textContent = `🎉 猜中啦（+5 ⭐）！${item.exp}`;
              this.riddleExpEl.classList.remove('hidden');
            }
          } else {
            btn.classList.add('wrong');
            allBtns[item.ans]?.classList.add('correct');
            playWrongBuzz();
            if (this.riddleExpEl) {
              this.riddleExpEl.textContent = `💡 答案係「${item.opts[item.ans]}」：${item.exp}`;
              this.riddleExpEl.classList.remove('hidden');
            }
          }
          this.riddleNextBtn?.classList.remove('hidden');
        });
        this.riddleOptsEl.appendChild(btn);
      });
    }
  }

  // ============================================================================
  // SAFE MODAL LOCK / UNLOCK (Prevents accidental ground click & camera drag!)
  // ============================================================================
  _openModal(type, el) {
    this.activeModal = type;
    this.player.setModalPaused(true);
    el?.classList.remove('hidden');
  }

  _closeModal() {
    this.voice?.stop();
    this.activeModal = null;
    this.quizModalEl?.classList.add('hidden');
    this.pianoPanelEl?.classList.add('hidden');
    this.riddleModalEl?.classList.add('hidden');
    // Delay unpause by 80ms so closing touch/click never leaks into ground raycaster
    setTimeout(() => {
      if (!this.activeModal) this.player.setModalPaused(false);
    }, 80);
  }

  // ============================================================================
  // UNIFIED INTERACT PROMPT PROVIDER (2.2m - 2.6m proximity)
  // ============================================================================
  getInteractCandidate(playerPos) {
    if (this.activeModal) return null;

    // 1. SE Soccer Pitch Challenge Ball (2.2m)
    if (Math.abs(playerPos.y - 0) <= 1.2) {
      const ballDist = Math.hypot(playerPos.x - this.ballPos.x, playerPos.z - this.ballPos.z);
      this.nearSoccerBall = ballDist <= 2.2 && !this.ballInFlight;
      this.player.spaceReserved = this.nearSoccerBall;
      if (this.nearSoccerBall) {
        return {
          id: 'minigame-soccer',
          dist: ballDist,
          label: '⚽ 按住儲力射波',
          onInteract: () => {}, // Handled via pointerdown/pointerup hold-to-charge
        };
      }
    } else {
      this.nearSoccerBall = false;
      this.player.spaceReserved = false;
    }

    // 2. 1/F Grade 1-6 Interactive Whiteboards
    if (playerPos.y >= 3.2) {
      for (const room of CLASSROOM_SPECS) {
        const d = Math.hypot(playerPos.x - room.centerX, playerPos.z - (room.minZ + 1.5));
        if (d <= 2.6) {
          return {
            id: `minigame-quiz-g${room.grade}`,
            dist: d,
            label: `📝 挑戰 Grade ${room.grade} 白板問答`,
            onInteract: () => this.openQuiz(room.grade),
          };
        }
      }

      // 3. 1/F Music & VA Room Upright Piano
      const pDist = Math.hypot(playerPos.x - this.pianoPos.x, playerPos.z - (this.pianoPos.z + 0.8));
      if (pDist <= 2.5) {
        return {
          id: 'minigame-piano',
          dist: pDist,
          label: '🎹 彈奏鋼琴',
          onInteract: () => this.openPiano(),
        };
      }

      // 4. 1/F Library Glowing Story Bookshelf
      const sDist = Math.hypot(playerPos.x - this.storyShelfPos.x, playerPos.z - (this.storyShelfPos.z + 0.5));
      if (sDist <= 2.5) {
        return {
          id: 'minigame-riddle',
          dist: sDist,
          label: '📖 猜謎語／聽小故事',
          onInteract: () => this.openRiddle(),
        };
      }
    }

    return null;
  }

  update(dt) {
    // 1. Charge Meter oscillation (green -> yellow -> red)
    if (this.isCharging) {
      this.chargePower += this.chargeDir * dt * 1.15;
      if (this.chargePower >= 1) {
        this.chargePower = 1;
        this.chargeDir = -1;
      } else if (this.chargePower <= 0.1) {
        this.chargePower = 0.1;
        this.chargeDir = 1;
      }
      if (this.chargeFillEl) {
        this.chargeFillEl.style.width = `${Math.round(this.chargePower * 100)}%`;
      }
    }

    // 2. Challenge Soccer Ball Physics (gravity, turf friction, goalpost bounce, goal detection)
    if (this.ballInFlight) {
      this.ballVel.y -= 14.5 * dt; // Gravity
      this.ballPos.addScaledVector(this.ballVel, dt);

      // Ground bounce + grass friction
      if (this.ballPos.y < 0.24) {
        this.ballPos.y = 0.24;
        if (Math.abs(this.ballVel.y) > 1.2) {
          this.ballVel.y = -this.ballVel.y * 0.45;
        } else {
          this.ballVel.y = 0;
        }
        this.ballVel.x *= Math.pow(0.28, dt);
        this.ballVel.z *= Math.pow(0.28, dt);
      }

      // Goalpost bounce (North & South goal posts at X = 33.35 and 36.65)
      for (const gz of [0.8, 33.2]) {
        if (Math.abs(this.ballPos.z - gz) < 0.45 && this.ballPos.y < 2.15) {
          if (Math.abs(this.ballPos.x - 33.35) < 0.28 || Math.abs(this.ballPos.x - 36.65) < 0.28) {
            this.ballVel.z = -this.ballVel.z * 0.72;
            this.ballVel.x = -this.ballVel.x * 0.72;
          }
        }
      }

      // Goal Scoring Detection (North Goal z <= 1.25 or South Goal z >= 32.75, X: 33.4..36.6, Y <= 2.15)
      if (!this.scoredThisKick && this.ballPos.x >= 33.4 && this.ballPos.x <= 36.6 && this.ballPos.y <= 2.15) {
        if (this.ballPos.z <= 1.25 && this.ballPos.z >= -1.2) {
          this._onGoalScored(0.75);
        } else if (this.ballPos.z >= 32.75 && this.ballPos.z <= 35.2) {
          this._onGoalScored(33.25);
        }
      }

      // Pitch boundary clamp
      this.ballPos.x = THREE.MathUtils.clamp(this.ballPos.x, 24.5, 45.5);
      this.ballPos.z = THREE.MathUtils.clamp(this.ballPos.z, -0.5, 34.5);

      this.challengeBall.position.copy(this.ballPos);
      this.challengeBall.rotation.x += this.ballVel.z * dt * 2.2;
      this.challengeBall.rotation.z -= this.ballVel.x * dt * 2.2;

      this.ballResetTimer -= dt;
      if (this.ballResetTimer <= 0) {
        if (!this.scoredThisKick) this.goalStreak = 0;
        this.ballInFlight = false;
        this.ballPos.copy(this.penaltySpot);
        this.ballVel.set(0, 0, 0);
        this.challengeBall.position.copy(this.penaltySpot);
      }
    }

    // 3. Confetti celebration particles
    for (const c of this.confettiPool) {
      if (c.life <= 0) continue;
      c.life -= dt;
      if (c.life <= 0) {
        c.mesh.visible = false;
        continue;
      }
      c.vel.y -= 6.5 * dt;
      c.mesh.position.addScaledVector(c.vel, dt);
      c.mesh.rotation.x += 5 * dt;
      c.mesh.rotation.y += 4 * dt;
      c.mesh.material.opacity = Math.min(1, c.life);
    }
  }
}
