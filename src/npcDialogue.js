import * as THREE from 'three';
import { PASSPORT_LANDMARKS } from './passport.js';
import { playSoftChime } from './gameState.js';

/**
 * RPG-Style NPC Dialogue & Deep Interaction System (src/npcDialogue.js)
 * - Dual Trigger:
 *     1) Proximity <= 3.2m: floating 💬 Sprite above nearest NPC + bottom-right interact button
 *     2) Direct Click/Tap Raycaster: <= 7.0m opens dialogue immediately; > 7.0m shows gentle toast
 * - Face-to-face staging: NPC pauses & smoothly turns toward player; player turns toward NPC;
 *   hides joystick/actions & locks camera/movement while talking; resumes cleanly on close
 * - Role-based dynamic dialogues (Principal, 4 Subject Teachers, Grade 1-6 Students) aware of
 *   current Schedule Period, Weather & Season, with inline Quick Trivia & Rock-Paper-Scissors!
 * - Zero personal names; 30s per-NPC star reward cooldown; "校園友善小天使" (+10 ⭐) milestone
 */

const TEACHER_TRIVIA = {
  chinese: [
    { q: '「一寸光陰一寸____」，括號裡應該填哪個字？', opts: ['金', '銀', '土'], ans: 0, exp: '「一寸光陰一寸金」提醒我們要珍惜時間！' },
    { q: '哪個成語用來形容「讀書非常專心勤奮」？', opts: ['手不釋卷', '半途而廢', '馬馬虎虎'], ans: 0, exp: '「手不釋卷」意思是書本從不離手，好學不倦！' },
    { q: '「風和日____」用來形容天氣非常晴朗舒適？', opts: ['麗', '黑', '冷'], ans: 0, exp: '「風和日麗」形容微風柔和、陽光燦爛！' },
  ],
  english: [
    { q: '英文生字「Curiosity」的意思是什麼？', opts: ['好奇心', '功課', '假期'], ans: 0, exp: 'Curiosity 是「好奇心」，多發問會學到更多新知識！' },
    { q: '在走廊見到老師時，用英文禮貌打招呼可以說？', opts: ['Good morning, Miss/Sir!', 'See you yesterday!', 'Happy dinner!'], ans: 0, exp: 'Good morning 是最親切有禮貌的早安問候！' },
    { q: '英文「Kindness」代表什麼美德？', opts: ['善良與關愛', '速度', '音量'], ans: 0, exp: 'Kindness 代表善良，幫助同學就是最好的表現！' },
  ],
  math: [
    { q: '心算快問快答：9 × 7 = ？', opts: ['56', '63', '72'], ans: 1, exp: '九七六十三，心算好快呀！' },
    { q: '一個正方形邊長 5cm，它的面積是多少 cm²？', opts: ['20', '25', '10'], ans: 1, exp: '正方形面積是 邊長 × 邊長 = 5 × 5 = 25 cm²！' },
    { q: '100 減去 37 等於多少？', opts: ['63', '73', '53'], ans: 0, exp: '100 − 37 = 63，計得非常準確！' },
  ],
  pe: [
    { q: '做運動之前最重要的一步是什麼？', opts: ['熱身拉筋', '立刻全力衝刺', '先吃一大碗飯'], ans: 0, exp: '充分熱身可以保護肌肉和關節，避免受傷！' },
    { q: '足球比賽中，除了守門員外，球員在場上不可以用哪個部位故意觸球？', opts: ['腳', '雙手', '頭'], ans: 1, exp: '足球比賽場上球員不能故意用手碰球（手球犯規）！' },
    { q: '運動後流了很多汗，應該怎樣補充水分？', opts: ['小口慢飲清水', '完全不喝水', '一口氣喝冰汽水'], ans: 0, exp: '運動後分次小口補充清水對身體最好！' },
  ],
};

