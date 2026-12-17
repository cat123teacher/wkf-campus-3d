import {
  ref,
  push,
  query,
  limitToLast,
  onChildAdded,
  onValue,
  serverTimestamp,
} from 'firebase/database';
import { db, firebaseInitError } from './firebaseConfig.js';

const CHAT_PATH = 'campus_chat/messages';
const MAX_HISTORY = 50;
const MAX_TEXT_LEN = 140;
const MAX_VOICE_SEC = 12;
const MAX_VOICE_BYTES = 280 * 1024; // ~280KB base64 safety cap for RTDB
const SEND_COOLDOWN_MS = 1100;

const QUICK_PHRASES = [
  '👋 大家好！',
  '⚽ 一齊去足球場！',
  '📚 去圖書館睇書',
  '🎹 音樂室彈琴啦',
  '🚩 睇升旗禮！',
];

function getOrCreateClientId() {
  try {
    let id = localStorage.getItem('wkf_chat_client_id');
    if (!id) {
      id = `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      localStorage.setItem('wkf_chat_client_id', id);
    }
    return id;
  } catch {
    return `u_${Math.random().toString(36).slice(2, 9)}`;
  }
}

function getOrCreateGuestName() {
  try {
    let guest = localStorage.getItem('wkf_chat_guest_name');
    if (!guest) {
      const num = 100 + Math.floor(Math.random() * 900);
      guest = `小同學 #${num}`;
      localStorage.setItem('wkf_chat_guest_name', guest);
    }
    return guest;
  } catch {
    const num = 100 + Math.floor(Math.random() * 900);
    return `小同學 #${num}`;
  }
}

function formatTime(ts) {
  if (!ts || typeof ts !== 'number') return '';
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function formatDuration(sec) {
  const s = Math.max(1, Math.round(sec || 1));
  return `0:${String(s).padStart(2, '0')}`;
}

function pickSupportedAudioMime() {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const m of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(m)) return m;
    } catch {
      // continue
    }
  }
  return '';
}

export class CampusChatRoom {
  constructor({
    playerController,
    voiceManager = null,
    isMutedFn = () => false,
    getZoneLabelFn = () => '',
  }) {
    this.player = playerController;
    this.voiceManager = voiceManager;
    this.isMutedFn = isMutedFn;
    this.getZoneLabelFn = getZoneLabelFn;

    this.clientId = getOrCreateClientId();
    this.guestName = getOrCreateGuestName();
    this.profile = { gender: 'girl', name: '' };
    this._loadProfileFromStorage();

    this.isOpen = false;
    this.unreadCount = 0;
    this.lastSendAt = 0;
    this.connected = false;
    this.bootTimestamp = Date.now();
    this.renderedKeys = new Set();

    // Voice recording state
    this.isRecording = false;
    this.mediaRecorder = null;
    this.mediaStream = null;
    this.audioChunks = [];
    this.recordStartAt = 0;
    this.recordTimer = null;
    this.recordCancelled = false;

    // Active playback state
    this.activeAudio = null;
    this.activePlayBtn = null;

    // DOM refs
    this.btnOpen = document.getElementById('btn-chat-room');
    this.unreadBadge = document.getElementById('chat-unread-badge');
    this.backdrop = document.getElementById('chat-backdrop');
    this.panel = document.getElementById('chat-panel');
    this.btnClose = document.getElementById('chat-close-btn');
    this.statusDot = document.getElementById('chat-status-dot');
    this.statusText = document.getElementById('chat-status-text');
    this.identityLabel = document.getElementById('chat-identity-label');
    this.messagesEl = document.getElementById('chat-messages');
    this.emptyEl = document.getElementById('chat-empty-state');
    this.quickBar = document.getElementById('chat-quick-phrases');
    this.inputEl = document.getElementById('chat-text-input');
    this.btnSend = document.getElementById('chat-send-btn');
    this.btnVoice = document.getElementById('chat-voice-btn');
    this.btnVoiceCancel = document.getElementById('chat-voice-cancel');
    this.toastEl = document.getElementById('chat-inline-toast');

    this._bindUI();
    this._renderQuickPhrases();
    this._syncIdentityLabel();
    this._registerPanelManager();
    this._connectFirebase();
  }

