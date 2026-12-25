/* Stage 238 touch movement controls for iPad.
 * Maps a compact on-screen D-pad to the keyboard events the real game.js input handler already reads.
 * The canvas keeps its existing one-finger -> left mouse mapping for menus and camera drag.
 * The pad is semi-transparent, sits in the bottom-left corner, and can be hidden with the small top-right toggle. */
(function () {
  'use strict';
  var cfg = window.UEW_IPAD_CONFIG || {};
  var isTouch = (navigator.maxTouchPoints || 0) > 0 || ('ontouchstart' in window) || window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  var visible = cfg.touch === true ? true : (cfg.touch === false ? false : isTouch);
  if (!visible) return;

  var style = document.createElement('style');
  style.textContent = [
    '#uew-touch{position:fixed;inset:0;z-index:4;pointer-events:none;font-family:system-ui,-apple-system,sans-serif;}',
    '#uew-pad{position:absolute;left:max(14px,env(safe-area-inset-left));bottom:max(16px,env(safe-area-inset-bottom));',
    'width:188px;height:188px;pointer-events:none;opacity:.82;transition:opacity .15s;}',
    '#uew-pad.uew-hidden{display:none;}',
    '#uew-pad button{position:absolute;width:60px;height:60px;margin:0;padding:0;border-radius:14px;',
    'border:1px solid rgba(255,255,255,.4);background:rgba(0,0,0,.42);color:#fff;font-size:20px;line-height:1;',
    'touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;',
    'pointer-events:auto;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 10px rgba(0,0,0,.35);}',
    '#uew-pad button:active,#uew-pad button.uew-down{background:rgba(255,255,255,.32);border-color:rgba(255,255,255,.8);}',
    '#uew-pad .uew-up{left:64px;top:0;}#uew-pad .uew-left{left:0;top:64px;}',
    '#uew-pad .uew-right{left:128px;top:64px;}#uew-pad .uew-down{left:64px;top:128px;}',
    '#uew-touch-toggle{position:absolute;top:max(8px,env(safe-area-inset-top));right:max(10px,env(safe-area-inset-right));',
    'pointer-events:auto;min-width:44px;height:36px;padding:0 10px;border-radius:10px;border:1px solid rgba(255,255,255,.3);',
    'background:rgba(0,0,0,.38);color:#e5e5e5;font-size:12px;line-height:1;touch-action:none;-webkit-tap-highlight-color:transparent;}'
  ].join('');
  document.head.appendChild(style);

  var root = document.createElement('div');
  root.id = 'uew-touch';
  var pad = document.createElement('div');
  pad.id = 'uew-pad';
  var keys = [
    { code: 'KeyW', key: 'w', vk: 87, cls: 'uew-up', label: '\u25B2', aria: 'Move forward' },
    { code: 'KeyA', key: 'a', vk: 65, cls: 'uew-left', label: '\u25C0', aria: 'Move left' },
    { code: 'KeyS', key: 's', vk: 83, cls: 'uew-down', label: '\u25BC', aria: 'Move back' },
    { code: 'KeyD', key: 'd', vk: 68, cls: 'uew-right', label: '\u25B6', aria: 'Move right' }
  ];
  var byPointer = new Map();
  var byCode = new Map();
  function emit(type, code, key, vk) {
    var ev = new KeyboardEvent(type, { code: code, key: key, bubbles: true, cancelable: true });
    try { Object.defineProperty(ev, 'keyCode', { get: function () { return vk; } }); Object.defineProperty(ev, 'which', { get: function () { return vk; } }); } catch (e) { }
    window.dispatchEvent(ev);
  }
  function releasePointer(id) {
    var code = byPointer.get(id);
    if (!code) return;
    byPointer.delete(id);
    var still = false;
    byPointer.forEach(function (c) { if (c === code) still = true; });
    if (!still) {
      var k = byCode.get(code);
      if (k) { byCode.delete(code); if (k.btn) k.btn.classList.remove('uew-down'); emit('keyup', k.code, k.key, k.vk); }
    }
  }
  function releaseAll() { Array.from(byPointer.keys()).forEach(releasePointer); }
  keys.forEach(function (k) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = k.cls; b.textContent = k.label; b.setAttribute('aria-label', k.aria); b.tabIndex = -1;
    function down(e) {
      e.preventDefault(); e.stopPropagation();
      try { b.setPointerCapture(e.pointerId); } catch (err) { }
      if (byPointer.has(e.pointerId)) return;
      byPointer.set(e.pointerId, k.code);
      if (!byCode.has(k.code)) {
        byCode.set(k.code, { code: k.code, key: k.key, vk: k.vk, btn: b });
        b.classList.add('uew-down');
        emit('keydown', k.code, k.key, k.vk);
      }
    }
    b.addEventListener('pointerdown', down, { passive: false });
    b.addEventListener('pointerup', function (e) { e.preventDefault(); e.stopPropagation(); releasePointer(e.pointerId); }, { passive: false });
    b.addEventListener('pointercancel', function (e) { e.preventDefault(); e.stopPropagation(); releasePointer(e.pointerId); }, { passive: false });
    b.addEventListener('lostpointercapture', function (e) { releasePointer(e.pointerId); });
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    // Keep iOS Safari from starting scroll, zoom, selection or a synthetic click under the pad.
    b.addEventListener('touchstart', function (e) { e.preventDefault(); e.stopPropagation(); }, { passive: false });
    b.addEventListener('touchmove', function (e) { e.preventDefault(); e.stopPropagation(); }, { passive: false });
    b.addEventListener('touchend', function (e) { e.preventDefault(); e.stopPropagation(); }, { passive: false });
    pad.appendChild(b);
  });
  var toggle = document.createElement('button');
  toggle.id = 'uew-touch-toggle';
  toggle.type = 'button';
  toggle.textContent = 'Controls';
  toggle.setAttribute('aria-label', 'Hide or show movement controls');
  function syncToggle() {
    pad.classList.toggle('uew-hidden', !padShown);
    toggle.textContent = padShown ? 'Hide' : 'Controls';
  }
  var padShown = true;
  toggle.addEventListener('pointerdown', function (e) {
    e.preventDefault(); e.stopPropagation();
    padShown = !padShown; releaseAll(); syncToggle();
  }, { passive: false });
  toggle.addEventListener('touchstart', function (e) { e.preventDefault(); e.stopPropagation(); }, { passive: false });
  toggle.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); });
  root.appendChild(pad); root.appendChild(toggle);
  function mount() { if (!document.body.contains(root)) document.body.appendChild(root); syncToggle(); }
  if (document.body) mount(); else window.addEventListener('DOMContentLoaded', mount);
  window.addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', function () { if (document.hidden) releaseAll(); });
  window.uewTouchControls = { visible: true, pad: pad, releaseAll: releaseAll, keys: keys.map(function (k) { return k.code; }),
    activeKeys: function () { return Array.from(byCode.keys()); }, padShown: function () { return padShown; } };
})();