const CAMPUS_GUIDES = [
  '東北面嘅「玻璃天幕中庭」充滿自然光，旁邊嘅橘木獎盃櫃收藏咗同學好多體藝同創科獎盃！',
  '一樓北翼嘅「小學圖書館」係全落地玻璃設計，入面仲有個發光故事書架可以猜謎語架！',
  '東南面草地足球場旁邊有 3 條磚紅色跑道，企喺一樓觀景走廊仲可以居高臨下睇波！',
  '一樓有 Grade 1 到 Grade 6 共六間課室，行入去課室前面嘅電子白板仲可以挑戰分級問答！',
];

const STUDENT_TIPS = [
  '聽講一樓東北角嘅「音樂及視覺藝術室」門口有部鋼琴，可以真係彈到《小星星》同《兩隻老虎》架！',
  '東南草地足球場點球點有隻專用足球，行埋去按住儲力就可以試下射入龍門！',
  '行去地下中央走廊嘅「升降機 L1/L2」按掣，可以真係搭𨋢上落一樓，超好玩！',
  '儲夠星星可以點擊頂部星星打開商店，換領彩色小書包、遮陽帽同彩虹星星腳步特效！',
  '一樓圖書館入面有個發光故事書架，每日都可以去猜趣味謎語同聽成語小故事！',
];

const RPS_CHOICES = [
  { id: 'rock', icon: '✊', label: '石頭' },
  { id: 'scissors', icon: '✌️', label: '剪刀' },
  { id: 'paper', icon: '🖐️', label: '布' },
];

let _blipCtx = null;
function playTypeBlip() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!_blipCtx) _blipCtx = new AudioCtx();
    if (_blipCtx.state === 'suspended') _blipCtx.resume().catch(() => {});
    const ctx = _blipCtx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520 + Math.random() * 140, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.032, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  } catch {
    // ignore
  }
}