  _loadProfileFromStorage() {
    try {
      const raw = localStorage.getItem('wkf_player_profile');
      if (raw) {
        const parsed = JSON.parse(raw);
        this.profile.gender = parsed.gender === 'boy' ? 'boy' : 'girl';
        this.profile.name = typeof parsed.name === 'string' ? parsed.name.trim() : '';
      }
    } catch {
      // ignore
    }
  }

  syncProfile(profile) {
    if (!profile) return;
    if (profile.gender) this.profile.gender = profile.gender === 'boy' ? 'boy' : 'girl';
    if (typeof profile.name === 'string') this.profile.name = profile.name.trim();
    this._syncIdentityLabel();
  }

  getSenderName() {
    return this.profile.name ? this.profile.name.slice(0, 16) : this.guestName;
  }

  getAvatarEmoji() {
    return this.profile.gender === 'boy' ? '👦' : '👧';
  }

  _syncIdentityLabel() {
    if (this.identityLabel) {
      this.identityLabel.textContent = `${this.getAvatarEmoji()} ${this.getSenderName()}`;
    }
  }

  _registerPanelManager() {
    const reg = () => {
      if (window.__wkfPanelManager) {
        window.__wkfPanelManager.register('chat', () => this._closeInternal(false));
        return true;
      }
      return false;
    };
    if (!reg()) {
      setTimeout(reg, 250);
    }
  }

