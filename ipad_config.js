/* Stage 238 iPad/Safari page configuration (runs after Module is declared, before the WebGPU runtime and game.js).
 * Query parameters:
 *   (no resolution parameter): the canvas follows the window (16:9 box x device pixel ratio, up to 2560x1440)
 *   render=WxH   fixed canvas backing-store resolution (locks the size)
 *   scale=N      fixed canvas size = 960x540 * N (e.g. ?scale=0.6667 -> 640x360; locks the size)
 *   cache=MB     Module.uewCacheMB (default 640 from ipad_config, 32 in singlefile.html)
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
  function even(n) { return Math.max(2, Math.round(n / 2) * 2); }
  var canvas = document.getElementById('canvas');
  var mode = 'auto', rw, rh, baseW, baseH;
  var MAXW = 2560, MAXH = 1440;
  // the canvas CSS box is already the 16:9 area that fits the window
  function fitSize() {
    var cw = canvas ? canvas.clientWidth : 0, ch = canvas ? canvas.clientHeight : 0;
    if (!(cw > 0 && ch > 0)) {
      var ww = window.innerWidth || 960, wh = window.innerHeight || 540;
      if (ww / wh > 16 / 9) { ch = wh; cw = wh * 16 / 9; } else { cw = ww; ch = ww * 9 / 16; }
    }
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = cw * dpr, h = ch * dpr;
    if (w > MAXW) { h *= MAXW / w; w = MAXW; }
    if (h > MAXH) { w *= MAXH / h; h = MAXH; }
    return { w: even(w), h: even(h) };
  }
  var render = q.get('render');
  if (render && /^\d+x\d+$/.test(render)) {
    var p = render.split('x');
    mode = 'render';
    rw = even(Math.max(160, Math.min(4096, +p[0])));
    rh = even(Math.max(90, Math.min(4096, +p[1])));
    baseW = rw; baseH = rh;
  } else if (q.get('scale') !== null && q.get('scale') !== '') {
    var sc = Math.max(0.25, Math.min(2, num('scale', 1)));
    mode = 'scale';
    rw = even(960 * sc);
    rh = even(540 * sc);
    baseW = rw; baseH = rh;
  } else {
    var fit = fitSize();
    baseW = fit.w; baseH = fit.h;
    rw = baseW; rh = baseH;
  }
  if (canvas) { canvas.width = rw; canvas.height = rh; }
  cfg.width = rw;
  cfg.height = rh;
  cfg.scale = +(rw / 960).toFixed(4);
  cfg.resolution = mode;
  // the engine creates its window at -screen-width/-screen-height and does not start larger than that
  if (window.Module && Array.isArray(Module.arguments)) {
    var A = Module.arguments;
    for (var ai = 0; ai + 1 < A.length; ai++) {
      if (A[ai] === '-screen-width') A[ai + 1] = String(rw);
      else if (A[ai] === '-screen-height') A[ai + 1] = String(rh);
    }
  }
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

  // Window-following resolution: the canvas backing store matches the CSS box x device pixel ratio (capped above),
  // and window resizes are passed to the engine as window-size events. render=WxH and scale=N lock one size.
  var res = window.uewRes = {
    mode: mode, width: rw, height: rh, baseW: baseW, baseH: baseH, changes: []
  };
  function applySize(w, h, why) {
    w = even(w); h = even(h);
    if (!canvas || (w === canvas.width && h === canvas.height)) { res.width = w; res.height = h; return; }
    canvas.width = w; canvas.height = h;
    res.width = w; res.height = h;
    res.changes.push({ w: w, h: h, why: why, t: Math.round(performance.now()) });
    if (res.changes.length > 40) res.changes.shift();
    // tell the engine the window (canvas) changed size, once its input queue exists (before that it reads the canvas size)
    if (window.Module && Module.uewInput) Module.uewInput.push([7, w, h, 0, 0]);
    console.log('[stage238] resolution ' + w + 'x' + h + ' (' + why + ')');
  }
  if (mode === 'auto') {
    var resizeTimer = 0;
    var onResize = function () {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        resizeTimer = 0;
        var fit = fitSize();
        baseW = res.baseW = fit.w; baseH = res.baseH = fit.h;
        applySize(baseW, baseH, 'window resized');
      }, 150);
    };
    if (typeof ResizeObserver === 'function' && canvas) new ResizeObserver(onResize).observe(canvas);
    window.addEventListener('resize', onResize);
  }
  res.setSize = function (w, h, why) { applySize(w, h, why || 'manual'); };
  res.stats = function () {
    return { mode: mode, w: res.width, h: res.height, baseW: res.baseW, baseH: res.baseH, changes: res.changes.length };
  };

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
