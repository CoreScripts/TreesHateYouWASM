/* Stage 238 metrics: wraps runtime entry points without editing the frozen Stage 232 runtime.
 * Runs after uew_webgpu_runtime.js defines the global lexical UEWG, before game.js starts. */
(function () {
  'use strict';
  var d = window.uewDiag = window.uewDiag || {};
  d.bc = { decodes: 0, ok: 0, fail: 0, formats: {}, errors: 0 };
  d.frames = { samples: [], maxDt: 0 };
  d.errors = d.errors || [];
  try {
    if (typeof UEWG !== 'undefined') {
      var origDecode = UEWG.__bcDecodeUpload;
      if (typeof origDecode === 'function') {
        UEWG.__bcDecodeUpload = function (t) {
          d.bc.decodes++;
          var fmt = (t && t.__bcFmt) || 'unknown';
          d.bc.formats[fmt] = (d.bc.formats[fmt] || 0) + 1;
          var r = origDecode.apply(this, arguments);
          if (r) d.bc.ok++; else d.bc.fail++;
          return r;
        };
      }
      var origInit = UEWG.uewg_init_impl;
      if (typeof origInit === 'function') {
        UEWG.uewg_init_impl = async function (cw, ch) {
          var r = await origInit.apply(this, arguments);
          d.init = {
            canvasW: cw, canvasH: ch, result: r,
            features: (Module.uewg && Module.uewg.features) ? Array.from(Module.uewg.features) : null
          };
          return r;
        };
      }
    } else {
      d.metricsError = 'UEWG global not visible';
    }
  } catch (e) {
    d.metricsError = String(e && e.message || e);
  }

  var lastT = performance.now(), lastP = 0, lastSample = lastT, maxMem = 0;
  function sample() {
    var now = performance.now();
    var p = (window.Module && Module.uewPresents) || 0;
    var dt = now - lastT;
    if (dt > d.frames.maxDt) d.frames.maxDt = Math.round(dt);
    if (now - lastSample >= 1000) {
      var fps = (p - lastP) * 1000 / (now - lastSample);
      d.frames.samples.push({ t: Math.round(now), fps: +fps.toFixed(2), presents: p });
      if (d.frames.samples.length > 120) d.frames.samples.shift();
      lastP = p; lastSample = now;
    }
    lastT = now;
    try {
      var m = (d.memory && d.memory.buffer) ? d.memory.buffer.byteLength : 0;
      if (m > maxMem) maxMem = m;
      d.memNowMB = +(m / 1048576).toFixed(1);
      d.memMaxMB = +(maxMem / 1048576).toFixed(1);
    } catch (e) { }
    var c = document.getElementById('canvas');
    if (c) d.canvas = { w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight };
    d.presents = p;
    var st = document.getElementById('status');
    d.status = st ? st.textContent : '';
    try {
      if (Module.uewg) {
        if (Module.uewg.errors) d.gpuErrors = Module.uewg.errors;
        if (Module.uewg.draws) d.draws = Module.uewg.draws;
        if (Module.uewg.frames) d.gpuFrames = Module.uewg.frames;
        if (Module.uewg.lost) d.deviceLost = true;
        if (Module.uewg.features) d.deviceFeatures = Array.from(Module.uewg.features);
      }
    } catch (e) { }
    requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
  window.addEventListener('error', function (e) { d.errors.push(String(e.message || e)); });
  window.addEventListener('unhandledrejection', function (e) { d.errors.push(String(e.reason)); });
})();
