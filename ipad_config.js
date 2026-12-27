/* Stage 238 iPad/Safari page configuration (runs after Module is declared, before the WebGPU runtime and game.js).
 * Query parameters:
 *   render=WxH   canvas backing-store resolution (default 960x540, same as Stage 237)
 *   scale=0.5..1 scale factor of 960x540 (e.g. ?scale=0.6667 -> 640x360)
 *   cache=MB     Module.uewCacheMB (default 320 from index.html)
 *   gpu=MB       Module.uewGpuMB (reserved; recorded for diagnostics)
 *   touch=0|1    force the on-screen movement pad off/on (default: on for touch devices)
 *   nobc=1       test-only: hide texture-compression-bc from the adapter so the real BC CPU fallback runs
 *   fps=0|1      frame counter (handled by index.html)
 */
(function () {
  'use strict';
  var q = new URLSearchParams(location.search);
  function num(name, def) {
    var v = q.get(name);
    if (v === null || v === '') return def;
    var n = Number(v);
    return isFinite(n) ? n : def;
  }
  var cfg = {
    stage: 238,
    original: { width: 960, height: 540, cacheMB: (window.Module && Module.uewCacheMB) || 640 },
    nobc: q.get('nobc') === '1',
    touch: null
  };
  var canvas = document.getElementById('canvas');
  var rw = 960, rh = 540;
  var render = q.get('render');
  if (render && /^\d+x\d+$/.test(render)) {
    var p = render.split('x');
    rw = Math.max(160, Math.min(4096, +p[0]));
    rh = Math.max(90, Math.min(4096, +p[1]));
  } else {
    var sc = num('scale', 0.6667);
    sc = Math.max(0.25, Math.min(1, sc));
    rw = Math.max(2, Math.round(960 * sc / 2) * 2);
    rh = Math.max(2, Math.round(540 * sc / 2) * 2);
  }
  if (canvas) { canvas.width = rw; canvas.height = rh; }
  cfg.width = rw;
  cfg.height = rh;
  if (window.Module) {
    var cacheMB = num('cache', null);
    if (cacheMB !== null) Module.uewCacheMB = Math.max(16, cacheMB | 0);
    var gpuMB = num('gpu', null);
    if (gpuMB !== null) Module.uewGpuMB = Math.max(64, gpuMB | 0);
    cfg.cacheMB = Module.uewCacheMB;
    cfg.gpuMB = Module.uewGpuMB;
  }
  if (q.get('touch') === '0') cfg.touch = false;
  else if (q.get('touch') === '1') cfg.touch = true;
  window.UEW_IPAD_CONFIG = cfg;

  // Diagnostics and optional BC-fallback test switch. Wrapping navigator.gpu.requestAdapter records adapter facts and,
  // for ?nobc=1 only, hides texture-compression-bc so the unmodified Stage 231 CPU decoder path runs in the real game.
  var diag = window.uewDiag = window.uewDiag || {};
  diag.started = new Date().toISOString();
  diag.config = cfg;
  diag.adapter = null;
  diag.requests = 0;
  try {
    if (navigator.gpu && navigator.gpu.requestAdapter) {
      var origReqAdapter = navigator.gpu.requestAdapter.bind(navigator.gpu);
      navigator.gpu.requestAdapter = async function (opts) {
        diag.requests++;
        // Chrome on Windows ignores powerPreference and logs a warning for it: pass the same options without it
        var o = opts;
        if (o && o.powerPreference && /Windows/i.test(navigator.userAgent || '')) {
          o = Object.assign({}, o);
          delete o.powerPreference;
        }
        var a = await origReqAdapter(o);
        if (!a) { diag.adapter = { error: 'requestAdapter returned null' }; return a; }
        var info = null;
        try { if (a.info) info = { vendor: a.info.vendor, architecture: a.info.architecture, device: a.info.device, description: a.info.description }; } catch (e) { }
        var feats = Array.from(a.features || []);
        try { diag.adapter = { info: info, features: feats, isFallbackAdapter: !!a.isFallbackAdapter && typeof a.isFallbackAdapter === 'boolean' ? a.isFallbackAdapter : undefined, limits: a.limits ? Object.assign({}, a.limits) : null }; } catch (e) { diag.adapter = { info: info, features: feats }; }
        if (!cfg.nobc) return a;
        var filtered = feats.filter(function (f) { return f.indexOf('texture-compression-bc') !== 0; });
        var origReqDevice = a.requestDevice.bind(a);
        diag.nobcApplied = true;
        diag.nobcHidden = feats.filter(function (f) { return f.indexOf('texture-compression-bc') === 0; });
        console.log('[stage238] nobc=1: hiding ' + diag.nobcHidden.join(', ') + ' from the adapter');
        return {
          info: a.info, limits: a.limits, features: new Set(filtered), isFallbackAdapter: a.isFallbackAdapter,
          requestDevice: function (desc) {
            desc = Object.assign({}, desc || {});
            if (Array.isArray(desc.requiredFeatures)) {
              desc.requiredFeatures = desc.requiredFeatures.filter(function (f) { return f.indexOf('texture-compression-bc') !== 0; });
            }
            return origReqDevice(desc);
          }
        };
      };
    }
  } catch (e) {
    diag.adapterHookError = String(e && e.message || e);
    console.log('[stage238] adapter hook failed: ' + diag.adapterHookError);
  }
  // Capture the real WebAssembly memory and export facts from the streaming instantiate used by index.html.
  try {
    if (typeof WebAssembly.instantiateStreaming === 'function') {
      var origIS = WebAssembly.instantiateStreaming.bind(WebAssembly);
      WebAssembly.instantiateStreaming = function (src, imp) {
        return origIS(src, imp).then(function (r) {
          try {
            var ex = r.instance.exports;
            diag.memory = ex.memory;
            diag.memoryInitialMB = ex.memory ? +(ex.memory.buffer.byteLength / 1048576).toFixed(2) : null;
            var helpers = ['asyncify_start_unwind', 'asyncify_stop_unwind', 'asyncify_start_rewind', 'asyncify_stop_rewind', 'asyncify_get_state'];
            diag.instance = {
              exportCount: Object.keys(ex).length,
              helperExports: helpers.reduce(function (o, n) { o[n] = typeof ex[n] === 'function'; return o; }, {}),
              hasMemory: !!ex.memory
            };
          } catch (e) { diag.instanceHookError = String(e && e.message || e); }
          return r;
        });
      };
    }
  } catch (e) { diag.instantiateHookError = String(e && e.message || e); }
  console.log('[stage238] config ' + JSON.stringify(cfg));
})();
