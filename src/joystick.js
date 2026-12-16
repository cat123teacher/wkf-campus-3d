/**
 * 360° Analog Virtual Joystick (Mouse & Multi-Touch Friendly)
 * - Uses independent pointerId + setPointerCapture so left hand on joystick & right hand
 *   orbiting camera never conflict.
 * - Stops event propagation to prevent accidental ground click-to-move on release.
 * - Includes 0.12 deadzone & analog magnitude (0..1) for smooth Walk <-> Run control.
 */

export class VirtualJoystick {
  constructor({ zoneEl, baseEl, knobEl, deadzone = 0.12, onChange }) {
    this.zoneEl = zoneEl;
    this.baseEl = baseEl;
    this.knobEl = knobEl;
    this.deadzone = deadzone;
    this.onChange = onChange;

    this.activePointerId = null;
    this.visible = true;
    this.state = { x: 0, y: 0, magnitude: 0 };

    if (!this.zoneEl || !this.baseEl || !this.knobEl) return;

    this.zoneEl.classList.remove('hidden');
    this._bindEvents();
  }

  setVisible(visible) {
    this.visible = visible;
    if (!this.zoneEl) return;
    this.zoneEl.classList.toggle('hidden', !visible);
    if (!visible) this.reset();
  }

  reset() {
    this.activePointerId = null;
    this.state = { x: 0, y: 0, magnitude: 0 };
    if (this.knobEl) {
      this.knobEl.classList.remove('dragging');
      this.knobEl.style.transform = 'translate(-50%, -50%)';
    }
    this.baseEl?.classList.remove('active');
    if (this.onChange) this.onChange(0, 0, 0);
  }

  _updateFromPointer(clientX, clientY) {
    const rect = this.baseEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxRadius = rect.width * 0.36; // ~43px on 120px base

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);

    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }

    // Visual knob movement (zero transition lag while dragging)
    this.knobEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;

    // Normalized coordinates: x = right (+), y = up (+)
    const rawX = dx / maxRadius;
    const rawY = -dy / maxRadius;
    const rawMag = Math.min(1.0, Math.hypot(rawX, rawY));

    if (rawMag < this.deadzone) {
      this.state = { x: 0, y: 0, magnitude: 0 };
      if (this.onChange) this.onChange(0, 0, 0);
      return;
    }

    // Smoothly remap magnitude past deadzone to (0..1] while preserving exact 360° angle
    const normMag = (rawMag - this.deadzone) / (1.0 - this.deadzone);
    const dirX = rawX / rawMag;
    const dirY = rawY / rawMag;
    const outX = dirX * normMag;
    const outY = dirY * normMag;

    this.state = { x: outX, y: outY, magnitude: normMag };
    if (this.onChange) this.onChange(outX, outY, normMag);
  }

  _bindEvents() {
    this.zoneEl.addEventListener('pointerdown', (e) => {
      if (this.activePointerId !== null) return;
      e.stopPropagation();
      e.preventDefault();
      this.activePointerId = e.pointerId;
      try {
        this.zoneEl.setPointerCapture(e.pointerId);
      } catch {
        // ignore if pointer capture unsupported
      }
      this.baseEl.classList.add('active');
      this.knobEl.classList.add('dragging');
      this._updateFromPointer(e.clientX, e.clientY);
    });

    this.zoneEl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.activePointerId) return;
      e.stopPropagation();
      e.preventDefault();
      this._updateFromPointer(e.clientX, e.clientY);
    });

    const handleRelease = (e) => {
      if (e.pointerId !== this.activePointerId) return;
      e.stopPropagation();
      e.preventDefault();
      try {
        this.zoneEl.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      this.reset();
    };

    this.zoneEl.addEventListener('pointerup', handleRelease);
    this.zoneEl.addEventListener('pointercancel', handleRelease);
    this.zoneEl.addEventListener('lostpointercapture', () => {
      if (this.activePointerId !== null) this.reset();
    });
  }
}