  _bindUI() {
    const stopProp = (e) => e.stopPropagation();

    if (this.btnOpen) {
      this.btnOpen.addEventListener('pointerdown', stopProp);
      this.btnOpen.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.isOpen) this.close();
        else this.open();
      });
    }

    if (this.btnClose) {
      this.btnClose.addEventListener('pointerdown', stopProp);
      this.btnClose.addEventListener('click', (e) => {
        e.stopPropagation();
        this.close();
      });
    }

    if (this.backdrop) {
      this.backdrop.addEventListener('pointerdown', stopProp);
      this.backdrop.addEventListener('click', (e) => {
        if (e.target === this.backdrop) this.close();
      });
    }

    if (this.panel) {
      this.panel.addEventListener('pointerdown', stopProp);
      this.panel.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          this.close();
        }
      });
    }

    if (this.btnSend) {
      this.btnSend.addEventListener('click', (e) => {
        e.stopPropagation();
        this.sendTextMessage();
      });
    }

    if (this.inputEl) {
      this.inputEl.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          this.sendTextMessage();
        }
      });
    }

    if (this.btnVoice) {
      this.btnVoice.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.isRecording) {
          this.stopVoiceRecording(false);
        } else {
          this.startVoiceRecording();
        }
      });
    }

    if (this.btnVoiceCancel) {
      this.btnVoiceCancel.addEventListener('click', (e) => {
        e.stopPropagation();
        this.stopVoiceRecording(true);
      });
    }
  }

  _renderQuickPhrases() {
    if (!this.quickBar) return;
    this.quickBar.innerHTML = '';
    for (const phrase of QUICK_PHRASES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chat-quick-chip';
      btn.textContent = phrase;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.sendTextMessage(phrase);
      });
      this.quickBar.appendChild(btn);
    }
  }

  open() {
    if (this.isOpen) return;
    this._loadProfileFromStorage();
    this._syncIdentityLabel();
    window.__wkfPanelManager?.open('chat');
    this.isOpen = true;
    this.unreadCount = 0;
    this._updateUnreadBadge();
    this.backdrop?.classList.remove('hidden');
    this.player?.setModalPaused?.(true);
    this._scrollToBottom(true);
  }

  close() {
    if (window.__wkfPanelManager?.activePanel === 'chat') {
      window.__wkfPanelManager.close('chat');
    } else {
      this._closeInternal(true);
    }
  }

  _closeInternal(restorePlayer = true) {
    if (!this.isOpen && this.backdrop?.classList.contains('hidden')) return;
    this.isOpen = false;
    if (this.isRecording) {
      this.stopVoiceRecording(true);
    }
    this._stopActiveAudio();
    this.backdrop?.classList.add('hidden');
    this.inputEl?.blur();
    if (restorePlayer) {
      setTimeout(() => {
        // Only unpause if no other modal (like character select) took over
        const charOpen = !document.getElementById('char-select-modal')?.classList.contains('hidden');
        if (!charOpen) this.player?.setModalPaused?.(false);
      }, 80);
    } else {
      setTimeout(() => {
        const charOpen = !document.getElementById('char-select-modal')?.classList.contains('hidden');
        if (!charOpen) this.player?.setModalPaused?.(false);
      }, 80);
    }
  }

  _setConnectionStatus(state, label) {
    this.connected = state === 'online';
    if (this.statusDot) {
      this.statusDot.className = `chat-status-dot ${state}`;
    }
    if (this.statusText) {
      this.statusText.textContent = label;
    }
  }

  _showInlineToast(msg, isError = false) {
    if (!this.toastEl) return;
    this.toastEl.textContent = msg;
    this.toastEl.classList.toggle('error', isError);
    this.toastEl.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.toastEl?.classList.add('hidden');
    }, 2800);
  }

  _updateUnreadBadge() {
    if (!this.unreadBadge) return;
    if (this.unreadCount <= 0) {
      this.unreadBadge.classList.add('hidden');
      this.unreadBadge.textContent = '0';
    } else {
      this.unreadBadge.classList.remove('hidden');
      this.unreadBadge.textContent = this.unreadCount > 99 ? '99+' : String(this.unreadCount);
    }
  }

  _playNotifyChime() {
    if (this.isMutedFn?.()) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!this._audioCtx) this._audioCtx = new AudioCtx();
      if (this._audioCtx.state === 'suspended') return;
      const now = this._audioCtx.currentTime;
      const osc = this._audioCtx.createOscillator();
      const gain = this._audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.09);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      gain.connect(this._audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.19);
    } catch {
      // ignore audio errors
    }
  }

  _connectFirebase() {
    if (!db || firebaseInitError) {
      this._setConnectionStatus('offline', '暫時無法連線');
      return;
    }

    try {
      const connRef = ref(db, '.info/connected');
      onValue(
        connRef,
        (snap) => {
          if (snap.val() === true) {
            this._setConnectionStatus('online', '即時連線中');
          } else {
            this._setConnectionStatus('connecting', '連線中...');
          }
        },
        () => {
          this._setConnectionStatus('offline', '離線模式');
        }
      );

      const messagesQuery = query(ref(db, CHAT_PATH), limitToLast(MAX_HISTORY));
      onChildAdded(
        messagesQuery,
        (snapshot) => {
          const key = snapshot.key;
          if (!key || this.renderedKeys.has(key)) return;
          this.renderedKeys.add(key);

          const data = snapshot.val();
          if (!data || typeof data !== 'object') return;
          this._appendMessageBubble(key, data);

          const isMine = data.clientId === this.clientId;
          const isNewSinceBoot = typeof data.createdAt === 'number' && data.createdAt > this.bootTimestamp - 1500;
          if (!this.isOpen && !isMine && isNewSinceBoot) {
            this.unreadCount += 1;
            this._updateUnreadBadge();
            this._playNotifyChime();
          }
        },
        (err) => {
          console.warn('[ChatRoom] RTDB listener error:', err);
          this._setConnectionStatus('offline', '未能讀取訊息');
        }
      );
    } catch (err) {
      console.warn('[ChatRoom] Firebase setup error:', err);
      this._setConnectionStatus('offline', '聊天室離線');
    }
  }

  _scrollToBottom(force = false) {
    if (!this.messagesEl) return;
    const distFromBottom =
      this.messagesEl.scrollHeight - this.messagesEl.scrollTop - this.messagesEl.clientHeight;
    if (force || distFromBottom < 120) {
      requestAnimationFrame(() => {
        if (this.messagesEl) this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
      });
    }
  }

  _appendMessageBubble(key, msg) {
    if (!this.messagesEl) return;
    this.emptyEl?.classList.add('hidden');

    const isMine = msg.clientId === this.clientId;
    const row = document.createElement('div');
    row.className = `chat-msg-row ${isMine ? 'mine' : 'other'}`;
    row.dataset.key = key;

    const meta = document.createElement('div');
    meta.className = 'chat-msg-meta';

    const avatar = document.createElement('span');
    avatar.className = 'chat-msg-avatar';
    avatar.textContent = msg.avatar === '👦' ? '👦' : '👧';

    const nameSpan = document.createElement('span');
    nameSpan.className = 'chat-msg-sender';
    nameSpan.textContent = String(msg.sender || '小同學').slice(0, 18);

    meta.appendChild(avatar);
    meta.appendChild(nameSpan);

    if (msg.zone) {
      const zoneSpan = document.createElement('span');
      zoneSpan.className = 'chat-msg-zone';
      zoneSpan.textContent = String(msg.zone).slice(0, 16);
      meta.appendChild(zoneSpan);
    }

    const timeSpan = document.createElement('span');
    timeSpan.className = 'chat-msg-time';
    timeSpan.textContent = formatTime(msg.createdAt);
    meta.appendChild(timeSpan);

    const bubble = document.createElement('div');
    bubble.className = 'chat-msg-bubble';

    if (msg.type === 'voice' && typeof msg.audioData === 'string' && msg.audioData.startsWith('data:audio/')) {
      bubble.classList.add('voice-bubble');
      const playBtn = document.createElement('button');
      playBtn.type = 'button';
      playBtn.className = 'chat-voice-play-btn';
      playBtn.textContent = '▶️';
      playBtn.setAttribute('aria-label', '播放語音訊息');

      const wave = document.createElement('div');
      wave.className = 'chat-voice-wave';
      for (let i = 0; i < 5; i++) {
        const bar = document.createElement('span');
        wave.appendChild(bar);
      }

      const dur = document.createElement('span');
      dur.className = 'chat-voice-dur';
      dur.textContent = formatDuration(msg.durationSec);

      playBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._toggleVoicePlayback(msg.audioData, playBtn, bubble);
      });

      bubble.appendChild(playBtn);
      bubble.appendChild(wave);
      bubble.appendChild(dur);
    } else {
      bubble.textContent = String(msg.text || '').slice(0, MAX_TEXT_LEN);
    }

    row.appendChild(meta);
    row.appendChild(bubble);
    this.messagesEl.appendChild(row);

    // Keep DOM lightweight (max 60 rendered messages)
    while (this.messagesEl.children.length > MAX_HISTORY + 10) {
      const first = this.messagesEl.firstElementChild;
      if (first && first !== this.emptyEl) first.remove();
      else break;
    }

    this._scrollToBottom(isMine);
  }

  _stopActiveAudio() {
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
      } catch {
        // ignore
      }
      this.activeAudio = null;
    }
    if (this.activePlayBtn) {
      this.activePlayBtn.textContent = '▶️';
      this.activePlayBtn.closest('.voice-bubble')?.classList.remove('playing');
      this.activePlayBtn = null;
    }
  }

  _toggleVoicePlayback(dataUrl, playBtn, bubbleEl) {
    if (this.activePlayBtn === playBtn && this.activeAudio) {
      this._stopActiveAudio();
      return;
    }

    this._stopActiveAudio();
    this.voiceManager?.stop?.();

    try {
      const audio = new Audio(dataUrl);
      this.activeAudio = audio;
      this.activePlayBtn = playBtn;
      playBtn.textContent = '⏸️';
      bubbleEl.classList.add('playing');

      audio.addEventListener('ended', () => this._stopActiveAudio());
      audio.addEventListener('error', () => {
        this._stopActiveAudio();
        this._showInlineToast('此瀏覽器暫未能播放這段語音格式', true);
      });

      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          this._stopActiveAudio();
          this._showInlineToast('語音播放被瀏覽器阻擋，請再按一次', true);
        });
      }
    } catch {
      this._stopActiveAudio();
      this._showInlineToast('無法播放語音訊息', true);
    }
  }

  async sendTextMessage(overrideText = null) {
    if (!db) {
      this._showInlineToast('尚未連線至校園聊天伺服器', true);
      return;
    }
    const raw = overrideText !== null ? String(overrideText) : (this.inputEl?.value || '');
    const text = raw.trim().slice(0, MAX_TEXT_LEN);
    if (!text) return;

    const now = Date.now();
    if (now - this.lastSendAt < SEND_COOLDOWN_MS) {
      this._showInlineToast('傳送太快啦，請稍等一秒～');
      return;
    }
    this.lastSendAt = now;

    if (overrideText === null && this.inputEl) {
      this.inputEl.value = '';
    }

    try {
      await push(ref(db, CHAT_PATH), {
        type: 'text',
        text,
        sender: this.getSenderName(),
        avatar: this.getAvatarEmoji(),
        zone: this.getZoneLabelFn?.() || '',
        clientId: this.clientId,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('[ChatRoom] Send text failed:', err);
      this._showInlineToast('傳送失敗，請檢查網絡連線', true);
    }
  }

  async startVoiceRecording() {
    if (!db) {
      this._showInlineToast('尚未連線至校園聊天伺服器', true);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      this._showInlineToast('此瀏覽器暫不支援錄音功能', true);
      return;
    }

    this._stopActiveAudio();
    this.voiceManager?.stop?.();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = pickSupportedAudioMime();
      const options = { audioBitsPerSecond: 16000 };
      if (mimeType) options.mimeType = mimeType;

      const recorder = new MediaRecorder(stream, options);
      this.mediaStream = stream;
      this.mediaRecorder = recorder;
      this.audioChunks = [];
      this.recordCancelled = false;
      this.isRecording = true;
      this.recordStartAt = Date.now();

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) this.audioChunks.push(ev.data);
      };

      recorder.onstop = () => {
        this._cleanupStream();
        const elapsedSec = Math.max(1, Math.round((Date.now() - this.recordStartAt) / 1000));
        const chunks = this.audioChunks;
        this.audioChunks = [];
        this.isRecording = false;
        this._resetVoiceBtnUI();

        if (this.recordCancelled || !chunks.length) return;
        const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' });
        this._uploadVoiceBlob(blob, elapsedSec);
      };

      recorder.start();
      this._updateVoiceRecordingUI(0);
      this.btnVoiceCancel?.classList.remove('hidden');

      this.recordTimer = setInterval(() => {
        const sec = Math.floor((Date.now() - this.recordStartAt) / 1000);
        this._updateVoiceRecordingUI(sec);
        if (sec >= MAX_VOICE_SEC) {
          this.stopVoiceRecording(false);
        }
      }, 250);
    } catch (err) {
      this._cleanupStream();
      this.isRecording = false;
      this._resetVoiceBtnUI();
      console.warn('[ChatRoom] Microphone error:', err);
      this._showInlineToast('未能開啟咪高風，請允許瀏覽器錄音權限', true);
    }
  }

  stopVoiceRecording(cancel = false) {
    this.recordCancelled = cancel;
    clearInterval(this.recordTimer);
    this.recordTimer = null;
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.stop();
      } catch {
        this._cleanupStream();
        this.isRecording = false;
        this._resetVoiceBtnUI();
      }
    } else {
      this._cleanupStream();
      this.isRecording = false;
      this._resetVoiceBtnUI();
    }
    if (cancel) {
      this._showInlineToast('已取消錄音');
    }
  }

  _cleanupStream() {
    if (this.mediaStream) {
      try {
        this.mediaStream.getTracks().forEach((t) => t.stop());
      } catch {
        // ignore
      }
      this.mediaStream = null;
    }
    this.mediaRecorder = null;
  }

  _updateVoiceRecordingUI(sec) {
    if (!this.btnVoice) return;
    this.btnVoice.classList.add('recording');
    this.btnVoice.textContent = `⏹️ ${sec}s`;
    this.btnVoice.title = '點擊停止並傳送語音';
  }

  _resetVoiceBtnUI() {
    if (this.btnVoice) {
      this.btnVoice.classList.remove('recording');
      this.btnVoice.textContent = '🎙️';
      this.btnVoice.title = '點擊開始錄音（最長 12 秒）';
    }
    this.btnVoiceCancel?.classList.add('hidden');
  }

  _uploadVoiceBlob(blob, durationSec) {
    if (!blob || blob.size < 200) {
      this._showInlineToast('錄音時間太短，請再試一次');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl.startsWith('data:audio/')) {
        this._showInlineToast('語音編碼失敗，請再試一次', true);
        return;
      }
      if (dataUrl.length > MAX_VOICE_BYTES) {
        this._showInlineToast('語音檔案太大，請錄短少少（10 秒內）', true);
        return;
      }
      try {
        await push(ref(db, CHAT_PATH), {
          type: 'voice',
          audioData: dataUrl,
          durationSec: Math.min(MAX_VOICE_SEC, durationSec),
          sender: this.getSenderName(),
          avatar: this.getAvatarEmoji(),
          zone: this.getZoneLabelFn?.() || '',
          clientId: this.clientId,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('[ChatRoom] Send voice failed:', err);
        this._showInlineToast('語音傳送失敗，請檢查網絡', true);
      }
    };
    reader.readAsDataURL(blob);
  }
}