function createChatIconSprite() {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(14, 18, 68, 50, 18);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2563eb';
  for (const dx of [32, 48, 64]) {
    ctx.beginPath();
    ctx.arc(dx, 43, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
  );
  sprite.scale.set(0.62, 0.62, 1);
  sprite.visible = false;
  return sprite;
}

export class CampusNPCDialogue {
  constructor({
    scene,
    npcManager,
    playerController,
    gameState,
    scheduleManager,
    weatherSystem,
    questManager,
    voiceManager,
    isMutedFn,
  }) {
    this.scene = scene;
    this.npcManager = npcManager;
    this.player = playerController;
    this.gameState = gameState;
    this.schedule = scheduleManager;
    this.weather = weatherSystem;
    this.questManager = questManager;
    this.voice = voiceManager;
    this.isMutedFn = isMutedFn;

    this.activeNpc = null;
    this.nearestNpc = null;
    this.principalGreetedThisSession = false;
    this.npcStarCooldowns = new Map(); // npc.id -> timestamp ms

    // Typewriter state
    this._fullText = '';
    this._charIdx = 0;
    this._typeAccum = 0;
    this._typingDone = true;

    // Floating 💬 sprite above nearest talkable NPC
    this.chatSprite = createChatIconSprite();
    this.scene.add(this.chatSprite);

    // DOM bindings
    this.boxEl = document.getElementById('rpg-dialogue-box');
    this.avatarEl = document.getElementById('rpg-avatar-icon');
    this.badgeEl = document.getElementById('rpg-role-badge');
    this.speakingWaveEl = document.getElementById('rpg-speaking-wave');
    this.replayBtn = document.getElementById('rpg-btn-replay');
    this.voiceToggleBtn = document.getElementById('rpg-btn-voice-toggle');
    this.textEl = document.getElementById('rpg-dialogue-text');
    this.optionsEl = document.getElementById('rpg-dialogue-options');
    this.closeBtn = document.getElementById('rpg-dialogue-close');
    this.toastEl = document.getElementById('discovery-toast');
    this.toastTitleEl = document.getElementById('discovery-toast-title');
    this.toastDescEl = document.getElementById('discovery-toast-desc');

    this._bindUI();
    if (this.voice) {
      this.voice.onSpeakingChange((speaking) => {
        if (this.speakingWaveEl) {
          this.speakingWaveEl.classList.toggle('hidden', !speaking || !this.activeNpc);
        }
      });
    }
  }

  _bindUI() {
    this.boxEl?.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.textEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this._typingDone) {
        this._finishTypingNow();
      }
    });
    this.closeBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });

    const syncVoiceBtn = () => {
      if (!this.voiceToggleBtn || !this.voice) return;
      this.voiceToggleBtn.textContent = this.voice.enabled ? '🗣️ 語音開' : '🔇 語音關';
      this.voiceToggleBtn.classList.toggle('off', !this.voice.enabled);
    };
    syncVoiceBtn();

    this.replayBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.voice?.replay();
    });

    this.voiceToggleBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.voice) return;
      this.voice.toggleEnabled();
      syncVoiceBtn();
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.activeNpc) {
        this.close();
      }
    });
  }

  _getVoiceProfile(npc) {
    if (!npc) return 'narrator';
    if (npc.role === 'npc_principal') return 'principal';
    if (npc.role === 'npc_teacher') return 'teacher';
    return npc.role === 'npc_girl' ? 'girl' : 'boy';
  }

  _getRoleType(npc) {
    if (npc.role === 'npc_principal') return 'principal';
    if (npc.role === 'npc_teacher') return 'teacher';
    return 'student';
  }

  _canNpcAwardStars(npc) {
    const last = this.npcStarCooldowns.get(npc.id) || 0;
    return Date.now() - last >= 30000; // 30s anti-farm cooldown per NPC
  }

  _awardNpcStars(npc, amount) {
    if (!this._canNpcAwardStars(npc)) return false;
    this.npcStarCooldowns.set(npc.id, Date.now());
    this.gameState.addStars(amount);
    return true;
  }

  _showToast(title, desc) {
    if (!this.toastEl || !this.toastTitleEl || !this.toastDescEl) return;
    this.toastTitleEl.textContent = title;
    this.toastDescEl.textContent = desc;
    this.toastEl.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => this.toastEl?.classList.add('hidden'), 3600);
  }

  /**
   * Direct click/tap handler called from main.js canvas pointerup
   */
  handleDirectTapNPC(npc) {
    if (!npc || this.activeNpc) return false;
    const p = this.player.playerGroup.position;
    const np = npc.root.position;
    if (Math.abs(p.y - np.y) > 2.2) return false;
    const dist = Math.hypot(p.x - np.x, p.z - np.z);
    if (dist <= 7.0) {
      this.open(npc);
      return true;
    }
    this._showToast('💬 距離有啲遠', '行近少少先同佢傾偈啦！');
    return true;
  }

  open(npc) {
    if (!npc || this.activeNpc) return;
    this.activeNpc = npc;
    this.chatSprite.visible = false;

    // Face-to-face staging: pause NPC & smoothly turn toward player; turn player toward NPC
    const pp = this.player.playerGroup.position;
    const np = npc.root.position;
    npc.dialoguePaused = true;
    npc.dialogueLookTarget.copy(pp);
    this.player.facingYaw = Math.atan2(np.x - pp.x, np.z - pp.z);
    this.player.setModalPaused(true);
    document.body.classList.add('dialogue-open');

    // Record friendship & check "校園友善小天使" milestone
    const roleType = this._getRoleType(npc);
    const rec = this.gameState.recordDialogue(npc.id, roleType);
    if (rec.newlyUnlockedAngel) {
      setTimeout(() => {
        this._showToast('🎉 獲得稱號：校園友善小天使（+10 ⭐）！', '你已經同校長、老師同同學都做咗好朋友！');
      }, 450);
    }

    // Set Avatar & Colored Role Badge
    if (this.avatarEl && this.badgeEl) {
      if (roleType === 'principal') {
        this.avatarEl.textContent = '👔';
        this.badgeEl.textContent = '👔 校長';
        this.badgeEl.className = 'rpg-role-badge principal';
      } else if (roleType === 'teacher') {
        this.avatarEl.textContent = '👩‍🏫';
        this.badgeEl.textContent = `👩‍🏫 ${npc.displayTitle}`;
        this.badgeEl.className = 'rpg-role-badge teacher';
      } else {
        const isGirl = npc.role === 'npc_girl';
        this.avatarEl.textContent = isGirl ? '👧' : '👦';
        this.badgeEl.textContent = `${isGirl ? '👧' : '👦'} ${npc.displayTitle}`;
        this.badgeEl.className = 'rpg-role-badge student';
      }
    }

    this.boxEl?.classList.remove('hidden');
    this._renderRootMenu(npc);
  }

  close() {
    if (!this.activeNpc) return;
    this.voice?.stop();
    if (this.speakingWaveEl) this.speakingWaveEl.classList.add('hidden');
    const npc = this.activeNpc;
    this.activeNpc = null;
    this.boxEl?.classList.add('hidden');
    document.body.classList.remove('dialogue-open');

    // Unlock player after 80ms so closing click never triggers ground walk
    setTimeout(() => {
      if (!this.activeNpc) this.player.setModalPaused(false);
    }, 80);

    // Resume NPC routine cleanly after 1 second
    setTimeout(() => {
      npc.dialoguePaused = false;
    }, 1000);
  }

  _sayLine(text) {
    this._fullText = text;
    this._charIdx = 0;
    this._typeAccum = 0;
    this._typingDone = false;
    if (this.textEl) this.textEl.textContent = '';
    if (this.voice && this.activeNpc) {
      this.voice.speak(text, this._getVoiceProfile(this.activeNpc));
    }
  }

  _finishTypingNow() {
    this._typingDone = true;
    this._charIdx = this._fullText.length;
    if (this.textEl) this.textEl.textContent = this._fullText;
  }

  _setOptions(items) {
    if (!this.optionsEl) return;
    this.optionsEl.innerHTML = '';
    for (const opt of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `rpg-opt-btn ${opt.variant || ''}`;
      btn.textContent = opt.label;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        opt.onClick();
      });
      this.optionsEl.appendChild(btn);
    }
  }

  _buildContextGreeting(npc) {
    const callName = this.npcManager.playerName ? this.npcManager.playerName : '同學';
    const roleType = this._getRoleType(npc);
    const period = this.schedule?.currentPeriod || 'RECESS';
    const wId = this.weather?.currentMode?.id || 'SUNNY';
    const sId = this.weather?.currentSeason?.id || 'SPRING';
    const isSnow = sId === 'WINTER' && (wId === 'RAIN' || wId === 'SUNSHOWER');

    let weatherNote = '';
    if (isSnow) weatherNote = '今日冬天落雪好靚呀，記得著多件衫保暖！';
    else if (wId === 'RAIN' || wId === 'STORM') weatherNote = '出面落緊雨，記得喺有蓋走廊行，小心路滑！';
    else if (wId === 'RAINBOW') weatherNote = '你睇唔睇到天上面道七色彩虹？真係好靚！';
    else if (sId === 'SPRING') weatherNote = '春天校園啲花開得好靚，行多啲吸收新鮮空氣呀！';
    else if (sId === 'AUTUMN') weatherNote = '秋天微風陣陣，喺校園散步真係好舒服！';

    if (roleType === 'principal') {
      const timeGreet =
        period === 'MORNING'
          ? `${callName}早晨！見到你咁精神返學真係開心！`
          : period === 'CLASS'
          ? `${callName}你好呀，上堂要專心聽書，有問題勇敢舉手發問！`
          : period === 'DISMISSAL'
          ? `${callName}放學啦，今日學到好多新知識嗎？返屋企小心啲！`
          : `${callName}，小息時間放鬆下、同同學玩得開心啲呀！`;
      return weatherNote ? `${timeGreet}${weatherNote}` : timeGreet;
    }

    if (roleType === 'teacher') {
      const subjIntro = `你好呀${callName}！我係${npc.displayTitle}。`;
      if (weatherNote) return `${subjIntro}${weatherNote}`;
      return period === 'RECESS'
        ? `${subjIntro}小息有冇興趣玩條快問快答動下腦筋呀？`
        : `${subjIntro}行過路過想唔想一齊傾下偈或者玩條小挑戰？`;
    }

    // Student context greeting based on live state / weather
    if (wId === 'RAIN' || wId === 'STORM') {
      return `好彩我哋學校有咁闊嘅有蓋走廊避雨！${callName}，不如喺度一齊玩下猜包剪揼？`;
    }
    if (npc.state === 'STATE_FOOTBALL') {
      return `我哋喺東南足球場踢緊波呀！你睇下我射門準唔準？想唔想一齊玩？`;
    }
    if (npc.state === 'STATE_RUN_CHASE') {
      return `呼呼～我哋玩緊捉伊因呀，好刺激！不如停低同我猜盤包剪揼先？`;
    }
    if (npc.state === 'STATE_READ') {
      return `呢本故事書好好睇呀！${callName}，你平時最鍾意去學校邊度玩？`;
    }
    return `哈囉${callName}！我係${npc.displayTitle}，${weatherNote || '今日校園好熱鬧呀，一齊玩啦！'}`;
  }

  _renderRootMenu(npc) {
    const roleType = this._getRoleType(npc);
    this._sayLine(this._buildContextGreeting(npc));

    if (roleType === 'principal') {
      this._setOptions([
        {
          label: '👋 校長你好！',
          onClick: () => {
            if (!this.principalGreetedThisSession) {
              this.principalGreetedThisSession = true;
              this.gameState.addStars(5);
              this._sayLine('同學真係乖又有禮貌！送你 5 粒校園星星鼓勵下你，繼續保持好奇心探索校園呀！（+5 ⭐）');
            } else {
              this._sayLine('見到你咁有禮貌真係好開心！今日都要開開心心學習同成長呀！');
            }
            this._setOptions([
              { label: '↩️ 問其他問題', onClick: () => this._renderRootMenu(npc) },
              { label: '👋 校長再見！', variant: 'secondary', onClick: () => this.close() },
            ]);
          },
        },
        {
          label: '🏫 介紹下我哋間校園',
          onClick: () => {
            const guide = CAMPUS_GUIDES[Math.floor(Math.random() * CAMPUS_GUIDES.length)];
            this._sayLine(guide);
            this._setOptions([
              { label: '🏫 介紹多一個地方', onClick: () => this._renderRootMenu(npc) },
              { label: '👋 校長再見！', variant: 'secondary', onClick: () => this.close() },
            ]);
          },
        },
        {
          label: '🏅 睇下我嘅探索進度',
          onClick: () => {
            const st = this.gameState.getState();
            const ppCount = st.passportStamps.length;
            const total = PASSPORT_LANDMARKS.length;
            if (ppCount >= total) {
              this._sayLine(
                `嘩，太厲害啦！你已經集齊全部 ${total}/${total} 個校園景點印章，仲儲到 ⭐ ${st.stars} 粒星星！你真係最棒嘅「校園小小導賞員」！`
              );
            } else {
              this._sayLine(
                `你目前儲到 ⭐ ${st.stars} 粒星星，收集咗 ${ppCount}/${total} 個景點護照印章，仲認識咗 ${st.talkedNpcIds.length} 位校園朋友，繼續加油呀！`
              );
            }
            this._setOptions([
              { label: '↩️ 返回選項', onClick: () => this._renderRootMenu(npc) },
              { label: '👋 校長再見！', variant: 'secondary', onClick: () => this.close() },
            ]);
          },
        },
        {
          label: '👋 校長再見！',
          variant: 'secondary',
          onClick: () => this.close(),
        },
      ]);
      return;
    }

    if (roleType === 'teacher') {
      this._setOptions([
        {
          label: '🧠 老師考我一條快問快答！',
          onClick: () => this._startTeacherTrivia(npc),
        },
        {
          label: '❗ 有冇嘢需要我幫手？',
          onClick: () => this._handleTeacherHelpOption(npc),
        },
        {
          label: '👋 老師辛苦晒，再見！',
          variant: 'secondary',
          onClick: () => this.close(),
        },
      ]);
      return;
    }

    // Student menu
    this._setOptions([
      {
        label: '✊✌️🖐️ 同你猜包剪揼！',
        onClick: () => this._startStudentRPS(npc),
      },
      {
        label: '💬 你最鍾意學校邊度？',
        onClick: () => {
          const tip = STUDENT_TIPS[Math.floor(Math.random() * STUDENT_TIPS.length)];
          this._sayLine(tip);
          this._setOptions([
            { label: '✊✌️🖐️ 玩一盤包剪揼', onClick: () => this._startStudentRPS(npc) },
            { label: '👋 陣間再一齊玩！', variant: 'secondary', onClick: () => this.close() },
          ]);
        },
      },
      {
        label: '👋 陣間再一齊玩！',
        variant: 'secondary',
        onClick: () => this.close(),
      },
    ]);
  }

  _startTeacherTrivia(npc) {
    const bank = TEACHER_TRIVIA[npc.subject] || TEACHER_TRIVIA.chinese;
    const item = bank[Math.floor(Math.random() * bank.length)];
    this._sayLine(`好呀！聽好呢題：${item.q}`);
    this._setOptions(
      item.opts.map((optText, idx) => ({
        label: `${['A', 'B', 'C'][idx]}. ${optText}`,
        onClick: () => {
          if (idx === item.ans) {
            const rewarded = this._awardNpcStars(npc, 3);
            playSoftChime(784, 1174.6, 0.28);
            this._sayLine(
              rewarded
                ? `👏 拍手！答得完全正確！${item.exp}（+3 ⭐）`
                : `👏 好叻呀又答啱！${item.exp}（同位老師 30 秒後可再領星星）`
            );
          } else {
            this._sayLine(`唔緊要，差少少啫！正確答案係「${item.opts[item.ans]}」：${item.exp}`);
          }
          this._setOptions([
            { label: '🧠 再考我多一題！', onClick: () => this._startTeacherTrivia(npc) },
            { label: '👋 老師辛苦晒，再見！', variant: 'secondary', onClick: () => this.close() },
          ]);
        },
      }))
    );
  }

  _handleTeacherHelpOption(npc) {
    if (this.questManager?.activeQuest) {
      const aq = this.questManager.activeQuest;
      this._sayLine(`你而家已經接咗「${aq.template.title}」任務啦！跟著左上角黃色箭頭去幫手就得架喇！`);
    } else if (this.questManager?.offerNpc && this.questManager?.offerTemplate) {
      const tpl = this.questManager.offerTemplate;
      this._sayLine(`啱啱好有同學／老師需要幫手：「${tpl.title}」！你要唔要而家即刻接下呢個任務？`);
      this._setOptions([
        {
          label: `✅ 好呀！接取「${tpl.title}」`,
          onClick: () => {
            this.questManager.acceptOffer();
            this.close();
          },
        },
        { label: '👋 陣間再幫手', variant: 'secondary', onClick: () => this.close() },
      ]);
      return;
    } else {
      const tip = STUDENT_TIPS[Math.floor(Math.random() * STUDENT_TIPS.length)];
      this._sayLine(`暫時冇咩急事要幫手，多謝你咁熱心！順便話你知個小秘密：${tip}`);
    }
    this._setOptions([
      { label: '↩️ 返回選項', onClick: () => this._renderRootMenu(npc) },
      { label: '👋 老師辛苦晒，再見！', variant: 'secondary', onClick: () => this.close() },
    ]);
  }

  _startStudentRPS(npc) {
    this._sayLine('好呀！包、剪、揼——你出邊一樣？');
    this._setOptions(
      RPS_CHOICES.map((choice) => ({
        label: `${choice.icon} ${choice.label}`,
        onClick: () => {
          const npcChoice = RPS_CHOICES[Math.floor(Math.random() * 3)];
          const win =
            (choice.id === 'rock' && npcChoice.id === 'scissors') ||
            (choice.id === 'scissors' && npcChoice.id === 'paper') ||
            (choice.id === 'paper' && npcChoice.id === 'rock');
          const tie = choice.id === npcChoice.id;

          if (tie) {
            this._sayLine(`我出${npcChoice.icon}${npcChoice.label}！平手呀哈哈，快啲再猜過！`);
          } else if (win) {
            const rewarded = this._awardNpcStars(npc, 3);
            playSoftChime(784, 1318.5, 0.28);
            this._sayLine(
              rewarded
                ? `我出${npcChoice.icon}${npcChoice.label}……嘩你贏咗呀！好犀利！（+3 ⭐）`
                : `我出${npcChoice.icon}${npcChoice.label}……嘩你又贏咗呀！超勁！（30 秒後可再領星星）`
            );
          } else {
            this._sayLine(`我出${npcChoice.icon}${npcChoice.label}！今次我贏咗，下次再戰！`);
          }

          this._setOptions([
            { label: '✊✌️🖐️ 再猜一盤！', onClick: () => this._startStudentRPS(npc) },
            { label: '👋 陣間再一齊玩！', variant: 'secondary', onClick: () => this.close() },
          ]);
        },
      }))
    );
  }

  /**
   * Proximity interact candidate (<= 3.2m) for the unified bottom-right interact button
   */
  getInteractCandidate(playerPos) {
    if (this.activeNpc || !this.npcManager.userVisible) {
      this.nearestNpc = null;
      this.chatSprite.visible = false;
      return null;
    }

    let best = null;
    let bestDist = 3.2;
    for (const npc of this.npcManager.npcs) {
      if (!npc || !npc.active || !npc.root.visible) continue;
      const np = npc.root.position;
      if (Math.abs(playerPos.y - np.y) > 1.8) continue;
      const d = Math.hypot(playerPos.x - np.x, playerPos.z - np.z);
      if (d < bestDist) {
        bestDist = d;
        best = npc;
      }
    }

    this.nearestNpc = best;
    if (!best) {
      this.chatSprite.visible = false;
      return null;
    }

    const roleType = this._getRoleType(best);
    const label =
      roleType === 'principal'
        ? '💬 同校長傾偈'
        : roleType === 'teacher'
        ? `💬 同${best.displayTitle}傾偈`
        : `💬 同${best.displayTitle}傾偈`;

    return {
      id: `talk-npc-${best.id}`,
      dist: bestDist,
      label,
      onInteract: () => this.open(best),
    };
  }

  update(dt, elapsed) {
    // 1. Float 💬 icon above nearest talkable NPC
    if (!this.activeNpc && this.nearestNpc && this.nearestNpc.active && this.nearestNpc.root.visible) {
      const np = this.nearestNpc.root.position;
      const baseH = this.nearestNpc.role === 'npc_principal' || this.nearestNpc.role === 'npc_teacher' ? 2.1 : 1.75;
      this.chatSprite.position.set(np.x, np.y + baseH + Math.sin(elapsed * 5.5) * 0.11, np.z);
      this.chatSprite.visible = true;
    } else {
      this.chatSprite.visible = false;
    }

    // 2. Typewriter text reveal with soft Web Audio blips
    if (this.activeNpc && !this._typingDone && this.textEl) {
      this._typeAccum += dt * 34; // ~34 chars/sec crisp kid-friendly speed
      const nextIdx = Math.min(this._fullText.length, Math.floor(this._typeAccum));
      if (nextIdx > this._charIdx) {
        this._charIdx = nextIdx;
        this.textEl.textContent = this._fullText.slice(0, this._charIdx);
        if (this._charIdx % 3 === 1 && !this.isMutedFn?.() && !(this.voice?.enabled && this.voice?.isSpeaking)) {
          playTypeBlip();
        }
        if (this._charIdx >= this._fullText.length) {
          this._typingDone = true;
        }
      }
    }
  }
}
