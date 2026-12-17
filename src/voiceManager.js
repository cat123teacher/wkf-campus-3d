/**
 * Cantonese Speech Synthesis Manager (src/voiceManager.js)
 * - Zero external audio files; uses native window.speechSynthesis (Web Speech API)
 * - Prioritizes Hong Kong Cantonese (zh-HK / yue / Sinji / Cantonese), gently falls back to zh-TW / zh-CN
 * - Distinct pitch/rate profiles for Principal, Teacher, Boy, Girl & Narrator
 * - Sanitizes all emojis & decorative symbols before speaking; switches to en-GB for pure-English sentences
 * - Mobile touch-gesture unlock for iOS Safari / Android Chrome + localStorage persistence
 */

const STORAGE_KEY = 'wkf_voice_enabled_v1';

const VOICE_PROFILES = {
  principal: { pitch: 0.85, rate: 0.92 },
  teacher: { pitch: 1.05, rate: 0.96 },
  boy: { pitch: 1.25, rate: 1.06 },
  girl: { pitch: 1.38, rate: 1.06 },
  narrator: { pitch: 1.0, rate: 0.95 },
};

export function cleanTextForSpeech(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let text = raw;
  // Remove Unicode emojis, pictographs, variation selectors, ZWJ, keycap combining marks
  try {
    text = text.replace(/[\p{Extended_Pictographic}\uFE0F\u200D\u20E3]/gu, '');
  } catch {
    // Fallback regex for older JS engines without Unicode property escapes
    text = text.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, '');
  }
  // Remove decorative star-reward suffixes like (+5 ) or (+3 ) and extra arrows/bullets
  text = text
    .replace(/[（(]\s*\+\d+\s*[）)]/g, '')
    .replace(/[→←↑↓▲▼◄►·•|｜]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text;
}

function isPureEnglish(text) {
  return /^[A-Za-z0-9\s.,!?'"():;\-]+$/.test(text) && /[A-Za-z]/.test(text);
}

export class CampusVoiceManager {
  constructor({ isGlobalMutedFn } = {}) {
    this.supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
    this.isGlobalMutedFn = isGlobalMutedFn || (() => false);

    this.enabled = this._loadEnabled();
    this.isSpeaking = false;
    this.unlocked = false;

    this.zhVoice = null;
    this.enVoice = null;
    this._lastText = '';
    this._lastProfile = 'narrator';
    this._speakingListeners = new Set();

    if (this.supported) {
      this._loadVoices();
      try {
        window.speechSynthesis.onvoiceschanged = () => this._loadVoices();
      } catch {
        // ignore
      }
      this._bindMobileUnlock();
    }
  }

  _loadEnabled() {
    try {
      const val = localStorage.getItem(STORAGE_KEY);
      return val === null ? true : val === 'true';
    } catch {
      return true;
    }
  }

  _saveEnabled() {
    try {
      localStorage.setItem(STORAGE_KEY, String(this.enabled));
    } catch {
      // ignore
    }
  }

  _loadVoices() {
    if (!this.supported) return;
    try {
      const voices = window.speechSynthesis.getVoices() || [];
      if (voices.length === 0) return;

      // Priority 1: Hong Kong Cantonese (zh-HK / yue / Sinji / Hong Kong / Cantonese / 廣東話 / 粵語)
      const hkVoice = voices.find(
        (v) =>
          /zh[-_]hk|yue/i.test(v.lang || '') ||
          /sinji|hong\s*kong|cantonese|廣東話|粵語/i.test(v.name || '')
      );
      // Priority 2: zh-TW fallback
      const twVoice = voices.find((v) => /zh[-_]tw/i.test(v.lang || ''));
      // Priority 3: zh-CN or any zh fallback
      const cnVoice = voices.find((v) => /^zh/i.test(v.lang || ''));

      this.zhVoice = hkVoice || twVoice || cnVoice || null;
      this.enVoice =
        voices.find((v) => /en[-_]gb/i.test(v.lang || '')) ||
        voices.find((v) => /en[-_]us/i.test(v.lang || '')) ||
        voices.find((v) => /^en/i.test(v.lang || '')) ||
        null;

      if (!this._loggedVoice) {
        this._loggedVoice = true;
        console.log(
          `🗣️ [VoiceManager] 廣東話／中文語音：${
            this.zhVoice ? `${this.zhVoice.name} (${this.zhVoice.lang})` : '系統預設 zh-HK'
          }`
        );
      }
    } catch {
      // ignore
    }
  }

  _bindMobileUnlock() {
    const unlockOnce = () => {
      if (this.unlocked) return;
      this.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('touchstart', unlockOnce);
      window.removeEventListener('click', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('touchstart', unlockOnce, { passive: true });
    window.addEventListener('click', unlockOnce, { passive: true });
  }

  /**
   * Silent warm-up inside a user gesture to unlock iOS Safari & Android Chrome speech synthesis
   */
  unlock() {
    if (!this.supported || this.unlocked) return;
    try {
      this.unlocked = true;
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      u.rate = 2.0;
      window.speechSynthesis.speak(u);
    } catch {
      // ignore
    }
  }

  onSpeakingChange(fn) {
    this._speakingListeners.add(fn);
    return () => this._speakingListeners.delete(fn);
  }

  _setSpeaking(flag) {
    if (this.isSpeaking === flag) return;
    this.isSpeaking = flag;
    for (const fn of this._speakingListeners) {
      try {
        fn(flag);
      } catch {
        // ignore
      }
    }
  }

  setEnabled(flag) {
    this.enabled = !!flag;
    this._saveEnabled();
    if (!this.enabled) {
      this.stop();
    }
  }

  toggleEnabled() {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  stop() {
    if (!this.supported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
    this._setSpeaking(false);
  }

  /**
   * Speak a sentence in Hong Kong Cantonese (or en-GB if pure English).
   * Always cancels previous utterance first to prevent overlapping voices.
   */
  speak(rawText, profileKey = 'narrator', force = false) {
    this._lastText = rawText || '';
    this._lastProfile = profileKey;

    if (!this.supported) return false;
    if (!force && (!this.enabled || this.isGlobalMutedFn())) {
      this.stop();
      return false;
    }

    const cleaned = cleanTextForSpeech(rawText);
    if (!cleaned) return false;

    try {
      window.speechSynthesis.cancel();

      const u = new SpeechSynthesisUtterance(cleaned);
      const prof = VOICE_PROFILES[profileKey] || VOICE_PROFILES.narrator;
      u.pitch = prof.pitch;
      u.rate = prof.rate;
      u.volume = 1.0;

      if (isPureEnglish(cleaned)) {
        u.lang = 'en-GB';
        if (this.enVoice) u.voice = this.enVoice;
      } else {
        u.lang = this.zhVoice?.lang || 'zh-HK';
        if (this.zhVoice) u.voice = this.zhVoice;
      }

      u.onstart = () => this._setSpeaking(true);
      u.onend = () => this._setSpeaking(false);
      u.onerror = () => this._setSpeaking(false);

      this._setSpeaking(true);
      window.speechSynthesis.speak(u);
      return true;
    } catch {
      this._setSpeaking(false);
      return false;
    }
  }

  replay() {
    if (!this._lastText) return false;
    return this.speak(this._lastText, this._lastProfile, true);
  }

  /**
   * Bilingual sequential playback: speaks English (en-GB) first, then Hong Kong Cantonese (zh-HK)
   */
  speakBilingual(enText, zhText) {
    if (!this.supported || !this.enabled || this.isGlobalMutedFn()) return false;
    const cleanEn = cleanTextForSpeech(enText);
    const cleanZh = cleanTextForSpeech(zhText);
    if (!cleanEn && !cleanZh) return false;

    try {
      window.speechSynthesis.cancel();
      const uEn = new SpeechSynthesisUtterance(cleanEn);
      uEn.lang = 'en-GB';
      if (this.enVoice) uEn.voice = this.enVoice;
      uEn.rate = 0.92;
      uEn.pitch = 1.02;

      const uZh = new SpeechSynthesisUtterance(cleanZh);
      uZh.lang = this.zhVoice?.lang || 'zh-HK';
      if (this.zhVoice) uZh.voice = this.zhVoice;
      uZh.rate = 0.95;
      uZh.pitch = 1.05;

      uEn.onstart = () => this._setSpeaking(true);
      uZh.onend = () => this._setSpeaking(false);
      uZh.onerror = () => this._setSpeaking(false);

      window.speechSynthesis.speak(uEn);
      window.speechSynthesis.speak(uZh);
      return true;
    } catch {
      this._setSpeaking(false);
      return false;
    }
  }
}
