// include: shell.js
/**
 * @license
 * Copyright 2010 The Emscripten Authors
 * SPDX-License-Identifier: MIT
 */
// The Module object: Our interface to the outside world. We import
// and export values on it. There are various ways Module can be used:
// 1. Not defined. We create it here
// 2. A function parameter, function(moduleArg) => Promise<Module>
// 3. pre-run appended it, var Module = {}; ..generated code..
// 4. External script tag defines var Module.
// We need to check if Module already exists (e.g. case 3 above).
// Substitution will be replaced with actual code on later stage of the build,
// this way Closure Compiler will not mangle it (e.g. case 4. above).
// Note that if you want to run closure, and also to use Module
// after the generated code, you will need to define   var Module = {};
// before the code. Then that object will be used in the code, and you
// can continue to use Module afterwards as well.
var Module = typeof Module != 'undefined' ? Module : {};

// Determine the runtime environment we are in. You can customize this by
// setting the ENVIRONMENT setting at compile time (see settings.js).

// Attempt to auto-detect the environment
var ENVIRONMENT_IS_WEB = typeof window == 'object';
var ENVIRONMENT_IS_WORKER = typeof WorkerGlobalScope != 'undefined';
// N.b. Electron.js environment is simultaneously a NODE-environment, but
// also a web environment.
var ENVIRONMENT_IS_NODE = typeof process == 'object' && typeof process.versions == 'object' && typeof process.versions.node == 'string' && process.type != 'renderer';
var ENVIRONMENT_IS_SHELL = !ENVIRONMENT_IS_WEB && !ENVIRONMENT_IS_NODE && !ENVIRONMENT_IS_WORKER;

if (ENVIRONMENT_IS_NODE) {

}

// --pre-jses are emitted after the Module integration code, so that they can
// refer to Module (if they choose; they can also define Module)
// include: C:\Users\nurza\Downloads\Trees Hate You WebPort\_work\rootmotion_source_recovery\tools\stage231\package\runtime\web\uew_files.js
// Game files fetched on demand in 1 MB blocks (host_remote.c). data/index.txt lists every file;
// data/<id> is its first part and data/<id>.<n> the rest.
(() => {
  if (typeof ENVIRONMENT_IS_PTHREAD != "undefined" && ENVIRONMENT_IS_PTHREAD) return;   // page-side only; worker threads skip it
  const BLOCK = 1 << 20;
  const F = Module.uewFiles = {
    base: Module.uewDataUrl || "data/", alts: (Module.uewDataFallbacks || []).slice(), part: 16 << 20, cacheMax: (Module.uewCacheMB || 640) << 20,
    files: [], byPath: new Map(), dirs: new Map(), cache: new Map(), cacheBytes: 0, pending: new Map(), next: new Map(), whole: new Map(),
    fetched: 0,
  };
  const norm = p => p.replace(/\\/g, "/").replace(/\/+/g, "/").replace(/\/$/, "").toLowerCase();
  const key = (id, b) => id * 1048576 + b;
  // something a green thread may be blocked on has finished: end an idle wait now instead of at its timer
  Module.uewWake = () => { const w = Module.uewIdleWake; if (w) { Module.uewIdleWake = null; w(); } };

  F.load = text => {
    const lines = text.split(/\r?\n/);
    const head = lines[0].split(" ");
    if (head[0] != "uewasm-files") throw new Error("bad data/index.txt");
    F.part = +head[2];
    // keyed by the lowercased path; listings keep the names' own case (games build paths from what they list)
    const addDir = (orig, name, e) => {
      const p = norm(orig);
      let d = F.dirs.get(p);
      if (!d) {
        d = new Map();
        F.dirs.set(p, d);
        const i = orig.lastIndexOf("/");
        if (i >= 0) addDir(orig.slice(0, i), orig.slice(i + 1), { dir: true });
      }
      if (name && !d.has(name)) d.set(name, e);
    };
    for (let i = 1; i < lines.length; i++) {
      if (!lines[i]) continue;
      const [size, mtime, flags, path, blocks] = lines[i].split("\t");
      const f = { id: F.files.length, size: +size, mtime: +mtime, stub: flags == "1", z: flags == "2", blocks };
      F.files.push(f);
      const n = norm(path);
      F.byPath.set(n, f);
      const j = path.lastIndexOf("/");
      addDir(path.slice(0, j), path.slice(j + 1), f);
    }
  };
  F.lookup = p => {
    p = norm(p);
    return F.byPath.get(p) || (F.dirs.has(p) ? { dir: true } : null);
  };
  F.list = p => {
    const d = F.dirs.get(norm(p));
    if (!d) return null;
    let s = "";
    for (const [name, e] of d) s += `${name}\t${e.dir ? 1 : 0}\t${e.size || 0}\t${e.mtime || 0}\n`;
    return s;
  };

  // what the game is still waiting on: bytes of game files requested from the index and not here yet. Shown after
  // "Starting…" in the loading label (F.loading)
  const LD = { keys: new Set(), left: 0, done: 0, file: new Map(), names: null, text: "", at: -1e9 };
  const ldAdd = (id, b) => {
    const f = F.files[id];
    if (!f || f.stub || !f.size) return;
    const k = key(id, b);
    if (LD.keys.has(k)) return;
    LD.keys.add(k);
    const len = Math.min(BLOCK, f.size - b * BLOCK);
    LD.left += len;
    let e = LD.file.get(id);
    if (!e) LD.file.set(id, e = { left: 0 });
    e.left += len;
  };
  const ldDone = (id, b) => {
    const k = key(id, b);
    if (!LD.keys.has(k)) return;
    LD.keys.delete(k);
    const len = Math.min(BLOCK, F.files[id].size - b * BLOCK);
    LD.left -= len;
    LD.done += len;
    const e = LD.file.get(id);
    if (e) e.left -= len;
  };
  F.loading = () => {
    const now = performance.now();
    if (now - LD.at < 250) return LD.text;
    LD.at = now;
    const mb = n => (n / 1048576).toFixed(n >= 10485760 ? 0 : 1);
    if (!LD.left) {
      LD.text = LD.done ? mb(LD.done) + " MB of game files loaded, the game is setting up" : "";
      return LD.text;
    }
    if (!LD.names) { LD.names = new Map(); for (const [p, f] of F.byPath) if (!LD.names.has(f.id)) LD.names.set(f.id, p); }
    const list = [];
    for (const [id, e] of LD.file) if (e.left > 0) list.push([id, e.left]);
    list.sort((a, b) => b[1] - a[1]);
    const short = p => { p = (p || "?").replace(/^\//, ""); return p.length > 32 ? "…" + p.slice(-31) : p; };
    const tot = LD.done + LD.left;
    const top = list.slice(0, 2).map(([id, left]) => short(LD.names.get(id)) + " " + mb(left) + " MB").join(", ");
    LD.text = mb(tot - LD.left) + " of " + mb(tot) + " MB of game files loaded, " + mb(LD.left) + " MB left: " + top + (list.length > 2 ? ", +" + (list.length - 2) + " more" : "");
    return LD.text;
  };
  Module.uewLoadDetail = F.loading;
  const get = k => {
    const v = F.cache.get(k);
    if (v) { F.cache.delete(k); F.cache.set(k, v); }
    return v;
  };
  const put = (k, buf) => {
    if (F.cache.has(k)) return;
    F.cache.set(k, buf);
    ldDone(Math.floor(k / 1048576), k % 1048576);
    F.cacheBytes += buf.byteLength;
    while (F.cacheBytes > F.cacheMax) {
      // keep prefetched blocks the game has not read yet (T.qset); drop the oldest other block instead.
      // When every cached block is still waiting to be read, drop the oldest prefetched one too, so the
      // cache never grows past its limit and the game's own blocks are not pushed out again and again
      let k0;
      for (const kk of F.cache.keys()) if (!T.qset.has(kk)) { k0 = kk; break; }
      if (k0 === undefined) {
        k0 = F.cache.keys().next().value;
        if (k0 === undefined) break;
        if (T.qset.delete(k0)) {
          const f0 = F.files[Math.floor(k0 / 1048576)];
          if (f0) T.qBytes = Math.max(0, T.qBytes - Math.min(BLOCK, f0.size - (k0 % 1048576) * BLOCK));
          const qi = T.q.indexOf(k0);
          if (qi >= 0) T.q.splice(qi, 1);
        }
      }
      const v0 = F.cache.get(k0);
      F.cache.delete(k0);
      F.cacheBytes -= v0.byteLength;
    }
  };
  const name = (id, part) => part ? `${id}.${part}` : `${id}`;
  const url = (id, part) => F.base + name(id, part);
  // files come from another origin (a CDN), or from the same server as the page (the local package)
  const REMOTE = (() => { try { return new URL(F.base, location.href).origin !== location.origin; } catch (e) { return true; } })();
  // bytes [from, to) of one part (all of it when from is null): over HTTP, or from the page itself in a single-file build
  const E = Module.uewEmbed;
  // disk copy (Cache Storage): whole parts saved by the background downloader (diskStart, below). A read slices the
  // stored blob, which stays on disk, so a part the downloader already has costs no download, this visit or the next
  const D = { on: !E && Module.uewDiskCache !== false && typeof caches != "undefined" && !!self.isSecureContext,
              c: null, have: new Set(), blobs: new Map(), done: 0, total: 0, bytes: 0, off: false };
  // published builds (uewPreloadAll): the game starts only once every part is in the disk copy (preRun, below)
  D.finished = new Promise(r => { D.finish = r; });
  F.disk = D;
  const diskBlob = async n => {
    if (!D.c || !D.have.has(n)) return null;
    let b = D.blobs.get(n);
    if (b) return b;
    try { const r = await D.c.match(F.base + n); b = r ? await r.blob() : null; } catch (e) { b = null; }
    if (b) { if (D.blobs.size > 32) D.blobs.clear(); D.blobs.set(n, b); }
    else D.have.delete(n);
    return b;
  };
  F.busy = 0;
  // at most 6 part downloads at once (the browser's own limit per server), shared by game reads and prefetches, so a
  // long prefetch list cannot put many whole parts in memory at the same time
  const net = { n: 0, max: 3, q: [] };
  const netSlot = fn => new Promise((ok, no) => {
    const start = () => {
      net.n++;
      let p;
      try { p = Promise.resolve(fn()); } catch (e) { p = Promise.reject(e); }
      p.then(v => { net.n--; const nx = net.q.shift(); if (nx) nx(); ok(v); },
             e => { net.n--; const nx = net.q.shift(); if (nx) nx(); no(e); });
    };
    if (net.n < net.max) start(); else net.q.push(start);
  });
  const fetchPart = async (id, part, from, to) => {
    const bl = await diskBlob(name(id, part));
    if (bl) return { status: from == null ? 200 : 206, buf: new Uint8Array(await (from == null ? bl : bl.slice(from, to)).arrayBuffer()) };
    F.busy++;
    try { return await netSlot(() => fetchNet(id, part, from, to)); } finally { F.busy--; }
  };
  const fetchNet = async (id, part, from, to) => {
    if (E) {
      const b = E.part(name(id, part));
      if (!b) throw new Error(`missing embedded part ${name(id, part)}`);
      return { status: from == null ? 200 : 206, buf: new Uint8Array(await (from == null ? b : b.slice(from, to)).arrayBuffer()) };
    }
    const u = url(id, part);
    const fetchFull = async () => {
      let last = null;
      // the main server first, then the fallback servers (a CDN can refuse a file for a while).
      // The normal cache goes first: a part fetched before (this visit or an earlier one) comes from the browser cache.
      // If a cache entry cannot be used, a reload fetch gets the part straight from the server
      for (const b of [F.base].concat(F.alts)) {
        const u2 = b + name(id, part);
        for (const mode of ['default', 'reload']) {
          try {
            const r = await fetch(u2, { cache: mode });
            if (r.ok) return { status: r.status, buf: new Uint8Array(await r.arrayBuffer()) };
            last = new Error(`HTTP ${r.status} for ${u2}`);
            if (r.status >= 400 && r.status !== 408 && r.status !== 429) break;
          } catch (e) { last = e; }
        }
      }
      throw last || new Error(`Failed to fetch ${u}`);
    };
    // a part on another server (a CDN): ask for it whole. jsDelivr ignores Range headers, and a whole response
    // is also what the browser cache can keep for the next visit. All reads of one part share a single download
    if (from == null || REMOTE) {
      let p = F.whole.get(u);
      if (!p) {
        p = fetchFull();
        F.whole.set(u, p);
        const drop = () => { F.whole.delete(u); };
        p.then(drop, drop);
      }
      return await p;
    }
    // same server: one range request, with the full part as the fallback for servers without Range support
    try {
      const r = await fetch(u, { headers: { Range: `bytes=${from}-${to - 1}` } });
      if (r && r.ok) {
        const buf = new Uint8Array(await r.arrayBuffer());
        if (buf.length > 0) return { status: r.status, buf };
      }
    } catch (e) {}
    return await fetchFull();
  };

  // where each block of a file sits: raw files are plain slices, deflated ones follow the size list in the index
  const layout = f => {
    if (f.L) return f.L;
    if (!f.z) {
      const per = F.part / BLOCK, n = Math.max(1, Math.ceil(f.size / BLOCK));
      f.L = Array.from({ length: n }, (_, b) => ({ part: Math.floor(b / per), off: (b % per) * BLOCK, len: Math.min(BLOCK, f.size - b * BLOCK) }));
    } else {
      let part = 0, used = 0;
      f.L = f.blocks.split(",").map(x => {
        const len = parseInt(x, 16);
        if (used && used + len > F.part) { part++; used = 0; }
        const e = { part, off: used, len };
        used += len;
        return e;
      });
    }
    return f.L;
  };
  const inflate = async buf =>
    new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
  const unpack = (f, b, buf) => {
    const raw = Math.min(BLOCK, f.size - b * BLOCK);
    return f.z && buf.length != raw ? inflate(buf) : buf;
  };

  async function download(f, b) {
    if (f.stub) return new Uint8Array(Math.min(BLOCK, f.size - b * BLOCK));
    const L = layout(f), e = L[b];
    const whole = L.length == 1;
    for (let attempt = 0; ; attempt++) {
      try {
        const t0 = performance.now();
        F.inflight = (F.inflight || 0) + 1;
        F.maxInflight = Math.max(F.maxInflight || 0, F.inflight);
        const r = await fetchPart(f.id, e.part, whole ? null : e.off, e.off + e.len);
        let buf = r.buf;
        F.fetched += buf.length;
        F.requests = (F.requests || 0) + 1;
        F.inflight--;
        F.fetchMs = (F.fetchMs || 0) + performance.now() - t0;
        if (window.uewStats) {
          const st = (F.per || (F.per = new Map())), e = st.get(f.id) || { n: 0, bytes: 0, uniq: new Set() };
          e.n++; e.bytes += buf.length; e.uniq.add(b); st.set(f.id, e);
        }
        if (!whole && r.status == 200) {
          // no Range support on this server: keep every block of the part
          for (let i = 0; i < L.length; i++)
            if (i != b && L[i].part == e.part && !F.cache.has(key(f.id, i)))
              put(key(f.id, i), await unpack(f, i, buf.slice(L[i].off, L[i].off + L[i].len)));
          buf = buf.slice(e.off, e.off + e.len);
        }
        return await unpack(f, b, buf);
      } catch (err_) {
        if (attempt >= 3) throw err_;
        await new Promise(r => setTimeout(r, 500 << attempt));
      }
    }
  }

  const block = (id, b) => {
    const k = key(id, b);
    const hit = get(k);
    if (hit) return hit;
    let p = F.pending.get(k);
    if (!p) {
      ldAdd(id, b);
      p = download(F.files[id], b).then(buf => { F.pending.delete(k); F.failed.delete(k); put(k, buf); Module.uewWake(); return buf; },
                                         e => { F.pending.delete(k); F.failed.add(k); Module.uewWake(); throw e; });
      F.pending.set(k, p);
    }
    return p;
  };

  // several neighbouring blocks in one request (browsers allow only 6 at a time per server, so fewer, bigger ones win)
  const blocks = (id, b0, b1) => {
    const f = F.files[id];
    if (f.stub || b1 <= b0) { for (let b = b0; b <= b1; b++) { const r = block(id, b); if (r instanceof Promise) r.catch(() => {}); } return; }
    const L = layout(f);
    if (L.length == 1) { const r = block(id, b0); if (r instanceof Promise) r.catch(() => {}); return; }
    let run = [];
    const go = () => {
      if (!run.length) return;
      const bs = run;
      run = [];
      if (bs.length == 1) { block(id, bs[0]).catch(() => {}); return; }
      for (const b of bs) ldAdd(id, b);
      const first = L[bs[0]], lastE = L[bs[bs.length - 1]], from = first.off, to = lastE.off + lastE.len;
      const all = (async () => {
        for (let attempt = 0; ; attempt++) {
          try {
            const t0 = performance.now();
            const r = await fetchPart(f.id, first.part, from, to);
            let buf = r.buf;
            // a server without Range support sends the whole part: keep its other blocks as well, so the
            // game's later reads of them need no new download
            if (r.status == 200 && buf.length > to - from) {
              for (let i = 0; i < L.length; i++) {
                const e2 = L[i], k2 = key(id, i);
                if (e2.part !== first.part || (i >= bs[0] && i <= bs[bs.length - 1]) || F.cache.has(k2) || F.pending.has(k2)) continue;
                unpack(f, i, buf.slice(e2.off, e2.off + e2.len)).then(v => { if (!F.cache.has(k2) && !F.pending.has(k2)) put(k2, v); }).catch(() => {});
              }
            }
            if (r.status == 200 && buf.length >= to) buf = buf.slice(from, to);
            if (buf.length != to - from) throw new Error(`HTTP ${r.status}: ${buf.length} bytes for ${url(f.id, first.part)}`);
            F.fetched += buf.length;
            F.requests = (F.requests || 0) + 1;
            F.fetchMs = (F.fetchMs || 0) + performance.now() - t0;
            if (window.uewStats) {
              const st = (F.per || (F.per = new Map())), e = st.get(f.id) || { n: 0, bytes: 0, uniq: new Set() };
              e.n++; e.bytes += buf.length; for (const b of bs) e.uniq.add(b); st.set(f.id, e);
            }
            return buf;
          } catch (err_) {
            if (attempt >= 3) throw err_;
            await new Promise(r => setTimeout(r, 500 << attempt));
          }
        }
      })();
      for (const b of bs) {
        const k = key(id, b), e = L[b];
        const pr = all.then(buf => unpack(f, b, buf.slice(e.off - from, e.off - from + e.len)))
          .then(v => { F.pending.delete(k); F.failed.delete(k); put(k, v); Module.uewWake(); return v; },
                e => { F.pending.delete(k); F.failed.add(k); Module.uewWake(); throw e; });
        pr.catch(() => {});
        F.pending.set(k, pr);
      }
    };
    for (let b = b0; b <= b1; b++) {
      const k = key(id, b);
      if (F.cache.has(k) || F.pending.has(k)) { go(); continue; }
      if (run.length && L[run[0]].part != L[b].part) go();
      run.push(b);
    }
    go();
  };

  const ahead = (id, off, len) => {
    const f = F.files[id], end = off + len;
    const seq = F.next.get(id) === off;
    F.next.set(id, end);
    if (!seq) return;
    const last = Math.floor((f.size - 1) / BLOCK), b = Math.floor(end / BLOCK);
    if (b <= last) blocks(id, b, Math.min(last, b + 7));
  };

  // boot plan: the blocks the game read up to its first few hundred frames, in order, kept from the last session.
  // The next boot fetches them a window ahead of the game (starting while the wasm is still compiling).
  const T = { key: "", sig: "", seen: new Set(), order: [], rec: true, plan: [], pos: 0, q: [], qset: new Set(), qBytes: 0,
              record: /[?&]record=1(&|$)/.test(location.search), posted: 0 };
  // prefetched blocks kept in memory at most: the game can read them at once, and the rest of the cache stays free
  const qMax = () => Math.min(128 << 20, F.cacheMax >> 1);
  const pump = () => {
    while (T.pos < T.plan.length && T.q.length < 160 && T.qBytes < qMax()) {
      const [id, b0, n] = T.plan[T.pos];
      const f = F.files[id];
      if (!f) { T.pos++; continue; }
      const last = Math.floor((f.size - 1) / BLOCK);
      // one planned run can be longer than the qMax budget: fetch only the blocks that fit now and keep
      // the rest of the run in the plan, so the prefetched blocks never pin more than half of the cache
      const room = Math.max(BLOCK, qMax() - T.qBytes);
      const take = Math.max(1, Math.min(n, Math.floor(room / BLOCK)));
      if (take < n) T.plan[T.pos] = [id, b0 + take, n - take]; else T.pos++;
      const b1 = Math.min(last, b0 + take - 1);
      blocks(id, b0, b1);
      for (let b = b0; b <= b1; b++) { const k = key(id, b); if (!T.qset.has(k)) { T.qset.add(k); T.q.push(k); T.qBytes += Math.min(BLOCK, f.size - b * BLOCK); } }
    }
  };
  const touch = (id, b0, b1) => {
    for (let b = b0; b <= b1; b++) {
      const k = key(id, b);
      // the game reached a planned block: everything planned before it is behind us too
      if (T.qset.has(k)) {
        let x;
        do {
          x = T.q.shift(); T.qset.delete(x);
          T.qBytes = Math.max(0, T.qBytes - Math.min(BLOCK, F.files[Math.floor(x / 1048576)].size - (x % 1048576) * BLOCK));
        } while (x !== k);
        pump();
      }
      if (T.rec && !T.seen.has(k)) { T.seen.add(k); T.order.push(k); }
    }
    if (T.rec && !T.record && T.order.length > 20000) save();
  };
  const runsOf = () => {
    const runs = [];
    for (const k of T.order) {
      const id = Math.floor(k / 1048576), b = k % 1048576, r = runs[runs.length - 1];
      if (r && r[0] === id && r[1] + r[2] === b) r[2]++;
      else runs.push([id, b, 1]);
    }
    return runs;
  };
  const save = () => {
    if (!T.rec || T.record) return;
    T.rec = false;
    try { localStorage.setItem(T.key, runsOf().map(r => r.join(":")).join(",")); } catch (e) {}
  };
  // the file read order of a normal start, recorded from a real first start (274 blocks, 259 MB). A first visit uses
  // it, so its boot files download while the wasm compiles, as a returning visit does with its own recorded plan.
  // It applies only to the same data index (sig).
  const BOOT = { sig: "160:700034751", runs: "158:0:124,5:0:1,4:0:1,9:0:16,67:0:1,68:0:1,6:0:1,63:0:1,10:0:1,7:0:2,8:0:6,64:0:1,63:5:1,69:0:1,17:0:1,69:1:2,70:0:4,69:3:1,70:4:4,69:4:1,70:8:25,69:5:1,70:33:12,69:6:2,70:45:44,69:8:1,71:0:1,69:9:1,70:89:1,69:10:2,17:1:1,18:0:1,65:0:1,159:0:1,130:0:1,128:0:1,133:0:1,131:0:1,63:1:4,71:1:1" };
  F.boot = async () => {
    T.sig = F.files.length + ":" + F.files.reduce((a, f) => (a + f.size) % 1e15, 0);
    T.key = "uewBoot:" + location.pathname + ":" + T.sig;
    // the game image is read whole at startup: fetch it now, alongside the code download and compile
    const img = !E && F.byPath.get("/image.bin");
    if (img) blocks(img.id, 0, Math.floor((img.size - 1) / BLOCK));
    const parse = s => s && !E ? s.split(",").map(r => r.split(":").map(Number)) : [];
    // the visitor's own plan is at hand at once, with no network round trip
    let saved = "";
    if (!E && !T.record) try { saved = localStorage.getItem(T.key) || ""; } catch (e) {}
    T.plan = parse(saved);
    if (!T.plan.length && T.sig === BOOT.sig && !Module.uewNoBootPlan) T.plan = parse(BOOT.runs);
    pump();
    if (T.record) {
      // ?record=1: record the whole session and save the plan to the dev server (serve.py) every 5 s
      setInterval(() => {
        if (T.order.length == T.posted) return;
        T.posted = T.order.length;
        fetch("__bootplan", { method: "POST", body: "uewasm-boot 1 " + T.sig + "\n" + runsOf().map(r => r.join(":")).join(",") + "\n" }).catch(() => {});
      }, 5000);
    } else {
      const t = setInterval(() => { if ((Module.uewPresents | 0) >= 300) { clearInterval(t); save(); } }, 1000);
    }
    diskStart();
  };

  // background downloader: every part of the game's files goes to the disk copy, the boot plan's first (in the order
  // the game reads them), then the rest, two at a time and only while the game itself is not waiting on downloads.
  // A copy made for other data (the build changed) is deleted.
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const diskStart = async () => {
    if (!D.on) { D.finish(); return; }
    try {
      const pre = "uew-data:" + location.pathname + ":";
      const nm = pre + T.sig;
      for (const k of await caches.keys()) if (k.startsWith(pre) && k != nm) caches.delete(k);
      D.c = await caches.open(nm);
      for (const r of await D.c.keys()) D.have.add(r.url.slice(r.url.lastIndexOf("/") + 1));
    } catch (e) { D.on = false; D.c = null; D.finish(); return; }
    const order = [], seen = new Set();
    const add = n => { if (!seen.has(n)) { seen.add(n); order.push(n); } };
    const partsOf = (f, b0, b1) => { const L = layout(f); for (let b = b0; b <= b1 && b < L.length; b++) add(name(f.id, L[b].part)); };
    for (const [id, b0, n] of T.plan) { const f = F.files[id]; if (f && !f.stub && f.size) partsOf(f, b0, b0 + n - 1); }
    if (Module.uewDiskAll !== false) for (const f of F.files) if (!f.stub && f.size) partsOf(f, 0, 1 << 30);
    D.total = order.length;
    D.done = order.filter(n => D.have.has(n)).length;
    let i = 0;
    const worker = async () => {
      while (i < order.length && !D.off) {
        const n = order[i++];
        if (D.have.has(n)) continue;
        // the game's own reads come first: wait while the game downloads or has not drawn a frame yet
        while ((F.busy > 0 || !D.up) && !D.pre) await sleep(150);
        try {
          let r = null;
          for (const b of [F.base].concat(F.alts)) {
            for (const mode of ['default', 'reload']) {
              try {
                const q = await fetch(b + n, { cache: mode });
                if (q.ok) { r = q; break; }
                if (q.status >= 400 && q.status !== 408 && q.status !== 429) break;
              } catch (e) {}
            }
            if (r) break;
          }
          if (!r) continue;
          const len = +(r.headers.get("Content-Length") || 0);
          await D.c.put(F.base + n, r);
          D.have.add(n);
          D.done++;
          D.bytes += len;
        } catch (e) {
          // out of storage: stop and keep what is saved
          if (e && e.name == "QuotaExceededError") D.off = true;
          await sleep(1000);
        }
      }
    };
    // before the game starts (uewPreloadAll) the downloads have the network to themselves: more at once
    D.pre = !!Module.uewPreloadAll && !T.record;
    // otherwise the copy waits until the game has drawn its first frames (60 s at most), so the game's own
    // downloads get the connection while it starts
    D.up = D.pre;
    if (!D.up) {
      const t0 = performance.now();
      const wait = async () => { while ((Module.uewPresents | 0) < 3 && performance.now() - t0 < 60000) await sleep(250); D.up = true; };
      wait();
    }
    Promise.all(Array.from({ length: D.pre ? 6 : 2 }, worker)).finally(() => { D.pre = false; D.finish(); });
  };

  const copy = (bufs, b0, off, len, dst) => {
    let done = 0;
    for (let i = 0; i < bufs.length; i++) {
      const s = i ? 0 : off - b0 * BLOCK, n = Math.min(bufs[i].length - s, len - done);
      HEAPU8.set(bufs[i].subarray(s, s + n), dst + done);
      done += n;
    }
    return done;
  };

  F.readCached = (id, off, len, dst) => {
    dst = Number(dst);
    if (!len) return 0;
    const b0 = Math.floor(off / BLOCK), b1 = Math.floor((off + len - 1) / BLOCK), bufs = [];
    for (let b = b0; b <= b1; b++) {
      const v = get(key(id, b));
      if (!v) return -1;
      bufs.push(v);
    }
    touch(id, b0, b1);
    ahead(id, off, len);
    return copy(bufs, b0, off, len, dst);
  };

  // non-blocking form for green threads: start the downloads, poll ready() (true once every block is in, or one failed)
  F.failed = new Set();
  F.start = (id, off, len) => {
    const b0 = Math.floor(off / BLOCK), b1 = Math.floor((off + len - 1) / BLOCK);
    // a miss in a big file (pak reads hop around): the blocks after it usually follow soon, fetch them in the same request
    const last = Math.floor((F.files[id].size - 1) / BLOCK);
    blocks(id, b0, Math.min(last, b1 + 7));
    touch(id, b0, b1);
    ahead(id, off, len);
  };
  F.ready = (id, off, len) => {
    const b0 = Math.floor(off / BLOCK), b1 = Math.floor((off + len - 1) / BLOCK);
    for (let b = b0; b <= b1; b++) {
      const k = key(id, b);
      if (F.failed.has(k)) return 1;
      if (!get(k)) return 0;
    }
    return 1;
  };

  // debug: which files were downloaded most, and how often blocks came down again after leaving the cache
  F.report = () => {
    const paths = new Map();
    for (const [p, f] of F.byPath) paths.set(f.id, p);
    return [`disk copy ${D.done} / ${D.total} parts (${(D.bytes / 1048576).toFixed(0)} MB this visit)`, `boot plan ${T.plan.length} runs, at ${T.pos}, ${T.q.length} ahead, recorded ${T.order.length} blocks (${T.rec ? "still recording" : "saved"})`, `${F.requests} requests, ${(F.fetchMs / F.requests).toFixed(1)} ms each on average, up to ${F.maxInflight} at once`].concat([...(F.per || [])].sort((x, y) => y[1].bytes - x[1].bytes).slice(0, 15)
      .map(([id, e]) => `${(e.bytes / 1048576).toFixed(0)} MB in ${e.n} (${e.uniq.size} distinct blocks of ${Math.ceil(F.files[id].size / BLOCK)}) ${paths.get(id)}`)).join("\n");
  };

  F.read = async (id, off, len, dst) => {
    dst = Number(dst);
    const b0 = Math.floor(off / BLOCK), b1 = Math.floor((off + len - 1) / BLOCK), want = [];
    for (let b = b0; b <= b1; b++) want.push(block(id, b));
    touch(id, b0, b1);
    ahead(id, off, len);
    try {
      return copy(await Promise.all(want), b0, off, len, dst);
    } catch (e) {
      err(`[files] ${e.message}`);
      return -1;
    }
  };

  // the index (and the boot plan's downloads) start now, alongside the wasm download and compile
  const getIndex = async () => {
    for (const b of [F.base].concat(F.alts)) {
      try {
        // no-cache: check with the server that the cached index is the current one (a small file, cheap to revalidate)
        for (const mode of ['no-cache', 'reload']) {
          const r = await fetch(b + "index.txt", { cache: mode });
          if (r.ok) return await r.text();
          if (r.status >= 400 && r.status !== 408 && r.status !== 429) break;
        }
      } catch (e) {}
    }
    return null;
  };
  const index = (E ? Promise.resolve(E.index) : getIndex())
    .then(t => { if (t) { F.load(t); F.boot(); } else err("[files] no data/index.txt, game files unavailable"); })
    .catch(e => err(`[files] ${e.message}`));
  Module.preRun = [].concat(Module.preRun || []);
  Module.preRun.push(() => {
    addRunDependency("uew-files");
    index.finally(() => removeRunDependency("uew-files"));
    // published builds: every game file downloaded and every recorded shader compiled before the game starts
    if (Module.uewPreloadAll && !T.record && !E) {
      addRunDependency("uew-preload");
      index.then(() => D.finished).then(() => self.uewWarm && self.uewWarm.ready).catch(() => {})
        .finally(() => removeRunDependency("uew-preload"));
    }
  });
})();
// end include: C:\Users\nurza\Downloads\Trees Hate You WebPort\_work\rootmotion_source_recovery\tools\stage231\package\runtime\web\uew_files.js
// include: C:\Users\nurza\Downloads\Trees Hate You WebPort\_work\rootmotion_source_recovery\tools\stage231\package\runtime\web\uew_save.js
// The save folder lives in IndexedDB so progress and settings survive reloads.
(() => {
  if (typeof ENVIRONMENT_IS_PTHREAD != "undefined" && ENVIRONMENT_IS_PTHREAD) return;   // page-side only; worker threads skip it
  const dir = Module.uewSave;
  if (!dir) return;
  let busy = false;
  const flush = () => {
    if (busy) return;
    busy = true;
    FS.syncfs(false, e => { busy = false; if (e) err(`[save] ${e}`); });
  };
  Module.preRun = [].concat(Module.preRun || []);
  Module.preRun.push(() => {
    FS.mkdirTree(dir);
    FS.mount(IDBFS, {}, dir);
    addRunDependency("uew-save");
    FS.syncfs(true, e => {
      if (e) err(`[save] ${e}`);
      // tests: window.uewSeedFiles = { "path/under/the/save/folder": base64 } puts files in place before the game starts
      const seed = typeof window !== "undefined" && window.uewSeedFiles;
      if (seed) for (const [rel, b64] of Object.entries(seed)) {
        const p = dir + "/" + rel, bin = atob(b64), a = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
        FS.mkdirTree(p.slice(0, p.lastIndexOf("/")));
        FS.writeFile(p, a);
      }
      // graphics preset by device (UE3 games): ?quality=low|medium|high or localStorage "uewQuality" pick one by hand;
      // otherwise school Chromebooks, phones and small machines get low. Written when the pick changes or is missing,
      // so what the player sets in the game's own menu stays until then
      const tiers = Module.uewTiers || {};
      if (Object.keys(tiers).length) {
        let tier = new URLSearchParams(location.search).get("quality");
        try { tier = tier || localStorage.getItem("uewQuality"); } catch (_) {}
        if (!tiers[tier]) {
          const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 8, ua = navigator.userAgent || "";
          tier = /CrOS|Android|iPhone|iPad|Mobile/.test(ua) || cores <= 4 || mem <= 4 ? "low" : cores <= 8 || mem < 8 ? "medium" : "high";
        }
        const files = tiers[tier] || {}, mark = dir + "/.uewasm-quality";
        // the preset's name and a hash of its text: a build with different settings for the same preset installs them again
        let h = 2166136261;
        const all = JSON.stringify(files);
        for (let i = 0; i < all.length; i++) h = Math.imul(h ^ all.charCodeAt(i), 16777619);
        const stamp = tier + ":" + (h >>> 0).toString(16);
        let prev = "";
        try { prev = FS.readFile(mark, { encoding: "utf8" }); } catch (_) {}
        const missing = Object.keys(files).some(rel => { try { FS.stat(dir + "/" + rel); return false; } catch (_) { return true; } });
        if (prev !== stamp || missing) {
          for (const [rel, text] of Object.entries(files)) {
            const p = dir + "/" + rel;
            FS.mkdirTree(p.slice(0, p.lastIndexOf("/")));
            FS.writeFile(p, text);
          }
          FS.writeFile(mark, stamp);
        }
        Module.uewQuality = tier;
        out(`[unitykit] graphics preset: ${tier}${prev === stamp && !missing ? "" : " (applied)"}`);
      }
      // UE3: Rocket League's "High Quality" / "Quality" render detail draws team colours wrong through the D3D9 path (orange
      // comes out neon green), so the player's own settings file is put back to Performance detail on each start
      // (?hq=1 skips this, to test)
      if (Object.keys(tiers).length && !new URLSearchParams(location.search).has("hq")) {
        const force = Module.uewForceSettings || { bAllowHighQualityMaterials: "False", DetailMode: "0" };
        const walk = (d, depth) => {
          let names = [];
          try { names = FS.readdir(d); } catch (_) { return; }
          for (const n of names) {
            if (n === "." || n === "..") continue;
            const p = d + "/" + n;
            let st;
            try { st = FS.stat(p); } catch (_) { continue; }
            if (FS.isDir(st.mode)) { if (depth < 10) walk(p, depth + 1); continue; }
            if (!/SystemSettings\.ini$/i.test(n) || /^Default/i.test(n)) continue;
            let text;
            try { text = FS.readFile(p, { encoding: "utf8" }); } catch (_) { continue; }
            const lines = text.split(/\r?\n/);
            let inSec = false, changed = false;
            const seen = new Set();
            let secEnd = -1;
            for (let i = 0; i < lines.length; i++) {
              const l = lines[i].trim();
              if (l.startsWith("[")) { if (inSec) { secEnd = i; inSec = false; } if (l.toLowerCase() === "[systemsettings]") inSec = true; continue; }
              if (!inSec) continue;
              const m = /^([A-Za-z_]\w*)\s*=(.*)$/.exec(l);
              if (m && Object.prototype.hasOwnProperty.call(force, m[1])) {
                seen.add(m[1]);
                if (m[2].trim() !== force[m[1]]) { lines[i] = m[1] + "=" + force[m[1]]; changed = true; }
              }
            }
            const add = Object.keys(force).filter(k => !seen.has(k)).map(k => k + "=" + force[k]);
            if (add.length && (secEnd >= 0 || inSec)) { lines.splice(secEnd >= 0 ? secEnd : lines.length, 0, ...add); changed = true; }
            if (changed) { FS.writeFile(p, lines.join("\r\n")); out(`[unitykit] ${n}: render detail set to Performance`); }
          }
        };
        walk(dir, 0);
      }
      // settings the build asks for (Unreal quality, say): a marked block put back at the end of the file on each start.
      // A repeated key's last value wins, so it outranks what the game saved there itself
      for (const [rel, text] of Object.entries(Module.uewSeed || {})) {
        const p = dir + "/" + rel, b = "; UnityWasm begin\n", e = "; UnityWasm end\n";
        let old = "";
        try { old = FS.readFile(p, { encoding: "utf8" }).replace(/\r\n/g, "\n"); } catch (_) {}
        const i = old.indexOf(b), j = old.indexOf(e);
        if (i >= 0 && j > i) old = old.slice(0, i) + old.slice(j + e.length);
        FS.mkdirTree(p.slice(0, p.lastIndexOf("/")));
        FS.writeFile(p, old + (old && !old.endsWith("\n") ? "\n" : "") + b + text + e);
      }
      removeRunDependency("uew-save");
      setInterval(flush, 5000);
      addEventListener("pagehide", flush);
      addEventListener("visibilitychange", () => { if (document.visibilityState == "hidden") flush(); });
    });
  });
})();
// end include: C:\Users\nurza\Downloads\Trees Hate You WebPort\_work\rootmotion_source_recovery\tools\stage231\package\runtime\web\uew_save.js


var arguments_ = [];
var thisProgram = './this.program';
var quit_ = (status, toThrow) => {
  throw toThrow;
};

// `/` should be present at the end if `scriptDirectory` is not empty
var scriptDirectory = '';
function locateFile(path) {
  if (Module['locateFile']) {
    return Module['locateFile'](path, scriptDirectory);
  }
  return scriptDirectory + path;
}

// Hooks that are implemented differently in different runtime environments.
var readAsync, readBinary;

if (ENVIRONMENT_IS_NODE) {

  // These modules will usually be used on Node.js. Load them eagerly to avoid
  // the complexity of lazy-loading.
  var fs = require('fs');
  var nodePath = require('path');

  scriptDirectory = __dirname + '/';

// include: node_shell_read.js
/**
 * @license
 * Copyright 2019 The Emscripten Authors
 * SPDX-License-Identifier: MIT
 */

readBinary = (filename) => {
  // We need to re-wrap `file://` strings to URLs.
  filename = isFileURI(filename) ? new URL(filename) : filename;
  var ret = fs.readFileSync(filename);
  return ret;
};

readAsync = async (filename, binary = true) => {
  // See the comment in the `readBinary` function.
  filename = isFileURI(filename) ? new URL(filename) : filename;
  var ret = fs.readFileSync(filename, binary ? undefined : 'utf8');
  return ret;
};
// end include: node_shell_read.js
  if (process.argv.length > 1) {
    thisProgram = process.argv[1].replace(/\\/g, '/');
  }

  arguments_ = process.argv.slice(2);

  // MODULARIZE will export the module in the proper place outside, we don't need to export here
  if (typeof module != 'undefined') {
    module['exports'] = Module;
  }

  quit_ = (status, toThrow) => {
    process.exitCode = status;
    throw toThrow;
  };

} else

// Note that this includes Node.js workers when relevant (pthreads is enabled).
// Node.js workers are detected as a combination of ENVIRONMENT_IS_WORKER and
// ENVIRONMENT_IS_NODE.
if (ENVIRONMENT_IS_WEB || ENVIRONMENT_IS_WORKER) {
  if (ENVIRONMENT_IS_WORKER) { // Check worker, not web, since window could be polyfilled
    scriptDirectory = self.location.href;
  } else if (typeof document != 'undefined' && document.currentScript) { // web
    scriptDirectory = document.currentScript.src;
  }
  // blob urls look like blob:http://site.com/etc/etc and we cannot infer anything from them.
  // otherwise, slice off the final part of the url to find the script directory.
  // if scriptDirectory does not contain a slash, lastIndexOf will return -1,
  // and scriptDirectory will correctly be replaced with an empty string.
  // If scriptDirectory contains a query (starting with ?) or a fragment (starting with #),
  // they are removed because they could contain a slash.
  if (scriptDirectory.startsWith('blob:')) {
    scriptDirectory = '';
  } else {
    scriptDirectory = scriptDirectory.slice(0, scriptDirectory.replace(/[?#].*/, '').lastIndexOf('/')+1);
  }

  {
// include: web_or_worker_shell_read.js
/**
 * @license
 * Copyright 2019 The Emscripten Authors
 * SPDX-License-Identifier: MIT
 */

  readAsync = async (url) => {
    var response = await fetch(url, { credentials: 'same-origin' });
    if (response.ok) {
      return response.arrayBuffer();
    }
    throw new Error(response.status + ' : ' + response.url);
  };
// end include: web_or_worker_shell_read.js
  }
} else
{
}

var out = console.log.bind(console);
var err = console.error.bind(console);

// end include: shell.js

// include: preamble.js
/**
 * @license
 * Copyright 2010 The Emscripten Authors
 * SPDX-License-Identifier: MIT
 */

// === Preamble library stuff ===

// Documentation for the public APIs defined in this file must be updated in:
//    site/source/docs/api_reference/preamble.js.rst
// A prebuilt local version of the documentation is available at:
//    site/build/text/docs/api_reference/preamble.js.txt
// You can also build docs locally as HTML or other formats in site/
// An online HTML version (which may be of a different version of Emscripten)
//    is up at http://kripken.github.io/emscripten-site/docs/api_reference/preamble.js.html

var wasmBinary;

// Wasm globals

var wasmMemory;

//========================================
// Runtime essentials
//========================================

// whether we are quitting the application. no code should run after this.
// set in exit() and abort()
var ABORT = false;

// set by exit() and abort().  Passed to 'onExit' handler.
// NOTE: This is also used as the process return code code in shell environments
// but only when noExitRuntime is false.
var EXITSTATUS;

// In STRICT mode, we only define assert() when ASSERTIONS is set.  i.e. we
// don't define it at all in release modes.  This matches the behaviour of
// MINIMAL_RUNTIME.
// TODO(sbc): Make this the default even without STRICT enabled.
/** @type {function(*, string=)} */
function assert(condition, text) {
  if (!condition) {
    // This build was created without ASSERTIONS defined.  `assert()` should not
    // ever be called in this configuration but in case there are callers in
    // the wild leave this simple abort() implementation here for now.
    abort(text);
  }
}

// Memory management

var HEAP,
/** @type {!Int8Array} */
  HEAP8,
/** @type {!Uint8Array} */
  HEAPU8,
/** @type {!Int16Array} */
  HEAP16,
/** @type {!Uint16Array} */
  HEAPU16,
/** @type {!Int32Array} */
  HEAP32,
/** @type {!Uint32Array} */
  HEAPU32,
/** @type {!Float32Array} */
  HEAPF32,
/* BigInt64Array type is not correctly defined in closure
/** not-@type {!BigInt64Array} */
  HEAP64,
/* BigUint64Array type is not correctly defined in closure
/** not-t@type {!BigUint64Array} */
  HEAPU64,
/** @type {!Float64Array} */
  HEAPF64;

var runtimeInitialized = false;

var runtimeExited = false;

/**
 * Indicates whether filename is delivered via file protocol (as opposed to http/https)
 * @noinline
 */
var isFileURI = (filename) => filename.startsWith('file://');

// include: runtime_shared.js
/**
 * @license
 * Copyright 2024 The Emscripten Authors
 * SPDX-License-Identifier: MIT
 */

// include: runtime_stack_check.js
/**
 * @license
 * Copyright 2019 The Emscripten Authors
 * SPDX-License-Identifier: MIT
 */

// end include: runtime_stack_check.js
// include: runtime_exceptions.js
/**
 * @license
 * Copyright 2023 The Emscripten Authors
 * SPDX-License-Identifier: MIT
 */

// end include: runtime_exceptions.js
// include: runtime_debug.js
/**
 * @license
 * Copyright 2020 The Emscripten Authors
 * SPDX-License-Identifier: MIT
 */

// end include: runtime_debug.js
// include: memoryprofiler.js
/**
 * @license
 * Copyright 2015 The Emscripten Authors
 * SPDX-License-Identifier: MIT
 */

// end include: memoryprofiler.js


function updateMemoryViews() {
  var b = wasmMemory.buffer;
  HEAP8 = new Int8Array(b);
  HEAP16 = new Int16Array(b);
  HEAPU8 = new Uint8Array(b);
  HEAPU16 = new Uint16Array(b);
  HEAP32 = new Int32Array(b);
  HEAPU32 = new Uint32Array(b);
  HEAPF32 = new Float32Array(b);
  HEAPF64 = new Float64Array(b);
  HEAP64 = new BigInt64Array(b);
  HEAPU64 = new BigUint64Array(b);
}

// end include: runtime_shared.js
function preRun() {
  if (Module['preRun']) {
    if (typeof Module['preRun'] == 'function') Module['preRun'] = [Module['preRun']];
    while (Module['preRun'].length) {
      addOnPreRun(Module['preRun'].shift());
    }
  }
  // Begin ATPRERUNS hooks
  callRuntimeCallbacks(onPreRuns);
  // End ATPRERUNS hooks
}

function initRuntime() {
  runtimeInitialized = true;

  // Begin ATINITS hooks
  if (!Module['noFSInit'] && !FS.initialized) FS.init();
TTY.init();
  // End ATINITS hooks

  wasmExports['__wasm_call_ctors']();

  // Begin ATPOSTCTORS hooks
  FS.ignorePermissions = false;
  // End ATPOSTCTORS hooks
}

function preMain() {
  // No ATMAINS hooks
}

function exitRuntime() {
  ___funcs_on_exit(); // Native atexit() functions
  // Begin ATEXITS hooks
  FS.quit();
TTY.shutdown();
IDBFS.quit();
  // End ATEXITS hooks
  runtimeExited = true;
}

function postRun() {

  if (Module['postRun']) {
    if (typeof Module['postRun'] == 'function') Module['postRun'] = [Module['postRun']];
    while (Module['postRun'].length) {
      addOnPostRun(Module['postRun'].shift());
    }
  }

  // Begin ATPOSTRUNS hooks
  callRuntimeCallbacks(onPostRuns);
  // End ATPOSTRUNS hooks
}

// A counter of dependencies for calling run(). If we need to
// do asynchronous work before running, increment this and
// decrement it. Incrementing must happen in a place like
// Module.preRun (used by emcc to add file preloading).
// Note that you can add dependencies in preRun, even though
// it happens right before run - run will be postponed until
// the dependencies are met.
var runDependencies = 0;
var dependenciesFulfilled = null; // overridden to take different actions when all run dependencies are fulfilled

function getUniqueRunDependency(id) {
  return id;
}

function addRunDependency(id) {
  runDependencies++;

  Module['monitorRunDependencies']?.(runDependencies);

}

function removeRunDependency(id) {
  runDependencies--;

  Module['monitorRunDependencies']?.(runDependencies);

  if (runDependencies == 0) {
    if (dependenciesFulfilled) {
      var callback = dependenciesFulfilled;
      dependenciesFulfilled = null;
      callback(); // can add another dependenciesFulfilled
    }
  }
}

/** @param {string|number=} what */
function abort(what) {
  Module['onAbort']?.(what);

  what = 'Aborted(' + what + ')';
  // TODO(sbc): Should we remove printing and leave it up to whoever
  // catches the exception?
  err(what);

  ABORT = true;

  what += '. Build with -sASSERTIONS for more info.';

  // Use a wasm runtime error, because a JS error might be seen as a foreign
  // exception, which means we'd run destructors on it. We need the error to
  // simply make the program stop.
  // FIXME This approach does not work in Wasm EH because it currently does not assume
  // all RuntimeErrors are from traps; it decides whether a RuntimeError is from
  // a trap or not based on a hidden field within the object. So at the moment
  // we don't have a way of throwing a wasm trap from JS. TODO Make a JS API that
  // allows this in the wasm spec.

  // Suppress closure compiler warning here. Closure compiler's builtin extern
  // definition for WebAssembly.RuntimeError claims it takes no arguments even
  // though it can.
  // TODO(https://github.com/google/closure-compiler/pull/3913): Remove if/when upstream closure gets fixed.
  /** @suppress {checkTypes} */
  var e = new WebAssembly.RuntimeError(what);

  // Throw the error whether or not MODULARIZE is set because abort is used
  // in code paths apart from instantiation where an exception is expected
  // to be thrown when abort is called.
  throw e;
}

var wasmBinaryFile;

function findWasmBinary() {
    return locateFile('game.wasm');
}

function getBinarySync(file) {
  if (file == wasmBinaryFile && wasmBinary) {
    return new Uint8Array(wasmBinary);
  }
  if (readBinary) {
    return readBinary(file);
  }
  throw 'both async and sync fetching of the wasm failed';
}

async function getWasmBinary(binaryFile) {
  // If we don't have the binary yet, load it asynchronously using readAsync.
  if (!wasmBinary) {
    // Fetch the binary using readAsync
    try {
      var response = await readAsync(binaryFile);
      return new Uint8Array(response);
    } catch {
      // Fall back to getBinarySync below;
    }
  }

  // Otherwise, getBinarySync should be able to get it synchronously
  return getBinarySync(binaryFile);
}

async function instantiateArrayBuffer(binaryFile, imports) {
  try {
    var binary = await getWasmBinary(binaryFile);
    var instance = await WebAssembly.instantiate(binary, imports);
    return instance;
  } catch (reason) {
    err(`failed to asynchronously prepare wasm: ${reason}`);

    abort(reason);
  }
}

async function instantiateAsync(binary, binaryFile, imports) {
  if (!binary && typeof WebAssembly.instantiateStreaming == 'function'
      // Avoid instantiateStreaming() on Node.js environment for now, as while
      // Node.js v18.1.0 implements it, it does not have a full fetch()
      // implementation yet.
      //
      // Reference:
      //   https://github.com/emscripten-core/emscripten/pull/16917
      && !ENVIRONMENT_IS_NODE
     ) {
    try {
      var response = fetch(binaryFile, { credentials: 'same-origin' });
      var instantiationResult = await WebAssembly.instantiateStreaming(response, imports);
      return instantiationResult;
    } catch (reason) {
      // We expect the most common failure cause to be a bad MIME type for the binary,
      // in which case falling back to ArrayBuffer instantiation should work.
      err(`wasm streaming compile failed: ${reason}`);
      err('falling back to ArrayBuffer instantiation');
      // fall back of instantiateArrayBuffer below
    };
  }
  return instantiateArrayBuffer(binaryFile, imports);
}

function getWasmImports() {
  // prepare imports
  return {
    'env': wasmImports,
    'wasi_snapshot_preview1': wasmImports,
  }
}

// Create the wasm instance.
// Receives the wasm imports, returns the exports.
async function createWasm() {
  // Load the wasm module and create an instance of using native support in the JS engine.
  // handle a generated wasm instance, receiving its exports and
  // performing other necessary setup
  /** @param {WebAssembly.Module=} module*/
  function receiveInstance(instance, module) {
    wasmExports = instance.exports;

    wasmExports = Asyncify.instrumentWasmExports(wasmExports);

    wasmExports = applySignatureConversions(wasmExports);

    

    wasmMemory = wasmExports['memory'];
    
    updateMemoryViews();

    wasmTable = wasmExports['__indirect_function_table'];
    

    removeRunDependency('wasm-instantiate');
    return wasmExports;
  }
  // wait for the pthread pool (if any)
  addRunDependency('wasm-instantiate');

  // Prefer streaming instantiation if available.
  function receiveInstantiationResult(result) {
    // 'result' is a ResultObject object which has both the module and instance.
    // receiveInstance() will swap in the exports (to Module.asm) so they can be called
    // TODO: Due to Closure regression https://github.com/google/closure-compiler/issues/3193, the above line no longer optimizes out down to the following line.
    // When the regression is fixed, can restore the above PTHREADS-enabled path.
    return receiveInstance(result['instance']);
  }

  var info = getWasmImports();

  // User shell pages can write their own Module.instantiateWasm = function(imports, successCallback) callback
  // to manually instantiate the Wasm module themselves. This allows pages to
  // run the instantiation parallel to any other async startup actions they are
  // performing.
  // Also pthreads and wasm workers initialize the wasm instance through this
  // path.
  if (Module['instantiateWasm']) {
    return new Promise((resolve, reject) => {
        Module['instantiateWasm'](info, (mod, inst) => {
          resolve(receiveInstance(mod, inst));
        });
    });
  }

  wasmBinaryFile ??= findWasmBinary();
    var result = await instantiateAsync(wasmBinary, wasmBinaryFile, info);
    var exports = receiveInstantiationResult(result);
    return exports;
}

// end include: preamble.js

// Begin JS library code


  class ExitStatus {
      name = 'ExitStatus';
      constructor(status) {
        this.message = `Program terminated with exit(${status})`;
        this.status = status;
      }
    }

  var callRuntimeCallbacks = (callbacks) => {
      while (callbacks.length > 0) {
        // Pass the module as the first argument.
        callbacks.shift()(Module);
      }
    };
  var onPostRuns = [];
  var addOnPostRun = (cb) => onPostRuns.push(cb);

  var onPreRuns = [];
  var addOnPreRun = (cb) => onPreRuns.push(cb);


  
    /**
     * @param {number} ptr
     * @param {string} type
     */
  function getValue(ptr, type = 'i8') {
    if (type.endsWith('*')) type = '*';
    switch (type) {
      case 'i1': return HEAP8[ptr];
      case 'i8': return HEAP8[ptr];
      case 'i16': return HEAP16[((ptr)>>>1)];
      case 'i32': return HEAP32[((ptr)>>>2)];
      case 'i64': return HEAP64[((ptr)>>>3)];
      case 'float': return HEAPF32[((ptr)>>>2)];
      case 'double': return HEAPF64[((ptr)>>>3)];
      case '*': return HEAPU32[((ptr)>>>2)];
      default: abort(`invalid type for getValue: ${type}`);
    }
  }

  var noExitRuntime = false;

  
    /**
     * @param {number} ptr
     * @param {number} value
     * @param {string} type
     */
  function setValue(ptr, value, type = 'i8') {
    if (type.endsWith('*')) type = '*';
    switch (type) {
      case 'i1': HEAP8[ptr] = value; break;
      case 'i8': HEAP8[ptr] = value; break;
      case 'i16': HEAP16[((ptr)>>>1)] = value; break;
      case 'i32': HEAP32[((ptr)>>>2)] = value; break;
      case 'i64': HEAP64[((ptr)>>>3)] = BigInt(value); break;
      case 'float': HEAPF32[((ptr)>>>2)] = value; break;
      case 'double': HEAPF64[((ptr)>>>3)] = value; break;
      case '*': HEAPU32[((ptr)>>>2)] = value; break;
      default: abort(`invalid type for setValue: ${type}`);
    }
  }

  var stackRestore = (val) => __emscripten_stack_restore(val);

  var stackSave = () => _emscripten_stack_get_current();

  /** @suppress {duplicate } */
  var syscallGetVarargI = () => {
      // the `+` prepended here is necessary to convince the JSCompiler that varargs is indeed a number.
      var ret = HEAP32[((+SYSCALLS.varargs)>>>2)];
      SYSCALLS.varargs += 4;
      return ret;
    };
  var syscallGetVarargP = syscallGetVarargI;
  
  
  var PATH = {
  isAbs:(path) => path.charAt(0) === '/',
  splitPath:(filename) => {
        var splitPathRe = /^(\/?|)([\s\S]*?)((?:\.{1,2}|[^\/]+?|)(\.[^.\/]*|))(?:[\/]*)$/;
        return splitPathRe.exec(filename).slice(1);
      },
  normalizeArray:(parts, allowAboveRoot) => {
        // if the path tries to go above the root, `up` ends up > 0
        var up = 0;
        for (var i = parts.length - 1; i >= 0; i--) {
          var last = parts[i];
          if (last === '.') {
            parts.splice(i, 1);
          } else if (last === '..') {
            parts.splice(i, 1);
            up++;
          } else if (up) {
            parts.splice(i, 1);
            up--;
          }
        }
        // if the path is allowed to go above the root, restore leading ..s
        if (allowAboveRoot) {
          for (; up; up--) {
            parts.unshift('..');
          }
        }
        return parts;
      },
  normalize:(path) => {
        var isAbsolute = PATH.isAbs(path),
            trailingSlash = path.slice(-1) === '/';
        // Normalize the path
        path = PATH.normalizeArray(path.split('/').filter((p) => !!p), !isAbsolute).join('/');
        if (!path && !isAbsolute) {
          path = '.';
        }
        if (path && trailingSlash) {
          path += '/';
        }
        return (isAbsolute ? '/' : '') + path;
      },
  dirname:(path) => {
        var result = PATH.splitPath(path),
            root = result[0],
            dir = result[1];
        if (!root && !dir) {
          // No dirname whatsoever
          return '.';
        }
        if (dir) {
          // It has a dirname, strip trailing slash
          dir = dir.slice(0, -1);
        }
        return root + dir;
      },
  basename:(path) => path && path.match(/([^\/]+|\/)\/*$/)[1],
  join:(...paths) => PATH.normalize(paths.join('/')),
  join2:(l, r) => PATH.normalize(l + '/' + r),
  };
  
  var initRandomFill = () => {
      // This block is not needed on v19+ since crypto.getRandomValues is builtin
      if (ENVIRONMENT_IS_NODE) {
        var nodeCrypto = require('crypto');
        return (view) => nodeCrypto.randomFillSync(view);
      }
  
      return (view) => crypto.getRandomValues(view);
    };
  var randomFill = (view) => {
      // Lazily init on the first invocation.
      (randomFill = initRandomFill())(view);
    };
  
  
  
  var PATH_FS = {
  resolve:(...args) => {
        var resolvedPath = '',
          resolvedAbsolute = false;
        for (var i = args.length - 1; i >= -1 && !resolvedAbsolute; i--) {
          var path = (i >= 0) ? args[i] : FS.cwd();
          // Skip empty and invalid entries
          if (typeof path != 'string') {
            throw new TypeError('Arguments to path.resolve must be strings');
          } else if (!path) {
            return ''; // an invalid portion invalidates the whole thing
          }
          resolvedPath = path + '/' + resolvedPath;
          resolvedAbsolute = PATH.isAbs(path);
        }
        // At this point the path should be resolved to a full absolute path, but
        // handle relative paths to be safe (might happen when process.cwd() fails)
        resolvedPath = PATH.normalizeArray(resolvedPath.split('/').filter((p) => !!p), !resolvedAbsolute).join('/');
        return ((resolvedAbsolute ? '/' : '') + resolvedPath) || '.';
      },
  relative:(from, to) => {
        from = PATH_FS.resolve(from).slice(1);
        to = PATH_FS.resolve(to).slice(1);
        function trim(arr) {
          var start = 0;
          for (; start < arr.length; start++) {
            if (arr[start] !== '') break;
          }
          var end = arr.length - 1;
          for (; end >= 0; end--) {
            if (arr[end] !== '') break;
          }
          if (start > end) return [];
          return arr.slice(start, end - start + 1);
        }
        var fromParts = trim(from.split('/'));
        var toParts = trim(to.split('/'));
        var length = Math.min(fromParts.length, toParts.length);
        var samePartsLength = length;
        for (var i = 0; i < length; i++) {
          if (fromParts[i] !== toParts[i]) {
            samePartsLength = i;
            break;
          }
        }
        var outputParts = [];
        for (var i = samePartsLength; i < fromParts.length; i++) {
          outputParts.push('..');
        }
        outputParts = outputParts.concat(toParts.slice(samePartsLength));
        return outputParts.join('/');
      },
  };
  
  
  var UTF8Decoder = typeof TextDecoder != 'undefined' ? new TextDecoder() : undefined;
  
    /**
     * Given a pointer 'idx' to a null-terminated UTF8-encoded string in the given
     * array that contains uint8 values, returns a copy of that string as a
     * Javascript String object.
     * heapOrArray is either a regular array, or a JavaScript typed array view.
     * @param {number=} idx
     * @param {number=} maxBytesToRead
     * @return {string}
     */
  var UTF8ArrayToString = (heapOrArray, idx = 0, maxBytesToRead = NaN) => {
      idx >>>= 0;
      var endIdx = idx + maxBytesToRead;
      var endPtr = idx;
      // TextDecoder needs to know the byte length in advance, it doesn't stop on
      // null terminator by itself.  Also, use the length info to avoid running tiny
      // strings through TextDecoder, since .subarray() allocates garbage.
      // (As a tiny code save trick, compare endPtr against endIdx using a negation,
      // so that undefined/NaN means Infinity)
      while (heapOrArray[endPtr] && !(endPtr >= endIdx)) ++endPtr;
  
      if (endPtr - idx > 16 && heapOrArray.buffer && UTF8Decoder) {
        return UTF8Decoder.decode(heapOrArray.subarray(idx, endPtr));
      }
      var str = '';
      // If building with TextDecoder, we have already computed the string length
      // above, so test loop end condition against that
      while (idx < endPtr) {
        // For UTF8 byte structure, see:
        // http://en.wikipedia.org/wiki/UTF-8#Description
        // https://www.ietf.org/rfc/rfc2279.txt
        // https://tools.ietf.org/html/rfc3629
        var u0 = heapOrArray[idx++];
        if (!(u0 & 0x80)) { str += String.fromCharCode(u0); continue; }
        var u1 = heapOrArray[idx++] & 63;
        if ((u0 & 0xE0) == 0xC0) { str += String.fromCharCode(((u0 & 31) << 6) | u1); continue; }
        var u2 = heapOrArray[idx++] & 63;
        if ((u0 & 0xF0) == 0xE0) {
          u0 = ((u0 & 15) << 12) | (u1 << 6) | u2;
        } else {
          u0 = ((u0 & 7) << 18) | (u1 << 12) | (u2 << 6) | (heapOrArray[idx++] & 63);
        }
  
        if (u0 < 0x10000) {
          str += String.fromCharCode(u0);
        } else {
          var ch = u0 - 0x10000;
          str += String.fromCharCode(0xD800 | (ch >> 10), 0xDC00 | (ch & 0x3FF));
        }
      }
      return str;
    };
  
  var FS_stdin_getChar_buffer = [];
  
  var lengthBytesUTF8 = (str) => {
      var len = 0;
      for (var i = 0; i < str.length; ++i) {
        // Gotcha: charCodeAt returns a 16-bit word that is a UTF-16 encoded code
        // unit, not a Unicode code point of the character! So decode
        // UTF16->UTF32->UTF8.
        // See http://unicode.org/faq/utf_bom.html#utf16-3
        var c = str.charCodeAt(i); // possibly a lead surrogate
        if (c <= 0x7F) {
          len++;
        } else if (c <= 0x7FF) {
          len += 2;
        } else if (c >= 0xD800 && c <= 0xDFFF) {
          len += 4; ++i;
        } else {
          len += 3;
        }
      }
      return len;
    };
  
  var stringToUTF8Array = (str, heap, outIdx, maxBytesToWrite) => {
      outIdx >>>= 0;
      // Parameter maxBytesToWrite is not optional. Negative values, 0, null,
      // undefined and false each don't write out any bytes.
      if (!(maxBytesToWrite > 0))
        return 0;
  
      var startIdx = outIdx;
      var endIdx = outIdx + maxBytesToWrite - 1; // -1 for string null terminator.
      for (var i = 0; i < str.length; ++i) {
        // Gotcha: charCodeAt returns a 16-bit word that is a UTF-16 encoded code
        // unit, not a Unicode code point of the character! So decode
        // UTF16->UTF32->UTF8.
        // See http://unicode.org/faq/utf_bom.html#utf16-3
        // For UTF8 byte structure, see http://en.wikipedia.org/wiki/UTF-8#Description
        // and https://www.ietf.org/rfc/rfc2279.txt
        // and https://tools.ietf.org/html/rfc3629
        var u = str.charCodeAt(i); // possibly a lead surrogate
        if (u >= 0xD800 && u <= 0xDFFF) {
          var u1 = str.charCodeAt(++i);
          u = 0x10000 + ((u & 0x3FF) << 10) | (u1 & 0x3FF);
        }
        if (u <= 0x7F) {
          if (outIdx >= endIdx) break;
          heap[outIdx++] = u;
        } else if (u <= 0x7FF) {
          if (outIdx + 1 >= endIdx) break;
          heap[outIdx++] = 0xC0 | (u >> 6);
          heap[outIdx++] = 0x80 | (u & 63);
        } else if (u <= 0xFFFF) {
          if (outIdx + 2 >= endIdx) break;
          heap[outIdx++] = 0xE0 | (u >> 12);
          heap[outIdx++] = 0x80 | ((u >> 6) & 63);
          heap[outIdx++] = 0x80 | (u & 63);
        } else {
          if (outIdx + 3 >= endIdx) break;
          heap[outIdx++] = 0xF0 | (u >> 18);
          heap[outIdx++] = 0x80 | ((u >> 12) & 63);
          heap[outIdx++] = 0x80 | ((u >> 6) & 63);
          heap[outIdx++] = 0x80 | (u & 63);
        }
      }
      // Null-terminate the pointer to the buffer.
      heap[outIdx] = 0;
      return outIdx - startIdx;
    };
  /** @type {function(string, boolean=, number=)} */
  var intArrayFromString = (stringy, dontAddNull, length) => {
      var len = length > 0 ? length : lengthBytesUTF8(stringy)+1;
      var u8array = new Array(len);
      var numBytesWritten = stringToUTF8Array(stringy, u8array, 0, u8array.length);
      if (dontAddNull) u8array.length = numBytesWritten;
      return u8array;
    };
  var FS_stdin_getChar = () => {
      if (!FS_stdin_getChar_buffer.length) {
        var result = null;
        if (ENVIRONMENT_IS_NODE) {
          // we will read data by chunks of BUFSIZE
          var BUFSIZE = 256;
          var buf = Buffer.alloc(BUFSIZE);
          var bytesRead = 0;
  
          // For some reason we must suppress a closure warning here, even though
          // fd definitely exists on process.stdin, and is even the proper way to
          // get the fd of stdin,
          // https://github.com/nodejs/help/issues/2136#issuecomment-523649904
          // This started to happen after moving this logic out of library_tty.js,
          // so it is related to the surrounding code in some unclear manner.
          /** @suppress {missingProperties} */
          var fd = process.stdin.fd;
  
          try {
            bytesRead = fs.readSync(fd, buf, 0, BUFSIZE);
          } catch(e) {
            // Cross-platform differences: on Windows, reading EOF throws an
            // exception, but on other OSes, reading EOF returns 0. Uniformize
            // behavior by treating the EOF exception to return 0.
            if (e.toString().includes('EOF')) bytesRead = 0;
            else throw e;
          }
  
          if (bytesRead > 0) {
            result = buf.slice(0, bytesRead).toString('utf-8');
          }
        } else
        if (typeof window != 'undefined' &&
          typeof window.prompt == 'function') {
          // Browser.
          result = window.prompt('Input: ');  // returns null on cancel
          if (result !== null) {
            result += '\n';
          }
        } else
        {}
        if (!result) {
          return null;
        }
        FS_stdin_getChar_buffer = intArrayFromString(result, true);
      }
      return FS_stdin_getChar_buffer.shift();
    };
  var TTY = {
  ttys:[],
  init() {
        // https://github.com/emscripten-core/emscripten/pull/1555
        // if (ENVIRONMENT_IS_NODE) {
        //   // currently, FS.init does not distinguish if process.stdin is a file or TTY
        //   // device, it always assumes it's a TTY device. because of this, we're forcing
        //   // process.stdin to UTF8 encoding to at least make stdin reading compatible
        //   // with text files until FS.init can be refactored.
        //   process.stdin.setEncoding('utf8');
        // }
      },
  shutdown() {
        // https://github.com/emscripten-core/emscripten/pull/1555
        // if (ENVIRONMENT_IS_NODE) {
        //   // inolen: any idea as to why node -e 'process.stdin.read()' wouldn't exit immediately (with process.stdin being a tty)?
        //   // isaacs: because now it's reading from the stream, you've expressed interest in it, so that read() kicks off a _read() which creates a ReadReq operation
        //   // inolen: I thought read() in that case was a synchronous operation that just grabbed some amount of buffered data if it exists?
        //   // isaacs: it is. but it also triggers a _read() call, which calls readStart() on the handle
        //   // isaacs: do process.stdin.pause() and i'd think it'd probably close the pending call
        //   process.stdin.pause();
        // }
      },
  register(dev, ops) {
        TTY.ttys[dev] = { input: [], output: [], ops: ops };
        FS.registerDevice(dev, TTY.stream_ops);
      },
  stream_ops:{
  open(stream) {
          var tty = TTY.ttys[stream.node.rdev];
          if (!tty) {
            throw new FS.ErrnoError(43);
          }
          stream.tty = tty;
          stream.seekable = false;
        },
  close(stream) {
          // flush any pending line data
          stream.tty.ops.fsync(stream.tty);
        },
  fsync(stream) {
          stream.tty.ops.fsync(stream.tty);
        },
  read(stream, buffer, offset, length, pos /* ignored */) {
          if (!stream.tty || !stream.tty.ops.get_char) {
            throw new FS.ErrnoError(60);
          }
          var bytesRead = 0;
          for (var i = 0; i < length; i++) {
            var result;
            try {
              result = stream.tty.ops.get_char(stream.tty);
            } catch (e) {
              throw new FS.ErrnoError(29);
            }
            if (result === undefined && bytesRead === 0) {
              throw new FS.ErrnoError(6);
            }
            if (result === null || result === undefined) break;
            bytesRead++;
            buffer[offset+i] = result;
          }
          if (bytesRead) {
            stream.node.atime = Date.now();
          }
          return bytesRead;
        },
  write(stream, buffer, offset, length, pos) {
          if (!stream.tty || !stream.tty.ops.put_char) {
            throw new FS.ErrnoError(60);
          }
          try {
            for (var i = 0; i < length; i++) {
              stream.tty.ops.put_char(stream.tty, buffer[offset+i]);
            }
          } catch (e) {
            throw new FS.ErrnoError(29);
          }
          if (length) {
            stream.node.mtime = stream.node.ctime = Date.now();
          }
          return i;
        },
  },
  default_tty_ops:{
  get_char(tty) {
          return FS_stdin_getChar();
        },
  put_char(tty, val) {
          if (val === null || val === 10) {
            out(UTF8ArrayToString(tty.output));
            tty.output = [];
          } else {
            if (val != 0) tty.output.push(val); // val == 0 would cut text output off in the middle.
          }
        },
  fsync(tty) {
          if (tty.output?.length > 0) {
            out(UTF8ArrayToString(tty.output));
            tty.output = [];
          }
        },
  ioctl_tcgets(tty) {
          // typical setting
          return {
            c_iflag: 25856,
            c_oflag: 5,
            c_cflag: 191,
            c_lflag: 35387,
            c_cc: [
              0x03, 0x1c, 0x7f, 0x15, 0x04, 0x00, 0x01, 0x00, 0x11, 0x13, 0x1a, 0x00,
              0x12, 0x0f, 0x17, 0x16, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
              0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
            ]
          };
        },
  ioctl_tcsets(tty, optional_actions, data) {
          // currently just ignore
          return 0;
        },
  ioctl_tiocgwinsz(tty) {
          return [24, 80];
        },
  },
  default_tty1_ops:{
  put_char(tty, val) {
          if (val === null || val === 10) {
            err(UTF8ArrayToString(tty.output));
            tty.output = [];
          } else {
            if (val != 0) tty.output.push(val);
          }
        },
  fsync(tty) {
          if (tty.output?.length > 0) {
            err(UTF8ArrayToString(tty.output));
            tty.output = [];
          }
        },
  },
  };
  
  
  var mmapAlloc = (size) => {
      abort();
    };
  var MEMFS = {
  ops_table:null,
  mount(mount) {
        return MEMFS.createNode(null, '/', 16895, 0);
      },
  createNode(parent, name, mode, dev) {
        if (FS.isBlkdev(mode) || FS.isFIFO(mode)) {
          // no supported
          throw new FS.ErrnoError(63);
        }
        MEMFS.ops_table ||= {
          dir: {
            node: {
              getattr: MEMFS.node_ops.getattr,
              setattr: MEMFS.node_ops.setattr,
              lookup: MEMFS.node_ops.lookup,
              mknod: MEMFS.node_ops.mknod,
              rename: MEMFS.node_ops.rename,
              unlink: MEMFS.node_ops.unlink,
              rmdir: MEMFS.node_ops.rmdir,
              readdir: MEMFS.node_ops.readdir,
              symlink: MEMFS.node_ops.symlink
            },
            stream: {
              llseek: MEMFS.stream_ops.llseek
            }
          },
          file: {
            node: {
              getattr: MEMFS.node_ops.getattr,
              setattr: MEMFS.node_ops.setattr
            },
            stream: {
              llseek: MEMFS.stream_ops.llseek,
              read: MEMFS.stream_ops.read,
              write: MEMFS.stream_ops.write,
              mmap: MEMFS.stream_ops.mmap,
              msync: MEMFS.stream_ops.msync
            }
          },
          link: {
            node: {
              getattr: MEMFS.node_ops.getattr,
              setattr: MEMFS.node_ops.setattr,
              readlink: MEMFS.node_ops.readlink
            },
            stream: {}
          },
          chrdev: {
            node: {
              getattr: MEMFS.node_ops.getattr,
              setattr: MEMFS.node_ops.setattr
            },
            stream: FS.chrdev_stream_ops
          }
        };
        var node = FS.createNode(parent, name, mode, dev);
        if (FS.isDir(node.mode)) {
          node.node_ops = MEMFS.ops_table.dir.node;
          node.stream_ops = MEMFS.ops_table.dir.stream;
          node.contents = {};
        } else if (FS.isFile(node.mode)) {
          node.node_ops = MEMFS.ops_table.file.node;
          node.stream_ops = MEMFS.ops_table.file.stream;
          node.usedBytes = 0; // The actual number of bytes used in the typed array, as opposed to contents.length which gives the whole capacity.
          // When the byte data of the file is populated, this will point to either a typed array, or a normal JS array. Typed arrays are preferred
          // for performance, and used by default. However, typed arrays are not resizable like normal JS arrays are, so there is a small disk size
          // penalty involved for appending file writes that continuously grow a file similar to std::vector capacity vs used -scheme.
          node.contents = null; 
        } else if (FS.isLink(node.mode)) {
          node.node_ops = MEMFS.ops_table.link.node;
          node.stream_ops = MEMFS.ops_table.link.stream;
        } else if (FS.isChrdev(node.mode)) {
          node.node_ops = MEMFS.ops_table.chrdev.node;
          node.stream_ops = MEMFS.ops_table.chrdev.stream;
        }
        node.atime = node.mtime = node.ctime = Date.now();
        // add the new node to the parent
        if (parent) {
          parent.contents[name] = node;
          parent.atime = parent.mtime = parent.ctime = node.atime;
        }
        return node;
      },
  getFileDataAsTypedArray(node) {
        if (!node.contents) return new Uint8Array(0);
        if (node.contents.subarray) return node.contents.subarray(0, node.usedBytes); // Make sure to not return excess unused bytes.
        return new Uint8Array(node.contents);
      },
  expandFileStorage(node, newCapacity) {
        var prevCapacity = node.contents ? node.contents.length : 0;
        if (prevCapacity >= newCapacity) return; // No need to expand, the storage was already large enough.
        // Don't expand strictly to the given requested limit if it's only a very small increase, but instead geometrically grow capacity.
        // For small filesizes (<1MB), perform size*2 geometric increase, but for large sizes, do a much more conservative size*1.125 increase to
        // avoid overshooting the allocation cap by a very large margin.
        var CAPACITY_DOUBLING_MAX = 1024 * 1024;
        newCapacity = Math.max(newCapacity, (prevCapacity * (prevCapacity < CAPACITY_DOUBLING_MAX ? 2.0 : 1.125)) >>> 0);
        if (prevCapacity != 0) newCapacity = Math.max(newCapacity, 256); // At minimum allocate 256b for each file when expanding.
        var oldContents = node.contents;
        node.contents = new Uint8Array(newCapacity); // Allocate new storage.
        if (node.usedBytes > 0) node.contents.set(oldContents.subarray(0, node.usedBytes), 0); // Copy old data over to the new storage.
      },
  resizeFileStorage(node, newSize) {
        if (node.usedBytes == newSize) return;
        if (newSize == 0) {
          node.contents = null; // Fully decommit when requesting a resize to zero.
          node.usedBytes = 0;
        } else {
          var oldContents = node.contents;
          node.contents = new Uint8Array(newSize); // Allocate new storage.
          if (oldContents) {
            node.contents.set(oldContents.subarray(0, Math.min(newSize, node.usedBytes))); // Copy old data over to the new storage.
          }
          node.usedBytes = newSize;
        }
      },
  node_ops:{
  getattr(node) {
          var attr = {};
          // device numbers reuse inode numbers.
          attr.dev = FS.isChrdev(node.mode) ? node.id : 1;
          attr.ino = node.id;
          attr.mode = node.mode;
          attr.nlink = 1;
          attr.uid = 0;
          attr.gid = 0;
          attr.rdev = node.rdev;
          if (FS.isDir(node.mode)) {
            attr.size = 4096;
          } else if (FS.isFile(node.mode)) {
            attr.size = node.usedBytes;
          } else if (FS.isLink(node.mode)) {
            attr.size = node.link.length;
          } else {
            attr.size = 0;
          }
          attr.atime = new Date(node.atime);
          attr.mtime = new Date(node.mtime);
          attr.ctime = new Date(node.ctime);
          // NOTE: In our implementation, st_blocks = Math.ceil(st_size/st_blksize),
          //       but this is not required by the standard.
          attr.blksize = 4096;
          attr.blocks = Math.ceil(attr.size / attr.blksize);
          return attr;
        },
  setattr(node, attr) {
          for (const key of ["mode", "atime", "mtime", "ctime"]) {
            if (attr[key] != null) {
              node[key] = attr[key];
            }
          }
          if (attr.size !== undefined) {
            MEMFS.resizeFileStorage(node, attr.size);
          }
        },
  lookup(parent, name) {
          throw MEMFS.doesNotExistError;
        },
  mknod(parent, name, mode, dev) {
          return MEMFS.createNode(parent, name, mode, dev);
        },
  rename(old_node, new_dir, new_name) {
          var new_node;
          try {
            new_node = FS.lookupNode(new_dir, new_name);
          } catch (e) {}
          if (new_node) {
            if (FS.isDir(old_node.mode)) {
              // if we're overwriting a directory at new_name, make sure it's empty.
              for (var i in new_node.contents) {
                throw new FS.ErrnoError(55);
              }
            }
            FS.hashRemoveNode(new_node);
          }
          // do the internal rewiring
          delete old_node.parent.contents[old_node.name];
          new_dir.contents[new_name] = old_node;
          old_node.name = new_name;
          new_dir.ctime = new_dir.mtime = old_node.parent.ctime = old_node.parent.mtime = Date.now();
        },
  unlink(parent, name) {
          delete parent.contents[name];
          parent.ctime = parent.mtime = Date.now();
        },
  rmdir(parent, name) {
          var node = FS.lookupNode(parent, name);
          for (var i in node.contents) {
            throw new FS.ErrnoError(55);
          }
          delete parent.contents[name];
          parent.ctime = parent.mtime = Date.now();
        },
  readdir(node) {
          return ['.', '..', ...Object.keys(node.contents)];
        },
  symlink(parent, newname, oldpath) {
          var node = MEMFS.createNode(parent, newname, 0o777 | 40960, 0);
          node.link = oldpath;
          return node;
        },
  readlink(node) {
          if (!FS.isLink(node.mode)) {
            throw new FS.ErrnoError(28);
          }
          return node.link;
        },
  },
  stream_ops:{
  read(stream, buffer, offset, length, position) {
          var contents = stream.node.contents;
          if (position >= stream.node.usedBytes) return 0;
          var size = Math.min(stream.node.usedBytes - position, length);
          if (size > 8 && contents.subarray) { // non-trivial, and typed array
            buffer.set(contents.subarray(position, position + size), offset);
          } else {
            for (var i = 0; i < size; i++) buffer[offset + i] = contents[position + i];
          }
          return size;
        },
  write(stream, buffer, offset, length, position, canOwn) {
          // If the buffer is located in main memory (HEAP), and if
          // memory can grow, we can't hold on to references of the
          // memory buffer, as they may get invalidated. That means we
          // need to do copy its contents.
          if (buffer.buffer === HEAP8.buffer) {
            canOwn = false;
          }
  
          if (!length) return 0;
          var node = stream.node;
          node.mtime = node.ctime = Date.now();
  
          if (buffer.subarray && (!node.contents || node.contents.subarray)) { // This write is from a typed array to a typed array?
            if (canOwn) {
              node.contents = buffer.subarray(offset, offset + length);
              node.usedBytes = length;
              return length;
            } else if (node.usedBytes === 0 && position === 0) { // If this is a simple first write to an empty file, do a fast set since we don't need to care about old data.
              node.contents = buffer.slice(offset, offset + length);
              node.usedBytes = length;
              return length;
            } else if (position + length <= node.usedBytes) { // Writing to an already allocated and used subrange of the file?
              node.contents.set(buffer.subarray(offset, offset + length), position);
              return length;
            }
          }
  
          // Appending to an existing file and we need to reallocate, or source data did not come as a typed array.
          MEMFS.expandFileStorage(node, position+length);
          if (node.contents.subarray && buffer.subarray) {
            // Use typed array write which is available.
            node.contents.set(buffer.subarray(offset, offset + length), position);
          } else {
            for (var i = 0; i < length; i++) {
             node.contents[position + i] = buffer[offset + i]; // Or fall back to manual write if not.
            }
          }
          node.usedBytes = Math.max(node.usedBytes, position + length);
          return length;
        },
  llseek(stream, offset, whence) {
          var position = offset;
          if (whence === 1) {
            position += stream.position;
          } else if (whence === 2) {
            if (FS.isFile(stream.node.mode)) {
              position += stream.node.usedBytes;
            }
          }
          if (position < 0) {
            throw new FS.ErrnoError(28);
          }
          return position;
        },
  mmap(stream, length, position, prot, flags) {
          if (!FS.isFile(stream.node.mode)) {
            throw new FS.ErrnoError(43);
          }
          var ptr;
          var allocated;
          var contents = stream.node.contents;
          // Only make a new copy when MAP_PRIVATE is specified.
          if (!(flags & 2) && contents && contents.buffer === HEAP8.buffer) {
            // We can't emulate MAP_SHARED when the file is not backed by the
            // buffer we're mapping to (e.g. the HEAP buffer).
            allocated = false;
            ptr = contents.byteOffset;
          } else {
            allocated = true;
            ptr = mmapAlloc(length);
            if (!ptr) {
              throw new FS.ErrnoError(48);
            }
            if (contents) {
              // Try to avoid unnecessary slices.
              if (position > 0 || position + length < contents.length) {
                if (contents.subarray) {
                  contents = contents.subarray(position, position + length);
                } else {
                  contents = Array.prototype.slice.call(contents, position, position + length);
                }
              }
              HEAP8.set(contents, ptr);
            }
          }
          return { ptr, allocated };
        },
  msync(stream, buffer, offset, length, mmapFlags) {
          MEMFS.stream_ops.write(stream, buffer, 0, length, offset, false);
          // should we check if bytesWritten and length are the same?
          return 0;
        },
  },
  };
  
  var asyncLoad = async (url) => {
      var arrayBuffer = await readAsync(url);
      return new Uint8Array(arrayBuffer);
    };
  asyncLoad.isAsync = true;
  
  
  var FS_createDataFile = (parent, name, fileData, canRead, canWrite, canOwn) => {
      FS.createDataFile(parent, name, fileData, canRead, canWrite, canOwn);
    };
  
  var preloadPlugins = [];
  var FS_handledByPreloadPlugin = (byteArray, fullname, finish, onerror) => {
      // Ensure plugins are ready.
      if (typeof Browser != 'undefined') Browser.init();
  
      var handled = false;
      preloadPlugins.forEach((plugin) => {
        if (handled) return;
        if (plugin['canHandle'](fullname)) {
          plugin['handle'](byteArray, fullname, finish, onerror);
          handled = true;
        }
      });
      return handled;
    };
  var FS_createPreloadedFile = (parent, name, url, canRead, canWrite, onload, onerror, dontCreateFile, canOwn, preFinish) => {
      // TODO we should allow people to just pass in a complete filename instead
      // of parent and name being that we just join them anyways
      var fullname = name ? PATH_FS.resolve(PATH.join2(parent, name)) : parent;
      var dep = getUniqueRunDependency(`cp ${fullname}`); // might have several active requests for the same fullname
      function processData(byteArray) {
        function finish(byteArray) {
          preFinish?.();
          if (!dontCreateFile) {
            FS_createDataFile(parent, name, byteArray, canRead, canWrite, canOwn);
          }
          onload?.();
          removeRunDependency(dep);
        }
        if (FS_handledByPreloadPlugin(byteArray, fullname, finish, () => {
          onerror?.();
          removeRunDependency(dep);
        })) {
          return;
        }
        finish(byteArray);
      }
      addRunDependency(dep);
      if (typeof url == 'string') {
        asyncLoad(url).then(processData, onerror);
      } else {
        processData(url);
      }
    };
  
  var FS_modeStringToFlags = (str) => {
      var flagModes = {
        'r': 0,
        'r+': 2,
        'w': 512 | 64 | 1,
        'w+': 512 | 64 | 2,
        'a': 1024 | 64 | 1,
        'a+': 1024 | 64 | 2,
      };
      var flags = flagModes[str];
      if (typeof flags == 'undefined') {
        throw new Error(`Unknown file open mode: ${str}`);
      }
      return flags;
    };
  
  var FS_getMode = (canRead, canWrite) => {
      var mode = 0;
      if (canRead) mode |= 292 | 73;
      if (canWrite) mode |= 146;
      return mode;
    };
  
  
  
  
  
  
  var IDBFS = {
  dbs:{
  },
  indexedDB:() => {
        if (typeof indexedDB != 'undefined') return indexedDB;
        var ret = null;
        if (typeof window == 'object') ret = window.indexedDB || window.mozIndexedDB || window.webkitIndexedDB || window.msIndexedDB;
        return ret;
      },
  DB_VERSION:21,
  DB_STORE_NAME:"FILE_DATA",
  queuePersist:(mount) => {
        function onPersistComplete() {
          if (mount.idbPersistState === 'again') startPersist(); // If a new sync request has appeared in between, kick off a new sync
          else mount.idbPersistState = 0; // Otherwise reset sync state back to idle to wait for a new sync later
        }
        function startPersist() {
          mount.idbPersistState = 'idb'; // Mark that we are currently running a sync operation
          IDBFS.syncfs(mount, /*populate:*/false, onPersistComplete);
        }
  
        if (!mount.idbPersistState) {
          // Programs typically write/copy/move multiple files in the in-memory
          // filesystem within a single app frame, so when a filesystem sync
          // command is triggered, do not start it immediately, but only after
          // the current frame is finished. This way all the modified files
          // inside the main loop tick will be batched up to the same sync.
          mount.idbPersistState = setTimeout(startPersist, 0);
        } else if (mount.idbPersistState === 'idb') {
          // There is an active IndexedDB sync operation in-flight, but we now
          // have accumulated more files to sync. We should therefore queue up
          // a new sync after the current one finishes so that all writes
          // will be properly persisted.
          mount.idbPersistState = 'again';
        }
      },
  mount:(mount) => {
        // reuse core MEMFS functionality
        var mnt = MEMFS.mount(mount);
        // If the automatic IDBFS persistence option has been selected, then automatically persist
        // all modifications to the filesystem as they occur.
        if (mount?.opts?.autoPersist) {
          mnt.idbPersistState = 0; // IndexedDB sync starts in idle state
          var memfs_node_ops = mnt.node_ops;
          mnt.node_ops = {...mnt.node_ops}; // Clone node_ops to inject write tracking
          mnt.node_ops.mknod = (parent, name, mode, dev) => {
            var node = memfs_node_ops.mknod(parent, name, mode, dev);
            // Propagate injected node_ops to the newly created child node
            node.node_ops = mnt.node_ops;
            // Remember for each IDBFS node which IDBFS mount point they came from so we know which mount to persist on modification.
            node.idbfs_mount = mnt.mount;
            // Remember original MEMFS stream_ops for this node
            node.memfs_stream_ops = node.stream_ops;
            // Clone stream_ops to inject write tracking
            node.stream_ops = {...node.stream_ops};
  
            // Track all file writes
            node.stream_ops.write = (stream, buffer, offset, length, position, canOwn) => {
              // This file has been modified, we must persist IndexedDB when this file closes
              stream.node.isModified = true;
              return node.memfs_stream_ops.write(stream, buffer, offset, length, position, canOwn);
            };
  
            // Persist IndexedDB on file close
            node.stream_ops.close = (stream) => {
              var n = stream.node;
              if (n.isModified) {
                IDBFS.queuePersist(n.idbfs_mount);
                n.isModified = false;
              }
              if (n.memfs_stream_ops.close) return n.memfs_stream_ops.close(stream);
            };
  
            return node;
          };
          // Also kick off persisting the filesystem on other operations that modify the filesystem.
          mnt.node_ops.mkdir   = (...args) => (IDBFS.queuePersist(mnt.mount), memfs_node_ops.mkdir(...args));
          mnt.node_ops.rmdir   = (...args) => (IDBFS.queuePersist(mnt.mount), memfs_node_ops.rmdir(...args));
          mnt.node_ops.symlink = (...args) => (IDBFS.queuePersist(mnt.mount), memfs_node_ops.symlink(...args));
          mnt.node_ops.unlink  = (...args) => (IDBFS.queuePersist(mnt.mount), memfs_node_ops.unlink(...args));
          mnt.node_ops.rename  = (...args) => (IDBFS.queuePersist(mnt.mount), memfs_node_ops.rename(...args));
        }
        return mnt;
      },
  syncfs:(mount, populate, callback) => {
        IDBFS.getLocalSet(mount, (err, local) => {
          if (err) return callback(err);
  
          IDBFS.getRemoteSet(mount, (err, remote) => {
            if (err) return callback(err);
  
            var src = populate ? remote : local;
            var dst = populate ? local : remote;
  
            IDBFS.reconcile(src, dst, callback);
          });
        });
      },
  quit:() => {
        Object.values(IDBFS.dbs).forEach((value) => value.close());
        IDBFS.dbs = {};
      },
  getDB:(name, callback) => {
        // check the cache first
        var db = IDBFS.dbs[name];
        if (db) {
          return callback(null, db);
        }
  
        var req;
        try {
          req = IDBFS.indexedDB().open(name, IDBFS.DB_VERSION);
        } catch (e) {
          return callback(e);
        }
        if (!req) {
          return callback("Unable to connect to IndexedDB");
        }
        req.onupgradeneeded = (e) => {
          var db = /** @type {IDBDatabase} */ (e.target.result);
          var transaction = e.target.transaction;
  
          var fileStore;
  
          if (db.objectStoreNames.contains(IDBFS.DB_STORE_NAME)) {
            fileStore = transaction.objectStore(IDBFS.DB_STORE_NAME);
          } else {
            fileStore = db.createObjectStore(IDBFS.DB_STORE_NAME);
          }
  
          if (!fileStore.indexNames.contains('timestamp')) {
            fileStore.createIndex('timestamp', 'timestamp', { unique: false });
          }
        };
        req.onsuccess = () => {
          db = /** @type {IDBDatabase} */ (req.result);
  
          // add to the cache
          IDBFS.dbs[name] = db;
          callback(null, db);
        };
        req.onerror = (e) => {
          callback(e.target.error);
          e.preventDefault();
        };
      },
  getLocalSet:(mount, callback) => {
        var entries = {};
  
        function isRealDir(p) {
          return p !== '.' && p !== '..';
        };
        function toAbsolute(root) {
          return (p) => PATH.join2(root, p);
        };
  
        var check = FS.readdir(mount.mountpoint).filter(isRealDir).map(toAbsolute(mount.mountpoint));
  
        while (check.length) {
          var path = check.pop();
          var stat;
  
          try {
            stat = FS.stat(path);
          } catch (e) {
            return callback(e);
          }
  
          if (FS.isDir(stat.mode)) {
            check.push(...FS.readdir(path).filter(isRealDir).map(toAbsolute(path)));
          }
  
          entries[path] = { 'timestamp': stat.mtime };
        }
  
        return callback(null, { type: 'local', entries: entries });
      },
  getRemoteSet:(mount, callback) => {
        var entries = {};
  
        IDBFS.getDB(mount.mountpoint, (err, db) => {
          if (err) return callback(err);
  
          try {
            var transaction = db.transaction([IDBFS.DB_STORE_NAME], 'readonly');
            transaction.onerror = (e) => {
              callback(e.target.error);
              e.preventDefault();
            };
  
            var store = transaction.objectStore(IDBFS.DB_STORE_NAME);
            var index = store.index('timestamp');
  
            index.openKeyCursor().onsuccess = (event) => {
              var cursor = event.target.result;
  
              if (!cursor) {
                return callback(null, { type: 'remote', db, entries });
              }
  
              entries[cursor.primaryKey] = { 'timestamp': cursor.key };
  
              cursor.continue();
            };
          } catch (e) {
            return callback(e);
          }
        });
      },
  loadLocalEntry:(path, callback) => {
        var stat, node;
  
        try {
          var lookup = FS.lookupPath(path);
          node = lookup.node;
          stat = FS.stat(path);
        } catch (e) {
          return callback(e);
        }
  
        if (FS.isDir(stat.mode)) {
          return callback(null, { 'timestamp': stat.mtime, 'mode': stat.mode });
        } else if (FS.isFile(stat.mode)) {
          // Performance consideration: storing a normal JavaScript array to a IndexedDB is much slower than storing a typed array.
          // Therefore always convert the file contents to a typed array first before writing the data to IndexedDB.
          node.contents = MEMFS.getFileDataAsTypedArray(node);
          return callback(null, { 'timestamp': stat.mtime, 'mode': stat.mode, 'contents': node.contents });
        } else {
          return callback(new Error('node type not supported'));
        }
      },
  storeLocalEntry:(path, entry, callback) => {
        try {
          if (FS.isDir(entry['mode'])) {
            FS.mkdirTree(path, entry['mode']);
          } else if (FS.isFile(entry['mode'])) {
            FS.writeFile(path, entry['contents'], { canOwn: true });
          } else {
            return callback(new Error('node type not supported'));
          }
  
          FS.chmod(path, entry['mode']);
          FS.utime(path, entry['timestamp'], entry['timestamp']);
        } catch (e) {
          return callback(e);
        }
  
        callback(null);
      },
  removeLocalEntry:(path, callback) => {
        try {
          var stat = FS.stat(path);
  
          if (FS.isDir(stat.mode)) {
            FS.rmdir(path);
          } else if (FS.isFile(stat.mode)) {
            FS.unlink(path);
          }
        } catch (e) {
          return callback(e);
        }
  
        callback(null);
      },
  loadRemoteEntry:(store, path, callback) => {
        var req = store.get(path);
        req.onsuccess = (event) => callback(null, event.target.result);
        req.onerror = (e) => {
          callback(e.target.error);
          e.preventDefault();
        };
      },
  storeRemoteEntry:(store, path, entry, callback) => {
        try {
          var req = store.put(entry, path);
        } catch (e) {
          callback(e);
          return;
        }
        req.onsuccess = (event) => callback();
        req.onerror = (e) => {
          callback(e.target.error);
          e.preventDefault();
        };
      },
  removeRemoteEntry:(store, path, callback) => {
        var req = store.delete(path);
        req.onsuccess = (event) => callback();
        req.onerror = (e) => {
          callback(e.target.error);
          e.preventDefault();
        };
      },
  reconcile:(src, dst, callback) => {
        var total = 0;
  
        var create = [];
        Object.keys(src.entries).forEach((key) => {
          var e = src.entries[key];
          var e2 = dst.entries[key];
          if (!e2 || e['timestamp'].getTime() != e2['timestamp'].getTime()) {
            create.push(key);
            total++;
          }
        });
  
        var remove = [];
        Object.keys(dst.entries).forEach((key) => {
          if (!src.entries[key]) {
            remove.push(key);
            total++;
          }
        });
  
        if (!total) {
          return callback(null);
        }
  
        var errored = false;
        var db = src.type === 'remote' ? src.db : dst.db;
        var transaction = db.transaction([IDBFS.DB_STORE_NAME], 'readwrite');
        var store = transaction.objectStore(IDBFS.DB_STORE_NAME);
  
        function done(err) {
          if (err && !errored) {
            errored = true;
            return callback(err);
          }
        };
  
        // transaction may abort if (for example) there is a QuotaExceededError
        transaction.onerror = transaction.onabort = (e) => {
          done(e.target.error);
          e.preventDefault();
        };
  
        transaction.oncomplete = (e) => {
          if (!errored) {
            callback(null);
          }
        };
  
        // sort paths in ascending order so directory entries are created
        // before the files inside them
        create.sort().forEach((path) => {
          if (dst.type === 'local') {
            IDBFS.loadRemoteEntry(store, path, (err, entry) => {
              if (err) return done(err);
              IDBFS.storeLocalEntry(path, entry, done);
            });
          } else {
            IDBFS.loadLocalEntry(path, (err, entry) => {
              if (err) return done(err);
              IDBFS.storeRemoteEntry(store, path, entry, done);
            });
          }
        });
  
        // sort paths in descending order so files are deleted before their
        // parent directories
        remove.sort().reverse().forEach((path) => {
          if (dst.type === 'local') {
            IDBFS.removeLocalEntry(path, done);
          } else {
            IDBFS.removeRemoteEntry(store, path, done);
          }
        });
      },
  };
  var FS = {
  root:null,
  mounts:[],
  devices:{
  },
  streams:[],
  nextInode:1,
  nameTable:null,
  currentPath:"/",
  initialized:false,
  ignorePermissions:true,
  filesystems:null,
  syncFSRequests:0,
  readFiles:{
  },
  ErrnoError:class {
        name = 'ErrnoError';
        // We set the `name` property to be able to identify `FS.ErrnoError`
        // - the `name` is a standard ECMA-262 property of error objects. Kind of good to have it anyway.
        // - when using PROXYFS, an error can come from an underlying FS
        // as different FS objects have their own FS.ErrnoError each,
        // the test `err instanceof FS.ErrnoError` won't detect an error coming from another filesystem, causing bugs.
        // we'll use the reliable test `err.name == "ErrnoError"` instead
        constructor(errno) {
          this.errno = errno;
        }
      },
  FSStream:class {
        shared = {};
        get object() {
          return this.node;
        }
        set object(val) {
          this.node = val;
        }
        get isRead() {
          return (this.flags & 2097155) !== 1;
        }
        get isWrite() {
          return (this.flags & 2097155) !== 0;
        }
        get isAppend() {
          return (this.flags & 1024);
        }
        get flags() {
          return this.shared.flags;
        }
        set flags(val) {
          this.shared.flags = val;
        }
        get position() {
          return this.shared.position;
        }
        set position(val) {
          this.shared.position = val;
        }
      },
  FSNode:class {
        node_ops = {};
        stream_ops = {};
        readMode = 292 | 73;
        writeMode = 146;
        mounted = null;
        constructor(parent, name, mode, rdev) {
          if (!parent) {
            parent = this;  // root node sets parent to itself
          }
          this.parent = parent;
          this.mount = parent.mount;
          this.id = FS.nextInode++;
          this.name = name;
          this.mode = mode;
          this.rdev = rdev;
          this.atime = this.mtime = this.ctime = Date.now();
        }
        get read() {
          return (this.mode & this.readMode) === this.readMode;
        }
        set read(val) {
          val ? this.mode |= this.readMode : this.mode &= ~this.readMode;
        }
        get write() {
          return (this.mode & this.writeMode) === this.writeMode;
        }
        set write(val) {
          val ? this.mode |= this.writeMode : this.mode &= ~this.writeMode;
        }
        get isFolder() {
          return FS.isDir(this.mode);
        }
        get isDevice() {
          return FS.isChrdev(this.mode);
        }
      },
  lookupPath(path, opts = {}) {
        if (!path) {
          throw new FS.ErrnoError(44);
        }
        opts.follow_mount ??= true
  
        if (!PATH.isAbs(path)) {
          path = FS.cwd() + '/' + path;
        }
  
        // limit max consecutive symlinks to 40 (SYMLOOP_MAX).
        linkloop: for (var nlinks = 0; nlinks < 40; nlinks++) {
          // split the absolute path
          var parts = path.split('/').filter((p) => !!p);
  
          // start at the root
          var current = FS.root;
          var current_path = '/';
  
          for (var i = 0; i < parts.length; i++) {
            var islast = (i === parts.length-1);
            if (islast && opts.parent) {
              // stop resolving
              break;
            }
  
            if (parts[i] === '.') {
              continue;
            }
  
            if (parts[i] === '..') {
              current_path = PATH.dirname(current_path);
              if (FS.isRoot(current)) {
                path = current_path + '/' + parts.slice(i + 1).join('/');
                continue linkloop;
              } else {
                current = current.parent;
              }
              continue;
            }
  
            current_path = PATH.join2(current_path, parts[i]);
            try {
              current = FS.lookupNode(current, parts[i]);
            } catch (e) {
              // if noent_okay is true, suppress a ENOENT in the last component
              // and return an object with an undefined node. This is needed for
              // resolving symlinks in the path when creating a file.
              if ((e?.errno === 44) && islast && opts.noent_okay) {
                return { path: current_path };
              }
              throw e;
            }
  
            // jump to the mount's root node if this is a mountpoint
            if (FS.isMountpoint(current) && (!islast || opts.follow_mount)) {
              current = current.mounted.root;
            }
  
            // by default, lookupPath will not follow a symlink if it is the final path component.
            // setting opts.follow = true will override this behavior.
            if (FS.isLink(current.mode) && (!islast || opts.follow)) {
              if (!current.node_ops.readlink) {
                throw new FS.ErrnoError(52);
              }
              var link = current.node_ops.readlink(current);
              if (!PATH.isAbs(link)) {
                link = PATH.dirname(current_path) + '/' + link;
              }
              path = link + '/' + parts.slice(i + 1).join('/');
              continue linkloop;
            }
          }
          return { path: current_path, node: current };
        }
        throw new FS.ErrnoError(32);
      },
  getPath(node) {
        var path;
        while (true) {
          if (FS.isRoot(node)) {
            var mount = node.mount.mountpoint;
            if (!path) return mount;
            return mount[mount.length-1] !== '/' ? `${mount}/${path}` : mount + path;
          }
          path = path ? `${node.name}/${path}` : node.name;
          node = node.parent;
        }
      },
  hashName(parentid, name) {
        var hash = 0;
  
        for (var i = 0; i < name.length; i++) {
          hash = ((hash << 5) - hash + name.charCodeAt(i)) | 0;
        }
        return ((parentid + hash) >>> 0) % FS.nameTable.length;
      },
  hashAddNode(node) {
        var hash = FS.hashName(node.parent.id, node.name);
        node.name_next = FS.nameTable[hash];
        FS.nameTable[hash] = node;
      },
  hashRemoveNode(node) {
        var hash = FS.hashName(node.parent.id, node.name);
        if (FS.nameTable[hash] === node) {
          FS.nameTable[hash] = node.name_next;
        } else {
          var current = FS.nameTable[hash];
          while (current) {
            if (current.name_next === node) {
              current.name_next = node.name_next;
              break;
            }
            current = current.name_next;
          }
        }
      },
  lookupNode(parent, name) {
        var errCode = FS.mayLookup(parent);
        if (errCode) {
          throw new FS.ErrnoError(errCode);
        }
        var hash = FS.hashName(parent.id, name);
        for (var node = FS.nameTable[hash]; node; node = node.name_next) {
          var nodeName = node.name;
          if (node.parent.id === parent.id && nodeName === name) {
            return node;
          }
        }
        // if we failed to find it in the cache, call into the VFS
        return FS.lookup(parent, name);
      },
  createNode(parent, name, mode, rdev) {
        var node = new FS.FSNode(parent, name, mode, rdev);
  
        FS.hashAddNode(node);
  
        return node;
      },
  destroyNode(node) {
        FS.hashRemoveNode(node);
      },
  isRoot(node) {
        return node === node.parent;
      },
  isMountpoint(node) {
        return !!node.mounted;
      },
  isFile(mode) {
        return (mode & 61440) === 32768;
      },
  isDir(mode) {
        return (mode & 61440) === 16384;
      },
  isLink(mode) {
        return (mode & 61440) === 40960;
      },
  isChrdev(mode) {
        return (mode & 61440) === 8192;
      },
  isBlkdev(mode) {
        return (mode & 61440) === 24576;
      },
  isFIFO(mode) {
        return (mode & 61440) === 4096;
      },
  isSocket(mode) {
        return (mode & 49152) === 49152;
      },
  flagsToPermissionString(flag) {
        var perms = ['r', 'w', 'rw'][flag & 3];
        if ((flag & 512)) {
          perms += 'w';
        }
        return perms;
      },
  nodePermissions(node, perms) {
        if (FS.ignorePermissions) {
          return 0;
        }
        // return 0 if any user, group or owner bits are set.
        if (perms.includes('r') && !(node.mode & 292)) {
          return 2;
        } else if (perms.includes('w') && !(node.mode & 146)) {
          return 2;
        } else if (perms.includes('x') && !(node.mode & 73)) {
          return 2;
        }
        return 0;
      },
  mayLookup(dir) {
        if (!FS.isDir(dir.mode)) return 54;
        var errCode = FS.nodePermissions(dir, 'x');
        if (errCode) return errCode;
        if (!dir.node_ops.lookup) return 2;
        return 0;
      },
  mayCreate(dir, name) {
        if (!FS.isDir(dir.mode)) {
          return 54;
        }
        try {
          var node = FS.lookupNode(dir, name);
          return 20;
        } catch (e) {
        }
        return FS.nodePermissions(dir, 'wx');
      },
  mayDelete(dir, name, isdir) {
        var node;
        try {
          node = FS.lookupNode(dir, name);
        } catch (e) {
          return e.errno;
        }
        var errCode = FS.nodePermissions(dir, 'wx');
        if (errCode) {
          return errCode;
        }
        if (isdir) {
          if (!FS.isDir(node.mode)) {
            return 54;
          }
          if (FS.isRoot(node) || FS.getPath(node) === FS.cwd()) {
            return 10;
          }
        } else {
          if (FS.isDir(node.mode)) {
            return 31;
          }
        }
        return 0;
      },
  mayOpen(node, flags) {
        if (!node) {
          return 44;
        }
        if (FS.isLink(node.mode)) {
          return 32;
        } else if (FS.isDir(node.mode)) {
          if (FS.flagsToPermissionString(flags) !== 'r' // opening for write
              || (flags & (512 | 64))) { // TODO: check for O_SEARCH? (== search for dir only)
            return 31;
          }
        }
        return FS.nodePermissions(node, FS.flagsToPermissionString(flags));
      },
  checkOpExists(op, err) {
        if (!op) {
          throw new FS.ErrnoError(err);
        }
        return op;
      },
  MAX_OPEN_FDS:4096,
  nextfd() {
        for (var fd = 0; fd <= FS.MAX_OPEN_FDS; fd++) {
          if (!FS.streams[fd]) {
            return fd;
          }
        }
        throw new FS.ErrnoError(33);
      },
  getStreamChecked(fd) {
        var stream = FS.getStream(fd);
        if (!stream) {
          throw new FS.ErrnoError(8);
        }
        return stream;
      },
  getStream:(fd) => FS.streams[fd],
  createStream(stream, fd = -1) {
  
        // clone it, so we can return an instance of FSStream
        stream = Object.assign(new FS.FSStream(), stream);
        if (fd == -1) {
          fd = FS.nextfd();
        }
        stream.fd = fd;
        FS.streams[fd] = stream;
        return stream;
      },
  closeStream(fd) {
        FS.streams[fd] = null;
      },
  dupStream(origStream, fd = -1) {
        var stream = FS.createStream(origStream, fd);
        stream.stream_ops?.dup?.(stream);
        return stream;
      },
  doSetAttr(stream, node, attr) {
        var setattr = stream?.stream_ops.setattr;
        var arg = setattr ? stream : node;
        setattr ??= node.node_ops.setattr;
        FS.checkOpExists(setattr, 63)
        setattr(arg, attr);
      },
  chrdev_stream_ops:{
  open(stream) {
          var device = FS.getDevice(stream.node.rdev);
          // override node's stream ops with the device's
          stream.stream_ops = device.stream_ops;
          // forward the open call
          stream.stream_ops.open?.(stream);
        },
  llseek() {
          throw new FS.ErrnoError(70);
        },
  },
  major:(dev) => ((dev) >> 8),
  minor:(dev) => ((dev) & 0xff),
  makedev:(ma, mi) => ((ma) << 8 | (mi)),
  registerDevice(dev, ops) {
        FS.devices[dev] = { stream_ops: ops };
      },
  getDevice:(dev) => FS.devices[dev],
  getMounts(mount) {
        var mounts = [];
        var check = [mount];
  
        while (check.length) {
          var m = check.pop();
  
          mounts.push(m);
  
          check.push(...m.mounts);
        }
  
        return mounts;
      },
  syncfs(populate, callback) {
        if (typeof populate == 'function') {
          callback = populate;
          populate = false;
        }
  
        FS.syncFSRequests++;
  
        if (FS.syncFSRequests > 1) {
          err(`warning: ${FS.syncFSRequests} FS.syncfs operations in flight at once, probably just doing extra work`);
        }
  
        var mounts = FS.getMounts(FS.root.mount);
        var completed = 0;
  
        function doCallback(errCode) {
          FS.syncFSRequests--;
          return callback(errCode);
        }
  
        function done(errCode) {
          if (errCode) {
            if (!done.errored) {
              done.errored = true;
              return doCallback(errCode);
            }
            return;
          }
          if (++completed >= mounts.length) {
            doCallback(null);
          }
        };
  
        // sync all mounts
        mounts.forEach((mount) => {
          if (!mount.type.syncfs) {
            return done(null);
          }
          mount.type.syncfs(mount, populate, done);
        });
      },
  mount(type, opts, mountpoint) {
        var root = mountpoint === '/';
        var pseudo = !mountpoint;
        var node;
  
        if (root && FS.root) {
          throw new FS.ErrnoError(10);
        } else if (!root && !pseudo) {
          var lookup = FS.lookupPath(mountpoint, { follow_mount: false });
  
          mountpoint = lookup.path;  // use the absolute path
          node = lookup.node;
  
          if (FS.isMountpoint(node)) {
            throw new FS.ErrnoError(10);
          }
  
          if (!FS.isDir(node.mode)) {
            throw new FS.ErrnoError(54);
          }
        }
  
        var mount = {
          type,
          opts,
          mountpoint,
          mounts: []
        };
  
        // create a root node for the fs
        var mountRoot = type.mount(mount);
        mountRoot.mount = mount;
        mount.root = mountRoot;
  
        if (root) {
          FS.root = mountRoot;
        } else if (node) {
          // set as a mountpoint
          node.mounted = mount;
  
          // add the new mount to the current mount's children
          if (node.mount) {
            node.mount.mounts.push(mount);
          }
        }
  
        return mountRoot;
      },
  unmount(mountpoint) {
        var lookup = FS.lookupPath(mountpoint, { follow_mount: false });
  
        if (!FS.isMountpoint(lookup.node)) {
          throw new FS.ErrnoError(28);
        }
  
        // destroy the nodes for this mount, and all its child mounts
        var node = lookup.node;
        var mount = node.mounted;
        var mounts = FS.getMounts(mount);
  
        Object.keys(FS.nameTable).forEach((hash) => {
          var current = FS.nameTable[hash];
  
          while (current) {
            var next = current.name_next;
  
            if (mounts.includes(current.mount)) {
              FS.destroyNode(current);
            }
  
            current = next;
          }
        });
  
        // no longer a mountpoint
        node.mounted = null;
  
        // remove this mount from the child mounts
        var idx = node.mount.mounts.indexOf(mount);
        node.mount.mounts.splice(idx, 1);
      },
  lookup(parent, name) {
        return parent.node_ops.lookup(parent, name);
      },
  mknod(path, mode, dev) {
        var lookup = FS.lookupPath(path, { parent: true });
        var parent = lookup.node;
        var name = PATH.basename(path);
        if (!name) {
          throw new FS.ErrnoError(28);
        }
        if (name === '.' || name === '..') {
          throw new FS.ErrnoError(20);
        }
        var errCode = FS.mayCreate(parent, name);
        if (errCode) {
          throw new FS.ErrnoError(errCode);
        }
        if (!parent.node_ops.mknod) {
          throw new FS.ErrnoError(63);
        }
        return parent.node_ops.mknod(parent, name, mode, dev);
      },
  statfs(path) {
        return FS.statfsNode(FS.lookupPath(path, {follow: true}).node);
      },
  statfsStream(stream) {
        // We keep a separate statfsStream function because noderawfs overrides
        // it. In noderawfs, stream.node is sometimes null. Instead, we need to
        // look at stream.path.
        return FS.statfsNode(stream.node);
      },
  statfsNode(node) {
        // NOTE: None of the defaults here are true. We're just returning safe and
        //       sane values. Currently nodefs and rawfs replace these defaults,
        //       other file systems leave them alone.
        var rtn = {
          bsize: 4096,
          frsize: 4096,
          blocks: 1e6,
          bfree: 5e5,
          bavail: 5e5,
          files: FS.nextInode,
          ffree: FS.nextInode - 1,
          fsid: 42,
          flags: 2,
          namelen: 255,
        };
  
        if (node.node_ops.statfs) {
          Object.assign(rtn, node.node_ops.statfs(node.mount.opts.root));
        }
        return rtn;
      },
  create(path, mode = 0o666) {
        mode &= 4095;
        mode |= 32768;
        return FS.mknod(path, mode, 0);
      },
  mkdir(path, mode = 0o777) {
        mode &= 511 | 512;
        mode |= 16384;
        return FS.mknod(path, mode, 0);
      },
  mkdirTree(path, mode) {
        var dirs = path.split('/');
        var d = '';
        for (var dir of dirs) {
          if (!dir) continue;
          if (d || PATH.isAbs(path)) d += '/';
          d += dir;
          try {
            FS.mkdir(d, mode);
          } catch(e) {
            if (e.errno != 20) throw e;
          }
        }
      },
  mkdev(path, mode, dev) {
        if (typeof dev == 'undefined') {
          dev = mode;
          mode = 0o666;
        }
        mode |= 8192;
        return FS.mknod(path, mode, dev);
      },
  symlink(oldpath, newpath) {
        if (!PATH_FS.resolve(oldpath)) {
          throw new FS.ErrnoError(44);
        }
        var lookup = FS.lookupPath(newpath, { parent: true });
        var parent = lookup.node;
        if (!parent) {
          throw new FS.ErrnoError(44);
        }
        var newname = PATH.basename(newpath);
        var errCode = FS.mayCreate(parent, newname);
        if (errCode) {
          throw new FS.ErrnoError(errCode);
        }
        if (!parent.node_ops.symlink) {
          throw new FS.ErrnoError(63);
        }
        return parent.node_ops.symlink(parent, newname, oldpath);
      },
  rename(old_path, new_path) {
        var old_dirname = PATH.dirname(old_path);
        var new_dirname = PATH.dirname(new_path);
        var old_name = PATH.basename(old_path);
        var new_name = PATH.basename(new_path);
        // parents must exist
        var lookup, old_dir, new_dir;
  
        // let the errors from non existent directories percolate up
        lookup = FS.lookupPath(old_path, { parent: true });
        old_dir = lookup.node;
        lookup = FS.lookupPath(new_path, { parent: true });
        new_dir = lookup.node;
  
        if (!old_dir || !new_dir) throw new FS.ErrnoError(44);
        // need to be part of the same mount
        if (old_dir.mount !== new_dir.mount) {
          throw new FS.ErrnoError(75);
        }
        // source must exist
        var old_node = FS.lookupNode(old_dir, old_name);
        // old path should not be an ancestor of the new path
        var relative = PATH_FS.relative(old_path, new_dirname);
        if (relative.charAt(0) !== '.') {
          throw new FS.ErrnoError(28);
        }
        // new path should not be an ancestor of the old path
        relative = PATH_FS.relative(new_path, old_dirname);
        if (relative.charAt(0) !== '.') {
          throw new FS.ErrnoError(55);
        }
        // see if the new path already exists
        var new_node;
        try {
          new_node = FS.lookupNode(new_dir, new_name);
        } catch (e) {
          // not fatal
        }
        // early out if nothing needs to change
        if (old_node === new_node) {
          return;
        }
        // we'll need to delete the old entry
        var isdir = FS.isDir(old_node.mode);
        var errCode = FS.mayDelete(old_dir, old_name, isdir);
        if (errCode) {
          throw new FS.ErrnoError(errCode);
        }
        // need delete permissions if we'll be overwriting.
        // need create permissions if new doesn't already exist.
        errCode = new_node ?
          FS.mayDelete(new_dir, new_name, isdir) :
          FS.mayCreate(new_dir, new_name);
        if (errCode) {
          throw new FS.ErrnoError(errCode);
        }
        if (!old_dir.node_ops.rename) {
          throw new FS.ErrnoError(63);
        }
        if (FS.isMountpoint(old_node) || (new_node && FS.isMountpoint(new_node))) {
          throw new FS.ErrnoError(10);
        }
        // if we are going to change the parent, check write permissions
        if (new_dir !== old_dir) {
          errCode = FS.nodePermissions(old_dir, 'w');
          if (errCode) {
            throw new FS.ErrnoError(errCode);
          }
        }
        // remove the node from the lookup hash
        FS.hashRemoveNode(old_node);
        // do the underlying fs rename
        try {
          old_dir.node_ops.rename(old_node, new_dir, new_name);
          // update old node (we do this here to avoid each backend
          // needing to)
          old_node.parent = new_dir;
        } catch (e) {
          throw e;
        } finally {
          // add the node back to the hash (in case node_ops.rename
          // changed its name)
          FS.hashAddNode(old_node);
        }
      },
  rmdir(path) {
        var lookup = FS.lookupPath(path, { parent: true });
        var parent = lookup.node;
        var name = PATH.basename(path);
        var node = FS.lookupNode(parent, name);
        var errCode = FS.mayDelete(parent, name, true);
        if (errCode) {
          throw new FS.ErrnoError(errCode);
        }
        if (!parent.node_ops.rmdir) {
          throw new FS.ErrnoError(63);
        }
        if (FS.isMountpoint(node)) {
          throw new FS.ErrnoError(10);
        }
        parent.node_ops.rmdir(parent, name);
        FS.destroyNode(node);
      },
  readdir(path) {
        var lookup = FS.lookupPath(path, { follow: true });
        var node = lookup.node;
        var readdir = FS.checkOpExists(node.node_ops.readdir, 54);
        return readdir(node);
      },
  unlink(path) {
        var lookup = FS.lookupPath(path, { parent: true });
        var parent = lookup.node;
        if (!parent) {
          throw new FS.ErrnoError(44);
        }
        var name = PATH.basename(path);
        var node = FS.lookupNode(parent, name);
        var errCode = FS.mayDelete(parent, name, false);
        if (errCode) {
          // According to POSIX, we should map EISDIR to EPERM, but
          // we instead do what Linux does (and we must, as we use
          // the musl linux libc).
          throw new FS.ErrnoError(errCode);
        }
        if (!parent.node_ops.unlink) {
          throw new FS.ErrnoError(63);
        }
        if (FS.isMountpoint(node)) {
          throw new FS.ErrnoError(10);
        }
        parent.node_ops.unlink(parent, name);
        FS.destroyNode(node);
      },
  readlink(path) {
        var lookup = FS.lookupPath(path);
        var link = lookup.node;
        if (!link) {
          throw new FS.ErrnoError(44);
        }
        if (!link.node_ops.readlink) {
          throw new FS.ErrnoError(28);
        }
        return link.node_ops.readlink(link);
      },
  stat(path, dontFollow) {
        var lookup = FS.lookupPath(path, { follow: !dontFollow });
        var node = lookup.node;
        var getattr = FS.checkOpExists(node.node_ops.getattr, 63);
        return getattr(node);
      },
  fstat(fd) {
        var stream = FS.getStreamChecked(fd);
        var node = stream.node;
        var getattr = stream.stream_ops.getattr;
        var arg = getattr ? stream : node;
        getattr ??= node.node_ops.getattr;
        FS.checkOpExists(getattr, 63)
        return getattr(arg);
      },
  lstat(path) {
        return FS.stat(path, true);
      },
  doChmod(stream, node, mode, dontFollow) {
        FS.doSetAttr(stream, node, {
          mode: (mode & 4095) | (node.mode & ~4095),
          ctime: Date.now(),
          dontFollow
        });
      },
  chmod(path, mode, dontFollow) {
        var node;
        if (typeof path == 'string') {
          var lookup = FS.lookupPath(path, { follow: !dontFollow });
          node = lookup.node;
        } else {
          node = path;
        }
        FS.doChmod(null, node, mode, dontFollow);
      },
  lchmod(path, mode) {
        FS.chmod(path, mode, true);
      },
  fchmod(fd, mode) {
        var stream = FS.getStreamChecked(fd);
        FS.doChmod(stream, stream.node, mode, false);
      },
  doChown(stream, node, dontFollow) {
        FS.doSetAttr(stream, node, {
          timestamp: Date.now(),
          dontFollow
          // we ignore the uid / gid for now
        });
      },
  chown(path, uid, gid, dontFollow) {
        var node;
        if (typeof path == 'string') {
          var lookup = FS.lookupPath(path, { follow: !dontFollow });
          node = lookup.node;
        } else {
          node = path;
        }
        FS.doChown(null, node, dontFollow);
      },
  lchown(path, uid, gid) {
        FS.chown(path, uid, gid, true);
      },
  fchown(fd, uid, gid) {
        var stream = FS.getStreamChecked(fd);
        FS.doChown(stream, stream.node, false);
      },
  doTruncate(stream, node, len) {
        if (FS.isDir(node.mode)) {
          throw new FS.ErrnoError(31);
        }
        if (!FS.isFile(node.mode)) {
          throw new FS.ErrnoError(28);
        }
        var errCode = FS.nodePermissions(node, 'w');
        if (errCode) {
          throw new FS.ErrnoError(errCode);
        }
        FS.doSetAttr(stream, node, {
          size: len,
          timestamp: Date.now()
        });
      },
  truncate(path, len) {
        if (len < 0) {
          throw new FS.ErrnoError(28);
        }
        var node;
        if (typeof path == 'string') {
          var lookup = FS.lookupPath(path, { follow: true });
          node = lookup.node;
        } else {
          node = path;
        }
        FS.doTruncate(null, node, len);
      },
  ftruncate(fd, len) {
        var stream = FS.getStreamChecked(fd);
        if (len < 0 || (stream.flags & 2097155) === 0) {
          throw new FS.ErrnoError(28);
        }
        FS.doTruncate(stream, stream.node, len);
      },
  utime(path, atime, mtime) {
        var lookup = FS.lookupPath(path, { follow: true });
        var node = lookup.node;
        var setattr = FS.checkOpExists(node.node_ops.setattr, 63);
        setattr(node, {
          atime: atime,
          mtime: mtime
        });
      },
  open(path, flags, mode = 0o666) {
        if (path === "") {
          throw new FS.ErrnoError(44);
        }
        flags = typeof flags == 'string' ? FS_modeStringToFlags(flags) : flags;
        if ((flags & 64)) {
          mode = (mode & 4095) | 32768;
        } else {
          mode = 0;
        }
        var node;
        var isDirPath;
        if (typeof path == 'object') {
          node = path;
        } else {
          isDirPath = path.endsWith("/");
          // noent_okay makes it so that if the final component of the path
          // doesn't exist, lookupPath returns `node: undefined`. `path` will be
          // updated to point to the target of all symlinks.
          var lookup = FS.lookupPath(path, {
            follow: !(flags & 131072),
            noent_okay: true
          });
          node = lookup.node;
          path = lookup.path;
        }
        // perhaps we need to create the node
        var created = false;
        if ((flags & 64)) {
          if (node) {
            // if O_CREAT and O_EXCL are set, error out if the node already exists
            if ((flags & 128)) {
              throw new FS.ErrnoError(20);
            }
          } else if (isDirPath) {
            throw new FS.ErrnoError(31);
          } else {
            // node doesn't exist, try to create it
            // Ignore the permission bits here to ensure we can `open` this new
            // file below. We use chmod below the apply the permissions once the
            // file is open.
            node = FS.mknod(path, mode | 0o777, 0);
            created = true;
          }
        }
        if (!node) {
          throw new FS.ErrnoError(44);
        }
        // can't truncate a device
        if (FS.isChrdev(node.mode)) {
          flags &= ~512;
        }
        // if asked only for a directory, then this must be one
        if ((flags & 65536) && !FS.isDir(node.mode)) {
          throw new FS.ErrnoError(54);
        }
        // check permissions, if this is not a file we just created now (it is ok to
        // create and write to a file with read-only permissions; it is read-only
        // for later use)
        if (!created) {
          var errCode = FS.mayOpen(node, flags);
          if (errCode) {
            throw new FS.ErrnoError(errCode);
          }
        }
        // do truncation if necessary
        if ((flags & 512) && !created) {
          FS.truncate(node, 0);
        }
        // we've already handled these, don't pass down to the underlying vfs
        flags &= ~(128 | 512 | 131072);
  
        // register the stream with the filesystem
        var stream = FS.createStream({
          node,
          path: FS.getPath(node),  // we want the absolute path to the node
          flags,
          seekable: true,
          position: 0,
          stream_ops: node.stream_ops,
          // used by the file family libc calls (fopen, fwrite, ferror, etc.)
          ungotten: [],
          error: false
        });
        // call the new stream's open function
        if (stream.stream_ops.open) {
          stream.stream_ops.open(stream);
        }
        if (created) {
          FS.chmod(node, mode & 0o777);
        }
        if (Module['logReadFiles'] && !(flags & 1)) {
          if (!(path in FS.readFiles)) {
            FS.readFiles[path] = 1;
          }
        }
        return stream;
      },
  close(stream) {
        if (FS.isClosed(stream)) {
          throw new FS.ErrnoError(8);
        }
        if (stream.getdents) stream.getdents = null; // free readdir state
        try {
          if (stream.stream_ops.close) {
            stream.stream_ops.close(stream);
          }
        } catch (e) {
          throw e;
        } finally {
          FS.closeStream(stream.fd);
        }
        stream.fd = null;
      },
  isClosed(stream) {
        return stream.fd === null;
      },
  llseek(stream, offset, whence) {
        if (FS.isClosed(stream)) {
          throw new FS.ErrnoError(8);
        }
        if (!stream.seekable || !stream.stream_ops.llseek) {
          throw new FS.ErrnoError(70);
        }
        if (whence != 0 && whence != 1 && whence != 2) {
          throw new FS.ErrnoError(28);
        }
        stream.position = stream.stream_ops.llseek(stream, offset, whence);
        stream.ungotten = [];
        return stream.position;
      },
  read(stream, buffer, offset, length, position) {
        if (length < 0 || position < 0) {
          throw new FS.ErrnoError(28);
        }
        if (FS.isClosed(stream)) {
          throw new FS.ErrnoError(8);
        }
        if ((stream.flags & 2097155) === 1) {
          throw new FS.ErrnoError(8);
        }
        if (FS.isDir(stream.node.mode)) {
          throw new FS.ErrnoError(31);
        }
        if (!stream.stream_ops.read) {
          throw new FS.ErrnoError(28);
        }
        var seeking = typeof position != 'undefined';
        if (!seeking) {
          position = stream.position;
        } else if (!stream.seekable) {
          throw new FS.ErrnoError(70);
        }
        var bytesRead = stream.stream_ops.read(stream, buffer, offset, length, position);
        if (!seeking) stream.position += bytesRead;
        return bytesRead;
      },
  write(stream, buffer, offset, length, position, canOwn) {
        if (length < 0 || position < 0) {
          throw new FS.ErrnoError(28);
        }
        if (FS.isClosed(stream)) {
          throw new FS.ErrnoError(8);
        }
        if ((stream.flags & 2097155) === 0) {
          throw new FS.ErrnoError(8);
        }
        if (FS.isDir(stream.node.mode)) {
          throw new FS.ErrnoError(31);
        }
        if (!stream.stream_ops.write) {
          throw new FS.ErrnoError(28);
        }
        if (stream.seekable && stream.flags & 1024) {
          // seek to the end before writing in append mode
          FS.llseek(stream, 0, 2);
        }
        var seeking = typeof position != 'undefined';
        if (!seeking) {
          position = stream.position;
        } else if (!stream.seekable) {
          throw new FS.ErrnoError(70);
        }
        var bytesWritten = stream.stream_ops.write(stream, buffer, offset, length, position, canOwn);
        if (!seeking) stream.position += bytesWritten;
        return bytesWritten;
      },
  mmap(stream, length, position, prot, flags) {
        // User requests writing to file (prot & PROT_WRITE != 0).
        // Checking if we have permissions to write to the file unless
        // MAP_PRIVATE flag is set. According to POSIX spec it is possible
        // to write to file opened in read-only mode with MAP_PRIVATE flag,
        // as all modifications will be visible only in the memory of
        // the current process.
        if ((prot & 2) !== 0
            && (flags & 2) === 0
            && (stream.flags & 2097155) !== 2) {
          throw new FS.ErrnoError(2);
        }
        if ((stream.flags & 2097155) === 1) {
          throw new FS.ErrnoError(2);
        }
        if (!stream.stream_ops.mmap) {
          throw new FS.ErrnoError(43);
        }
        if (!length) {
          throw new FS.ErrnoError(28);
        }
        return stream.stream_ops.mmap(stream, length, position, prot, flags);
      },
  msync(stream, buffer, offset, length, mmapFlags) {
        if (!stream.stream_ops.msync) {
          return 0;
        }
        return stream.stream_ops.msync(stream, buffer, offset, length, mmapFlags);
      },
  ioctl(stream, cmd, arg) {
        if (!stream.stream_ops.ioctl) {
          throw new FS.ErrnoError(59);
        }
        return stream.stream_ops.ioctl(stream, cmd, arg);
      },
  readFile(path, opts = {}) {
        opts.flags = opts.flags || 0;
        opts.encoding = opts.encoding || 'binary';
        if (opts.encoding !== 'utf8' && opts.encoding !== 'binary') {
          throw new Error(`Invalid encoding type "${opts.encoding}"`);
        }
        var ret;
        var stream = FS.open(path, opts.flags);
        var stat = FS.stat(path);
        var length = stat.size;
        var buf = new Uint8Array(length);
        FS.read(stream, buf, 0, length, 0);
        if (opts.encoding === 'utf8') {
          ret = UTF8ArrayToString(buf);
        } else if (opts.encoding === 'binary') {
          ret = buf;
        }
        FS.close(stream);
        return ret;
      },
  writeFile(path, data, opts = {}) {
        opts.flags = opts.flags || 577;
        var stream = FS.open(path, opts.flags, opts.mode);
        if (typeof data == 'string') {
          var buf = new Uint8Array(lengthBytesUTF8(data)+1);
          var actualNumBytes = stringToUTF8Array(data, buf, 0, buf.length);
          FS.write(stream, buf, 0, actualNumBytes, undefined, opts.canOwn);
        } else if (ArrayBuffer.isView(data)) {
          FS.write(stream, data, 0, data.byteLength, undefined, opts.canOwn);
        } else {
          throw new Error('Unsupported data type');
        }
        FS.close(stream);
      },
  cwd:() => FS.currentPath,
  chdir(path) {
        var lookup = FS.lookupPath(path, { follow: true });
        if (lookup.node === null) {
          throw new FS.ErrnoError(44);
        }
        if (!FS.isDir(lookup.node.mode)) {
          throw new FS.ErrnoError(54);
        }
        var errCode = FS.nodePermissions(lookup.node, 'x');
        if (errCode) {
          throw new FS.ErrnoError(errCode);
        }
        FS.currentPath = lookup.path;
      },
  createDefaultDirectories() {
        FS.mkdir('/tmp');
        FS.mkdir('/home');
        FS.mkdir('/home/web_user');
      },
  createDefaultDevices() {
        // create /dev
        FS.mkdir('/dev');
        // setup /dev/null
        FS.registerDevice(FS.makedev(1, 3), {
          read: () => 0,
          write: (stream, buffer, offset, length, pos) => length,
          llseek: () => 0,
        });
        FS.mkdev('/dev/null', FS.makedev(1, 3));
        // setup /dev/tty and /dev/tty1
        // stderr needs to print output using err() rather than out()
        // so we register a second tty just for it.
        TTY.register(FS.makedev(5, 0), TTY.default_tty_ops);
        TTY.register(FS.makedev(6, 0), TTY.default_tty1_ops);
        FS.mkdev('/dev/tty', FS.makedev(5, 0));
        FS.mkdev('/dev/tty1', FS.makedev(6, 0));
        // setup /dev/[u]random
        // use a buffer to avoid overhead of individual crypto calls per byte
        var randomBuffer = new Uint8Array(1024), randomLeft = 0;
        var randomByte = () => {
          if (randomLeft === 0) {
            randomFill(randomBuffer);
            randomLeft = randomBuffer.byteLength;
          }
          return randomBuffer[--randomLeft];
        };
        FS.createDevice('/dev', 'random', randomByte);
        FS.createDevice('/dev', 'urandom', randomByte);
        // we're not going to emulate the actual shm device,
        // just create the tmp dirs that reside in it commonly
        FS.mkdir('/dev/shm');
        FS.mkdir('/dev/shm/tmp');
      },
  createSpecialDirectories() {
        // create /proc/self/fd which allows /proc/self/fd/6 => readlink gives the
        // name of the stream for fd 6 (see test_unistd_ttyname)
        FS.mkdir('/proc');
        var proc_self = FS.mkdir('/proc/self');
        FS.mkdir('/proc/self/fd');
        FS.mount({
          mount() {
            var node = FS.createNode(proc_self, 'fd', 16895, 73);
            node.stream_ops = {
              llseek: MEMFS.stream_ops.llseek,
            };
            node.node_ops = {
              lookup(parent, name) {
                var fd = +name;
                var stream = FS.getStreamChecked(fd);
                var ret = {
                  parent: null,
                  mount: { mountpoint: 'fake' },
                  node_ops: { readlink: () => stream.path },
                  id: fd + 1,
                };
                ret.parent = ret; // make it look like a simple root node
                return ret;
              },
              readdir() {
                return Array.from(FS.streams.entries())
                  .filter(([k, v]) => v)
                  .map(([k, v]) => k.toString());
              }
            };
            return node;
          }
        }, {}, '/proc/self/fd');
      },
  createStandardStreams(input, output, error) {
        // TODO deprecate the old functionality of a single
        // input / output callback and that utilizes FS.createDevice
        // and instead require a unique set of stream ops
  
        // by default, we symlink the standard streams to the
        // default tty devices. however, if the standard streams
        // have been overwritten we create a unique device for
        // them instead.
        if (input) {
          FS.createDevice('/dev', 'stdin', input);
        } else {
          FS.symlink('/dev/tty', '/dev/stdin');
        }
        if (output) {
          FS.createDevice('/dev', 'stdout', null, output);
        } else {
          FS.symlink('/dev/tty', '/dev/stdout');
        }
        if (error) {
          FS.createDevice('/dev', 'stderr', null, error);
        } else {
          FS.symlink('/dev/tty1', '/dev/stderr');
        }
  
        // open default streams for the stdin, stdout and stderr devices
        var stdin = FS.open('/dev/stdin', 0);
        var stdout = FS.open('/dev/stdout', 1);
        var stderr = FS.open('/dev/stderr', 1);
      },
  staticInit() {
        FS.nameTable = new Array(4096);
  
        FS.mount(MEMFS, {}, '/');
  
        FS.createDefaultDirectories();
        FS.createDefaultDevices();
        FS.createSpecialDirectories();
  
        FS.filesystems = {
          'MEMFS': MEMFS,
          'IDBFS': IDBFS,
        };
      },
  init(input, output, error) {
        FS.initialized = true;
  
        // Allow Module.stdin etc. to provide defaults, if none explicitly passed to us here
        input ??= Module['stdin'];
        output ??= Module['stdout'];
        error ??= Module['stderr'];
  
        FS.createStandardStreams(input, output, error);
      },
  quit() {
        FS.initialized = false;
        // force-flush all streams, so we get musl std streams printed out
        _fflush(0);
        // close all of our streams
        for (var stream of FS.streams) {
          if (stream) {
            FS.close(stream);
          }
        }
      },
  findObject(path, dontResolveLastLink) {
        var ret = FS.analyzePath(path, dontResolveLastLink);
        if (!ret.exists) {
          return null;
        }
        return ret.object;
      },
  analyzePath(path, dontResolveLastLink) {
        // operate from within the context of the symlink's target
        try {
          var lookup = FS.lookupPath(path, { follow: !dontResolveLastLink });
          path = lookup.path;
        } catch (e) {
        }
        var ret = {
          isRoot: false, exists: false, error: 0, name: null, path: null, object: null,
          parentExists: false, parentPath: null, parentObject: null
        };
        try {
          var lookup = FS.lookupPath(path, { parent: true });
          ret.parentExists = true;
          ret.parentPath = lookup.path;
          ret.parentObject = lookup.node;
          ret.name = PATH.basename(path);
          lookup = FS.lookupPath(path, { follow: !dontResolveLastLink });
          ret.exists = true;
          ret.path = lookup.path;
          ret.object = lookup.node;
          ret.name = lookup.node.name;
          ret.isRoot = lookup.path === '/';
        } catch (e) {
          ret.error = e.errno;
        };
        return ret;
      },
  createPath(parent, path, canRead, canWrite) {
        parent = typeof parent == 'string' ? parent : FS.getPath(parent);
        var parts = path.split('/').reverse();
        while (parts.length) {
          var part = parts.pop();
          if (!part) continue;
          var current = PATH.join2(parent, part);
          try {
            FS.mkdir(current);
          } catch (e) {
            if (e.errno != 20) throw e;
          }
          parent = current;
        }
        return current;
      },
  createFile(parent, name, properties, canRead, canWrite) {
        var path = PATH.join2(typeof parent == 'string' ? parent : FS.getPath(parent), name);
        var mode = FS_getMode(canRead, canWrite);
        return FS.create(path, mode);
      },
  createDataFile(parent, name, data, canRead, canWrite, canOwn) {
        var path = name;
        if (parent) {
          parent = typeof parent == 'string' ? parent : FS.getPath(parent);
          path = name ? PATH.join2(parent, name) : parent;
        }
        var mode = FS_getMode(canRead, canWrite);
        var node = FS.create(path, mode);
        if (data) {
          if (typeof data == 'string') {
            var arr = new Array(data.length);
            for (var i = 0, len = data.length; i < len; ++i) arr[i] = data.charCodeAt(i);
            data = arr;
          }
          // make sure we can write to the file
          FS.chmod(node, mode | 146);
          var stream = FS.open(node, 577);
          FS.write(stream, data, 0, data.length, 0, canOwn);
          FS.close(stream);
          FS.chmod(node, mode);
        }
      },
  createDevice(parent, name, input, output) {
        var path = PATH.join2(typeof parent == 'string' ? parent : FS.getPath(parent), name);
        var mode = FS_getMode(!!input, !!output);
        FS.createDevice.major ??= 64;
        var dev = FS.makedev(FS.createDevice.major++, 0);
        // Create a fake device that a set of stream ops to emulate
        // the old behavior.
        FS.registerDevice(dev, {
          open(stream) {
            stream.seekable = false;
          },
          close(stream) {
            // flush any pending line data
            if (output?.buffer?.length) {
              output(10);
            }
          },
          read(stream, buffer, offset, length, pos /* ignored */) {
            var bytesRead = 0;
            for (var i = 0; i < length; i++) {
              var result;
              try {
                result = input();
              } catch (e) {
                throw new FS.ErrnoError(29);
              }
              if (result === undefined && bytesRead === 0) {
                throw new FS.ErrnoError(6);
              }
              if (result === null || result === undefined) break;
              bytesRead++;
              buffer[offset+i] = result;
            }
            if (bytesRead) {
              stream.node.atime = Date.now();
            }
            return bytesRead;
          },
          write(stream, buffer, offset, length, pos) {
            for (var i = 0; i < length; i++) {
              try {
                output(buffer[offset+i]);
              } catch (e) {
                throw new FS.ErrnoError(29);
              }
            }
            if (length) {
              stream.node.mtime = stream.node.ctime = Date.now();
            }
            return i;
          }
        });
        return FS.mkdev(path, mode, dev);
      },
  forceLoadFile(obj) {
        if (obj.isDevice || obj.isFolder || obj.link || obj.contents) return true;
        if (typeof XMLHttpRequest != 'undefined') {
          throw new Error("Lazy loading should have been performed (contents set) in createLazyFile, but it was not. Lazy loading only works in web workers. Use --embed-file or --preload-file in emcc on the main thread.");
        } else { // Command-line.
          try {
            obj.contents = readBinary(obj.url);
            obj.usedBytes = obj.contents.length;
          } catch (e) {
            throw new FS.ErrnoError(29);
          }
        }
      },
  createLazyFile(parent, name, url, canRead, canWrite) {
        // Lazy chunked Uint8Array (implements get and length from Uint8Array).
        // Actual getting is abstracted away for eventual reuse.
        class LazyUint8Array {
          lengthKnown = false;
          chunks = []; // Loaded chunks. Index is the chunk number
          get(idx) {
            if (idx > this.length-1 || idx < 0) {
              return undefined;
            }
            var chunkOffset = idx % this.chunkSize;
            var chunkNum = (idx / this.chunkSize)|0;
            return this.getter(chunkNum)[chunkOffset];
          }
          setDataGetter(getter) {
            this.getter = getter;
          }
          cacheLength() {
            // Find length
            var xhr = new XMLHttpRequest();
            xhr.open('HEAD', url, false);
            xhr.send(null);
            if (!(xhr.status >= 200 && xhr.status < 300 || xhr.status === 304)) throw new Error("Couldn't load " + url + ". Status: " + xhr.status);
            var datalength = Number(xhr.getResponseHeader("Content-length"));
            var header;
            var hasByteServing = (header = xhr.getResponseHeader("Accept-Ranges")) && header === "bytes";
            var usesGzip = (header = xhr.getResponseHeader("Content-Encoding")) && header === "gzip";
  
            var chunkSize = 1024*1024; // Chunk size in bytes
  
            if (!hasByteServing) chunkSize = datalength;
  
            // Function to get a range from the remote URL.
            var doXHR = (from, to) => {
              if (from > to) throw new Error("invalid range (" + from + ", " + to + ") or no bytes requested!");
              if (to > datalength-1) throw new Error("only " + datalength + " bytes available! programmer error!");
  
              // TODO: Use mozResponseArrayBuffer, responseStream, etc. if available.
              var xhr = new XMLHttpRequest();
              xhr.open('GET', url, false);
              if (datalength !== chunkSize) xhr.setRequestHeader("Range", "bytes=" + from + "-" + to);
  
              // Some hints to the browser that we want binary data.
              xhr.responseType = 'arraybuffer';
              if (xhr.overrideMimeType) {
                xhr.overrideMimeType('text/plain; charset=x-user-defined');
              }
  
              xhr.send(null);
              if (!(xhr.status >= 200 && xhr.status < 300 || xhr.status === 304)) throw new Error("Couldn't load " + url + ". Status: " + xhr.status);
              if (xhr.response !== undefined) {
                return new Uint8Array(/** @type{Array<number>} */(xhr.response || []));
              }
              return intArrayFromString(xhr.responseText || '', true);
            };
            var lazyArray = this;
            lazyArray.setDataGetter((chunkNum) => {
              var start = chunkNum * chunkSize;
              var end = (chunkNum+1) * chunkSize - 1; // including this byte
              end = Math.min(end, datalength-1); // if datalength-1 is selected, this is the last block
              if (typeof lazyArray.chunks[chunkNum] == 'undefined') {
                lazyArray.chunks[chunkNum] = doXHR(start, end);
              }
              if (typeof lazyArray.chunks[chunkNum] == 'undefined') throw new Error('doXHR failed!');
              return lazyArray.chunks[chunkNum];
            });
  
            if (usesGzip || !datalength) {
              // if the server uses gzip or doesn't supply the length, we have to download the whole file to get the (uncompressed) length
              chunkSize = datalength = 1; // this will force getter(0)/doXHR do download the whole file
              datalength = this.getter(0).length;
              chunkSize = datalength;
              out("LazyFiles on gzip forces download of the whole file when length is accessed");
            }
  
            this._length = datalength;
            this._chunkSize = chunkSize;
            this.lengthKnown = true;
          }
          get length() {
            if (!this.lengthKnown) {
              this.cacheLength();
            }
            return this._length;
          }
          get chunkSize() {
            if (!this.lengthKnown) {
              this.cacheLength();
            }
            return this._chunkSize;
          }
        }
  
        if (typeof XMLHttpRequest != 'undefined') {
          if (!ENVIRONMENT_IS_WORKER) throw 'Cannot do synchronous binary XHRs outside webworkers in modern browsers. Use --embed-file or --preload-file in emcc';
          var lazyArray = new LazyUint8Array();
          var properties = { isDevice: false, contents: lazyArray };
        } else {
          var properties = { isDevice: false, url: url };
        }
  
        var node = FS.createFile(parent, name, properties, canRead, canWrite);
        // This is a total hack, but I want to get this lazy file code out of the
        // core of MEMFS. If we want to keep this lazy file concept I feel it should
        // be its own thin LAZYFS proxying calls to MEMFS.
        if (properties.contents) {
          node.contents = properties.contents;
        } else if (properties.url) {
          node.contents = null;
          node.url = properties.url;
        }
        // Add a function that defers querying the file size until it is asked the first time.
        Object.defineProperties(node, {
          usedBytes: {
            get: function() { return this.contents.length; }
          }
        });
        // override each stream op with one that tries to force load the lazy file first
        var stream_ops = {};
        var keys = Object.keys(node.stream_ops);
        keys.forEach((key) => {
          var fn = node.stream_ops[key];
          stream_ops[key] = (...args) => {
            FS.forceLoadFile(node);
            return fn(...args);
          };
        });
        function writeChunks(stream, buffer, offset, length, position) {
          var contents = stream.node.contents;
          if (position >= contents.length)
            return 0;
          var size = Math.min(contents.length - position, length);
          if (contents.slice) { // normal array
            for (var i = 0; i < size; i++) {
              buffer[offset + i] = contents[position + i];
            }
          } else {
            for (var i = 0; i < size; i++) { // LazyUint8Array from sync binary XHR
              buffer[offset + i] = contents.get(position + i);
            }
          }
          return size;
        }
        // use a custom read function
        stream_ops.read = (stream, buffer, offset, length, position) => {
          FS.forceLoadFile(node);
          return writeChunks(stream, buffer, offset, length, position)
        };
        // use a custom mmap function
        stream_ops.mmap = (stream, length, position, prot, flags) => {
          FS.forceLoadFile(node);
          var ptr = mmapAlloc(length);
          if (!ptr) {
            throw new FS.ErrnoError(48);
          }
          writeChunks(stream, HEAP8, ptr, length, position);
          return { ptr, allocated: true };
        };
        node.stream_ops = stream_ops;
        return node;
      },
  };
  
  
    /**
     * Given a pointer 'ptr' to a null-terminated UTF8-encoded string in the
     * emscripten HEAP, returns a copy of that string as a Javascript String object.
     *
     * @param {number} ptr
     * @param {number=} maxBytesToRead - An optional length that specifies the
     *   maximum number of bytes to read. You can omit this parameter to scan the
     *   string until the first 0 byte. If maxBytesToRead is passed, and the string
     *   at [ptr, ptr+maxBytesToReadr[ contains a null byte in the middle, then the
     *   string will cut short at that byte index (i.e. maxBytesToRead will not
     *   produce a string of exact length [ptr, ptr+maxBytesToRead[) N.B. mixing
     *   frequent uses of UTF8ToString() with and without maxBytesToRead may throw
     *   JS JIT optimizations off, so it is worth to consider consistently using one
     * @return {string}
     */
  var UTF8ToString = (ptr, maxBytesToRead) => {
      ptr >>>= 0;
      return ptr ? UTF8ArrayToString(HEAPU8, ptr, maxBytesToRead) : '';
    };
  var SYSCALLS = {
  DEFAULT_POLLMASK:5,
  calculateAt(dirfd, path, allowEmpty) {
        if (PATH.isAbs(path)) {
          return path;
        }
        // relative path
        var dir;
        if (dirfd === -100) {
          dir = FS.cwd();
        } else {
          var dirstream = SYSCALLS.getStreamFromFD(dirfd);
          dir = dirstream.path;
        }
        if (path.length == 0) {
          if (!allowEmpty) {
            throw new FS.ErrnoError(44);;
          }
          return dir;
        }
        return dir + '/' + path;
      },
  writeStat(buf, stat) {
        HEAP32[((buf)>>>2)] = stat.dev;
        HEAP32[(((buf)+(4))>>>2)] = stat.mode;
        HEAPU32[(((buf)+(8))>>>2)] = stat.nlink;
        HEAP32[(((buf)+(12))>>>2)] = stat.uid;
        HEAP32[(((buf)+(16))>>>2)] = stat.gid;
        HEAP32[(((buf)+(20))>>>2)] = stat.rdev;
        HEAP64[(((buf)+(24))>>>3)] = BigInt(stat.size);
        HEAP32[(((buf)+(32))>>>2)] = 4096;
        HEAP32[(((buf)+(36))>>>2)] = stat.blocks;
        var atime = stat.atime.getTime();
        var mtime = stat.mtime.getTime();
        var ctime = stat.ctime.getTime();
        HEAP64[(((buf)+(40))>>>3)] = BigInt(Math.floor(atime / 1000));
        HEAPU32[(((buf)+(48))>>>2)] = (atime % 1000) * 1000 * 1000;
        HEAP64[(((buf)+(56))>>>3)] = BigInt(Math.floor(mtime / 1000));
        HEAPU32[(((buf)+(64))>>>2)] = (mtime % 1000) * 1000 * 1000;
        HEAP64[(((buf)+(72))>>>3)] = BigInt(Math.floor(ctime / 1000));
        HEAPU32[(((buf)+(80))>>>2)] = (ctime % 1000) * 1000 * 1000;
        HEAP64[(((buf)+(88))>>>3)] = BigInt(stat.ino);
        return 0;
      },
  writeStatFs(buf, stats) {
        HEAP32[(((buf)+(4))>>>2)] = stats.bsize;
        HEAP32[(((buf)+(40))>>>2)] = stats.bsize;
        HEAP32[(((buf)+(8))>>>2)] = stats.blocks;
        HEAP32[(((buf)+(12))>>>2)] = stats.bfree;
        HEAP32[(((buf)+(16))>>>2)] = stats.bavail;
        HEAP32[(((buf)+(20))>>>2)] = stats.files;
        HEAP32[(((buf)+(24))>>>2)] = stats.ffree;
        HEAP32[(((buf)+(28))>>>2)] = stats.fsid;
        HEAP32[(((buf)+(44))>>>2)] = stats.flags;  // ST_NOSUID
        HEAP32[(((buf)+(36))>>>2)] = stats.namelen;
      },
  doMsync(addr, stream, len, flags, offset) {
        if (!FS.isFile(stream.node.mode)) {
          throw new FS.ErrnoError(43);
        }
        if (flags & 2) {
          // MAP_PRIVATE calls need not to be synced back to underlying fs
          return 0;
        }
        var buffer = HEAPU8.slice(addr, addr + len);
        FS.msync(stream, buffer, offset, len, flags);
      },
  getStreamFromFD(fd) {
        var stream = FS.getStreamChecked(fd);
        return stream;
      },
  varargs:undefined,
  getStr(ptr) {
        var ret = UTF8ToString(ptr);
        return ret;
      },
  };
  
  var INT53_MAX = 9007199254740992;
  
  var INT53_MIN = -9007199254740992;
  var bigintToI53Checked = (num) => (num < INT53_MIN || num > INT53_MAX) ? NaN : Number(num);
  function ___syscall_fcntl64(fd, cmd, varargs) {
    varargs >>>= 0;
  
  
  SYSCALLS.varargs = varargs;
  try {
  
      var stream = SYSCALLS.getStreamFromFD(fd);
      switch (cmd) {
        case 0: {
          var arg = syscallGetVarargI();
          if (arg < 0) {
            return -28;
          }
          while (FS.streams[arg]) {
            arg++;
          }
          var newStream;
          newStream = FS.dupStream(stream, arg);
          return newStream.fd;
        }
        case 1:
        case 2:
          return 0;  // FD_CLOEXEC makes no sense for a single process.
        case 3:
          return stream.flags;
        case 4: {
          var arg = syscallGetVarargI();
          stream.flags |= arg;
          return 0;
        }
        case 12: {
          var arg = syscallGetVarargP();
          var offset = 0;
          // We're always unlocked.
          HEAP16[(((arg)+(offset))>>>1)] = 2;
          return 0;
        }
        case 13:
        case 14:
          // Pretend that the locking is successful. These are process-level locks,
          // and Emscripten programs are a single process. If we supported linking a
          // filesystem between programs, we'd need to do more here.
          // See https://github.com/emscripten-core/emscripten/issues/23697
          return 0;
      }
      return -28;
    } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  }

  
  function ___syscall_fstat64(fd, buf) {
    buf >>>= 0;
  
  
  try {
  
      return SYSCALLS.writeStat(buf, FS.fstat(fd));
    } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  }

  function ___syscall_ftruncate64(fd, length) {
    length = bigintToI53Checked(length);
  
  
  try {
  
      if (isNaN(length)) return 61;
      FS.ftruncate(fd, length);
      return 0;
    } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  }

  var stringToUTF8 = (str, outPtr, maxBytesToWrite) => {
      return stringToUTF8Array(str, HEAPU8, outPtr, maxBytesToWrite);
    };
  
  
  function ___syscall_getdents64(fd, dirp, count) {
    dirp >>>= 0;
    count >>>= 0;
  
  
  try {
  
      var stream = SYSCALLS.getStreamFromFD(fd)
      stream.getdents ||= FS.readdir(stream.path);
  
      var struct_size = 280;
      var pos = 0;
      var off = FS.llseek(stream, 0, 1);
  
      var startIdx = Math.floor(off / struct_size);
      var endIdx = Math.min(stream.getdents.length, startIdx + Math.floor(count/struct_size))
      for (var idx = startIdx; idx < endIdx; idx++) {
        var id;
        var type;
        var name = stream.getdents[idx];
        if (name === '.') {
          id = stream.node.id;
          type = 4; // DT_DIR
        }
        else if (name === '..') {
          var lookup = FS.lookupPath(stream.path, { parent: true });
          id = lookup.node.id;
          type = 4; // DT_DIR
        }
        else {
          var child;
          try {
            child = FS.lookupNode(stream.node, name);
          } catch (e) {
            // If the entry is not a directory, file, or symlink, nodefs
            // lookupNode will raise EINVAL. Skip these and continue.
            if (e?.errno === 28) {
              continue;
            }
            throw e;
          }
          id = child.id;
          type = FS.isChrdev(child.mode) ? 2 :  // DT_CHR, character device.
                 FS.isDir(child.mode) ? 4 :     // DT_DIR, directory.
                 FS.isLink(child.mode) ? 10 :   // DT_LNK, symbolic link.
                 8;                             // DT_REG, regular file.
        }
        HEAP64[((dirp + pos)>>>3)] = BigInt(id);
        HEAP64[(((dirp + pos)+(8))>>>3)] = BigInt((idx + 1) * struct_size);
        HEAP16[(((dirp + pos)+(16))>>>1)] = 280;
        HEAP8[(dirp + pos)+(18)] = type;
        stringToUTF8(name, dirp + pos + 19, 256);
        pos += struct_size;
      }
      FS.llseek(stream, idx * struct_size, 0);
      return pos;
    } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  }

  
  
  function ___syscall_ioctl(fd, op, varargs) {
    varargs >>>= 0;
  
  
  SYSCALLS.varargs = varargs;
  try {
  
      var stream = SYSCALLS.getStreamFromFD(fd);
      switch (op) {
        case 21509: {
          if (!stream.tty) return -59;
          return 0;
        }
        case 21505: {
          if (!stream.tty) return -59;
          if (stream.tty.ops.ioctl_tcgets) {
            var termios = stream.tty.ops.ioctl_tcgets(stream);
            var argp = syscallGetVarargP();
            HEAP32[((argp)>>>2)] = termios.c_iflag || 0;
            HEAP32[(((argp)+(4))>>>2)] = termios.c_oflag || 0;
            HEAP32[(((argp)+(8))>>>2)] = termios.c_cflag || 0;
            HEAP32[(((argp)+(12))>>>2)] = termios.c_lflag || 0;
            for (var i = 0; i < 32; i++) {
              HEAP8[(argp + i)+(17)] = termios.c_cc[i] || 0;
            }
            return 0;
          }
          return 0;
        }
        case 21510:
        case 21511:
        case 21512: {
          if (!stream.tty) return -59;
          return 0; // no-op, not actually adjusting terminal settings
        }
        case 21506:
        case 21507:
        case 21508: {
          if (!stream.tty) return -59;
          if (stream.tty.ops.ioctl_tcsets) {
            var argp = syscallGetVarargP();
            var c_iflag = HEAP32[((argp)>>>2)];
            var c_oflag = HEAP32[(((argp)+(4))>>>2)];
            var c_cflag = HEAP32[(((argp)+(8))>>>2)];
            var c_lflag = HEAP32[(((argp)+(12))>>>2)];
            var c_cc = []
            for (var i = 0; i < 32; i++) {
              c_cc.push(HEAP8[(argp + i)+(17)]);
            }
            return stream.tty.ops.ioctl_tcsets(stream.tty, op, { c_iflag, c_oflag, c_cflag, c_lflag, c_cc });
          }
          return 0; // no-op, not actually adjusting terminal settings
        }
        case 21519: {
          if (!stream.tty) return -59;
          var argp = syscallGetVarargP();
          HEAP32[((argp)>>>2)] = 0;
          return 0;
        }
        case 21520: {
          if (!stream.tty) return -59;
          return -28; // not supported
        }
        case 21531: {
          var argp = syscallGetVarargP();
          return FS.ioctl(stream, op, argp);
        }
        case 21523: {
          // TODO: in theory we should write to the winsize struct that gets
          // passed in, but for now musl doesn't read anything on it
          if (!stream.tty) return -59;
          if (stream.tty.ops.ioctl_tiocgwinsz) {
            var winsize = stream.tty.ops.ioctl_tiocgwinsz(stream.tty);
            var argp = syscallGetVarargP();
            HEAP16[((argp)>>>1)] = winsize[0];
            HEAP16[(((argp)+(2))>>>1)] = winsize[1];
          }
          return 0;
        }
        case 21524: {
          // TODO: technically, this ioctl call should change the window size.
          // but, since emscripten doesn't have any concept of a terminal window
          // yet, we'll just silently throw it away as we do TIOCGWINSZ
          if (!stream.tty) return -59;
          return 0;
        }
        case 21515: {
          if (!stream.tty) return -59;
          return 0;
        }
        default: return -28; // not supported
      }
    } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  }

  
  function ___syscall_lstat64(path, buf) {
    path >>>= 0;
    buf >>>= 0;
  
  
  try {
  
      path = SYSCALLS.getStr(path);
      return SYSCALLS.writeStat(buf, FS.lstat(path));
    } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  }

  
  function ___syscall_mkdirat(dirfd, path, mode) {
    path >>>= 0;
  
  
  try {
  
      path = SYSCALLS.getStr(path);
      path = SYSCALLS.calculateAt(dirfd, path);
      FS.mkdir(path, mode, 0);
      return 0;
    } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  }

  
  function ___syscall_newfstatat(dirfd, path, buf, flags) {
    path >>>= 0;
    buf >>>= 0;
  
  
  try {
  
      path = SYSCALLS.getStr(path);
      var nofollow = flags & 256;
      var allowEmpty = flags & 4096;
      flags = flags & (~6400);
      path = SYSCALLS.calculateAt(dirfd, path, allowEmpty);
      return SYSCALLS.writeStat(buf, nofollow ? FS.lstat(path) : FS.stat(path));
    } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  }

  
  
  function ___syscall_openat(dirfd, path, flags, varargs) {
    path >>>= 0;
    varargs >>>= 0;
  
  
  SYSCALLS.varargs = varargs;
  try {
  
      path = SYSCALLS.getStr(path);
      path = SYSCALLS.calculateAt(dirfd, path);
      var mode = varargs ? syscallGetVarargI() : 0;
      return FS.open(path, flags, mode).fd;
    } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  }

  
  function ___syscall_renameat(olddirfd, oldpath, newdirfd, newpath) {
    oldpath >>>= 0;
    newpath >>>= 0;
  
  
  try {
  
      oldpath = SYSCALLS.getStr(oldpath);
      newpath = SYSCALLS.getStr(newpath);
      oldpath = SYSCALLS.calculateAt(olddirfd, oldpath);
      newpath = SYSCALLS.calculateAt(newdirfd, newpath);
      FS.rename(oldpath, newpath);
      return 0;
    } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  }

  
  function ___syscall_rmdir(path) {
    path >>>= 0;
  
  
  try {
  
      path = SYSCALLS.getStr(path);
      FS.rmdir(path);
      return 0;
    } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  }

  
  function ___syscall_stat64(path, buf) {
    path >>>= 0;
    buf >>>= 0;
  
  
  try {
  
      path = SYSCALLS.getStr(path);
      return SYSCALLS.writeStat(buf, FS.stat(path));
    } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  }

  
  function ___syscall_unlinkat(dirfd, path, flags) {
    path >>>= 0;
  
  
  try {
  
      path = SYSCALLS.getStr(path);
      path = SYSCALLS.calculateAt(dirfd, path);
      if (flags === 0) {
        FS.unlink(path);
      } else if (flags === 512) {
        FS.rmdir(path);
      } else {
        abort('Invalid flags passed to unlinkat');
      }
      return 0;
    } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  }

  var __abort_js = () =>
      abort('');

  var __emscripten_throw_longjmp = () => {
      throw Infinity;
    };

  function __gmtime_js(time, tmPtr) {
    time = bigintToI53Checked(time);
    tmPtr >>>= 0;
  
  
      var date = new Date(time * 1000);
      HEAP32[((tmPtr)>>>2)] = date.getUTCSeconds();
      HEAP32[(((tmPtr)+(4))>>>2)] = date.getUTCMinutes();
      HEAP32[(((tmPtr)+(8))>>>2)] = date.getUTCHours();
      HEAP32[(((tmPtr)+(12))>>>2)] = date.getUTCDate();
      HEAP32[(((tmPtr)+(16))>>>2)] = date.getUTCMonth();
      HEAP32[(((tmPtr)+(20))>>>2)] = date.getUTCFullYear()-1900;
      HEAP32[(((tmPtr)+(24))>>>2)] = date.getUTCDay();
      var start = Date.UTC(date.getUTCFullYear(), 0, 1, 0, 0, 0, 0);
      var yday = ((date.getTime() - start) / (1000 * 60 * 60 * 24))|0;
      HEAP32[(((tmPtr)+(28))>>>2)] = yday;
    ;
  }

  var __timegm_js = function(tmPtr) {
    tmPtr >>>= 0;
  
  var ret = (() => { 
      var time = Date.UTC(HEAP32[(((tmPtr)+(20))>>>2)] + 1900,
                          HEAP32[(((tmPtr)+(16))>>>2)],
                          HEAP32[(((tmPtr)+(12))>>>2)],
                          HEAP32[(((tmPtr)+(8))>>>2)],
                          HEAP32[(((tmPtr)+(4))>>>2)],
                          HEAP32[((tmPtr)>>>2)],
                          0);
      var date = new Date(time);
  
      HEAP32[(((tmPtr)+(24))>>>2)] = date.getUTCDay();
      var start = Date.UTC(date.getUTCFullYear(), 0, 1, 0, 0, 0, 0);
      var yday = ((date.getTime() - start) / (1000 * 60 * 60 * 24))|0;
      HEAP32[(((tmPtr)+(28))>>>2)] = yday;
  
      return date.getTime() / 1000;
     })();
  return BigInt(ret);
  };

  
  var __tzset_js = function(timezone, daylight, std_name, dst_name) {
    timezone >>>= 0;
    daylight >>>= 0;
    std_name >>>= 0;
    dst_name >>>= 0;
  
  
      // TODO: Use (malleable) environment variables instead of system settings.
      var currentYear = new Date().getFullYear();
      var winter = new Date(currentYear, 0, 1);
      var summer = new Date(currentYear, 6, 1);
      var winterOffset = winter.getTimezoneOffset();
      var summerOffset = summer.getTimezoneOffset();
  
      // Local standard timezone offset. Local standard time is not adjusted for
      // daylight savings.  This code uses the fact that getTimezoneOffset returns
      // a greater value during Standard Time versus Daylight Saving Time (DST).
      // Thus it determines the expected output during Standard Time, and it
      // compares whether the output of the given date the same (Standard) or less
      // (DST).
      var stdTimezoneOffset = Math.max(winterOffset, summerOffset);
  
      // timezone is specified as seconds west of UTC ("The external variable
      // `timezone` shall be set to the difference, in seconds, between
      // Coordinated Universal Time (UTC) and local standard time."), the same
      // as returned by stdTimezoneOffset.
      // See http://pubs.opengroup.org/onlinepubs/009695399/functions/tzset.html
      HEAPU32[((timezone)>>>2)] = stdTimezoneOffset * 60;
  
      HEAP32[((daylight)>>>2)] = Number(winterOffset != summerOffset);
  
      var extractZone = (timezoneOffset) => {
        // Why inverse sign?
        // Read here https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Date/getTimezoneOffset
        var sign = timezoneOffset >= 0 ? "-" : "+";
  
        var absOffset = Math.abs(timezoneOffset)
        var hours = String(Math.floor(absOffset / 60)).padStart(2, "0");
        var minutes = String(absOffset % 60).padStart(2, "0");
  
        return `UTC${sign}${hours}${minutes}`;
      }
  
      var winterName = extractZone(winterOffset);
      var summerName = extractZone(summerOffset);
      if (summerOffset < winterOffset) {
        // Northern hemisphere
        stringToUTF8(winterName, std_name, 17);
        stringToUTF8(summerName, dst_name, 17);
      } else {
        stringToUTF8(winterName, dst_name, 17);
        stringToUTF8(summerName, std_name, 17);
      }
    ;
  };

  var _emscripten_get_now = () => performance.now();
  
  var _emscripten_date_now = () => Date.now();
  
  var nowIsMonotonic = 1;
  
  var checkWasiClock = (clock_id) => clock_id >= 0 && clock_id <= 3;
  
  function _clock_time_get(clk_id, ignored_precision, ptime) {
    ignored_precision = bigintToI53Checked(ignored_precision);
    ptime >>>= 0;
  
  
      if (!checkWasiClock(clk_id)) {
        return 28;
      }
      var now;
      // all wasi clocks but realtime are monotonic
      if (clk_id === 0) {
        now = _emscripten_date_now();
      } else if (nowIsMonotonic) {
        now = _emscripten_get_now();
      } else {
        return 52;
      }
      // "now" is in ms, and wasi times are in ns.
      var nsec = Math.round(now * 1000 * 1000);
      HEAP64[((ptime)>>>3)] = BigInt(nsec);
      return 0;
    ;
  }


  var runAndAbortIfError = (func) => {
      try {
        return func();
      } catch (e) {
        abort(e);
      }
    };
  
  var handleException = (e) => {
      // Certain exception types we do not treat as errors since they are used for
      // internal control flow.
      // 1. ExitStatus, which is thrown by exit()
      // 2. "unwind", which is thrown by emscripten_unwind_to_js_event_loop() and others
      //    that wish to return to JS event loop.
      if (e instanceof ExitStatus || e == 'unwind') {
        return EXITSTATUS;
      }
      quit_(1, e);
    };
  
  
  var runtimeKeepaliveCounter = 0;
  var keepRuntimeAlive = () => noExitRuntime || runtimeKeepaliveCounter > 0;
  var _proc_exit = (code) => {
      EXITSTATUS = code;
      if (!keepRuntimeAlive()) {
        Module['onExit']?.(code);
        ABORT = true;
      }
      quit_(code, new ExitStatus(code));
    };
  
  /** @suppress {duplicate } */
  /** @param {boolean|number=} implicit */
  var exitJS = (status, implicit) => {
      EXITSTATUS = status;
  
      if (!keepRuntimeAlive()) {
        exitRuntime();
      }
  
      _proc_exit(status);
    };
  var _exit = exitJS;
  
  
  var maybeExit = () => {
      if (runtimeExited) {
        return;
      }
      if (!keepRuntimeAlive()) {
        try {
          _exit(EXITSTATUS);
        } catch (e) {
          handleException(e);
        }
      }
    };
  var callUserCallback = (func) => {
      if (runtimeExited || ABORT) {
        return;
      }
      try {
        func();
        maybeExit();
      } catch (e) {
        handleException(e);
      }
    };
  
  var sigToWasmTypes = (sig) => {
      var typeNames = {
        'i': 'i32',
        'j': 'i64',
        'f': 'f32',
        'd': 'f64',
        'e': 'externref',
        'p': 'i32',
      };
      var type = {
        parameters: [],
        results: sig[0] == 'v' ? [] : [typeNames[sig[0]]]
      };
      for (var i = 1; i < sig.length; ++i) {
        type.parameters.push(typeNames[sig[i]]);
      }
      return type;
    };
  
  var runtimeKeepalivePush = () => {
      runtimeKeepaliveCounter += 1;
    };
  
  var runtimeKeepalivePop = () => {
      runtimeKeepaliveCounter -= 1;
    };
  
  
  
  
  var Asyncify = {
  instrumentWasmImports(imports) {
        var importPattern = /^(uewg_init|invoke_.*|__asyncjs__.*)$/;
  
        for (let [x, original] of Object.entries(imports)) {
          if (typeof original == 'function') {
            let isAsyncifyImport = original.isAsync || importPattern.test(x);
          }
        }
      },
  instrumentWasmExports(exports) {
        var ret = {};
        for (let [x, original] of Object.entries(exports)) {
          if (typeof original == 'function') {
            ret[x] = (...args) => {
              Asyncify.exportCallStack.push(x);
              try {
                return original(...args);
              } finally {
                if (!ABORT) {
                  var y = Asyncify.exportCallStack.pop();
                  Asyncify.maybeStopUnwind();
                }
              }
            };
          } else {
            ret[x] = original;
          }
        }
        return ret;
      },
  State:{
  Normal:0,
  Unwinding:1,
  Rewinding:2,
  Disabled:3,
  },
  state:0,
  StackSize:1048576,
  currData:null,
  handleSleepReturnValue:0,
  exportCallStack:[],
  callStackNameToId:{
  },
  callStackIdToName:{
  },
  callStackId:0,
  asyncPromiseHandlers:null,
  sleepCallbacks:[],
  getCallStackId(funcName) {
        var id = Asyncify.callStackNameToId[funcName];
        if (id === undefined) {
          id = Asyncify.callStackId++;
          Asyncify.callStackNameToId[funcName] = id;
          Asyncify.callStackIdToName[id] = funcName;
        }
        return id;
      },
  maybeStopUnwind() {
        if (Asyncify.currData &&
            Asyncify.state === Asyncify.State.Unwinding &&
            Asyncify.exportCallStack.length === 0) {
          // We just finished unwinding.
          // Be sure to set the state before calling any other functions to avoid
          // possible infinite recursion here (For example in debug pthread builds
          // the dbg() function itself can call back into WebAssembly to get the
          // current pthread_self() pointer).
          Asyncify.state = Asyncify.State.Normal;
          runtimeKeepalivePush();
          // Keep the runtime alive so that a re-wind can be done later.
          runAndAbortIfError(_asyncify_stop_unwind);
          if (typeof Fibers != 'undefined') {
            Fibers.trampoline();
          }
        }
      },
  whenDone() {
        return new Promise((resolve, reject) => {
          Asyncify.asyncPromiseHandlers = { resolve, reject };
        });
      },
  allocateData() {
        // An asyncify data structure has three fields:
        //  0  current stack pos
        //  4  max stack pos
        //  8  id of function at bottom of the call stack (callStackIdToName[id] == name of js function)
        //
        // The Asyncify ABI only interprets the first two fields, the rest is for the runtime.
        // We also embed a stack in the same memory region here, right next to the structure.
        // This struct is also defined as asyncify_data_t in emscripten/fiber.h
        var ptr = _malloc(12 + Asyncify.StackSize);
        Asyncify.setDataHeader(ptr, ptr + 12, Asyncify.StackSize);
        Asyncify.setDataRewindFunc(ptr);
        return ptr;
      },
  setDataHeader(ptr, stack, stackSize) {
        HEAPU32[((ptr)>>>2)] = stack;
        HEAPU32[(((ptr)+(4))>>>2)] = stack + stackSize;
      },
  setDataRewindFunc(ptr) {
        var bottomOfCallStack = Asyncify.exportCallStack[0];
        var rewindId = Asyncify.getCallStackId(bottomOfCallStack);
        HEAP32[(((ptr)+(8))>>>2)] = rewindId;
      },
  getDataRewindFuncName(ptr) {
        var id = HEAP32[(((ptr)+(8))>>>2)];
        var name = Asyncify.callStackIdToName[id];
        return name;
      },
  getDataRewindFunc(name) {
        var func = wasmExports[name];
        return func;
      },
  doRewind(ptr) {
        var name = Asyncify.getDataRewindFuncName(ptr);
        var func = Asyncify.getDataRewindFunc(name);
        // Once we have rewound and the stack we no longer need to artificially
        // keep the runtime alive.
        runtimeKeepalivePop();
        return func();
      },
  handleSleep(startAsync) {
        if (ABORT) return;
        if (Asyncify.state === Asyncify.State.Normal) {
          // Prepare to sleep. Call startAsync, and see what happens:
          // if the code decided to call our callback synchronously,
          // then no async operation was in fact begun, and we don't
          // need to do anything.
          var reachedCallback = false;
          var reachedAfterCallback = false;
          startAsync((handleSleepReturnValue = 0) => {
            if (ABORT) return;
            Asyncify.handleSleepReturnValue = handleSleepReturnValue;
            reachedCallback = true;
            if (!reachedAfterCallback) {
              // We are happening synchronously, so no need for async.
              return;
            }
            Asyncify.state = Asyncify.State.Rewinding;
            runAndAbortIfError(() => _asyncify_start_rewind(Asyncify.currData));
            if (typeof MainLoop != 'undefined' && MainLoop.func) {
              MainLoop.resume();
            }
            var asyncWasmReturnValue, isError = false;
            try {
              asyncWasmReturnValue = Asyncify.doRewind(Asyncify.currData);
            } catch (err) {
              asyncWasmReturnValue = err;
              isError = true;
            }
            // Track whether the return value was handled by any promise handlers.
            var handled = false;
            if (!Asyncify.currData) {
              // All asynchronous execution has finished.
              // `asyncWasmReturnValue` now contains the final
              // return value of the exported async WASM function.
              //
              // Note: `asyncWasmReturnValue` is distinct from
              // `Asyncify.handleSleepReturnValue`.
              // `Asyncify.handleSleepReturnValue` contains the return
              // value of the last C function to have executed
              // `Asyncify.handleSleep()`, where as `asyncWasmReturnValue`
              // contains the return value of the exported WASM function
              // that may have called C functions that
              // call `Asyncify.handleSleep()`.
              var asyncPromiseHandlers = Asyncify.asyncPromiseHandlers;
              if (asyncPromiseHandlers) {
                Asyncify.asyncPromiseHandlers = null;
                (isError ? asyncPromiseHandlers.reject : asyncPromiseHandlers.resolve)(asyncWasmReturnValue);
                handled = true;
              }
            }
            if (isError && !handled) {
              // If there was an error and it was not handled by now, we have no choice but to
              // rethrow that error into the global scope where it can be caught only by
              // `onerror` or `onunhandledpromiserejection`.
              throw asyncWasmReturnValue;
            }
          });
          reachedAfterCallback = true;
          if (!reachedCallback) {
            // A true async operation was begun; start a sleep.
            Asyncify.state = Asyncify.State.Unwinding;
            // TODO: reuse, don't alloc/free every sleep
            Asyncify.currData = Asyncify.allocateData();
            if (typeof MainLoop != 'undefined' && MainLoop.func) {
              MainLoop.pause();
            }
            runAndAbortIfError(() => _asyncify_start_unwind(Asyncify.currData));
          }
        } else if (Asyncify.state === Asyncify.State.Rewinding) {
          // Stop a resume.
          Asyncify.state = Asyncify.State.Normal;
          runAndAbortIfError(_asyncify_stop_rewind);
          _free(Asyncify.currData);
          Asyncify.currData = null;
          // Call all sleep callbacks now that the sleep-resume is all done.
          Asyncify.sleepCallbacks.forEach(callUserCallback);
        } else {
          abort(`invalid state: ${Asyncify.state}`);
        }
        return Asyncify.handleSleepReturnValue;
      },
  handleAsync(startAsync) {
        return Asyncify.handleSleep((wakeUp) => {
          // TODO: add error handling as a second param when handleSleep implements it.
          startAsync().then(wakeUp);
        });
      },
  };
  
  
  
  var Fibers = {
  nextFiber:0,
  trampolineRunning:false,
  trampoline() {
        if (!Fibers.trampolineRunning && Fibers.nextFiber) {
          Fibers.trampolineRunning = true;
          do {
            var fiber = Fibers.nextFiber;
            Fibers.nextFiber = 0;
            Fibers.finishContextSwitch(fiber);
          } while (Fibers.nextFiber);
          Fibers.trampolineRunning = false;
        }
      },
  finishContextSwitch(newFiber) {
        var stack_base = HEAPU32[((newFiber)>>>2)];
        var stack_max =  HEAPU32[(((newFiber)+(4))>>>2)];
        _emscripten_stack_set_limits(stack_base, stack_max);
  
        stackRestore(HEAPU32[(((newFiber)+(8))>>>2)]);
  
        var entryPoint = HEAPU32[(((newFiber)+(12))>>>2)];
  
        if (entryPoint !== 0) {
          Asyncify.currData = null;
          HEAPU32[(((newFiber)+(12))>>>2)] = 0;
  
          var userData = HEAPU32[(((newFiber)+(16))>>>2)];
          ((a1) => dynCall_vi(entryPoint, a1))(userData);
        } else {
          var asyncifyData = newFiber + 20;
          Asyncify.currData = asyncifyData;
  
          Asyncify.state = Asyncify.State.Rewinding;
          _asyncify_start_rewind(asyncifyData);
          Asyncify.doRewind(asyncifyData);
        }
      },
  };
  
  
  function _emscripten_fiber_swap(oldFiber, newFiber) {
    oldFiber >>>= 0;
    newFiber >>>= 0;
  
  
      if (ABORT) return;
      if (Asyncify.state === Asyncify.State.Normal) {
        Asyncify.state = Asyncify.State.Unwinding;
  
        var asyncifyData = oldFiber + 20;
        Asyncify.setDataRewindFunc(asyncifyData);
        Asyncify.currData = asyncifyData;
  
        _asyncify_start_unwind(asyncifyData);
  
        var stackTop = stackSave();
        HEAPU32[(((oldFiber)+(8))>>>2)] = stackTop;
  
        Fibers.nextFiber = newFiber;
      } else {
        Asyncify.state = Asyncify.State.Normal;
        _asyncify_stop_rewind();
        Asyncify.currData = null;
      }
    ;
  }
  _emscripten_fiber_swap.isAsync = true;

  var jsStackTrace = () => new Error().stack.toString();
  /** @param {number=} flags */
  var getCallstack = (flags) => {
      var callstack = jsStackTrace();
  
      // Process all lines:
      var lines = callstack.split('\n');
      callstack = '';
      // Extract components of form:
      // '       Object._main@http://server.com:4324:12'
      var firefoxRe = new RegExp('\\s*(.*?)@(.*?):([0-9]+):([0-9]+)');
      // Extract components of form:
      // '    at Object._main (http://server.com/file.html:4324:12)'
      var chromeRe = new RegExp('\\s*at (.*?) \\\((.*):(.*):(.*)\\\)');
  
      for (var line of lines) {
        var symbolName = '';
        var file = '';
        var lineno = 0;
        var column = 0;
  
        var parts = chromeRe.exec(line);
        if (parts?.length == 5) {
          symbolName = parts[1];
          file = parts[2];
          lineno = parts[3];
          column = parts[4];
        } else {
          parts = firefoxRe.exec(line);
          if (parts?.length >= 4) {
            symbolName = parts[1];
            file = parts[2];
            lineno = parts[3];
            // Old Firefox doesn't carry column information, but in new FF30, it
            // is present. See https://bugzilla.mozilla.org/show_bug.cgi?id=762556
            column = parts[4]|0;
          } else {
            // Was not able to extract this line for demangling/sourcemapping
            // purposes. Output it as-is.
            callstack += line + '\n';
            continue;
          }
        }
  
        // Find the symbols in the callstack that corresponds to the functions that
        // report callstack information, and remove everything up to these from the
        // output.
        if (symbolName == '_emscripten_log' || symbolName == '_emscripten_get_callstack') {
          callstack = '';
          continue;
        }
  
        if ((flags & 24)) {
          if (flags & 64) {
            file = file.substring(file.replace(/\\/g, "/").lastIndexOf('/')+1);
          }
          callstack += `    at ${symbolName} (${file}:${lineno}:${column})\n`;
        }
      }
      // Trim extra whitespace at the end of the output.
      callstack = callstack.replace(/\s+$/, '');
      return callstack;
    };
  
  
  
  function _emscripten_get_callstack(flags, str, maxbytes) {
    str >>>= 0;
  
  
      var callstack = getCallstack(flags);
      // User can query the required amount of bytes to hold the callstack.
      if (!str || maxbytes <= 0) {
        return lengthBytesUTF8(callstack)+1;
      }
      // Output callstack string as C string to HEAP.
      var bytesWrittenExcludingNull = stringToUTF8(callstack, str, maxbytes);
  
      // Return number of bytes written, including null.
      return bytesWrittenExcludingNull+1;
    ;
  }

  var maybeCStringToJsString = (cString) => {
      // "cString > 2" checks if the input is a number, and isn't of the special
      // values we accept here, EMSCRIPTEN_EVENT_TARGET_* (which map to 0, 1, 2).
      // In other words, if cString > 2 then it's a pointer to a valid place in
      // memory, and points to a C string.
      return cString > 2 ? UTF8ToString(cString) : cString;
    };
  
  /** @type {Object} */
  var specialHTMLTargets = [0, typeof document != 'undefined' ? document : 0, typeof window != 'undefined' ? window : 0];
  /** @suppress {duplicate } */
  var findEventTarget = (target) => {
      target = maybeCStringToJsString(target);
      var domElement = specialHTMLTargets[target] || (typeof document != 'undefined' ? document.querySelector(target) : null);
      return domElement;
    };
  var findCanvasEventTarget = findEventTarget;
  
  function _emscripten_get_canvas_element_size(target, width, height) {
    target >>>= 0;
    width >>>= 0;
    height >>>= 0;
  
  
      var canvas = findCanvasEventTarget(target);
      if (!canvas) return -4;
      HEAP32[((width)>>>2)] = canvas.width;
      HEAP32[((height)>>>2)] = canvas.height;
    ;
  }


  var getHeapMax = () =>
      // Stay one Wasm page short of 4GB: while e.g. Chrome is able to allocate
      // full 4GB Wasm memories, the size will wrap back to 0 bytes in Wasm side
      // for any code that deals with heap sizes, which would require special
      // casing all heap size related code to treat 0 specially.
      4294901760;
  
  var alignMemory = (size, alignment) => {
      return Math.ceil(size / alignment) * alignment;
    };
  
  var growMemory = (size) => {
      var b = wasmMemory.buffer;
      var pages = ((size - b.byteLength + 65535) / 65536) | 0;
      try {
        // round size grow request up to wasm page size (fixed 64KB per spec)
        wasmMemory.grow(pages); // .grow() takes a delta compared to the previous size
        updateMemoryViews();
        return 1 /*success*/;
      } catch(e) {
      }
      // implicit 0 return to save code size (caller will cast "undefined" into 0
      // anyhow)
    };
  
  function _emscripten_resize_heap(requestedSize) {
    requestedSize >>>= 0;
  
  
      var oldSize = HEAPU8.length;
      // With multithreaded builds, races can happen (another thread might increase the size
      // in between), so return a failure, and let the caller retry.
  
      // Memory resize rules:
      // 1.  Always increase heap size to at least the requested size, rounded up
      //     to next page multiple.
      // 2a. If MEMORY_GROWTH_LINEAR_STEP == -1, excessively resize the heap
      //     geometrically: increase the heap size according to
      //     MEMORY_GROWTH_GEOMETRIC_STEP factor (default +20%), At most
      //     overreserve by MEMORY_GROWTH_GEOMETRIC_CAP bytes (default 96MB).
      // 2b. If MEMORY_GROWTH_LINEAR_STEP != -1, excessively resize the heap
      //     linearly: increase the heap size by at least
      //     MEMORY_GROWTH_LINEAR_STEP bytes.
      // 3.  Max size for the heap is capped at 2048MB-WASM_PAGE_SIZE, or by
      //     MAXIMUM_MEMORY, or by ASAN limit, depending on which is smallest
      // 4.  If we were unable to allocate as much memory, it may be due to
      //     over-eager decision to excessively reserve due to (3) above.
      //     Hence if an allocation fails, cut down on the amount of excess
      //     growth, in an attempt to succeed to perform a smaller allocation.
  
      // A limit is set for how much we can grow. We should not exceed that
      // (the wasm binary specifies it, so if we tried, we'd fail anyhow).
      var maxHeapSize = getHeapMax();
      if (requestedSize > maxHeapSize) {
        return false;
      }
  
      // Loop through potential heap size increases. If we attempt a too eager
      // reservation that fails, cut down on the attempted size and reserve a
      // smaller bump instead. (max 3 times, chosen somewhat arbitrarily)
      for (var cutDown = 1; cutDown <= 4; cutDown *= 2) {
        var overGrownHeapSize = oldSize * (1 + 0.2 / cutDown); // ensure geometric growth
        // but limit overreserving (default to capping at +96MB overgrowth at most)
        overGrownHeapSize = Math.min(overGrownHeapSize, requestedSize + 100663296 );
  
        var newSize = Math.min(maxHeapSize, alignMemory(Math.max(requestedSize, overGrownHeapSize), 65536));
  
        var replacement = growMemory(newSize);
        if (replacement) {
  
          return true;
        }
      }
      return false;
    ;
  }

  var GLctx;
  
  var webgl_enable_WEBGL_draw_instanced_base_vertex_base_instance = (ctx) =>
      // Closure is expected to be allowed to minify the '.dibvbi' property, so not accessing it quoted.
      !!(ctx.dibvbi = ctx.getExtension('WEBGL_draw_instanced_base_vertex_base_instance'));
  
  var webgl_enable_WEBGL_multi_draw_instanced_base_vertex_base_instance = (ctx) => {
      // Closure is expected to be allowed to minify the '.mdibvbi' property, so not accessing it quoted.
      return !!(ctx.mdibvbi = ctx.getExtension('WEBGL_multi_draw_instanced_base_vertex_base_instance'));
    };
  
  var webgl_enable_EXT_polygon_offset_clamp = (ctx) =>
      !!(ctx.extPolygonOffsetClamp = ctx.getExtension('EXT_polygon_offset_clamp'));
  
  var webgl_enable_EXT_clip_control = (ctx) =>
      !!(ctx.extClipControl = ctx.getExtension('EXT_clip_control'));
  
  var webgl_enable_WEBGL_polygon_mode = (ctx) =>
      !!(ctx.webglPolygonMode = ctx.getExtension('WEBGL_polygon_mode'));
  
  var webgl_enable_WEBGL_multi_draw = (ctx) =>
      // Closure is expected to be allowed to minify the '.multiDrawWebgl' property, so not accessing it quoted.
      !!(ctx.multiDrawWebgl = ctx.getExtension('WEBGL_multi_draw'));
  
  var getEmscriptenSupportedExtensions = (ctx) => {
      // Restrict the list of advertised extensions to those that we actually
      // support.
      var supportedExtensions = [
        // WebGL 2 extensions
        'EXT_color_buffer_float',
        'EXT_conservative_depth',
        'EXT_disjoint_timer_query_webgl2',
        'EXT_texture_norm16',
        'NV_shader_noperspective_interpolation',
        'WEBGL_clip_cull_distance',
        // WebGL 1 and WebGL 2 extensions
        'EXT_clip_control',
        'EXT_color_buffer_half_float',
        'EXT_depth_clamp',
        'EXT_float_blend',
        'EXT_polygon_offset_clamp',
        'EXT_texture_compression_bptc',
        'EXT_texture_compression_rgtc',
        'EXT_texture_filter_anisotropic',
        'KHR_parallel_shader_compile',
        'OES_texture_float_linear',
        'WEBGL_blend_func_extended',
        'WEBGL_compressed_texture_astc',
        'WEBGL_compressed_texture_etc',
        'WEBGL_compressed_texture_etc1',
        'WEBGL_compressed_texture_s3tc',
        'WEBGL_compressed_texture_s3tc_srgb',
        'WEBGL_debug_renderer_info',
        'WEBGL_debug_shaders',
        'WEBGL_lose_context',
        'WEBGL_multi_draw',
        'WEBGL_polygon_mode'
      ];
      // .getSupportedExtensions() can return null if context is lost, so coerce to empty array.
      return (ctx.getSupportedExtensions() || []).filter(ext => supportedExtensions.includes(ext));
    };
  
  
  var GL = {
  counter:1,
  buffers:[],
  programs:[],
  framebuffers:[],
  renderbuffers:[],
  textures:[],
  shaders:[],
  vaos:[],
  contexts:[],
  offscreenCanvases:{
  },
  queries:[],
  samplers:[],
  transformFeedbacks:[],
  syncs:[],
  stringCache:{
  },
  stringiCache:{
  },
  unpackAlignment:4,
  unpackRowLength:0,
  recordError:(errorCode) => {
        if (!GL.lastError) {
          GL.lastError = errorCode;
        }
      },
  getNewId:(table) => {
        var ret = GL.counter++;
        for (var i = table.length; i < ret; i++) {
          table[i] = null;
        }
        return ret;
      },
  genObject:(n, buffers, createFunction, objectTable
        ) => {
        for (var i = 0; i < n; i++) {
          var buffer = GLctx[createFunction]();
          var id = buffer && GL.getNewId(objectTable);
          if (buffer) {
            buffer.name = id;
            objectTable[id] = buffer;
          } else {
            GL.recordError(0x502 /* GL_INVALID_OPERATION */);
          }
          HEAP32[(((buffers)+(i*4))>>>2)] = id;
        }
      },
  getSource:(shader, count, string, length) => {
        var source = '';
        for (var i = 0; i < count; ++i) {
          var len = length ? HEAPU32[(((length)+(i*4))>>>2)] : undefined;
          source += UTF8ToString(HEAPU32[(((string)+(i*4))>>>2)], len);
        }
        return source;
      },
  createContext:(/** @type {HTMLCanvasElement} */ canvas, webGLContextAttributes) => {
  
        // BUG: Workaround Safari WebGL issue: After successfully acquiring WebGL
        // context on a canvas, calling .getContext() will always return that
        // context independent of which 'webgl' or 'webgl2'
        // context version was passed. See:
        //   https://bugs.webkit.org/show_bug.cgi?id=222758
        // and:
        //   https://github.com/emscripten-core/emscripten/issues/13295.
        // TODO: Once the bug is fixed and shipped in Safari, adjust the Safari
        // version field in above check.
        if (!canvas.getContextSafariWebGL2Fixed) {
          canvas.getContextSafariWebGL2Fixed = canvas.getContext;
          /** @type {function(this:HTMLCanvasElement, string, (Object|null)=): (Object|null)} */
          function fixedGetContext(ver, attrs) {
            var gl = canvas.getContextSafariWebGL2Fixed(ver, attrs);
            return ((ver == 'webgl') == (gl instanceof WebGLRenderingContext)) ? gl : null;
          }
          canvas.getContext = fixedGetContext;
        }
  
        var ctx = canvas.getContext("webgl2", webGLContextAttributes);
  
        if (!ctx) return 0;
  
        var handle = GL.registerContext(ctx, webGLContextAttributes);
  
        return handle;
      },
  registerContext:(ctx, webGLContextAttributes) => {
        // without pthreads a context is just an integer ID
        var handle = GL.getNewId(GL.contexts);
  
        var context = {
          handle,
          attributes: webGLContextAttributes,
          version: webGLContextAttributes.majorVersion,
          GLctx: ctx
        };
  
        // Store the created context object so that we can access the context
        // given a canvas without having to pass the parameters again.
        if (ctx.canvas) ctx.canvas.GLctxObject = context;
        GL.contexts[handle] = context;
        if (typeof webGLContextAttributes.enableExtensionsByDefault == 'undefined' || webGLContextAttributes.enableExtensionsByDefault) {
          GL.initExtensions(context);
        }
  
        return handle;
      },
  makeContextCurrent:(contextHandle) => {
  
        // Active Emscripten GL layer context object.
        GL.currentContext = GL.contexts[contextHandle];
        // Active WebGL context object.
        Module['ctx'] = GLctx = GL.currentContext?.GLctx;
        return !(contextHandle && !GLctx);
      },
  getContext:(contextHandle) => {
        return GL.contexts[contextHandle];
      },
  deleteContext:(contextHandle) => {
        if (GL.currentContext === GL.contexts[contextHandle]) {
          GL.currentContext = null;
        }
        if (typeof JSEvents == 'object') {
          // Release all JS event handlers on the DOM element that the GL context is
          // associated with since the context is now deleted.
          JSEvents.removeAllHandlersOnTarget(GL.contexts[contextHandle].GLctx.canvas);
        }
        // Make sure the canvas object no longer refers to the context object so
        // there are no GC surprises.
        if (GL.contexts[contextHandle]?.GLctx.canvas) {
          GL.contexts[contextHandle].GLctx.canvas.GLctxObject = undefined;
        }
        GL.contexts[contextHandle] = null;
      },
  initExtensions:(context) => {
        // If this function is called without a specific context object, init the
        // extensions of the currently active context.
        context ||= GL.currentContext;
  
        if (context.initExtensionsDone) return;
        context.initExtensionsDone = true;
  
        var GLctx = context.GLctx;
  
        // Detect the presence of a few extensions manually, ction GL interop
        // layer itself will need to know if they exist.
  
        // Extensions that are available in both WebGL 1 and WebGL 2
        webgl_enable_WEBGL_multi_draw(GLctx);
        webgl_enable_EXT_polygon_offset_clamp(GLctx);
        webgl_enable_EXT_clip_control(GLctx);
        webgl_enable_WEBGL_polygon_mode(GLctx);
        // Extensions that are available from WebGL >= 2 (no-op if called on a WebGL 1 context active)
        webgl_enable_WEBGL_draw_instanced_base_vertex_base_instance(GLctx);
        webgl_enable_WEBGL_multi_draw_instanced_base_vertex_base_instance(GLctx);
  
        // On WebGL 2, EXT_disjoint_timer_query is replaced with an alternative
        // that's based on core APIs, and exposes only the queryCounterEXT()
        // entrypoint.
        if (context.version >= 2) {
          GLctx.disjointTimerQueryExt = GLctx.getExtension("EXT_disjoint_timer_query_webgl2");
        }
  
        // However, Firefox exposes the WebGL 1 version on WebGL 2 as well and
        // thus we look for the WebGL 1 version again if the WebGL 2 version
        // isn't present. https://bugzilla.mozilla.org/show_bug.cgi?id=1328882
        if (context.version < 2 || !GLctx.disjointTimerQueryExt)
        {
          GLctx.disjointTimerQueryExt = GLctx.getExtension("EXT_disjoint_timer_query");
        }
  
        getEmscriptenSupportedExtensions(GLctx).forEach((ext) => {
          // WEBGL_lose_context, WEBGL_debug_renderer_info and WEBGL_debug_shaders
          // are not enabled by default.
          if (!ext.includes('lose_context') && !ext.includes('debug')) {
            // Call .getExtension() to enable that extension permanently.
            GLctx.getExtension(ext);
          }
        });
      },
  };
  
  var webglPowerPreferences = ["default","low-power","high-performance"];
  
  
  
  /** @suppress {duplicate } */
  function _emscripten_webgl_do_create_context(target, attributes) {
    target >>>= 0;
    attributes >>>= 0;
  
  
      var attr32 = ((attributes)>>>2);
      var powerPreference = HEAP32[attr32 + (8>>2)];
      var contextAttributes = {
        'alpha': !!HEAP8[attributes + 0],
        'depth': !!HEAP8[attributes + 1],
        'stencil': !!HEAP8[attributes + 2],
        'antialias': !!HEAP8[attributes + 3],
        'premultipliedAlpha': !!HEAP8[attributes + 4],
        'preserveDrawingBuffer': !!HEAP8[attributes + 5],
        'powerPreference': webglPowerPreferences[powerPreference],
        'failIfMajorPerformanceCaveat': !!HEAP8[attributes + 12],
        // The following are not predefined WebGL context attributes in the WebGL specification, so the property names can be minified by Closure.
        majorVersion: HEAP32[attr32 + (16>>2)],
        minorVersion: HEAP32[attr32 + (20>>2)],
        enableExtensionsByDefault: HEAP8[attributes + 24],
        explicitSwapControl: HEAP8[attributes + 25],
        proxyContextToMainThread: HEAP32[attr32 + (28>>2)],
        renderViaOffscreenBackBuffer: HEAP8[attributes + 32]
      };
  
      var canvas = findCanvasEventTarget(target);
  
      if (!canvas) {
        return 0;
      }
  
      if (contextAttributes.explicitSwapControl) {
        return 0;
      }
  
      var contextHandle = GL.createContext(canvas, contextAttributes);
      return contextHandle;
    ;
  }
  var _emscripten_webgl_create_context = _emscripten_webgl_do_create_context;

  
  
  
  
  
  
  
  
  function _emscripten_webgl_enable_extension(contextHandle, extension) {
    contextHandle >>>= 0;
    extension >>>= 0;
  
  
      var context = GL.getContext(contextHandle);
      var extString = UTF8ToString(extension);
      if (extString.startsWith('GL_')) extString = extString.slice(3); // Allow enabling extensions both with "GL_" prefix and without.
  
      // Switch-board that pulls in code for all GL extensions, even if those are not used :/
      // Build with -sGL_SUPPORT_SIMPLE_ENABLE_EXTENSIONS=0 to avoid this.
  
      if (extString == 'WEBGL_draw_instanced_base_vertex_base_instance') webgl_enable_WEBGL_draw_instanced_base_vertex_base_instance(GLctx);
      if (extString == 'WEBGL_multi_draw_instanced_base_vertex_base_instance') webgl_enable_WEBGL_multi_draw_instanced_base_vertex_base_instance(GLctx);
  
      if (extString == 'WEBGL_multi_draw') webgl_enable_WEBGL_multi_draw(GLctx);
      if (extString == 'EXT_polygon_offset_clamp') webgl_enable_EXT_polygon_offset_clamp(GLctx);
      if (extString == 'EXT_clip_control') webgl_enable_EXT_clip_control(GLctx);
      if (extString == 'WEBGL_polygon_mode') webgl_enable_WEBGL_polygon_mode(GLctx);
  
      var ext = context.GLctx.getExtension(extString);
      return !!ext;
    ;
  }

  
  function _emscripten_webgl_make_context_current(contextHandle) {
    contextHandle >>>= 0;
  
  
      var success = GL.makeContextCurrent(contextHandle);
      return success ? 0 : -5;
    ;
  }

  var ENV = {
  };
  
  var getExecutableName = () => thisProgram || './this.program';
  var getEnvStrings = () => {
      if (!getEnvStrings.strings) {
        // Default values.
        // Browser language detection #8751
        var lang = ((typeof navigator == 'object' && navigator.languages && navigator.languages[0]) || 'C').replace('-', '_') + '.UTF-8';
        var env = {
          'USER': 'web_user',
          'LOGNAME': 'web_user',
          'PATH': '/',
          'PWD': '/',
          'HOME': '/home/web_user',
          'LANG': lang,
          '_': getExecutableName()
        };
        // Apply the user-provided values, if any.
        for (var x in ENV) {
          // x is a key in ENV; if ENV[x] is undefined, that means it was
          // explicitly set to be so. We allow user code to do that to
          // force variables with default values to remain unset.
          if (ENV[x] === undefined) delete env[x];
          else env[x] = ENV[x];
        }
        var strings = [];
        for (var x in env) {
          strings.push(`${x}=${env[x]}`);
        }
        getEnvStrings.strings = strings;
      }
      return getEnvStrings.strings;
    };
  
  
  function _environ_get(__environ, environ_buf) {
    __environ >>>= 0;
    environ_buf >>>= 0;
  
  
      var bufSize = 0;
      var envp = 0;
      for (var string of getEnvStrings()) {
        var ptr = environ_buf + bufSize;
        HEAPU32[(((__environ)+(envp))>>>2)] = ptr;
        bufSize += stringToUTF8(string, ptr, Infinity) + 1;
        envp += 4;
      }
      return 0;
    ;
  }

  
  
  function _environ_sizes_get(penviron_count, penviron_buf_size) {
    penviron_count >>>= 0;
    penviron_buf_size >>>= 0;
  
  
      var strings = getEnvStrings();
      HEAPU32[((penviron_count)>>>2)] = strings.length;
      var bufSize = 0;
      for (var string of strings) {
        bufSize += lengthBytesUTF8(string) + 1;
      }
      HEAPU32[((penviron_buf_size)>>>2)] = bufSize;
      return 0;
    ;
  }


  function _fd_close(fd) {
  try {
  
      var stream = SYSCALLS.getStreamFromFD(fd);
      FS.close(stream);
      return 0;
    } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return e.errno;
  }
  }

  /** @param {number=} offset */
  var doReadv = (stream, iov, iovcnt, offset) => {
      var ret = 0;
      for (var i = 0; i < iovcnt; i++) {
        var ptr = HEAPU32[((iov)>>>2)];
        var len = HEAPU32[(((iov)+(4))>>>2)];
        iov += 8;
        var curr = FS.read(stream, HEAP8, ptr, len, offset);
        if (curr < 0) return -1;
        ret += curr;
        if (curr < len) break; // nothing more to read
        if (typeof offset != 'undefined') {
          offset += curr;
        }
      }
      return ret;
    };
  
  
  function _fd_read(fd, iov, iovcnt, pnum) {
    iov >>>= 0;
    iovcnt >>>= 0;
    pnum >>>= 0;
  
  
  try {
  
      var stream = SYSCALLS.getStreamFromFD(fd);
      var num = doReadv(stream, iov, iovcnt);
      HEAPU32[((pnum)>>>2)] = num;
      return 0;
    } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return e.errno;
  }
  ;
  }

  
  function _fd_seek(fd, offset, whence, newOffset) {
    offset = bigintToI53Checked(offset);
    newOffset >>>= 0;
  
  
  try {
  
      if (isNaN(offset)) return 61;
      var stream = SYSCALLS.getStreamFromFD(fd);
      FS.llseek(stream, offset, whence);
      HEAP64[((newOffset)>>>3)] = BigInt(stream.position);
      if (stream.getdents && offset === 0 && whence === 0) stream.getdents = null; // reset readdir state
      return 0;
    } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return e.errno;
  }
  ;
  }

  /** @param {number=} offset */
  var doWritev = (stream, iov, iovcnt, offset) => {
      var ret = 0;
      for (var i = 0; i < iovcnt; i++) {
        var ptr = HEAPU32[((iov)>>>2)];
        var len = HEAPU32[(((iov)+(4))>>>2)];
        iov += 8;
        var curr = FS.write(stream, HEAP8, ptr, len, offset);
        if (curr < 0) return -1;
        ret += curr;
        if (curr < len) {
          // No more space to write.
          break;
        }
        if (typeof offset != 'undefined') {
          offset += curr;
        }
      }
      return ret;
    };
  
  
  function _fd_write(fd, iov, iovcnt, pnum) {
    iov >>>= 0;
    iovcnt >>>= 0;
    pnum >>>= 0;
  
  
  try {
  
      var stream = SYSCALLS.getStreamFromFD(fd);
      var num = doWritev(stream, iov, iovcnt);
      HEAPU32[((pnum)>>>2)] = num;
      return 0;
    } catch (e) {
    if (typeof FS == 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return e.errno;
  }
  ;
  }

  var _glActiveTexture = (x0) => GLctx.activeTexture(x0);

  var _glAttachShader = (program, shader) => {
      GLctx.attachShader(GL.programs[program], GL.shaders[shader]);
    };

  var _glBindBuffer = (target, buffer) => {
  
      if (target == 0x88EB /*GL_PIXEL_PACK_BUFFER*/) {
        // In WebGL 2 glReadPixels entry point, we need to use a different WebGL 2
        // API function call when a buffer is bound to
        // GL_PIXEL_PACK_BUFFER_BINDING point, so must keep track whether that
        // binding point is non-null to know what is the proper API function to
        // call.
        GLctx.currentPixelPackBufferBinding = buffer;
      } else if (target == 0x88EC /*GL_PIXEL_UNPACK_BUFFER*/) {
        // In WebGL 2 gl(Compressed)Tex(Sub)Image[23]D entry points, we need to
        // use a different WebGL 2 API function call when a buffer is bound to
        // GL_PIXEL_UNPACK_BUFFER_BINDING point, so must keep track whether that
        // binding point is non-null to know what is the proper API function to
        // call.
        GLctx.currentPixelUnpackBufferBinding = buffer;
      }
      GLctx.bindBuffer(target, GL.buffers[buffer]);
    };

  function _glBindBufferRange(target, index, buffer, offset, ptrsize) {
    offset >>>= 0;
    ptrsize >>>= 0;
  
  
      GLctx.bindBufferRange(target, index, GL.buffers[buffer], offset, ptrsize);
    ;
  }

  var _glBindFramebuffer = (target, framebuffer) => {
  
      GLctx.bindFramebuffer(target, GL.framebuffers[framebuffer]);
  
    };

  var _glBindSampler = (unit, sampler) => {
      GLctx.bindSampler(unit, GL.samplers[sampler]);
    };

  var _glBindTexture = (target, texture) => {
      GLctx.bindTexture(target, GL.textures[texture]);
    };

  var _glBindVertexArray = (vao) => {
      GLctx.bindVertexArray(GL.vaos[vao]);
    };

  var _glBlendColor = (x0, x1, x2, x3) => GLctx.blendColor(x0, x1, x2, x3);

  var _glBlendEquationSeparate = (x0, x1) => GLctx.blendEquationSeparate(x0, x1);

  var _glBlendFuncSeparate = (x0, x1, x2, x3) => GLctx.blendFuncSeparate(x0, x1, x2, x3);

  var _glBlitFramebuffer = (x0, x1, x2, x3, x4, x5, x6, x7, x8, x9) => GLctx.blitFramebuffer(x0, x1, x2, x3, x4, x5, x6, x7, x8, x9);

  
  function _glBufferData(target, size, data, usage) {
    size >>>= 0;
    data >>>= 0;
  
  
  
      // N.b. here first form specifies a heap subarray, second form an integer
      // size, so the ?: code here is polymorphic. It is advised to avoid
      // randomly mixing both uses in calling code, to avoid any potential JS
      // engine JIT issues.
      GLctx.bufferData(target, data ? HEAPU8.subarray(data, data+size) : size, usage);
    ;
  }

  
  function _glBufferSubData(target, offset, size, data) {
    offset >>>= 0;
    size >>>= 0;
    data >>>= 0;
  
  
      GLctx.bufferSubData(target, offset, HEAPU8.subarray(data, data+size));
    ;
  }

  var _glClearBufferfi = (x0, x1, x2, x3) => GLctx.clearBufferfi(x0, x1, x2, x3);

  function _glClearBufferfv(buffer, drawbuffer, value) {
    value >>>= 0;
  
  
  
      GLctx.clearBufferfv(buffer, drawbuffer, HEAPF32, ((value)>>>2));
    ;
  }

  function _glClearBufferiv(buffer, drawbuffer, value) {
    value >>>= 0;
  
  
  
      GLctx.clearBufferiv(buffer, drawbuffer, HEAP32, ((value)>>>2));
    ;
  }

  function _glClearBufferuiv(buffer, drawbuffer, value) {
    value >>>= 0;
  
  
  
      GLctx.clearBufferuiv(buffer, drawbuffer, HEAPU32, ((value)>>>2));
    ;
  }

  var _glColorMask = (red, green, blue, alpha) => {
      GLctx.colorMask(!!red, !!green, !!blue, !!alpha);
    };

  var _glCompileShader = (shader) => {
      GLctx.compileShader(GL.shaders[shader]);
    };

  
  function _glCompressedTexSubImage2D(target, level, xoffset, yoffset, width, height, format, imageSize, data) {
    data >>>= 0;
  
  
      if (true) {
        if (GLctx.currentPixelUnpackBufferBinding || !imageSize) {
          GLctx.compressedTexSubImage2D(target, level, xoffset, yoffset, width, height, format, imageSize, data);
          return;
        }
      }
      GLctx.compressedTexSubImage2D(target, level, xoffset, yoffset, width, height, format, HEAPU8.subarray((data), data+imageSize));
    ;
  }

  function _glCompressedTexSubImage3D(target, level, xoffset, yoffset, zoffset, width, height, depth, format, imageSize, data) {
    data >>>= 0;
  
  
      if (GLctx.currentPixelUnpackBufferBinding) {
        GLctx.compressedTexSubImage3D(target, level, xoffset, yoffset, zoffset, width, height, depth, format, imageSize, data);
      } else {
        GLctx.compressedTexSubImage3D(target, level, xoffset, yoffset, zoffset, width, height, depth, format, HEAPU8, data, imageSize);
      }
    ;
  }

  function _glCopyBufferSubData(x0, x1, x2, x3, x4) {
    x2 >>>= 0;
    x3 >>>= 0;
    x4 >>>= 0;
  
  return GLctx.copyBufferSubData(x0, x1, x2, x3, x4);
  }

  var _glCopyTexSubImage2D = (x0, x1, x2, x3, x4, x5, x6, x7) => GLctx.copyTexSubImage2D(x0, x1, x2, x3, x4, x5, x6, x7);

  var _glCopyTexSubImage3D = (x0, x1, x2, x3, x4, x5, x6, x7, x8) => GLctx.copyTexSubImage3D(x0, x1, x2, x3, x4, x5, x6, x7, x8);

  var _glCreateProgram = () => {
      var id = GL.getNewId(GL.programs);
      var program = GLctx.createProgram();
      // Store additional information needed for each shader program:
      program.name = id;
      // Lazy cache results of
      // glGetProgramiv(GL_ACTIVE_UNIFORM_MAX_LENGTH/GL_ACTIVE_ATTRIBUTE_MAX_LENGTH/GL_ACTIVE_UNIFORM_BLOCK_MAX_NAME_LENGTH)
      program.maxUniformLength = program.maxAttributeLength = program.maxUniformBlockNameLength = 0;
      program.uniformIdCounter = 1;
      GL.programs[id] = program;
      return id;
    };

  var _glCreateShader = (shaderType) => {
      var id = GL.getNewId(GL.shaders);
      GL.shaders[id] = GLctx.createShader(shaderType);
  
      return id;
    };

  var _glCullFace = (x0) => GLctx.cullFace(x0);

  
  function _glDeleteFramebuffers(n, framebuffers) {
    framebuffers >>>= 0;
  
  
      for (var i = 0; i < n; ++i) {
        var id = HEAP32[(((framebuffers)+(i*4))>>>2)];
        var framebuffer = GL.framebuffers[id];
        if (!framebuffer) continue; // GL spec: "glDeleteFramebuffers silently ignores 0s and names that do not correspond to existing framebuffer objects".
        GLctx.deleteFramebuffer(framebuffer);
        framebuffer.name = 0;
        GL.framebuffers[id] = null;
      }
    ;
  }

  var _glDeleteProgram = (id) => {
      if (!id) return;
      var program = GL.programs[id];
      if (!program) {
        // glDeleteProgram actually signals an error when deleting a nonexisting
        // object, unlike some other GL delete functions.
        GL.recordError(0x501 /* GL_INVALID_VALUE */);
        return;
      }
      GLctx.deleteProgram(program);
      program.name = 0;
      GL.programs[id] = null;
    };

  var _glDeleteShader = (id) => {
      if (!id) return;
      var shader = GL.shaders[id];
      if (!shader) {
        // glDeleteShader actually signals an error when deleting a nonexisting
        // object, unlike some other GL delete functions.
        GL.recordError(0x501 /* GL_INVALID_VALUE */);
        return;
      }
      GLctx.deleteShader(shader);
      GL.shaders[id] = null;
    };

  var _glDepthFunc = (x0) => GLctx.depthFunc(x0);

  var _glDepthMask = (flag) => {
      GLctx.depthMask(!!flag);
    };

  var _glDepthRangef = (x0, x1) => GLctx.depthRange(x0, x1);

  var _glDisable = (x0) => GLctx.disable(x0);

  var _glDisableVertexAttribArray = (index) => {
      GLctx.disableVertexAttribArray(index);
    };

  var _glDrawArrays = (mode, first, count) => {
  
      GLctx.drawArrays(mode, first, count);
  
    };

  var _glDrawArraysInstanced = (mode, first, count, primcount) => {
      GLctx.drawArraysInstanced(mode, first, count, primcount);
    };

  var tempFixedLengthArray = [];
  
  
  function _glDrawBuffers(n, bufs) {
    bufs >>>= 0;
  
  
  
      var bufArray = tempFixedLengthArray[n];
      for (var i = 0; i < n; i++) {
        bufArray[i] = HEAP32[(((bufs)+(i*4))>>>2)];
      }
  
      GLctx.drawBuffers(bufArray);
    ;
  }

  
  function _glDrawElements(mode, count, type, indices) {
    indices >>>= 0;
  
  
  
      GLctx.drawElements(mode, count, type, indices);
  
    ;
  }

  
  function _glDrawElementsInstanced(mode, count, type, indices, primcount) {
    indices >>>= 0;
  
  
      GLctx.drawElementsInstanced(mode, count, type, indices, primcount);
    ;
  }

  var _glEnable = (x0) => GLctx.enable(x0);

  var _glEnableVertexAttribArray = (index) => {
      GLctx.enableVertexAttribArray(index);
    };

  var _glFramebufferTexture2D = (target, attachment, textarget, texture, level) => {
      GLctx.framebufferTexture2D(target, attachment, textarget,
                                      GL.textures[texture], level);
    };

  var _glFramebufferTextureLayer = (target, attachment, texture, level, layer) => {
      GLctx.framebufferTextureLayer(target, attachment, GL.textures[texture], level, layer);
    };

  var _glFrontFace = (x0) => GLctx.frontFace(x0);

  
  function _glGenBuffers(n, buffers) {
    buffers >>>= 0;
  
  
      GL.genObject(n, buffers, 'createBuffer', GL.buffers
        );
    ;
  }

  
  function _glGenFramebuffers(n, ids) {
    ids >>>= 0;
  
  
      GL.genObject(n, ids, 'createFramebuffer', GL.framebuffers
        );
    ;
  }

  function _glGenSamplers(n, samplers) {
    samplers >>>= 0;
  
  
      GL.genObject(n, samplers, 'createSampler', GL.samplers
        );
    ;
  }

  
  function _glGenTextures(n, textures) {
    textures >>>= 0;
  
  
      GL.genObject(n, textures, 'createTexture', GL.textures
        );
    ;
  }

  
  function _glGenVertexArrays(n, arrays) {
    arrays >>>= 0;
  
  
      GL.genObject(n, arrays, 'createVertexArray', GL.vaos
        );
    ;
  }

  
  function _glGetProgramInfoLog(program, maxLength, length, infoLog) {
    length >>>= 0;
    infoLog >>>= 0;
  
  
      var log = GLctx.getProgramInfoLog(GL.programs[program]);
      if (log === null) log = '(unknown error)';
      var numBytesWrittenExclNull = (maxLength > 0 && infoLog) ? stringToUTF8(log, infoLog, maxLength) : 0;
      if (length) HEAP32[((length)>>>2)] = numBytesWrittenExclNull;
    ;
  }

  
  function _glGetProgramiv(program, pname, p) {
    p >>>= 0;
  
  
      if (!p) {
        // GLES2 specification does not specify how to behave if p is a null
        // pointer. Since calling this function does not make sense if p == null,
        // issue a GL error to notify user about it.
        GL.recordError(0x501 /* GL_INVALID_VALUE */);
        return;
      }
  
      if (program >= GL.counter) {
        GL.recordError(0x501 /* GL_INVALID_VALUE */);
        return;
      }
  
      program = GL.programs[program];
  
      if (pname == 0x8B84) { // GL_INFO_LOG_LENGTH
        var log = GLctx.getProgramInfoLog(program);
        if (log === null) log = '(unknown error)';
        HEAP32[((p)>>>2)] = log.length + 1;
      } else if (pname == 0x8B87 /* GL_ACTIVE_UNIFORM_MAX_LENGTH */) {
        if (!program.maxUniformLength) {
          var numActiveUniforms = GLctx.getProgramParameter(program, 0x8B86/*GL_ACTIVE_UNIFORMS*/);
          for (var i = 0; i < numActiveUniforms; ++i) {
            program.maxUniformLength = Math.max(program.maxUniformLength, GLctx.getActiveUniform(program, i).name.length+1);
          }
        }
        HEAP32[((p)>>>2)] = program.maxUniformLength;
      } else if (pname == 0x8B8A /* GL_ACTIVE_ATTRIBUTE_MAX_LENGTH */) {
        if (!program.maxAttributeLength) {
          var numActiveAttributes = GLctx.getProgramParameter(program, 0x8B89/*GL_ACTIVE_ATTRIBUTES*/);
          for (var i = 0; i < numActiveAttributes; ++i) {
            program.maxAttributeLength = Math.max(program.maxAttributeLength, GLctx.getActiveAttrib(program, i).name.length+1);
          }
        }
        HEAP32[((p)>>>2)] = program.maxAttributeLength;
      } else if (pname == 0x8A35 /* GL_ACTIVE_UNIFORM_BLOCK_MAX_NAME_LENGTH */) {
        if (!program.maxUniformBlockNameLength) {
          var numActiveUniformBlocks = GLctx.getProgramParameter(program, 0x8A36/*GL_ACTIVE_UNIFORM_BLOCKS*/);
          for (var i = 0; i < numActiveUniformBlocks; ++i) {
            program.maxUniformBlockNameLength = Math.max(program.maxUniformBlockNameLength, GLctx.getActiveUniformBlockName(program, i).length+1);
          }
        }
        HEAP32[((p)>>>2)] = program.maxUniformBlockNameLength;
      } else {
        HEAP32[((p)>>>2)] = GLctx.getProgramParameter(program, pname);
      }
    ;
  }

  
  
  function _glGetShaderInfoLog(shader, maxLength, length, infoLog) {
    length >>>= 0;
    infoLog >>>= 0;
  
  
      var log = GLctx.getShaderInfoLog(GL.shaders[shader]);
      if (log === null) log = '(unknown error)';
      var numBytesWrittenExclNull = (maxLength > 0 && infoLog) ? stringToUTF8(log, infoLog, maxLength) : 0;
      if (length) HEAP32[((length)>>>2)] = numBytesWrittenExclNull;
    ;
  }

  
  function _glGetShaderiv(shader, pname, p) {
    p >>>= 0;
  
  
      if (!p) {
        // GLES2 specification does not specify how to behave if p is a null
        // pointer. Since calling this function does not make sense if p == null,
        // issue a GL error to notify user about it.
        GL.recordError(0x501 /* GL_INVALID_VALUE */);
        return;
      }
      if (pname == 0x8B84) { // GL_INFO_LOG_LENGTH
        var log = GLctx.getShaderInfoLog(GL.shaders[shader]);
        if (log === null) log = '(unknown error)';
        // The GLES2 specification says that if the shader has an empty info log,
        // a value of 0 is returned. Otherwise the log has a null char appended.
        // (An empty string is falsey, so we can just check that instead of
        // looking at log.length.)
        var logLength = log ? log.length + 1 : 0;
        HEAP32[((p)>>>2)] = logLength;
      } else if (pname == 0x8B88) { // GL_SHADER_SOURCE_LENGTH
        var source = GLctx.getShaderSource(GL.shaders[shader]);
        // source may be a null, or the empty string, both of which are falsey
        // values that we report a 0 length for.
        var sourceLength = source ? source.length + 1 : 0;
        HEAP32[((p)>>>2)] = sourceLength;
      } else {
        HEAP32[((p)>>>2)] = GLctx.getShaderParameter(GL.shaders[shader], pname);
      }
    ;
  }

  
  function _glGetUniformBlockIndex(program, uniformBlockName) {
    uniformBlockName >>>= 0;
  
  
      return GLctx.getUniformBlockIndex(GL.programs[program], UTF8ToString(uniformBlockName));
    ;
  }

  /** @suppress {checkTypes} */
  var jstoi_q = (str) => parseInt(str);
  
  /** @noinline */
  var webglGetLeftBracePos = (name) => name.slice(-1) == ']' && name.lastIndexOf('[');
  
  var webglPrepareUniformLocationsBeforeFirstUse = (program) => {
      var uniformLocsById = program.uniformLocsById, // Maps GLuint -> WebGLUniformLocation
        uniformSizeAndIdsByName = program.uniformSizeAndIdsByName, // Maps name -> [uniform array length, GLuint]
        i, j;
  
      // On the first time invocation of glGetUniformLocation on this shader program:
      // initialize cache data structures and discover which uniforms are arrays.
      if (!uniformLocsById) {
        // maps GLint integer locations to WebGLUniformLocations
        program.uniformLocsById = uniformLocsById = {};
        // maps integer locations back to uniform name strings, so that we can lazily fetch uniform array locations
        program.uniformArrayNamesById = {};
  
        var numActiveUniforms = GLctx.getProgramParameter(program, 0x8B86/*GL_ACTIVE_UNIFORMS*/);
        for (i = 0; i < numActiveUniforms; ++i) {
          var u = GLctx.getActiveUniform(program, i);
          var nm = u.name;
          var sz = u.size;
          var lb = webglGetLeftBracePos(nm);
          var arrayName = lb > 0 ? nm.slice(0, lb) : nm;
  
          // Assign a new location.
          var id = program.uniformIdCounter;
          program.uniformIdCounter += sz;
          // Eagerly get the location of the uniformArray[0] base element.
          // The remaining indices >0 will be left for lazy evaluation to
          // improve performance. Those may never be needed to fetch, if the
          // application fills arrays always in full starting from the first
          // element of the array.
          uniformSizeAndIdsByName[arrayName] = [sz, id];
  
          // Store placeholder integers in place that highlight that these
          // >0 index locations are array indices pending population.
          for (j = 0; j < sz; ++j) {
            uniformLocsById[id] = j;
            program.uniformArrayNamesById[id++] = arrayName;
          }
        }
      }
    };
  
  
  
  
  function _glGetUniformLocation(program, name) {
    name >>>= 0;
  
  
  
      name = UTF8ToString(name);
  
      if (program = GL.programs[program]) {
        webglPrepareUniformLocationsBeforeFirstUse(program);
        var uniformLocsById = program.uniformLocsById; // Maps GLuint -> WebGLUniformLocation
        var arrayIndex = 0;
        var uniformBaseName = name;
  
        // Invariant: when populating integer IDs for uniform locations, we must
        // maintain the precondition that arrays reside in contiguous addresses,
        // i.e. for a 'vec4 colors[10];', colors[4] must be at location
        // colors[0]+4.  However, user might call glGetUniformLocation(program,
        // "colors") for an array, so we cannot discover based on the user input
        // arguments whether the uniform we are dealing with is an array. The only
        // way to discover which uniforms are arrays is to enumerate over all the
        // active uniforms in the program.
        var leftBrace = webglGetLeftBracePos(name);
  
        // If user passed an array accessor "[index]", parse the array index off the accessor.
        if (leftBrace > 0) {
          arrayIndex = jstoi_q(name.slice(leftBrace + 1)) >>> 0; // "index]", coerce parseInt(']') with >>>0 to treat "foo[]" as "foo[0]" and foo[-1] as unsigned out-of-bounds.
          uniformBaseName = name.slice(0, leftBrace);
        }
  
        // Have we cached the location of this uniform before?
        // A pair [array length, GLint of the uniform location]
        var sizeAndId = program.uniformSizeAndIdsByName[uniformBaseName];
  
        // If an uniform with this name exists, and if its index is within the
        // array limits (if it's even an array), query the WebGLlocation, or
        // return an existing cached location.
        if (sizeAndId && arrayIndex < sizeAndId[0]) {
          arrayIndex += sizeAndId[1]; // Add the base location of the uniform to the array index offset.
          if ((uniformLocsById[arrayIndex] = uniformLocsById[arrayIndex] || GLctx.getUniformLocation(program, name))) {
            return arrayIndex;
          }
        }
      }
      else {
        // N.b. we are currently unable to distinguish between GL program IDs that
        // never existed vs GL program IDs that have been deleted, so report
        // GL_INVALID_VALUE in both cases.
        GL.recordError(0x501 /* GL_INVALID_VALUE */);
      }
      return -1;
    ;
  }

  var _glLinkProgram = (program) => {
      program = GL.programs[program];
      GLctx.linkProgram(program);
      // Invalidate earlier computed uniform->ID mappings, those have now become stale
      program.uniformLocsById = 0; // Mark as null-like so that glGetUniformLocation() knows to populate this again.
      program.uniformSizeAndIdsByName = {};
  
    };

  var _glPixelStorei = (pname, param) => {
      if (pname == 3317) {
        GL.unpackAlignment = param;
      } else if (pname == 3314) {
        GL.unpackRowLength = param;
      }
      GLctx.pixelStorei(pname, param);
    };

  var _glPolygonOffset = (x0, x1) => GLctx.polygonOffset(x0, x1);

  var _glSamplerParameterf = (sampler, pname, param) => {
      GLctx.samplerParameterf(GL.samplers[sampler], pname, param);
    };

  var _glSamplerParameteri = (sampler, pname, param) => {
      GLctx.samplerParameteri(GL.samplers[sampler], pname, param);
    };

  var _glScissor = (x0, x1, x2, x3) => GLctx.scissor(x0, x1, x2, x3);

  
  function _glShaderSource(shader, count, string, length) {
    string >>>= 0;
    length >>>= 0;
  
  
      var source = GL.getSource(shader, count, string, length);
  
      GLctx.shaderSource(GL.shaders[shader], source);
    ;
  }

  var _glStencilFuncSeparate = (x0, x1, x2, x3) => GLctx.stencilFuncSeparate(x0, x1, x2, x3);

  var _glStencilMask = (x0) => GLctx.stencilMask(x0);

  var _glStencilOpSeparate = (x0, x1, x2, x3) => GLctx.stencilOpSeparate(x0, x1, x2, x3);

  var _glTexParameteri = (x0, x1, x2) => GLctx.texParameteri(x0, x1, x2);

  var _glTexStorage2D = (x0, x1, x2, x3, x4) => GLctx.texStorage2D(x0, x1, x2, x3, x4);

  var _glTexStorage3D = (x0, x1, x2, x3, x4, x5) => GLctx.texStorage3D(x0, x1, x2, x3, x4, x5);

  var computeUnpackAlignedImageSize = (width, height, sizePerPixel) => {
      function roundedToNextMultipleOf(x, y) {
        return (x + y - 1) & -y;
      }
      var plainRowSize = (GL.unpackRowLength || width) * sizePerPixel;
      var alignedRowSize = roundedToNextMultipleOf(plainRowSize, GL.unpackAlignment);
      return height * alignedRowSize;
    };
  
  var colorChannelsInGlTextureFormat = (format) => {
      // Micro-optimizations for size: map format to size by subtracting smallest
      // enum value (0x1902) from all values first.  Also omit the most common
      // size value (1) from the list, which is assumed by formats not on the
      // list.
      var colorChannels = {
        // 0x1902 /* GL_DEPTH_COMPONENT */ - 0x1902: 1,
        // 0x1906 /* GL_ALPHA */ - 0x1902: 1,
        5: 3,
        6: 4,
        // 0x1909 /* GL_LUMINANCE */ - 0x1902: 1,
        8: 2,
        29502: 3,
        29504: 4,
        // 0x1903 /* GL_RED */ - 0x1902: 1,
        26917: 2,
        26918: 2,
        // 0x8D94 /* GL_RED_INTEGER */ - 0x1902: 1,
        29846: 3,
        29847: 4
      };
      return colorChannels[format - 0x1902]||1;
    };
  
  var heapObjectForWebGLType = (type) => {
      // Micro-optimization for size: Subtract lowest GL enum number (0x1400/* GL_BYTE */) from type to compare
      // smaller values for the heap, for shorter generated code size.
      // Also the type HEAPU16 is not tested for explicitly, but any unrecognized type will return out HEAPU16.
      // (since most types are HEAPU16)
      type -= 0x1400;
      if (type == 0) return HEAP8;
  
      if (type == 1) return HEAPU8;
  
      if (type == 2) return HEAP16;
  
      if (type == 4) return HEAP32;
  
      if (type == 6) return HEAPF32;
  
      if (type == 5
        || type == 28922
        || type == 28520
        || type == 30779
        || type == 30782
        )
        return HEAPU32;
  
      return HEAPU16;
    };
  
  var toTypedArrayIndex = (pointer, heap) =>
      pointer >>> (31 - Math.clz32(heap.BYTES_PER_ELEMENT));
  
  var emscriptenWebGLGetTexPixelData = (type, format, width, height, pixels, internalFormat) => {
      var heap = heapObjectForWebGLType(type);
      var sizePerPixel = colorChannelsInGlTextureFormat(format) * heap.BYTES_PER_ELEMENT;
      var bytes = computeUnpackAlignedImageSize(width, height, sizePerPixel);
      return heap.subarray(toTypedArrayIndex(pixels, heap), toTypedArrayIndex(pixels + bytes, heap));
    };
  
  
  
  
  function _glTexSubImage2D(target, level, xoffset, yoffset, width, height, format, type, pixels) {
    pixels >>>= 0;
  
  
      if (true) {
        if (GLctx.currentPixelUnpackBufferBinding) {
          GLctx.texSubImage2D(target, level, xoffset, yoffset, width, height, format, type, pixels);
          return;
        }
      }
      var pixelData = pixels ? emscriptenWebGLGetTexPixelData(type, format, width, height, pixels, 0) : null;
      GLctx.texSubImage2D(target, level, xoffset, yoffset, width, height, format, type, pixelData);
    ;
  }

  
  
  function _glTexSubImage3D(target, level, xoffset, yoffset, zoffset, width, height, depth, format, type, pixels) {
    pixels >>>= 0;
  
  
      if (GLctx.currentPixelUnpackBufferBinding) {
        GLctx.texSubImage3D(target, level, xoffset, yoffset, zoffset, width, height, depth, format, type, pixels);
      } else if (pixels) {
        var heap = heapObjectForWebGLType(type);
        GLctx.texSubImage3D(target, level, xoffset, yoffset, zoffset, width, height, depth, format, type, heap, toTypedArrayIndex(pixels, heap));
      } else {
        GLctx.texSubImage3D(target, level, xoffset, yoffset, zoffset, width, height, depth, format, type, null);
      }
    ;
  }

  var webglGetUniformLocation = (location) => {
      var p = GLctx.currentProgram;
  
      if (p) {
        var webglLoc = p.uniformLocsById[location];
        // p.uniformLocsById[location] stores either an integer, or a
        // WebGLUniformLocation.
        // If an integer, we have not yet bound the location, so do it now. The
        // integer value specifies the array index we should bind to.
        if (typeof webglLoc == 'number') {
          p.uniformLocsById[location] = webglLoc = GLctx.getUniformLocation(p, p.uniformArrayNamesById[location] + (webglLoc > 0 ? `[${webglLoc}]` : ''));
        }
        // Else an already cached WebGLUniformLocation, return it.
        return webglLoc;
      } else {
        GL.recordError(0x502/*GL_INVALID_OPERATION*/);
      }
    };
  
  var _glUniform1i = (location, v0) => {
      GLctx.uniform1i(webglGetUniformLocation(location), v0);
    };

  
  var miniTempWebGLIntBuffers = [];
  
  
  function _glUniform1iv(location, count, value) {
    value >>>= 0;
  
  
  
      if (count <= 288) {
        // avoid allocation when uploading few enough uniforms
        var view = miniTempWebGLIntBuffers[count];
        for (var i = 0; i < count; ++i) {
          view[i] = HEAP32[(((value)+(4*i))>>>2)];
        }
      } else
      {
        var view = HEAP32.subarray((((value)>>>2)), ((value+count*4)>>>2));
      }
      GLctx.uniform1iv(webglGetUniformLocation(location), view);
    ;
  }

  var _glUniformBlockBinding = (program, uniformBlockIndex, uniformBlockBinding) => {
      program = GL.programs[program];
  
      GLctx.uniformBlockBinding(program, uniformBlockIndex, uniformBlockBinding);
    };

  var _glUseProgram = (program) => {
      program = GL.programs[program];
      GLctx.useProgram(program);
      // Record the currently active program so that we can access the uniform
      // mapping table of that program.
      GLctx.currentProgram = program;
    };

  var _glVertexAttrib4f = (x0, x1, x2, x3, x4) => GLctx.vertexAttrib4f(x0, x1, x2, x3, x4);

  var _glVertexAttribDivisor = (index, divisor) => {
      GLctx.vertexAttribDivisor(index, divisor);
    };

  function _glVertexAttribIPointer(index, size, type, stride, ptr) {
    ptr >>>= 0;
  
  
      GLctx.vertexAttribIPointer(index, size, type, stride, ptr);
    ;
  }

  
  function _glVertexAttribPointer(index, size, type, normalized, stride, ptr) {
    ptr >>>= 0;
  
  
      GLctx.vertexAttribPointer(index, size, type, !!normalized, stride, ptr);
    ;
  }

  var _glViewport = (x0, x1, x2, x3) => GLctx.viewport(x0, x1, x2, x3);

  
  
  
  var stringToNewUTF8 = (str) => {
      var size = lengthBytesUTF8(str) + 1;
      var ret = _malloc(size);
      if (ret) stringToUTF8(str, ret, size);
      return ret;
    };
  
  var _host_gamepad = function(index, buttons, triggers, sticks) {
    buttons >>>= 0;
    triggers >>>= 0;
    sticks >>>= 0;
  
  
      const pads = typeof navigator !== "undefined" && navigator.getGamepads ? navigator.getGamepads() : [];
      const p = Array.from(pads).filter(x => x && x.connected)[index];
      if (!p) return 0;
      const b = p.buttons, on = i => b[i] && b[i].pressed;
      const bits = [[12, 0x1], [13, 0x2], [14, 0x4], [15, 0x8], [9, 0x10], [8, 0x20], [10, 0x40], [11, 0x80], [4, 0x100],
                    [5, 0x200], [16, 0x400], [0, 0x1000], [1, 0x2000], [2, 0x4000], [3, 0x8000]];
      let m = 0;
      for (const [i, bit] of bits) if (on(i)) m |= bit;
      HEAPU16[buttons / 2] = m;
      HEAPU8[triggers] = Math.round((b[6] ? b[6].value : 0) * 255);
      HEAPU8[(triggers) + 1] = Math.round((b[7] ? b[7].value : 0) * 255);
      const ax = (i, flip) => {
          const v = (p.axes[i] || 0) * (flip ? -1 : 1);
          return Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
      };
      HEAP16[sticks / 2] = ax(0); HEAP16[(sticks / 2) + 1] = ax(1, true);
      HEAP16[(sticks / 2) + 2] = ax(2); HEAP16[(sticks / 2) + 3] = ax(3, true);
      return 1;
  ;
  };

  
  var _host_lock_pointer = function (lock) {
      const c = Module.canvas;
      if (!c || typeof document === "undefined") return;
      Module.uewWantLock = !!lock;
      if (!lock && document.pointerLockElement === c) document.exitPointerLock();
      if (lock && document.pointerLockElement !== c && document.hasFocus && document.hasFocus()) {
          try { const p = c.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
      }
      if (lock && !Module.uewLockHooked) {
          Module.uewLockHooked = true;
          // the browser refuses a lock right after the user left one (Esc); the next click asks again
          c.addEventListener("click", () => {
              if (!Module.uewWantLock || document.pointerLockElement === c) return;
              try { const p = c.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
          });
      }
  };

  
  
  
  function _host_page_int(name) {
    name >>>= 0;
  
  
      const v = typeof Module !== "undefined" ? Module[UTF8ToString(name)] : 0;
      return v ? v | 0 : 0;
  ;
  }

  
  
  
  function _host_query_flag(name) {
    name >>>= 0;
  
  
      if (typeof location === "undefined") return 0;
      return new RegExp("[?&]" + UTF8ToString(name) + "=1(&|$)").test(location.search) ? 1 : 0;
  ;
  }

  
  
  function _host_query_hex(name) {
    name >>>= 0;
  
  
      if (typeof location === "undefined") return 0;
      const m = new RegExp("[?&]" + UTF8ToString(name) + "=([0-9a-fA-F]+)(&|$)").exec(location.search);
      return m ? parseInt(m[1], 16) : 0;
    ;
  }

  
  
  
  function _host_query_int(name) {
    name >>>= 0;
  
  
      if (typeof location === "undefined") return 0;
      const m = new RegExp("[?&]" + UTF8ToString(name) + "=(\\d+)").exec(location.search);
      return m ? +m[1] : 0;
  ;
  }

  
  var _host_rumble = function (index, lo, hi) {
      const pads = typeof navigator !== "undefined" && navigator.getGamepads ? navigator.getGamepads() : [];
      const p = Array.from(pads).filter(x => x && x.connected)[index];
      const a = p && p.vibrationActuator;
      if (a && a.playEffect) a.playEffect("dual-rumble", { duration: 200, strongMagnitude: lo / 65535, weakMagnitude: hi / 65535 }).catch(() => {});
  };

  
  function _host_show_cursor(show) { const c = Module.canvas; if (c) c.style.cursor = show ? "default" : "none"; }

  
  
  
  function _inet_claims(host) {
    host >>>= 0;
  
  
      const n = Module.uewNet;
      return n && n.http && (!n.claim || n.claim(UTF8ToString(host))) ? 1 : 0;
  ;
  }

  
  
  
  function _inet_request(method, url, headers, body, len, status, hlen) {
    method >>>= 0;
    url >>>= 0;
    headers >>>= 0;
    body >>>= 0;
    status >>>= 0;
    hlen >>>= 0;
  
  
      const n = Module.uewNet;
      let r;
      try {
          r = n.http({ method: UTF8ToString(method), url: UTF8ToString(url), headers: UTF8ToString(headers),
                       body: HEAPU8.slice(body, (body) + len) });
      } catch (e) { console.log("[net] handler failed: " + e); r = { status: 500, headers: {}, body: "" }; }
      r = r || { status: 404, headers: {}, body: "" };
      let b = r.body;
      if (typeof b === "string") b = new TextEncoder().encode(b);
      else if (b && !(b instanceof Uint8Array)) b = new TextEncoder().encode(JSON.stringify(b));
      b = b || new Uint8Array(0);
      let h = "";
      const hs = Object.assign({ "Content-Length": String(b.length) }, r.headers || {});
      for (const k in hs) h += k + ": " + hs[k] + "\r\n";
      n.last = { h: new TextEncoder().encode(h), b };
      HEAP32[status / 4] = r.status || 200;
      HEAP32[hlen / 4] = n.last.h.length;
      return b.length;
  ;
  }

  
  
  function _inet_take(headers, body) {
    headers >>>= 0;
    body >>>= 0;
  
  
      const l = Module.uewNet.last;
      HEAPU8.set(l.h, headers);
      HEAPU8.set(l.b, body);
      Module.uewNet.last = null;
  ;
  }

  
  function _js_audio_open(rate) {
      if (Module.uewAudio) return 1;
      if (typeof AudioContext === "undefined" || !globalThis.AudioWorkletNode) return 0;
      const A = Module.uewAudio = { ctx: new AudioContext({ sampleRate: rate, latencyHint: "interactive" }), node: null, pushed: 0, start: -1, rate, pending: [] };
      const code = `class P extends AudioWorkletProcessor {
          constructor() { super(); this.q = []; this.off = 0; this.port.onmessage = (e) => this.q.push(e.data); }
          process(inp, out) {
              const L = out[0][0], R = out[0][1] || out[0][0];
              for (let i = 0; i < L.length; i++) {
                  while (this.q.length && this.off >= this.q[0].length) { this.q.shift(); this.off = 0; }
                  if (!this.q.length) { L[i] = 0; R[i] = 0; continue; }
                  const b = this.q[0]; L[i] = b[this.off]; R[i] = b[this.off + 1]; this.off += 2;
              }
              return true;
          } }
          registerProcessor("uew-out", P);`;
      const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
      A.ctx.audioWorklet.addModule(url).then(() => {
          A.node = new AudioWorkletNode(A.ctx, "uew-out", { outputChannelCount: [2] });
          A.node.connect(A.ctx.destination);
          for (const b of A.pending) A.node.port.postMessage(b, [b.buffer]);
          A.pending = [];
      });
      const resume = () => { if (A.ctx.state !== "running") A.ctx.resume(); };
      for (const ev of ["keydown", "mousedown", "touchstart", "pointerdown"]) window.addEventListener(ev, resume, { capture: true });
      return 1;
  }

  
  function _js_audio_queued() {
      const A = Module.uewAudio;
      if (!A) return 0;
      // until the page may play sound, time still passes (games wait for sounds to end) and samples are dropped
      const live = A.ctx.state === "running" && !!A.node;
      const now = live ? A.ctx.currentTime : performance.now() / 1000;
      if (A.live !== live || A.start < 0) { A.live = live; A.start = now; A.pushed = 0; }
      const played = (now - A.start) * A.rate;
      // the worklet ran dry: start counting again from now
      if (A.pushed < played) { A.start = now; A.pushed = 0; return 0; }
      return Math.round(A.pushed - played);
  }

  
  function _js_audio_restart() { const A = Module.uewAudio; if (A) A.start = -1; }

  
  
  function _js_audio_write(frames, count) {
    frames >>>= 0;
  
  
      const A = Module.uewAudio;
      if (!A) return;
      const src = HEAPF32.subarray((frames / 4), (frames / 4) + count * 2);
      // loudest recent sample (every 8th), for tests that check sound is really produced
      for (let i = 0; i < src.length; i += 8) { const v = Math.abs(src[i]); if (v > (A.peak || 0)) A.peak = v; }
      if (!A.live) { A.pushed += count; return; }
      const b = new Float32Array(count * 2);
      b.set(src);
      A.pushed += count;
      if (A.node) A.node.port.postMessage(b, [b.buffer]);
      else if (A.pending.length < 64) A.pending.push(b);
  ;
  }

  
  function _net_avail(id) {
      const c = Module.uewNet && Module.uewNet.conns ? Module.uewNet.conns[id] : null;
      if (!c) return -1;
      return c.qlen ? c.qlen : c.closed ? -1 : 0;
  }

  
  
  
  function _net_claim(name) {
    name >>>= 0;
  
  
      const n = Module.uewNet;
      if (!n || !n.claim) return 0;
      const s = UTF8ToString(name);
      if (!n.claim(s)) return 0;
      n.names = n.names || [""];
      let i = n.names.indexOf(s);
      if (i < 0) { i = n.names.length; n.names.push(s); }
      return i;
  ;
  }

  
  function _net_close(id) {
      const c = Module.uewNet && Module.uewNet.conns ? Module.uewNet.conns[id] : null;
      if (c) { if (c.close) c.close(); Module.uewNet.conns[id] = null; }
  }

  
  var _net_open = function (route, port) {
      const n = Module.uewNet;
      const c = n && n.open ? n.open(n.names[route], port) : null;
      if (!c) return 0;
      n.conns = n.conns || [null];
      const id = n.conns.length;
      c.q = []; c.qlen = 0; c.closed = false;
      c.push = data => { if (data && data.length) { c.q.push(data); c.qlen += data.length; } };
      c.end = () => { c.closed = true; };
      n.conns.push(c);
      return id;
  };

  
  
  function _net_recv(id, p, cap) {
    p >>>= 0;
  
  
      const c = Module.uewNet.conns[id];
      if (!c) return -1;
      if (!c.qlen) return c.closed ? -1 : 0;
      let n = 0;
      while (n < cap && c.q.length) {
          const d = c.q[0], k = Math.min(cap - n, d.length);
          HEAPU8.set(d.subarray(0, k), (p) + n);
          n += k;
          if (k == d.length) c.q.shift(); else c.q[0] = d.subarray(k);
      }
      c.qlen -= n;
      return n;
  ;
  }

  
  
  function _net_send(id, p, n) {
    p >>>= 0;
  
  
      const c = Module.uewNet.conns[id];
      if (c && c.send) c.send(HEAPU8.slice(p, (p) + n));
  ;
  }

  var uleb128Encode = (n, target) => {
      if (n < 128) {
        target.push(n);
      } else {
        target.push((n % 128) | 128, n >> 7);
      }
    };
  
  
  var generateFuncType = (sig, target) => {
      var sigRet = sig.slice(0, 1);
      var sigParam = sig.slice(1);
      var typeCodes = {
        'i': 0x7f, // i32
        'p': 0x7f, // i32
        'j': 0x7e, // i64
        'f': 0x7d, // f32
        'd': 0x7c, // f64
        'e': 0x6f, // externref
      };
  
      // Parameters, length + signatures
      target.push(0x60 /* form: func */);
      uleb128Encode(sigParam.length, target);
      for (var paramType of sigParam) {
        target.push(typeCodes[paramType]);
      }
  
      // Return values, length + signatures
      // With no multi-return in MVP, either 0 (void) or 1 (anything else)
      if (sigRet == 'v') {
        target.push(0x00);
      } else {
        target.push(0x01, typeCodes[sigRet]);
      }
    };
  var convertJsFunctionToWasm = (func, sig) => {
  
      // If the type reflection proposal is available, use the new
      // "WebAssembly.Function" constructor.
      // Otherwise, construct a minimal wasm module importing the JS function and
      // re-exporting it.
      if (typeof WebAssembly.Function == "function") {
        return new WebAssembly.Function(sigToWasmTypes(sig), func);
      }
  
      // The module is static, with the exception of the type section, which is
      // generated based on the signature passed in.
      var typeSectionBody = [
        0x01, // count: 1
      ];
      generateFuncType(sig, typeSectionBody);
  
      // Rest of the module is static
      var bytes = [
        0x00, 0x61, 0x73, 0x6d, // magic ("\0asm")
        0x01, 0x00, 0x00, 0x00, // version: 1
        0x01, // Type section code
      ];
      // Write the overall length of the type section followed by the body
      uleb128Encode(typeSectionBody.length, bytes);
      bytes.push(...typeSectionBody);
  
      // The rest of the module is static
      bytes.push(
        0x02, 0x07, // import section
          // (import "e" "f" (func 0 (type 0)))
          0x01, 0x01, 0x65, 0x01, 0x66, 0x00, 0x00,
        0x07, 0x05, // export section
          // (export "f" (func 0 (type 0)))
          0x01, 0x01, 0x66, 0x00, 0x00,
      );
  
      // We can compile this wasm module synchronously because it is very small.
      // This accepts an import (at "e.f"), that it reroutes to an export (at "f")
      var module = new WebAssembly.Module(new Uint8Array(bytes));
      var instance = new WebAssembly.Instance(module, { 'e': { 'f': func } });
      var wrappedFunc = instance.exports['f'];
      return wrappedFunc;
    };
  
  var wasmTableMirror = [];
  
  /** @type {WebAssembly.Table} */
  var wasmTable;
  var getWasmTableEntry = (funcPtr) => {
      var func = wasmTableMirror[funcPtr];
      if (!func) {
        /** @suppress {checkTypes} */
        wasmTableMirror[funcPtr] = func = wasmTable.get(funcPtr);
      }
      return func;
    };
  
  var updateTableMap = (offset, count) => {
      if (functionsInTableMap) {
        for (var i = offset; i < offset + count; i++) {
          var item = getWasmTableEntry(i);
          // Ignore null values.
          if (item) {
            functionsInTableMap.set(item, i);
          }
        }
      }
    };
  
  var functionsInTableMap;
  
  var getFunctionAddress = (func) => {
      // First, create the map if this is the first use.
      if (!functionsInTableMap) {
        functionsInTableMap = new WeakMap();
        updateTableMap(0, wasmTable.length);
      }
      return functionsInTableMap.get(func) || 0;
    };
  
  
  var freeTableIndexes = [];
  
  var getEmptyTableSlot = () => {
      // Reuse a free index if there is one, otherwise grow.
      if (freeTableIndexes.length) {
        return freeTableIndexes.pop();
      }
      // Grow the table
      try {
        /** @suppress {checkTypes} */
        wasmTable.grow(1);
      } catch (err) {
        if (!(err instanceof RangeError)) {
          throw err;
        }
        throw 'Unable to grow wasm table. Set ALLOW_TABLE_GROWTH.';
      }
      return wasmTable.length - 1;
    };
  
  
  var setWasmTableEntry = (idx, func) => {
      /** @suppress {checkTypes} */
      wasmTable.set(idx, func);
      // With ABORT_ON_WASM_EXCEPTIONS wasmTable.get is overridden to return wrapped
      // functions so we need to call it here to retrieve the potential wrapper correctly
      // instead of just storing 'func' directly into wasmTableMirror
      /** @suppress {checkTypes} */
      wasmTableMirror[idx] = wasmTable.get(idx);
    };
  /** @param {string=} sig */
  var addFunction = (func, sig) => {
      // Check if the function is already in the table, to ensure each function
      // gets a unique index.
      var rtn = getFunctionAddress(func);
      if (rtn) {
        return rtn;
      }
  
      // It's not in the table, add it now.
  
      var ret = getEmptyTableSlot();
  
      // Set the new value.
      try {
        // Attempting to call this with JS function will cause of table.set() to fail
        setWasmTableEntry(ret, func);
      } catch (err) {
        if (!(err instanceof TypeError)) {
          throw err;
        }
        var wrapped = convertJsFunctionToWasm(func, sig);
        setWasmTableEntry(ret, wrapped);
      }
  
      functionsInTableMap.set(func, ret);
  
      return ret;
    };
  
  function _uew_jit_compile(ptr, len) {
    ptr >>>= 0;
  
  
      try {
        const bytes = HEAPU8.slice(ptr, ptr + len);
        const inst = new WebAssembly.Instance(new WebAssembly.Module(bytes),
          { env: { memory: wasmMemory, table: wasmExports['__indirect_function_table'] } });
        return addFunction(inst.exports.f);
      } catch (e) {
        if (!Module.uewJitErrors) Module.uewJitErrors = 0;
        if (Module.uewJitErrors++ < 5) err('[jit] ' + e);
        return 0;
      }
    ;
  }

  var _uew_js_frame_request = function(seq) {
    seq >>>= 0;
  
  
      if (!Module.uewWatchdog && typeof setInterval !== "undefined" && typeof document !== "undefined") {
        // a game that stops presenting while the page is visible: log what every thread is doing, once per stall
        let last = -1, since = performance.now(), dumped = false;
        Module.uewWatchdog = setInterval(() => {
          const n = Module.uewPresents || 0, now = performance.now();
          if (n !== last || document.visibilityState !== "visible") { last = n; since = now; dumped = false; return; }
          if (!dumped && n > 600 && now - since > 8000 && Module._uew_threads) {
            dumped = true;
            console.log("[watchdog] no frame for 8 s; threads:");
            Module._uew_threads();
          }
        }, 1000);
      }
      Module.uewFrameSeqPtr = seq;
      if (Module.uewFramePending) return;
      Module.uewFramePending = 1;
      // a hidden tab gets no animation frames: without a fallback the render thread waits forever and UE's GameThread
      // dies after 120 s ("timed out waiting for RenderThread"). Hidden, frames come from a slow timer instead.
      // hidden pages get their timers cut to about one a second; a timed Atomics.waitAsync is not throttled
      const later = Module.uewLater || (Module.uewLater = (ms, fn) => {
        if (typeof SharedArrayBuffer !== "undefined" && Atomics.waitAsync) {
          const cell = Module.uewTimerCell || (Module.uewTimerCell = new Int32Array(new SharedArrayBuffer(4)));
          const w = Atomics.waitAsync(cell, 0, 0, ms);
          if (w.async) { w.value.then(fn); return; }
        }
        setTimeout(fn, ms);
      });
      if (!Module.uewFrameVis && typeof document !== "undefined" && typeof addEventListener !== "undefined") {
        Module.uewFrameVis = 1;
        addEventListener("visibilitychange", () => {
          if (document.visibilityState === "hidden" && Module.uewFramePending && Module.uewFrameGo) later(0, Module.uewFrameGo);
        });
      }
      const tok = Module.uewFrameTok = (Module.uewFrameTok | 0) + 1;
      const go = Module.uewFrameGo = () => {
        if (Module.uewFrameTok !== tok || !Module.uewFramePending) return;
        Module.uewFramePending = 0;
        Module.uewLastGo = performance.now();
        Module.uewFrameSeq = (Module.uewFrameSeq | 0) + 1;
        // the count lives in wasm memory, so threads on every core see it
        HEAP32[Module.uewFrameSeqPtr / 4] = Module.uewFrameSeq;
        const w = Module.uewIdleWake;
        if (w) { Module.uewIdleWake = null; w(); }
      };
      // timer releases keep the 60 Hz rhythm of the last released frame, so they never run ahead of a real display
      const due = Math.max(0, (Module.uewLastGo || 0) + 1000 / 60 - performance.now());
      const hidden = typeof document !== "undefined" && document.visibilityState === "hidden";
      if (hidden) later(due, go);
      else if (typeof requestAnimationFrame === "undefined") setTimeout(go, 0);
      else if (due <= 0 && !(Module.uewRafOnly = Module.uewRafOnly !== undefined ? Module.uewRafOnly : /[?&]rafonly=1/.test(location.search))) {
        // the render thread is already a whole 60 Hz interval behind: waiting for the next vsync only adds up to 16 ms
        // to a frame that is late anyway, so it goes on at the next turn of the event loop
        const ch = Module.uewGoCh || (Module.uewGoCh = new MessageChannel());
        ch.port1.onmessage = () => { if (Module.uewFrameGo) Module.uewFrameGo(); };
        ch.port2.postMessage(0);
      } else {
        // the frame runs as a task of its own right after the animation frame, not inside its callback: run there (the
        // green threads resume in its microtasks), the game's ~10 ms stretched the browser's own frame until its commit,
        // and Chrome then started one only every other vsync (Side Effects: rAF at 30 Hz with the page half idle)
        const chR = Module.uewRafCh || (Module.uewRafCh = new MessageChannel());
        chR.port1.onmessage = () => { if (Module.uewFrameGo) Module.uewFrameGo(); };
        requestAnimationFrame(() => chR.port2.postMessage(0));
        // an occluded or unfocused window may get animation frames at a few Hz while still "visible": the frame is
        // released by a timer if the browser hasn't called back 8 ms after it was due (?rafonly=1 waits for the browser only)
        if (Module.uewRafOnly === undefined) Module.uewRafOnly = /[?&]rafonly=1/.test(location.search);
        if (!Module.uewRafOnly) setTimeout(go, due + 8);
      }
    ;
  };

  
  
  
  function _uew_rf_find(path, size, mtime) {
    path >>>= 0;
    size >>>= 0;
    mtime >>>= 0;
  
  
      const f = Module.uewFiles && Module.uewFiles.lookup(UTF8ToString(path));
      if (!f) return -2;
      HEAPF64[size / 8] = f.size || 0;
      HEAPF64[mtime / 8] = f.mtime || 0;
      return f.dir ? -1 : f.id;
  ;
  }

  
  
  
  function _uew_rf_list(path) {
    path >>>= 0;
  
  
      const s = Module.uewFiles && Module.uewFiles.list(UTF8ToString(path));
      return s == null ? 0 : stringToNewUTF8(s);
  ;
  }

  
  
  function _uew_rf_read_cached(id, off, len, dst) {
    dst >>>= 0;
  
  
      return Module.uewFiles.readCached(id, off, len, dst);
  ;
  }

  
  function _uew_rf_ready(id, off, len) { return Module.uewFiles.ready(id, off, len); }

  
  function _uew_rf_start(id, off, len) { Module.uewFiles.start(id, off, len); }

  
  function _uew_vpx_available() {
      if (typeof VideoDecoder !== "function" || typeof EncodedVideoChunk !== "function") return 0;
      if (typeof location !== "undefined" && /[?&]swvideo=1/.test(location.search)) return 0;
      return Module.uewHwVideo === false ? 0 : 1;
  }

  
  function _uew_vpx_close(id) {
      const V = Module.uewVpx, s = V && V.s.get(id);
      if (!s) return;
      try { if (s.dec.state !== "closed") s.dec.close(); } catch (e) {}
      V.s.delete(id);
  }

  
  
  function _uew_vpx_decode(id, p, n, key) {
    p >>>= 0;
  
  
      const s = Module.uewVpx.s.get(id);
      if (!s || s.err) return -1;
      try {
          if (s.dec.state === "unconfigured") {
              if (!key) return -1;
              s.dec.configure({ codec: s.vp9 ? "vp09.00.10.08" : "vp8", optimizeForLatency: true, hardwareAcceleration: "prefer-hardware" });
          }
          s.dec.decode(new EncodedVideoChunk({ type: key ? "key" : "delta", timestamp: ++s.ts, data: HEAPU8.slice(p, p + n) }));
          return 0;
      } catch (e) { s.err = true; return -1; }
  ;
  }

  
  
  function _uew_vpx_info(id, out) {
    out >>>= 0;
  
  
      const s = Module.uewVpx.s.get(id), f = s && s.ready[0];
      if (!f) return 0;
      out >>>= 2;
      HEAP32[out] = f.w; HEAP32[out + 1] = f.h;
      HEAP32[out + 2] = f.matrix === "bt709" ? 2 : f.matrix === "bt470bg" ? 1 : f.matrix === "smpte170m" ? 3 : f.matrix === "smpte240m" ? 4 : f.matrix.startsWith("bt2020") ? 5 : f.matrix === "rgb" ? 7 : 0;
      HEAP32[out + 3] = f.full ? 1 : 0;
      return 1;
  ;
  }

  
  function _uew_vpx_open(vp9) {
      const V = Module.uewVpx || (Module.uewVpx = { n: 0, s: new Map() });
      const id = ++V.n, s = { vp9, ready: [], err: false, ts: 0 };
      try {
          s.dec = new VideoDecoder({
              output: f => {
                  const rect = f.visibleRect, cs = f.colorSpace || {}, fmt = f.format;
                  if (fmt !== "I420" && fmt !== "NV12") {
                      if (!V.fmtLogged) { V.fmtLogged = 1; console.log("[video] decoder gives " + fmt + " pictures; using the software decoder"); }
                      f.close(); s.err = true; return;
                  }
                  let buf;
                  try { buf = new Uint8Array(f.allocationSize({ rect })); } catch (e) { f.close(); s.err = true; return; }
                  const item = { buf, layout: null, fmt, w: rect.width, h: rect.height, matrix: cs.matrix || "", full: !!cs.fullRange };
                  s.ready.push(item);
                  f.copyTo(buf, { rect }).then(layout => { item.layout = layout; f.close(); }, () => { f.close(); s.err = true; });
              },
              error: e => { s.err = true; if (!V.errLogged) { V.errLogged = 1; console.log("[video] hardware decoder failed (" + e.message + "); using the software decoder"); } },
          });
      } catch (e) { return 0; }
      V.s.set(id, s);
      return id;
  }

  
  function _uew_vpx_poll(id) {
      const s = Module.uewVpx.s.get(id);
      if (!s || s.err) return 2;
      return s.ready.length && s.ready[0].layout ? 1 : 0;
  }

  
  
  function _uew_vpx_take(id, y, ys, u, us, v, vs) {
    y >>>= 0;
    u >>>= 0;
    v >>>= 0;
  
  
      const s = Module.uewVpx.s.get(id), f = s && s.ready.shift();
      if (!f) return;
      const L = f.layout, b = f.buf, w = f.w, h = f.h, cw = (w + 1) >> 1, ch = (h + 1) >> 1, H = HEAPU8;
      for (let r = 0; r < h; r++) H.set(b.subarray(L[0].offset + r * L[0].stride, L[0].offset + r * L[0].stride + w), y + r * ys);
      if (f.fmt === "I420") {
          for (let r = 0; r < ch; r++) {
              H.set(b.subarray(L[1].offset + r * L[1].stride, L[1].offset + r * L[1].stride + cw), u + r * us);
              H.set(b.subarray(L[2].offset + r * L[2].stride, L[2].offset + r * L[2].stride + cw), v + r * vs);
          }
      } else {
          for (let r = 0; r < ch; r++) {
              let o = L[1].offset + r * L[1].stride, du = u + r * us, dv = v + r * vs;
              for (let x = 0; x < cw; x++, o += 2) { H[du + x] = b[o]; H[dv + x] = b[o + 1]; }
          }
      }
  ;
  }

  
  var _uewg_begin_pass = function(jsonPtr) {
    jsonPtr >>>= 0;
  
  
      const g = Module.uewg;
      g.passBudget();
      g.endPass(true);
      const d = JSON.parse(UTF8ToString(jsonPtr));
      const colorAttachments = d.color.map(c => c ? { view: g.o[c.view], loadOp: "load", storeOp: "store", depthSlice: c.slice >= 0 ? c.slice : undefined } : null);
      let depthStencilAttachment, zReal = null;
      if (d.depth) {
        const z = d.depth;
        // Direct3D 11 renders with a depth buffer larger than the render targets (the area they share); WebGPU wants
        // the same size, and the whole command buffer fails otherwise (a black screen). Such a pass gets a depth buffer of
        // the targets' size of its own, kept per size and format (its contents are not the real one's)
        let zv = g.o[z.view];
        const cv = colorAttachments.find(a => a && a.view);
        if (zv && cv && cv.view.__w && zv.__w && (cv.view.__w !== zv.__w || cv.view.__h !== zv.__h)) {
          const key = `${cv.view.__w}x${cv.view.__h}:${zv.__fmt}`;
          g.zScratch = g.zScratch || new Map();
          let sv = g.zScratch.get(key);
          if (!sv) {
            const t = g.device.createTexture({ size: [cv.view.__w, cv.view.__h], format: zv.__fmt, usage: GPUTextureUsage.RENDER_ATTACHMENT });
            sv = t.createView(); sv.__w = cv.view.__w; sv.__h = cv.view.__h; sv.__fmt = zv.__fmt;
            g.zScratch.set(key, sv);
            if (!g.zScratchSaid) { g.zScratchSaid = 1; console.log(`[webgpu] a ${zv.__w}x${zv.__h} depth buffer with ${key} render targets: a depth buffer of their size stands in`); }
          }
          zReal = zv; zv = sv;
        }
        depthStencilAttachment = { view: zv };
        if (z.ro & 1) depthStencilAttachment.depthReadOnly = true;
        else Object.assign(depthStencilAttachment, { depthLoadOp: "load", depthStoreOp: "store" });
        if (z.stencil) {
          if (z.ro & 2) depthStencilAttachment.stencilReadOnly = true;
          else Object.assign(depthStencilAttachment, { stencilLoadOp: "load", stencilStoreOp: "store" });
        }
      }
      // the reopen descriptor always loads; the first opening takes over matching pending clears
      g.lastPass = { colorAttachments, depthStencilAttachment };
      let first = g.lastPass;
      if (g.pendClears.length) {
        const ca = colorAttachments.map(a => a && { ...a }), za = depthStencilAttachment && { ...depthStencilAttachment };
        for (const pc of g.pendClears) {
          for (const c of pc.color) {
            if (!c) continue;
            const k = ca.findIndex(a => a && a.view === c.view && (a.depthSlice ?? -1) === (c.slice >= 0 ? c.slice : -1));
            if (k >= 0) { ca[k].loadOp = "clear"; ca[k].clearValue = c.clear; c.view = null; }
          }
          if (pc.depth && za && (za.view === pc.depth.view || (zReal && zReal === pc.depth.view)) && !za.depthReadOnly && !(pc.depth.stencil && pc.depth.sclear !== undefined && za.stencilReadOnly)) {
            if (pc.depth.dclear !== undefined) { za.depthLoadOp = "clear"; za.depthClearValue = pc.depth.dclear; }
            if (pc.depth.sclear !== undefined && za.stencilLoadOp) { za.stencilLoadOp = "clear"; za.stencilClearValue = pc.depth.sclear; }
            if (za.view === pc.depth.view) pc.depth = null;   /* (the real one of a stand-in still gets its clear) */
          }
          pc.color = pc.color.filter(c => c && c.view);
        }
        g.pendClears = g.pendClears.filter(pc => pc.color.length || pc.depth);
        g.flushClears();
        first = { colorAttachments: ca, depthStencilAttachment: za };
      }
      g.stat.pass++;
      g.pass = g.encoder().beginRenderPass(first);
      if (g.cap) g.cap.cur = { pass: g.cap.events.length, desc: g.lastPass, draws: [] };
    ;
  };

  function _uewg_bindgroup_bin(layoutId, group, ptr, n) {
    ptr >>>= 0;
  
  
      const g = Module.uewg;
      g.stat.bg++;
      const layout = layoutId < 0 ? g.emptyLayout : g.o[layoutId].bgls[group];
      const dims = { 2: "1d", 5: "3d", 6: "cube", 7: "2d-array", 8: "2d-array", 9: "2d-array", 10: "cube-array" };
      const rets = ["float", "sint", "uint", "depth"];
      const dummies = [null, null, null, "buf", "sbuf", "stex"];
      const entries = [];
      for (let i = 0, p = ptr / 4; i < n; i++, p += 7) {
        const b = HEAP32[p], kind = HEAP32[p + 1], id = HEAP32[p + 2];
        if (kind == 0) entries.push({ binding: b, resource: g.o[id] });
        else if (kind == 1) entries.push({ binding: b, resource: { buffer: g.o[id], offset: HEAPU32[p + 3], size: HEAPU32[p + 4] } });
        else if (kind == 7) entries.push({ binding: b, resource: { buffer: g.ring, offset: HEAPU32[p + 3], size: HEAPU32[p + 4] } });   // the constant-buffer ring
        else {
          const x = g.dummy(kind == 2 ? `${dims[HEAP32[p + 5]] || "2d"}:${rets[HEAP32[p + 6]] || "float"}` : dummies[kind]);
          entries.push({ binding: b, resource: x instanceof GPUBuffer ? { buffer: x } : x });
        }
      }
      try {
        const bg = g.device.createBindGroup({ layout, entries });
        if (g.capFrame) bg.__r = entries.map((e, i) => e.resource && e.resource.__tex ? e.resource.__tex.__id : e.resource && e.resource.buffer
          ? (HEAP32[(ptr / 4) + 7 * i + 1] == 1 ? `b${HEAP32[(ptr / 4) + 7 * i + 2]}@${e.resource.offset}+${e.resource.size}` : "b") : e.resource instanceof GPUSampler ? "s" : "?");
        return g.add(bg);
      }
      catch (e) { if (g.errors++ < 40) console.log("[webgpu] bind group " + e.message); return 0; }
    ;
  }

  
  var _uewg_bindgroup_create = function(layoutId, group, jsonPtr) {
    jsonPtr >>>= 0;
  
  
      const g = Module.uewg;
      if (window.uewLogCreates > 1) console.log(`[create] bindgroup`);
      g.stat.bg++;
      const layout = layoutId < 0 ? g.emptyLayout : g.o[layoutId].bgls[group];
      const entries = JSON.parse(UTF8ToString(jsonPtr)).map(e => {
        if (e.ring) return { binding: e.b, resource: { buffer: g.ring, offset: e.off || 0, size: e.size } };
        if (e.buf !== undefined) return { binding: e.b, resource: { buffer: g.o[e.buf], offset: e.off || 0, size: e.size } };
        if (e.dummy) { const x = g.dummy(e.dummy); return { binding: e.b, resource: x instanceof GPUBuffer ? { buffer: x } : x }; }
        return { binding: e.b, resource: g.o[e.id] };
      });
      try {
        const bg = g.device.createBindGroup({ layout, entries });
        if (g.capFrame) bg.__sz = JSON.parse(UTF8ToString(jsonPtr)).filter(e => e.ring).map(e => [e.b, e.off || -1, e.size]);
        if (g.capFrame) { const js = JSON.parse(UTF8ToString(jsonPtr));
          bg.__r = entries.map((e, i) => e.resource && e.resource.__tex ? e.resource.__tex.__id : e.resource && e.resource.buffer ? (js[i].buf !== undefined ? `b${js[i].buf}@${js[i].off || 0}+${js[i].size || 0}` : "b") : e.resource instanceof GPUSampler ? "s" : "?"); }
        return g.add(bg);
      }
      catch (e) { if (g.errors++ < 40) console.log("[webgpu] bind group " + e.message); return 0; }
    ;
  };

  function _uewg_buffer_copy(src, srcOff, dst, dstOff, size) {
      const g = Module.uewg, a = g.o[src], b = g.o[dst];
      if (!a || !b) return;
      g.endPass();
      const n = Math.min(size, a.size - srcOff, b.size - dstOff) & ~3;
      if (n > 0) g.encoder().copyBufferToBuffer(a, srcOff, b, dstOff, n);
    }

  function _uewg_buffer_copy_ring(ringOff, dst, dstOff, size, ringUsed) {
      const g = Module.uewg, b = g.o[dst];
      if (!b) return;
      g.endPass();
      const n = Math.min(size, b.size - dstOff);
      if (n > 0) { g.encoder().copyBufferToBuffer(g.ring, ringOff, b, dstOff, n); g.stat.ringCopy++; }
    }

  function _uewg_buffer_create(size, usage) {
      const g = Module.uewg;
      let u = GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC;
      if (usage & 1) u |= GPUBufferUsage.VERTEX;
      if (usage & 2) u |= GPUBufferUsage.INDEX;
      if (usage & 4) u |= GPUBufferUsage.UNIFORM;
      if (usage & 8) u |= GPUBufferUsage.STORAGE;
      if (usage & 16) u |= GPUBufferUsage.INDIRECT;
      try { return g.add(g.device.createBuffer({ size: Math.max(256, (size + 255) & ~255), usage: u })); }
      catch (e) { console.log("[webgpu] buffer " + e.message); return 0; }
    }

  function _uewg_buffer_write(id, offset, ptr, size) {
    ptr >>>= 0;
  
  
      const g = Module.uewg, b = g.o[id];
      if (!b) return;
      const n = Math.min((size + 3) & ~3, b.size - offset);
      if (n > 0) {
        g.queue.writeBuffer(b, offset, HEAPU8, ptr, n);
        g.stat.write++; g.stat.writeBytes += n; g.queued(n);
        if (g.stat.by) g.stat.by.set(id, [(g.stat.by.get(id) || [0])[0] + n, b.size, offset]);
      }
    ;
  }

  
  function _uewg_clear(jsonPtr, ringUsed) {
    jsonPtr >>>= 0;
  
  
      const g = Module.uewg;
      g.endPass(true);
      const d = JSON.parse(UTF8ToString(jsonPtr));
      if (g.cap) g.capEvent({ clear: JSON.parse(JSON.stringify(d)) });   // the copy only when capturing a frame (it was most of a clear)
      for (const c of d.color) c.view = g.o[c.view];
      if (d.depth) d.depth.view = g.o[d.depth.view];
      // a later clear of the same target replaces an earlier one
      for (const pc of g.pendClears) {
        pc.color = pc.color.filter(c => !d.color.some(n => n.view === c.view && n.slice === c.slice));
        if (pc.depth && d.depth && pc.depth.view === d.depth.view && d.depth.dclear !== undefined && (d.depth.sclear !== undefined || !pc.depth.stencil)) pc.depth = null;
      }
      g.pendClears = g.pendClears.filter(pc => pc.color.length || pc.depth);
      g.pendClears.push(d);
    ;
  }

  function _uewg_clear_buffer(id, off, size) {
      const g = Module.uewg, b = g.o[id];
      if (!b) return;
      g.endPass();
      const n = Math.min(size, b.size - off) & ~3;
      if (n > 0) g.encoder().clearBuffer(b, off, n);
    }

  function _uewg_compute_pipeline_create(layoutId, cs) {
      const g = Module.uewg;
      const desc = { layout: g.o[layoutId].pl, compute: { module: g.o[cs], entryPoint: "main" } };
      if (Module.uewRecordPipe) try { Module.uewRecordPipe("c", { layout: layoutId, cs }); } catch (e) {}
      const done = p => { p.__cs = cs; p.__ps = cs; return p; };
      const hit = g.warmPipe("c", layoutId, cs, 0, () => "", done);
      if (hit) return hit;
      if (g.asyncShaders()) {
        const id = g.add(null);
        g.pendingPipes++;
        g.pending.add(id);
        g.device.createComputePipelineAsync(desc).then(p => { g.o[id] = done(p); g.pendingPipes--; g.pending.delete(id); Module.uewWake && Module.uewWake(); },
          e => { g.pendingPipes--; g.pending.delete(id); Module.uewWake && Module.uewWake(); if (g.errors++ < 40) console.log("[webgpu] compute pipeline " + e.message); });
        return id;
      }
      try { return g.add(done(g.device.createComputePipeline(desc))); }
      catch (e) { if (g.errors++ < 40) console.log("[webgpu] compute pipeline " + e.message); return 0; }
    }

  function _uewg_copy_buffer(src, soff, dst, doff, size) {
      const g = Module.uewg, s = g.o[src], d = g.o[dst];
      if (!s || !d) return;
      g.endPass();
      const n = Math.min((size + 3) & ~3, s.size - soff, d.size - doff);
      if (n > 0) g.encoder().copyBufferToBuffer(s, soff, d, doff, n);
    }

  var _uewg_copy_texture = function (src, smip, slayer, sx, sy, sz, dst, dmip, dlayer, dx, dy, dz, w, h, d) {
      const g = Module.uewg;
      g.endPass();
      const isC = t => t && (!!t.__bcFmt || /^(bc|etc2|eac|astc)/.test(t.format));
      if ((g.o[src] && g.o[src].__bcFmt) || (g.o[dst] && g.o[dst].__bcFmt)) {
        if (!!(g.o[src] && g.o[src].__bcFmt) !== !!(g.o[dst] && g.o[dst].__bcFmt)) {
          if (g.errors++ < 40) console.log("[webgpu] BC fallback: BC<->uncompressed texture copy is not supported");
          return;
        }
        if (isC(g.o[src])) { w = (w + 3) & ~3; h = (h + 3) & ~3; }
        try {
          g.encoder().copyTextureToTexture({ texture: g.o[src], mipLevel: smip, origin: [sx, sy, sz + slayer] },
            { texture: g.o[dst], mipLevel: dmip, origin: [dx, dy, dz + dlayer] }, [w, h, d]);
        } catch (e) { if (g.errors++ < 40) console.log("[webgpu] copy " + e.message); }
        return;
      }
      if (g.o[src] && g.o[dst] && isC(g.o[src]) !== isC(g.o[dst])) {
        // D3D copies between a block-compressed texture and an uncompressed one of the block's size (one texel per
        // block, e.g. RG32 <-> BC1); WebGPU only copies like formats, so the bytes go through a buffer
        const ct = isC(g.o[src]) ? g.o[src] : g.o[dst], bpu = /^(bc1|bc4)/.test(ct.format) ? 8 : 16;
        const uw = isC(g.o[src]) ? (w + 3) >> 2 : w, uh = isC(g.o[src]) ? (h + 3) >> 2 : h;
        const se = isC(g.o[src]) ? [uw * 4, uh * 4, d] : [uw, uh, d], de = isC(g.o[src]) ? [uw, uh, d] : [uw * 4, uh * 4, d];
        const bytesPerRow = (uw * bpu + 255) & ~255;
        try {
          const buf = g.device.createBuffer({ size: bytesPerRow * uh * d, usage: GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST });
          const enc = g.encoder();
          enc.copyTextureToBuffer({ texture: g.o[src], mipLevel: smip, origin: [sx, sy, sz + slayer] }, { buffer: buf, bytesPerRow, rowsPerImage: uh }, se);
          enc.copyBufferToTexture({ buffer: buf, bytesPerRow, rowsPerImage: uh }, { texture: g.o[dst], mipLevel: dmip, origin: [dx, dy, dz + dlayer] }, de);
        } catch (e) { if (g.errors++ < 40) console.log("[webgpu] copy " + e.message); }
        return;
      }
      if (isC(g.o[src])) { w = (w + 3) & ~3; h = (h + 3) & ~3; }
      try {
        g.encoder().copyTextureToTexture({ texture: g.o[src], mipLevel: smip, origin: [sx, sy, sz + slayer] },
          { texture: g.o[dst], mipLevel: dmip, origin: [dx, dy, dz + dlayer] }, [w, h, d]);
        g.capEvent({ copy: [src, smip, slayer, dst, dmip, dlayer, w, h, d] });
      } catch (e) { if (g.errors++ < 40) console.log("[webgpu] copy " + e.message); }
    };

  var _uewg_dispatch = function(p) {
    p >>>= 0;
  
   Module.uewg.guard("dispatch", () => {
      const g = Module.uewg, I = HEAP32;
      let i = p / 4;
      const pipe = g.o[I[i++]];
      const cb = I[i++], ndyn = I[i++];
      const dyn0 = i;
      i += ndyn;
      const res = I[i++], x = I[i++], y = I[i++], z = I[i++];
      if (!pipe) return;
      g.passBudget();
      g.endPass();
      const cp = g.encoder().beginComputePass();
      cp.setPipeline(pipe);
      if (g.prof && g.prof.cur) { g.prof.cur.draws++; g.prof.cur.pipes.set(I[p / 4], 1); }
      cp.setBindGroup(0, g.o[cb], HEAPU32, dyn0, ndyn);
      cp.setBindGroup(1, g.o[res]);
      if (x === -1) cp.dispatchWorkgroupsIndirect(g.o[y], z);
      else cp.dispatchWorkgroups(x, y, z);
      cp.end();
      if (g.cap) g.capEvent({ dispatch: [x, y, z], cs: pipe.__cs, res: g.o[res] && g.o[res].__r });
    }); ;
  };

  function _uewg_draw(p) {
    p >>>= 0;
  
   try {
      const g = Module.uewg;
      // a copy or dispatch since the last draw ended the pass: carry on with the same targets
      if (!g.pass && g.lastPass) { g.stat.reopen++; g.openPass(); }
      const pass = g.pass;
      if (!pass) { g.skip.nopass++; return; }
      const I = HEAP32, F = HEAPF32;
      let i = p / 4;
      const pipeId = I[i++], pipe = g.o[pipeId];
      if (!pipe) { g.skip.nopipe++; return; }
      // state already set in this pass is not set again
      let st = g.pst;
      if (!st || st.pass !== pass) {
        st = g.pst = { pass, pipe: -1, bg: new Int32Array(4).fill(-1), off: new Uint32Array(32), nd: new Int32Array(4), vb: new Int32Array(48).fill(-2),
          vp: new Float32Array(6).fill(NaN), sc: new Int32Array(4).fill(-1), sref: -1, bc: new Float32Array(4).fill(NaN), ib: new Int32Array(3).fill(-2) };
      }
      if (st.pipe !== pipeId) { pass.setPipeline(pipe); st.pipe = pipeId; }
      if (g.prof && g.prof.cur) { const c = g.prof.cur; c.draws++; c.pipes.set(pipeId, (c.pipes.get(pipeId) || 0) + 1); }
      const ngroups = I[i++];
      // a group whose object is gone would invalidate the whole frame's commands: drop just this draw
      for (let k = 0, j = i; k < ngroups; k++) {
        if (!g.o[I[j]]) {
          g.skip.nobg = (g.skip.nobg || 0) + 1;
          if ((g.nobgLogged = (g.nobgLogged || 0) + 1) <= 5) console.log(`[webgpu] draw skipped: bind group ${k} (id ${I[j]}) is missing, pipeline ${pipeId}`);
          return;
        }
        j += 2 + I[j + 1];
      }
      for (let k = 0; k < ngroups; k++) {
        const bg = I[i++], ndyn = I[i++];
        let same = st.bg[k] === bg && st.nd[k] === ndyn;
        for (let d = 0; d < ndyn && same; d++) if (st.off[k * 8 + d] !== HEAPU32[i + d]) same = false;
        if (!same) {
          // offsets straight from the heap: no array per call
          pass.setBindGroup(k, g.o[bg], HEAPU32, i, ndyn);
          st.bg[k] = bg; st.nd[k] = ndyn;
          for (let d = 0; d < ndyn && d < 8; d++) st.off[k * 8 + d] = HEAPU32[i + d];
        }
        i += ndyn;
      }
      const nvb = I[i++];
      for (let k = 0; k < nvb; k++) {
        const slot = I[i], id = I[i + 1], off = I[i + 2], o = slot * 3;
        if (st.vb[o] !== id || st.vb[o + 1] !== off) { pass.setVertexBuffer(slot, id < 0 ? g.zeroVB() : g.o[id], off); st.vb[o] = id; st.vb[o + 1] = off; }
        i += 3;
      }
      if (st.vp[0] !== F[i] || st.vp[1] !== F[i + 1] || st.vp[2] !== F[i + 2] || st.vp[3] !== F[i + 3] || st.vp[4] !== F[i + 4] || st.vp[5] !== F[i + 5]) {
        pass.setViewport(F[i], F[i + 1], F[i + 2], F[i + 3], F[i + 4], F[i + 5]);
        st.vp.set(F.subarray(i, i + 6));
      }
      i += 6;
      if (st.sc[0] !== I[i] || st.sc[1] !== I[i + 1] || st.sc[2] !== I[i + 2] || st.sc[3] !== I[i + 3]) {
        pass.setScissorRect(I[i], I[i + 1], I[i + 2], I[i + 3]);
        st.sc.set(I.subarray(i, i + 4));
      }
      i += 4;
      const sref = I[i] >>> 0;
      if (st.sref !== sref) { pass.setStencilReference(sref); st.sref = sref; }
      i++;
      if (st.bc[0] !== F[i] || st.bc[1] !== F[i + 1] || st.bc[2] !== F[i + 2] || st.bc[3] !== F[i + 3]) {
        pass.setBlendConstant([F[i], F[i + 1], F[i + 2], F[i + 3]]);
        st.bc.set(F.subarray(i, i + 4));
      }
      i += 4;
      const indexed = I[i++], count = I[i++], instances = I[i++], first = I[i++], baseVertex = I[i++], firstInstance = I[i++];
      // count -1: indirect, with the arguments buffer and offset in place of instances and first
      if (indexed) {
        if (st.ib[0] !== I[i] || st.ib[1] !== I[i + 1] || st.ib[2] !== I[i + 2]) {
          pass.setIndexBuffer(g.o[I[i]], I[i + 1] ? "uint32" : "uint16", I[i + 2]);
          st.ib.set(I.subarray(i, i + 3));
        }
        if (count === -1) pass.drawIndexedIndirect(g.o[instances], first);
        else pass.drawIndexed(count, instances, first, baseVertex, firstInstance);
        g.stat.draws++;
      } else if (count === -1) pass.drawIndirect(g.o[instances], first);
      else pass.draw(count, instances, first, firstInstance);
      if (g.cap && g.cap.cur && g.cap.cur.draws.length < 3000) {
        const pd = pipe.__d || {};
        const groups = [], cbs = {};
        for (let k = 0, j = (p / 4) + 2; k < ngroups; k++) {
          const bg = g.o[I[j]], nd = I[j + 1];
          groups.push(bg && bg.__r);
          // constant buffer contents straight from the ring (first draws of a pass only)
          if (bg && bg.__sz && (g.cap.cur.draws.length < 8 || count === window.uewCaptureBufCount)) {
            let d = 0;
            for (const [b, off, size] of bg.__sz) {
              const o = off >= 0 ? off : HEAPU32[j + 2 + d++];
              cbs[`${k}:${b}`] = Array.from(HEAPF32.subarray((g.ringPtr + o) / 4, (g.ringPtr + o + size) / 4)).map(x => +x.toPrecision(5));
            }
          }
          j += 2 + nd;
        }
        g.cap.cur.draws.push({ vs: pd.vs, ps: pd.ps, count, instances, indexed, first, baseVertex, topo: pd.primitive && pd.primitive.topology, targets: pd.targets, depth: pd.depth, buffers: pd.buffers, prim: pd.primitive, vp: Array.from(st.vp), sc: Array.from(st.sc), sref, res: groups, cbs, firstInstance, vbs: Array.from({ length: 16 }, (_, k) => [k, st.vb[k * 3], st.vb[k * 3 + 1]]).filter(v => v[1] > 0) });
        // debug: window.uewCapturePixels = [[x, y], ...] samples depth and colour target 0 there after every draw
        if (window.uewCapturePixels && g.cap.px.length < 400) {
          pass.end();
          const enc = g.encoder(), atts = [];
          const z = g.lastPass.depthStencilAttachment, zt = z && z.view.__tex;
          if (zt && zt.format === "depth32float-stencil8") atts.push(["z", zt, "depth-only", 4]);
          const c0 = g.lastPass.colorAttachments[0], ct = c0 && c0.view.__tex;
          if (ct && ct.format === "rgba16float" && ct.dimension === "2d") atts.push(["c", ct, "all", 8]);
          for (const [kind, t, aspect, bpp] of atts) {
            // depth can only be copied whole
            const bpr = (t.width * bpp + 255) & ~255;
            const buf = g.device.createBuffer({ size: bpr * t.height, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
            enc.copyTextureToBuffer({ texture: t, aspect }, { buffer: buf, bytesPerRow: bpr, rowsPerImage: t.height }, [t.width, t.height, 1]);
            g.cap.px.push({ buf, kind, bpr, bpp, w: t.width, h: t.height, pass: g.cap.cur.pass, draw: g.cap.cur.draws.length - 1, ps: pd.ps, vs: pd.vs, n: count, first });
          }
          g.pass = g.encoder().beginRenderPass(g.lastPass);
        }
        // debug: window.uewCapturePerDraw reads colour target 0 back after every draw of the frame
        const a0 = window.uewCapturePerDraw && g.lastPass.colorAttachments[0], t0 = a0 && a0.view.__tex;
        if (t0 && t0.format === "rgba16float" && t0.dimension === "2d" && g.cap.perDraw.length < 200) {
          g.pass.end();
          const w = t0.width, h = t0.height, bpr = (w * 8 + 255) & ~255;
          const buf = g.device.createBuffer({ size: bpr * h, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
          g.encoder().copyTextureToBuffer({ texture: t0 }, { buffer: buf, bytesPerRow: bpr, rowsPerImage: h }, [w, h, 1]);
          g.cap.perDraw.push({ buf, w, h, bpr, pass: g.cap.cur.pass, draw: g.cap.cur.draws.length - 1, ps: pd.ps, tex: t0.__id });
          g.pass = g.encoder().beginRenderPass(g.lastPass);
        }
      }
      g.draws++;
    } catch (e) { Module.uewg.fail("draw", e); } ;
  }

  function _uewg_expand_typed(srcId, dstId, first, n, fmt, bpe) {
      const g = Module.uewg, src = g.o[srcId], dst = g.o[dstId];
      if (!src || !dst || !n) return;
      if (!g.expand) {
        const m = g.device.createShaderModule({ code: `struct P { first: u32, n: u32, fmt: u32, bpe: u32 }
  @group(0) @binding(0) var<storage, read> src: array<u32>;
  @group(0) @binding(1) var<storage, read_write> dst: array<vec4<u32>>;
  @group(0) @binding(2) var<uniform> p: P;
  fn b8(o: u32) -> u32 { return (src[o >> 2u] >> ((o & 3u) * 8u)) & 0xFFu; }
  fn b16(o: u32) -> u32 { return b8(o) | (b8(o + 1u) << 8u); }
  fn w32(o: u32) -> u32 { return b16(o) | (b16(o + 2u) << 16u); }
  fn fb(x: f32) -> u32 { return bitcast<u32>(x); }
  fn h(o: u32) -> u32 { return fb(unpack2x16float(b16(o)).x); }
  fn un8(o: u32) -> u32 { return fb(f32(b8(o)) / 255.0); }
  fn sn8(o: u32) -> u32 { return fb(max(f32(i32(b8(o) << 24u) >> 24u) / 127.0, -1.0)); }
  fn un16(o: u32) -> u32 { return fb(f32(b16(o)) / 65535.0); }
  fn sn16(o: u32) -> u32 { return fb(max(f32(i32(b16(o) << 16u) >> 16u) / 32767.0, -1.0)); }
  fn si8(o: u32) -> u32 { return bitcast<u32>(i32(b8(o) << 24u) >> 24u); }
  fn si16(o: u32) -> u32 { return bitcast<u32>(i32(b16(o) << 16u) >> 16u); }
  fn small(v: u32, sh: u32) -> u32 { return fb(unpack2x16float(v << sh).x); }
  @compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3<u32>) {
    let i = id.x + id.y * 4194240u;
    if (i >= p.n) { return; }
    let o = (p.first + i) * p.bpe;
    var r = vec4<u32>(0u, 0u, 0u, 0x3F800000u);
    switch p.fmt {
      case 2u, 3u, 4u: { r = vec4<u32>(w32(o), w32(o + 4u), w32(o + 8u), w32(o + 12u)); }
      case 6u, 7u, 8u: { r.x = w32(o); r.y = w32(o + 4u); r.z = w32(o + 8u); }
      case 16u, 17u, 18u: { r.x = w32(o); r.y = w32(o + 4u); }
      case 10u: { r = vec4<u32>(h(o), h(o + 2u), h(o + 4u), h(o + 6u)); }
      case 34u: { r.x = h(o); r.y = h(o + 2u); }
      case 54u: { r.x = h(o); }
      case 28u, 29u: { r = vec4<u32>(un8(o), un8(o + 1u), un8(o + 2u), un8(o + 3u)); }
      case 87u: { r = vec4<u32>(un8(o + 2u), un8(o + 1u), un8(o), un8(o + 3u)); }
      case 88u: { r.x = un8(o + 2u); r.y = un8(o + 1u); r.z = un8(o); }
      case 30u: { r = vec4<u32>(b8(o), b8(o + 1u), b8(o + 2u), b8(o + 3u)); }
      case 12u: { r = vec4<u32>(b16(o), b16(o + 2u), b16(o + 4u), b16(o + 6u)); }
      case 36u: { r.x = b16(o); r.y = b16(o + 2u); }
      case 57u: { r.x = b16(o); }
      case 62u: { r.x = b8(o); }
      case 61u: { r.x = un8(o); }
      case 56u: { r.x = un16(o); }
      case 35u: { r.x = un16(o); r.y = un16(o + 2u); }
      case 11u: { r = vec4<u32>(un16(o), un16(o + 2u), un16(o + 4u), un16(o + 6u)); }
      case 31u: { r = vec4<u32>(sn8(o), sn8(o + 1u), sn8(o + 2u), sn8(o + 3u)); }
      case 51u: { r.x = sn8(o); r.y = sn8(o + 1u); }
      case 63u: { r.x = sn8(o); }
      case 13u: { r = vec4<u32>(sn16(o), sn16(o + 2u), sn16(o + 4u), sn16(o + 6u)); }
      case 37u: { r.x = sn16(o); r.y = sn16(o + 2u); }
      case 58u: { r.x = sn16(o); }
      case 49u: { r.x = un8(o); r.y = un8(o + 1u); }
      case 50u: { r.x = b8(o); r.y = b8(o + 1u); }
      case 32u: { r = vec4<u32>(si8(o), si8(o + 1u), si8(o + 2u), si8(o + 3u)); }
      case 52u: { r.x = si8(o); r.y = si8(o + 1u); }
      case 64u: { r.x = si8(o); }
      case 14u: { r = vec4<u32>(si16(o), si16(o + 2u), si16(o + 4u), si16(o + 6u)); }
      case 38u: { r.x = si16(o); r.y = si16(o + 2u); }
      case 59u: { r.x = si16(o); }
      case 24u: { let v = w32(o); r = vec4<u32>(fb(f32(v & 1023u) / 1023.0), fb(f32((v >> 10u) & 1023u) / 1023.0), fb(f32((v >> 20u) & 1023u) / 1023.0), fb(f32(v >> 30u) / 3.0)); }
      case 25u: { let v = w32(o); r = vec4<u32>(v & 1023u, (v >> 10u) & 1023u, (v >> 20u) & 1023u, v >> 30u); }
      case 26u: { let v = w32(o); r.x = small(v & 2047u, 4u); r.y = small((v >> 11u) & 2047u, 4u); r.z = small(v >> 22u, 5u); }
      default: { r.x = w32(o); }
    }
    dst[i] = r;
  }` });
        g.expand = g.device.createComputePipeline({ layout: "auto", compute: { module: m, entryPoint: "main" } });
      }
      const ub = g.device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      g.queue.writeBuffer(ub, 0, new Uint32Array([first, n, fmt, bpe]));
      const bg = g.device.createBindGroup({ layout: g.expand.getBindGroupLayout(0), entries: [
        { binding: 0, resource: { buffer: src } }, { binding: 1, resource: { buffer: dst } }, { binding: 2, resource: { buffer: ub } }] });
      g.endPass();
      const cp = g.encoder().beginComputePass();
      cp.setPipeline(g.expand);
      cp.setBindGroup(0, bg);
      const groups = Math.ceil(n / 64);
      cp.dispatchWorkgroups(Math.min(groups, 65535), Math.ceil(groups / 65535));
      cp.end();
      (g.expandTmp || (g.expandTmp = [])).push(ub);
    }

  function _uewg_flush(ringUsed) { Module.uewg.flush(ringUsed); Module.uewg.ringDone = 0; }

  var _uewg_gen_mips = function (id) { Module.uewg.guard("mips", () => {
      const g = Module.uewg, t = g.o[id];
      if (!(t instanceof GPUTexture) || t.mipLevelCount < 2 || t.dimension !== "2d" || t.__bcFmt || /^(bc|depth|stencil)|int$/.test(t.format)) return;
      g.endPass();
      if (!g.mipMod) {
        g.mipMod = g.device.createShaderModule({ code: `@group(0) @binding(0) var t: texture_2d<f32>; @group(0) @binding(1) var s: sampler;
          struct V { @builtin(position) p: vec4<f32>, @location(0) uv: vec2<f32> };
          @vertex fn vs(@builtin(vertex_index) i: u32) -> V { let uv = vec2<f32>(f32((i << 1u) & 2u), f32(i & 2u)); var o: V; o.p = vec4<f32>(uv * vec2<f32>(2.0, -2.0) + vec2<f32>(-1.0, 1.0), 0.0, 1.0); o.uv = uv; return o; }
          @fragment fn fs(v: V) -> @location(0) vec4<f32> { return textureSampleLevel(t, s, v.uv, 0.0); }` });
        g.mipSampler = g.device.createSampler({ magFilter: "linear", minFilter: "linear" });
        g.mipPipes = new Map();
      }
      let pipe = g.mipPipes.get(t.format);
      if (!pipe) {
        pipe = g.device.createRenderPipeline({ layout: "auto", vertex: { module: g.mipMod, entryPoint: "vs" }, fragment: { module: g.mipMod, entryPoint: "fs", targets: [{ format: t.format }] } });
        g.mipPipes.set(t.format, pipe);
      }
      const enc = g.encoder();
      for (let layer = 0; layer < t.depthOrArrayLayers; layer++) for (let m = 1; m < t.mipLevelCount; m++) {
        const view = (k) => t.createView({ dimension: "2d", baseMipLevel: k, mipLevelCount: 1, baseArrayLayer: layer, arrayLayerCount: 1 });
        const bg = g.device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: view(m - 1) }, { binding: 1, resource: g.mipSampler }] });
        const p = enc.beginRenderPass({ colorAttachments: [{ view: view(m), loadOp: "clear", storeOp: "store", clearValue: [0, 0, 0, 0] }] });
        p.setPipeline(pipe);
        p.setBindGroup(0, bg);
        p.draw(3);
        p.end();
      }
    }); };

  var _uewg_gs = function(p) {
    p >>>= 0;
  
   Module.uewg.guard("gs", () => {
      const g = Module.uewg, I = HEAP32, F = HEAPF32;
      let i = p / 4;
      const cpipe = g.o[I[i++]], wx = I[i++], wy = I[i++], nl = I[i++], cap = I[i++], args = g.o[I[i++]];
      const groups = () => { const r = []; for (let k = 0; k < 4; k++) { const bg = I[i++], nd = I[i++]; r.push([g.o[bg], i, nd]); i += nd; } return r; };
      const cg = groups();
      const rpipe = g.o[I[i++]];
      const rg = groups();
      const vp = [F[i], F[i + 1], F[i + 2], F[i + 3], F[i + 4], F[i + 5]]; i += 6;
      const sc = [I[i], I[i + 1], I[i + 2], I[i + 3]]; i += 4;
      const sref = I[i++] >>> 0, bc = [F[i], F[i + 1], F[i + 2], F[i + 3]]; i += 4;
      const ncol = I[i++], hasDepth = I[i++], stencil = I[i++], ro = I[i++];
      if (!cpipe || !rpipe || !args) { g.skip.nopipe++; return; }
      g.endPass();
      const enc = g.encoder();
      enc.clearBuffer(args, 0, nl * 16);
      if (!g.gsFix) {
        const m = g.device.createShaderModule({ code: `@group(0) @binding(0) var<storage, read_write> a: array<u32>; @group(0) @binding(1) var<uniform> q: vec4<u32>;
          @compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3<u32>) { let l = id.x; if (l >= q.y) { return; }
          a[l * 4u] = min(a[l * 4u], q.x); a[l * 4u + 1u] = 1u; a[l * 4u + 2u] = l * q.x; a[l * 4u + 3u] = 0u; }` });
        g.gsFix = g.device.createComputePipeline({ layout: "auto", compute: { module: m, entryPoint: "main" } });
        g.gsFixUB = new Map();
      }
      const key = cap + ":" + nl;
      let ub = g.gsFixUB.get(key);
      if (!ub) { ub = g.device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }); g.queue.writeBuffer(ub, 0, new Uint32Array([cap, nl, 0, 0])); g.gsFixUB.set(key, ub); }
      const cp = enc.beginComputePass();
      cp.setPipeline(cpipe);
      for (let k = 0; k < 4; k++) cp.setBindGroup(k, cg[k][0], HEAPU32, cg[k][1], cg[k][2]);
      cp.dispatchWorkgroups(wx, wy);
      cp.setPipeline(g.gsFix);
      cp.setBindGroup(0, g.device.createBindGroup({ layout: g.gsFix.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: args } }, { binding: 1, resource: { buffer: ub } }] }));
      cp.dispatchWorkgroups(Math.ceil(nl / 64));
      cp.end();
      for (let L = 0; L < nl; L++) {
        const colorAttachments = [];
        for (let c = 0; c < ncol; c++) { const v = I[i++], sl = I[i++]; colorAttachments.push(v ? { view: g.o[v], loadOp: "load", storeOp: "store", depthSlice: sl >= 0 ? sl : undefined } : null); }
        let depthStencilAttachment;
        if (hasDepth) {
          depthStencilAttachment = { view: g.o[I[i++]] };
          if (ro & 1) depthStencilAttachment.depthReadOnly = true; else Object.assign(depthStencilAttachment, { depthLoadOp: "load", depthStoreOp: "store" });
          if (stencil) { if (ro & 2) depthStencilAttachment.stencilReadOnly = true; else Object.assign(depthStencilAttachment, { stencilLoadOp: "load", stencilStoreOp: "store" }); }
        }
        const pass = enc.beginRenderPass({ colorAttachments, depthStencilAttachment });
        pass.setPipeline(rpipe);
        for (let k = 0; k < 4; k++) pass.setBindGroup(k, rg[k][0], HEAPU32, rg[k][1], rg[k][2]);
        pass.setViewport(vp[0], vp[1], vp[2], vp[3], vp[4], vp[5]);
        pass.setScissorRect(sc[0], sc[1], sc[2], sc[3]);
        pass.setStencilReference(sref);
        pass.setBlendConstant(bc);
        pass.drawIndirect(args, L * 16);
        pass.end();
      }
      g.capEvent({ gs: nl, cap });
      g.draws++;
    }); ;
  };

  
  function _uewg_has_feature(name) {
    name >>>= 0;
  
   return Module.uewg.features.has(UTF8ToString(name)) ? 1 : 0; ;
  }

  var _uewg_init = function(canvasW, canvasH, ringPtr, ringSize) {
    ringPtr >>>= 0;
  
  
      if (typeof Asyncify === "undefined" || !Asyncify.handleAsync)
        return UEWG.uewg_init_impl(canvasW, canvasH, ringPtr, ringSize);
      return Asyncify.handleAsync(() => UEWG.uewg_init_impl(canvasW, canvasH, ringPtr, ringSize));
    ;
  };
  _uewg_init.isAsync = true;

  
  var _uewg_layout_create = function(jsonPtr) {
    jsonPtr >>>= 0;
  
  
      const g = Module.uewg;
      const text = UTF8ToString(jsonPtr);
      const W = g.warm;
      if (W) W.noteLayout(text);
      let lay = W && W.layouts.get(text);
      if (!lay) {
        const bgls = JSON.parse(text).map(entries => entries.length ? g.device.createBindGroupLayout({ entries }) : g.emptyLayout);
        lay = { pl: g.device.createPipelineLayout({ bindGroupLayouts: bgls }), bgls, __text: text };
        if (W) W.layouts.set(text, lay);
      }
      const id = g.add(lay);
      if (Module.uewRecordLayout) try { Module.uewRecordLayout(id, text); } catch (e) {}
      return id;
    ;
  };

  function _uewg_max_dynamic_ubo() { return Module.uewg.device.limits.maxDynamicUniformBuffersPerPipelineLayout; }

  function _uewg_max_storage() { return Module.uewg.device.limits.maxStorageBuffersPerShaderStage; }

  function _uewg_pipe_ready(id) { const g = Module.uewg; return g.skipPending || !g.pending.has(id) ? 1 : 0; }

  function _uewg_present(view, ringUsed) {
      const g = Module.uewg;
      Module.uewPresents = (Module.uewPresents || 0) + 1;
      if (g.prof) g.prof.frameEnd();
      // long frames: what happened in them (new shaders and pipelines, file downloads)
      const now = performance.now(), h = g.hitch, F = Module.uewFiles || {};
      if (h.last && now - h.last > 100 && g.frames > 60 && h.logged < 300) {
        h.logged++;
        console.log(`[hitch] ${(now - h.last).toFixed(0)} ms frame: ${h.sh + h.psh} new shaders, ${h.pipe + h.ppipe} new pipelines (this frame and the one before), ${h.rb} GPU readbacks, ` +
          `${(((F.fetched || 0) - h.bytes) / 1048576).toFixed(1)} MB in ${(F.requests || 0) - h.req} downloads (${((F.fetchMs || 0) - h.fms).toFixed(0)} ms waiting)`);
      }
      h.last = now; h.psh = h.sh; h.ppipe = h.pipe; h.sh = 0; h.pipe = 0; h.rb = 0; h.bytes = F.fetched || 0; h.req = F.requests || 0; h.fms = F.fetchMs || 0;
      g.endPass();
      if (!g.blit) {
        const code = `@group(0) @binding(0) var t: texture_2d<f32>; @group(0) @binding(1) var s: sampler;
          struct V { @builtin(position) p: vec4<f32>, @location(0) uv: vec2<f32> };
          @vertex fn vs(@builtin(vertex_index) i: u32) -> V { let uv = vec2<f32>(f32((i << 1u) & 2u), f32(i & 2u)); var o: V; o.p = vec4<f32>(uv * vec2<f32>(2.0, -2.0) + vec2<f32>(-1.0, 1.0), 0.0, 1.0); o.uv = uv; return o; }
          @fragment fn fs(v: V) -> @location(0) vec4<f32> { return vec4<f32>(textureSampleLevel(t, s, v.uv, 0.0).rgb, 1.0); }`;
        const m = g.device.createShaderModule({ code });
        g.blit = g.device.createRenderPipeline({ layout: "auto", vertex: { module: m, entryPoint: "vs" }, fragment: { module: m, entryPoint: "fs", targets: [{ format: g.canvasFormat }] }, primitive: { topology: "triangle-list" } });
        g.blitSampler = g.device.createSampler({ magFilter: "linear", minFilter: "linear" });
        g.blitGroups = new Map();
      }
      const src = g.o[view];
      if (g.cap) g.capEvent({ present: view, tex: src && src.__tex && src.__tex.__id });
      if (src) {
        let bg = g.blitGroups.get(src);
        if (!bg) { bg = g.device.createBindGroup({ layout: g.blit.getBindGroupLayout(0), entries: [{ binding: 0, resource: src }, { binding: 1, resource: g.blitSampler }] }); g.blitGroups.set(src, bg); }
        const p = g.encoder().beginRenderPass({ colorAttachments: [{ view: g.ctx.getCurrentTexture().createView(), loadOp: "clear", storeOp: "store", clearValue: [0, 0, 0, 1] }] });
        p.setPipeline(g.blit);
        p.setBindGroup(0, bg);
        p.draw(3);
        p.end();
      }
      g.flush(ringUsed);
      if (g.expandTmp && g.expandTmp.length) { const tmp = g.expandTmp; g.expandTmp = []; g.queue.onSubmittedWorkDone().then(() => tmp.forEach(b => b.destroy())); }
      g.lastPass = null;
      // GPU side of the frame: how long until the queue finished it, and what it was given
      {
        const h = g.hitch, t0 = performance.now(), info = `${h.tex} textures made (${(h.texPx / 1e6).toFixed(1)} Mpx), ${(h.upBytes / 1048576).toFixed(1)} MB uploaded`;
        h.tex = 0; h.texPx = 0; h.upBytes = 0;
        g.queue.onSubmittedWorkDone().then(() => {
          const ms = performance.now() - t0;
          if (ms > 150 && (h.gpuLogged = (h.gpuLogged || 0) + 1) < 100) console.log(`[hitch] GPU took ${ms.toFixed(0)} ms for a frame: ${info}`);
        });
      }
      g.frames++;
      if (g.capFrame && window.uewCaptureFrame) g.capFrame = window.uewCaptureFrame | 0;
      if (g.cap && g.frames === g.capFrame) { const c = g.cap; g.cap = null; g.capFinish(c); }
      if (g.capFrame && g.frames === g.capFrame - 1) g.cap = { events: [], reads: [], cur: null, perDraw: [], px: [] };
      if (g.frames === 1 || g.frames % 600 === 0) {
        const s = g.skip;
        console.log(`[webgpu] frame ${g.frames} (${g.draws} draws so far; skipped: ${s.nopass} no pass, ${s.nopipe} no pipeline, ${s.threw} threw${s.last ? " — " + s.last : ""})`);
        g.skip = { nopass: 0, nopipe: 0, threw: 0, last: "" };
        const top = [...g.errKinds].sort((a, b) => b[1] - a[1]).slice(0, 6);
        for (const [k, n] of top) console.log(`[webgpu]   ${n} x ${k}`);
        g.errKinds.clear();
        const st = g.stat, f = g.frames === 1 ? 1 : 600;
        if (Module.uewgStats || (typeof window != "undefined" && window.uewStats))
          if (st.by) console.log("[webgpu] biggest writers (id: bytes/frame, buffer size, last offset): " + [...st.by].sort((a, b) => b[1][0] - a[1][0]).slice(0, 5).map(([k, v]) => `${k}: ${(v[0] / f / 1024).toFixed(0)} KiB of ${(v[1] / 1024).toFixed(0)} KiB @${v[2]}`).join(", "));
          console.log(`[webgpu] per frame: ${(st.pass / f).toFixed(1)} passes (${(st.reopen / f).toFixed(1)} reopened), ${(st.write / f).toFixed(1)} buffer writes (${(st.writeBytes / f / 1024).toFixed(0)} KiB), ${(st.ringCopy / f).toFixed(1)} ring copies, ${(st.texWrite / f).toFixed(1)} texture uploads, ${(st.bg / f).toFixed(1)} bind groups made, ${(st.draws / f).toFixed(0)} draws`);
        g.stat = { pass: 0, reopen: 0, write: 0, writeBytes: 0, ringCopy: 0, texWrite: 0, bg: 0, draws: 0, by: (Module.uewgStats || (typeof window != "undefined" && window.uewStats)) ? new Map() : null };
      }
    }

  function _uewg_readback_discard(n) {
      const g = Module.uewg, t = g.rb && g.rb.get(n);
      if (!t) return;
      g.rb.delete(n);
      t.discarded = true;
      t.tmp.destroy();
    }

  function _uewg_readback_done(n) { const t = Module.uewg.rb && Module.uewg.rb.get(n); return !t || t.done ? 1 : 0; }

  function _uewg_readback_finish(n) {
      const g = Module.uewg, t = g.rb && g.rb.get(n);
      if (!t) return;
      g.rb.delete(n);
      if (t.ok) {
        const data = new Uint8Array(t.tmp.getMappedRange());
        if (!t.kind) HEAPU8.set(data.subarray(0, t.w), t.ptr);
        else for (let z = 0; z < t.d; z++) for (let y = 0; y < t.rows; y++)
          HEAPU8.set(data.subarray((z * t.rows + y) * t.bpr, (z * t.rows + y) * t.bpr + Math.min(t.rowbytes, t.pitch)), t.ptr + z * t.slice + y * t.pitch);
        t.tmp.unmap();
      }
      t.tmp.destroy();
    }

  function _uewg_readback_latest(kind, id, mip, layer, w, h, d, ptr, pitch, slice, rowbytes, rows) {
    ptr >>>= 0;
  
  
      const g = Module.uewg, src = g.o[id];
      if (!src || (typeof location !== "undefined" && /[?&]syncreadback=1/.test(location.search))) return 0;
      g.rbl = g.rbl || new Map();
      const k = id + ":" + mip + ":" + layer;
      let e = g.rbl.get(k);
      if (!e) { e = { busy: false, data: null }; g.rbl.set(k, e); }
      let got = 0;
      if (e.data) {
        const bpr = kind ? (rowbytes + 255) & ~255 : 0;
        if (!kind) HEAPU8.set(e.data.subarray(0, w), ptr);
        else for (let z = 0; z < d; z++) for (let y = 0; y < rows; y++)
          HEAPU8.set(e.data.subarray((z * rows + y) * bpr, (z * rows + y) * bpr + Math.min(rowbytes, pitch)), ptr + z * slice + y * pitch);
        got = 1;
      }
      if (!e.busy) {
        g.flush(0);
        const bpr = kind ? (rowbytes + 255) & ~255 : 0, size = kind ? bpr * rows * d : (w + 3) & ~3;
        const tmp = g.device.createBuffer({ size: Math.max(4, size), usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
        const enc = g.device.createCommandEncoder();
        try {
          if (kind) enc.copyTextureToBuffer({ texture: src, mipLevel: mip, origin: [0, 0, layer] }, { buffer: tmp, bytesPerRow: bpr, rowsPerImage: rows }, [w, h, d]);
          else enc.copyBufferToBuffer(src, 0, tmp, 0, Math.min(size, src.size));
          g.queue.submit([enc.finish()]);
        } catch (err) { tmp.destroy(); return got; }
        e.busy = true;
        tmp.mapAsync(GPUMapMode.READ).then(() => { e.data = new Uint8Array(tmp.getMappedRange()).slice(); tmp.unmap(); tmp.destroy(); e.busy = false; },
          () => { tmp.destroy(); e.busy = false; });
      }
      return got;
    ;
  }

  function _uewg_readback_start(kind, id, mip, layer, w, h, d, ptr, pitch, slice, rowbytes, rows) {
    ptr >>>= 0;
  
  
      const g = Module.uewg, src = g.o[id];
      if (!src) return 0;
      g.flush(0);
      const bpr = kind ? (rowbytes + 255) & ~255 : 0, size = kind ? bpr * rows * d : (w + 3) & ~3;
      const tmp = g.device.createBuffer({ size: Math.max(4, size), usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
      const enc = g.device.createCommandEncoder();
      try {
        if (kind) enc.copyTextureToBuffer({ texture: src, mipLevel: mip, origin: [0, 0, layer] }, { buffer: tmp, bytesPerRow: bpr, rowsPerImage: rows }, [w, h, d]);
        else enc.copyBufferToBuffer(src, 0, tmp, 0, Math.min(size, src.size));
        g.queue.submit([enc.finish()]);
      } catch (e) { if (g.errors++ < 40) console.log("[webgpu] readback " + e.message); tmp.destroy(); return 0; }
      g.hitch.rb++;
      const t = { kind, w, d, rows, bpr, rowbytes, ptr: ptr, pitch, slice, tmp, done: false, ok: false };
      const t0 = performance.now();
      tmp.mapAsync(GPUMapMode.READ).then(() => {
        t.ok = true; t.done = true;
        Module.uewWake && Module.uewWake();
        const ms = performance.now() - t0;
        if (ms > 50 && (g.rbSlow = (g.rbSlow || 0) + 1) < 60)
          console.log(`[readback] ${kind ? "texture" : "buffer"} ${w}x${h}x${d} (${size} bytes, ${src.format || ""}) took ${ms.toFixed(0)} ms`);
      },
        e => { if (!t.discarded && g.errors++ < 40) console.log("[webgpu] readback " + e.message); t.done = true; });
      g.rb = g.rb || new Map();
      g.rbN = (g.rbN || 0) + 1;
      g.rb.set(g.rbN, t);
      return g.rbN;
    ;
  }

  function _uewg_release(id) {
      const g = Module.uewg, x = g.o[id];
      if (!x) return;
      if (x instanceof GPUBuffer || x instanceof GPUTexture) x.destroy();
      g.o[id] = null;
      if (g.pst) g.pst.pass = null;
      g.free.push(id);
    }

  
  function _uewg_render_pipeline_create(jsonPtr) {
    jsonPtr >>>= 0;
  
  
      const g = Module.uewg;
      const d = JSON.parse(UTF8ToString(jsonPtr));
      if (Module.uewgDebug) console.log("[webgpu] pipeline " + UTF8ToString(jsonPtr));
      g.hitch.pipe++;
      if (window.uewLogCreates) console.log(`[create] pipeline vs ${d.vs} ps ${d.ps}`);
      const desc = {
        layout: g.o[d.layout].pl,
        vertex: { module: g.o[d.vs], entryPoint: "main", buffers: d.buffers },
        fragment: d.ps ? { module: g.o[d.ps], entryPoint: "main", targets: d.targets } : undefined,
        primitive: d.primitive,
        depthStencil: d.depth,
        multisample: { mask: d.sampleMask >>> 0 },
      };
      if (Module.uewRecordPipe) try { Module.uewRecordPipe("r", d); } catch (e) {}
      const done = p => { if (g.capFrame) p.__d = d; p.__vs = d.vs; p.__ps = d.ps; return p; };
      const hit = g.warmPipe("r", d.layout, d.vs, d.ps, () => { const r = Object.assign({}, d); delete r.layout; delete r.vs; delete r.ps; return JSON.stringify(r); }, done);
      if (hit) return hit;
      if (g.asyncShaders()) {
        // compiled on the browser's worker threads; draws that need it are skipped until it is ready
        const id = g.add(null);
        g.pendingPipes++;
        g.pending.add(id);
        g.device.createRenderPipelineAsync(desc).then(p => { g.o[id] = done(p); g.pendingPipes--; g.pending.delete(id); Module.uewWake && Module.uewWake(); },
          e => { g.pendingPipes--; g.pending.delete(id); Module.uewWake && Module.uewWake(); if (g.errors++ < 40) console.log("[webgpu] pipeline " + e.message); });
        return id;
      }
      try { return g.add(done(g.device.createRenderPipeline(desc))); }
      catch (e) { if (g.errors++ < 40) console.log("[webgpu] pipeline " + e.message); return 0; }
    ;
  }

  function _uewg_retire(id) {
      const g = Module.uewg, x = g.o[id];
      if (!x) return;
      if (x instanceof GPUBuffer || x instanceof GPUTexture) x.destroy();
      g.o[id] = null;
      if (g.pst) g.pst.pass = null;
      if (g.rbl && g.rbl.size) for (const k of g.rbl.keys()) if (k.startsWith(id + ":")) g.rbl.delete(k);
    }

  function _uewg_ring_reset() { Module.uewg.ringDone = 0; }

  function _uewg_ring_used_at(p) {
    p >>>= 0;
  
   Module.uewRingUsedPtr = p; ;
  }

  
  function _uewg_sampler_create(jsonPtr) {
    jsonPtr >>>= 0;
  
  
      const g = Module.uewg;
      return g.add(g.device.createSampler(JSON.parse(UTF8ToString(jsonPtr))));
    ;
  }

  
  function _uewg_shader_create(srcPtr) {
    srcPtr >>>= 0;
  
  
      const g = Module.uewg;
      let code = UTF8ToString(srcPtr);
      // debug: window.uewShaderPatch(code) may return a replacement source
      if (window.uewShaderPatch) code = window.uewShaderPatch(code) || code;
      g.hitch.sh++;
      if (window.uewLogCreates) console.log(`[create] shader ${code.length} chars`);
      const W = g.warm;
      let m = W && W.shaders.get(code);
      if (W) W.noteShader(code);
      if (!m) {
        m = g.device.createShaderModule({ code });
        m.__code = code;
        if (W) W.shaders.set(code, m);
        m.getCompilationInfo().then(info => {
          for (const x of info.messages) if (x.type === "error" && g.errors++ < 40) console.log(`[webgpu] shader ${x.lineNum}:${x.linePos} ${x.message}`);
        });
      }
      if (Module.uewgDebug) console.log("[webgpu] shader " + code);
      const id = g.add(m);
      // the page may keep what the game compiles (Module.uewRecordShader/Layout/Pipe) to compile it ahead next time
      if (Module.uewRecordShader) try { Module.uewRecordShader(id, code); } catch (e) {}
      if (g.capFrame) g.capShaders[id] = code;
      if (g.prof) g.prof.shaders.set(id, code);
      return id;
    ;
  }

  function _uewg_submit(ringUsed) { Module.uewg.flush(ringUsed); }

  function _uewg_texture_copy_ring(ringOff, id, mip, x, y, z, w, h, d, bpr, rows) {
      const g = Module.uewg, t = g.o[id];
      if (!t) return;
      if (t.__bcInfo) {
        w = (w + 3) & ~3; h = (h + 3) & ~3;
        g.endPass();
        g.stat.texWrite++; g.hitch.upBytes += bpr * rows * d;
        UEWG.__bcWrite(g, t, mip, x, y, z, w, h, d, HEAPU8, g.ringPtr + ringOff, bpr, rows, true);
        return;
      }
      if (/^(bc|etc2|eac|astc)/.test(t.format)) { w = (w + 3) & ~3; h = (h + 3) & ~3; }
      g.endPass();
      g.stat.texWrite++;
      try { g.encoder().copyBufferToTexture({ buffer: g.ring, offset: ringOff, bytesPerRow: bpr, rowsPerImage: rows }, { texture: t, mipLevel: mip, origin: [x, y, z] }, [w, h, d]); }
      catch (e) { if (g.errors++ < 40) console.log("[webgpu] ring upload " + e.message); }
    }

  
  function _uewg_texture_create(jsonPtr) {
    jsonPtr >>>= 0;
  
  
      const g = Module.uewg;
      const d = JSON.parse(UTF8ToString(jsonPtr));
      let usage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC;
      if (d.rt) usage |= GPUTextureUsage.RENDER_ATTACHMENT;
      if (d.uav) usage |= GPUTextureUsage.STORAGE_BINDING;
      let fmt = d.format, viewFormats = d.viewFormats || [], info = null;
      if (!g.features.has("texture-compression-bc") && /^bc/.test(fmt)) {
        info = UEWG.__bcInfo(fmt);
        if (!info) { console.log("[webgpu] BC fallback: unsupported format " + fmt); return 0; }
        viewFormats = viewFormats.map(v => { const x = UEWG.__bcInfo(v); return x ? x.map : v; });
        fmt = info.map;
      }
      try {
        const t = g.device.createTexture({ size: [d.w, d.h, d.d], mipLevelCount: d.mips, format: fmt, dimension: d.dim, usage, viewFormats });
        if (info) { t.__bcInfo = info; t.__bcFmt = d.format; }
        g.hitch.tex++; g.hitch.texPx += d.w * d.h * d.d;
        const id = g.add(t);
        if (g.capFrame) t.__id = id;
        return id;
      } catch (e) { console.log("[webgpu] texture " + fmt + ": " + e.message); return 0; }
    ;
  }

  function _uewg_texture_write(id, mip, x, y, z, w, h, d, ptr, bpr, rows, size) {
    ptr >>>= 0;
  
  
      const g = Module.uewg, t = g.o[id];
      if (!t) return;
      if (t.__bcInfo) {
        w = (w + 3) & ~3; h = (h + 3) & ~3;
        g.stat.texWrite++; g.hitch.upBytes += bpr * rows * d;
        UEWG.__bcWrite(g, t, mip, x, y, z, w, h, d, HEAPU8, ptr, bpr, rows, false);
        return;
      }
      // compressed uploads cover whole blocks, even for mips smaller than one
      if (/^(bc|etc2|eac|astc)/.test(t.format)) { w = (w + 3) & ~3; h = (h + 3) & ~3; }
      g.stat.texWrite++;
      g.hitch.upBytes += bpr * rows * d;
      try { g.queue.writeTexture({ texture: t, mipLevel: mip, origin: [x, y, z] }, HEAPU8, { offset: ptr, bytesPerRow: bpr, rowsPerImage: rows }, [w, h, d]); g.queued(bpr * rows * d); }
      catch (e) { if (g.errors++ < 40) console.log("[webgpu] upload " + e.message); }
    ;
  }

  var _uewg_timestamp = function () {
      const g = Module.uewg;
      const t = g.tsNext = (g.tsNext || 0) + 1;
      (g.ts || (g.ts = new Map())).set(t, -1);
      g.queue.onSubmittedWorkDone().then(() => { g.ts.set(t, performance.now()); Module.uewWake && Module.uewWake(); }, () => g.ts.set(t, performance.now()));
      if (g.ts.size > 4096) for (const k of g.ts.keys()) { if (g.ts.size <= 2048) break; g.ts.delete(k); }
      return t;
    };

  function _uewg_timestamp_get(t, out) {
    out >>>= 0;
  
  
      const g = Module.uewg, v = g.ts ? g.ts.get(t) : undefined;
      if (v === undefined) { HEAPF64[out / 8] = performance.now(); return 1; }
      if (v < 0) return 0;
      HEAPF64[out / 8] = v;
      return 1;
    ;
  }

  
  function _uewg_view_create(jsonPtr) {
    jsonPtr >>>= 0;
  
  
      const g = Module.uewg;
      const d = JSON.parse(UTF8ToString(jsonPtr));
      const t = g.o[d.tex];
      if (!t) return 0;
      const desc = { dimension: d.dim, baseMipLevel: d.mip, mipLevelCount: d.mips, baseArrayLayer: d.layer, arrayLayerCount: d.layers, aspect: d.aspect };
      if (d.format) desc.format = t.__bcInfo ? (UEWG.__bcInfo(d.format) || { map: d.format }).map : d.format;
      if (d.swizzle && g.features.has("texture-component-swizzle")) desc.swizzle = d.swizzle;
      try {
        const v = t.createView(desc);
        if (g.capFrame) { v.__tex = t; v.__mip = d.mip; v.__layer = d.layer; }
        v.__w = Math.max(1, t.width >> (d.mip || 0)); v.__h = Math.max(1, t.height >> (d.mip || 0)); v.__fmt = desc.format || t.format;
        return g.add(v);
      } catch (e) { if (g.errors++ < 40) console.log("[webgpu] view " + e.message); return 0; }
    ;
  }

  
  function _web_canvas_h() { const c = Module.canvas || (typeof document !== "undefined" && document.getElementById("canvas")); return c ? c.height : 720; }

  
  function _web_canvas_w() { const c = Module.canvas || (typeof document !== "undefined" && document.getElementById("canvas")); return c ? c.width : 1280; }

  
  function _web_input_init() {
      if (Module.uewInput) return;
      const q = Module.uewInput = [];
      const canvas = Module.canvas || (typeof document !== "undefined" && document.getElementById("canvas"));
      if (!canvas) return;
      const codes = { Escape: 0x1B, Tab: 0x09, Enter: 0x0D, Space: 0x20, Backspace: 0x08, ShiftLeft: 0xA0, ShiftRight: 0xA1,
          ControlLeft: 0xA2, ControlRight: 0xA3, AltLeft: 0xA4, AltRight: 0xA5, CapsLock: 0x14, ArrowLeft: 0x25, ArrowUp: 0x26,
          ArrowRight: 0x27, ArrowDown: 0x28, Insert: 0x2D, Delete: 0x2E, Home: 0x24, End: 0x23, PageUp: 0x21, PageDown: 0x22,
          Backquote: 0xC0, Minus: 0xBD, Equal: 0xBB, BracketLeft: 0xDB, BracketRight: 0xDD, Backslash: 0xDC, Semicolon: 0xBA,
          Quote: 0xDE, Comma: 0xBC, Period: 0xBE, Slash: 0xBF };
      const vk = (e) => {
          if (codes[e.code]) return codes[e.code];
          if (/^Key[A-Z]$/.test(e.code)) return e.code.charCodeAt(3);
          if (/^Digit[0-9]$/.test(e.code)) return e.code.charCodeAt(5);
          if (/^F([1-9]|1[0-2])$/.test(e.code)) return 0x6F + parseInt(e.code.slice(1));
          if (/^Numpad[0-9]$/.test(e.code)) return 0x60 + parseInt(e.code.slice(6));
          return 0;
      };
      const generic = (k) => k === 0xA0 || k === 0xA1 ? 0x10 : k === 0xA2 || k === 0xA3 ? 0x11 : k === 0xA4 || k === 0xA5 ? 0x12 : 0;
      const key = (down) => (e) => {
          const k = vk(e);
          if (!k) return;
          e.preventDefault();
          const g = generic(k);
          if (g) q.push([down ? 1 : 2, g, 0, 0, 0]);
          q.push([down ? 1 : 2, k, 0, 0, 0]);
          if (down && e.key.length === 1) q.push([3, e.key.codePointAt(0), 0, 0, 0]);
      };
      window.addEventListener("keydown", key(true));
      window.addEventListener("keyup", key(false));
      const pos = (e) => {
          const r = canvas.getBoundingClientRect();
          return [Math.round((e.clientX - r.left) * canvas.width / r.width), Math.round((e.clientY - r.top) * canvas.height / r.height)];
      };
      canvas.addEventListener("mousemove", (e) => { const [x, y] = pos(e); q.push([4, x, y, e.movementX | 0, e.movementY | 0]); });
      const btn = [0, 2, 1, 3, 4];
      // a press carries no position in the messages it becomes, so the pointer goes there first: a tap, or a click with
      // no movement before it, landed wherever the last movement left the pointer
      const at = (e) => { if (e.target === canvas) { const [x, y] = pos(e); q.push([4, x, y, 0, 0]); } };
      canvas.addEventListener("mousedown", (e) => { e.preventDefault(); at(e); q.push([5, btn[e.button] ?? 0, 1, 0, 0]); });
      window.addEventListener("mouseup", (e) => { at(e); q.push([5, btn[e.button] ?? 0, 0, 0, 0]); });
      canvas.addEventListener("wheel", (e) => { e.preventDefault(); q.push([6, e.deltaY < 0 ? 1 : -1, 0, 0, 0]); }, { passive: false });
      canvas.addEventListener("contextmenu", (e) => e.preventDefault());
      // touch (iPad, phones): the first finger is the left mouse button; preventDefault also stops page scrolling,
      // pinch-zoom and the browser's own emulated mouse events (which would otherwise arrive as a second press)
      const tpos = (t) => {
          const r = canvas.getBoundingClientRect();
          return [Math.round((t.clientX - r.left) * canvas.width / r.width), Math.round((t.clientY - r.top) * canvas.height / r.height)];
      };
      const touch = { id: -1, x: 0, y: 0 };
      canvas.addEventListener("touchstart", (e) => {
          e.preventDefault();
          if (touch.id >= 0) return;
          const t = e.changedTouches[0];
          if (!t) return;
          touch.id = t.identifier; touch.x = t.clientX; touch.y = t.clientY;
          const [x, y] = tpos(t);
          q.push([4, x, y, 0, 0]); q.push([5, 0, 1, 0, 0]);
      }, { passive: false });
      canvas.addEventListener("touchmove", (e) => {
          e.preventDefault();
          for (const t of e.changedTouches) {
              if (t.identifier !== touch.id) continue;
              const dx = Math.round(t.clientX - touch.x), dy = Math.round(t.clientY - touch.y);
              touch.x = t.clientX; touch.y = t.clientY;
              const [x, y] = tpos(t);
              q.push([4, x, y, dx, dy]);
          }
      }, { passive: false });
      const touchEnd = (e) => {
          e.preventDefault();
          for (const t of e.changedTouches) {
              if (t.identifier !== touch.id) continue;
              touch.id = -1;
              const [x, y] = tpos(t);
              q.push([4, x, y, 0, 0]); q.push([5, 0, 0, 0, 0]);
          }
      };
      canvas.addEventListener("touchend", touchEnd, { passive: false });
      canvas.addEventListener("touchcancel", touchEnd, { passive: false });
      window.addEventListener("focus", () => q.push([8, 1, 0, 0, 0]));
      window.addEventListener("blur", () => q.push([8, 0, 0, 0, 0]));
      // the render size is fixed by the page unless it opts into following the window
      if (Module.uewAutoSize) new ResizeObserver(() => {
          const w = Math.max(1, Math.round(canvas.clientWidth * devicePixelRatio)), h = Math.max(1, Math.round(canvas.clientHeight * devicePixelRatio));
          if (w !== canvas.width || h !== canvas.height) { canvas.width = w; canvas.height = h; q.push([7, w, h, 0, 0]); }
      }).observe(canvas);
  }

  
  
  function _web_next_event(out) {
    out >>>= 0;
  
  
      const q = Module.uewInput;
      if (!q || !q.length) return 0;
      const e = q.shift();
      for (let i = 0; i < 5; i++) HEAP32[(out / 4) + i] = e[i];
      return 1;
  ;
  }

  
  
  function _web_trace_filter() {
  
  
      const s = (typeof window !== "undefined" && window.uewTraceOnly) || "";
      return stringToNewUTF8(s ? "," + s + "," : "");
  ;
  }



  
  
  var stackAlloc = (sz) => __emscripten_stack_alloc(sz);
  var stringToUTF8OnStack = (str) => {
      var size = lengthBytesUTF8(str) + 1;
      var ret = stackAlloc(size);
      stringToUTF8(str, ret, size);
      return ret;
    };






  var FS_createPath = FS.createPath;



  var FS_unlink = (path) => FS.unlink(path);

  var FS_createLazyFile = FS.createLazyFile;

  var FS_createDevice = FS.createDevice;

  FS.createPreloadedFile = FS_createPreloadedFile;
  FS.staticInit();
  // Set module methods based on EXPORTED_RUNTIME_METHODS
  Module['FS_createPath'] = FS.createPath;
  Module['FS_createDataFile'] = FS.createDataFile;
  Module['FS_createPreloadedFile'] = FS.createPreloadedFile;
  Module['FS_unlink'] = FS.unlink;
  Module['FS_createLazyFile'] = FS.createLazyFile;
  Module['FS_createDevice'] = FS.createDevice;
  ;

      // This error may happen quite a bit. To avoid overhead we reuse it (and
      // suffer a lack of stack info).
      MEMFS.doesNotExistError = new FS.ErrnoError(44);
      /** @suppress {checkTypes} */
      MEMFS.doesNotExistError.stack = '<generic error, no stack>';
      ;
for (let i = 0; i < 32; ++i) tempFixedLengthArray.push(new Array(i));;
var miniTempWebGLIntBuffersStorage = new Int32Array(288);
  // Create GL_POOL_TEMP_BUFFERS_SIZE+1 temporary buffers, for uploads of size 0 through GL_POOL_TEMP_BUFFERS_SIZE inclusive
  for (/**@suppress{duplicate}*/var i = 0; i <= 288; ++i) {
    miniTempWebGLIntBuffers[i] = miniTempWebGLIntBuffersStorage.subarray(0, i);
  };
if (typeof process == 'object' && process.on) process.on('unhandledRejection', e => { if (e == 'unwind' || (e && e.name == 'ExitStatus')) return; throw e; });if (typeof addEventListener == 'function') addEventListener('unhandledrejection', e => { if (e.reason == 'unwind' || (e.reason && e.reason.name == 'ExitStatus')) e.preventDefault(); });if (typeof ENVIRONMENT_IS_PTHREAD != 'undefined' && ENVIRONMENT_IS_PTHREAD && typeof self != 'undefined' && typeof self.addEventListener == 'function') self.addEventListener('error', e => { if (e.error && e.error.stack) err('[worker crash] ' + e.error.stack); });;
// End JS library code

// include: postlibrary.js
// This file is included after the automatically-generated JS library code
// but before the wasm module is created.

{

  // Begin ATMODULES hooks
  if (Module['noExitRuntime']) noExitRuntime = Module['noExitRuntime'];
if (Module['preloadPlugins']) preloadPlugins = Module['preloadPlugins'];
if (Module['print']) out = Module['print'];
if (Module['printErr']) err = Module['printErr'];
if (Module['wasmBinary']) wasmBinary = Module['wasmBinary'];
  // End ATMODULES hooks

  if (Module['arguments']) arguments_ = Module['arguments'];
  if (Module['thisProgram']) thisProgram = Module['thisProgram'];

}

// Begin runtime exports
  Module['addRunDependency'] = addRunDependency;
  Module['removeRunDependency'] = removeRunDependency;
  Module['FS_createPreloadedFile'] = FS_createPreloadedFile;
  Module['FS_unlink'] = FS_unlink;
  Module['FS_createPath'] = FS_createPath;
  Module['FS_createDevice'] = FS_createDevice;
  Module['FS_createDataFile'] = FS_createDataFile;
  Module['FS_createLazyFile'] = FS_createLazyFile;
  // End runtime exports
  // Begin JS library exports
  // End JS library exports

// end include: postlibrary.js

function __asyncjs__uew_js_sleep(ms) { return Asyncify.handleAsync(async () => { await new Promise(r => setTimeout(r, ms)); }); }
function __asyncjs__uew_js_yield() { return Asyncify.handleAsync(async () => { await new Promise(r => { if (typeof setImmediate === "function") { setImmediate(r); return; } const ch = Module.uewYieldCh || (Module.uewYieldCh = new MessageChannel()); ch.port1.onmessage = () => r(); ch.port2.postMessage(0); }); }); }
function __asyncjs__uew_js_idle(ms,wake) { return Asyncify.handleAsync(async () => { await new Promise(r => { let done = false; const fin = () => { if (!done) { done = true; Module.uewIdleWake = null; r(); } }; if (wake && typeof SharedArrayBuffer != "undefined" && HEAP32.buffer instanceof SharedArrayBuffer) { const wi = Number(wake) / 4; const w = Atomics.waitAsync(HEAP32, wi, Atomics.load(HEAP32, wi), ms); if (w.async) w.value.then(fin); } Module.uewIdleWake = fin; if (ms < 3) { if (typeof setImmediate === "function") { setImmediate(fin); return; } const ch = Module.uewIdleCh || (Module.uewIdleCh = new MessageChannel()); ch.port1.onmessage = () => fin(); ch.port2.postMessage(0); } else setTimeout(fin, ms - 1); }); }); }
function __asyncjs__uew_rf_read(id,off,len,dst) { return Asyncify.handleAsync(async () => { return await Module.uewFiles.read(id, off, len, Number(dst)); }); }
function __asyncjs__host_frame_yield() { return Asyncify.handleAsync(async () => { await new Promise(r => (typeof requestAnimationFrame !== "undefined" ? requestAnimationFrame : setTimeout)(r)); }); }
var wasmImports = {
  /** @export */
  __asyncjs__uew_js_idle,
  /** @export */
  __asyncjs__uew_js_sleep,
  /** @export */
  __asyncjs__uew_js_yield,
  /** @export */
  __asyncjs__uew_rf_read,
  /** @export */
  __syscall_fcntl64: ___syscall_fcntl64,
  /** @export */
  __syscall_fstat64: ___syscall_fstat64,
  /** @export */
  __syscall_ftruncate64: ___syscall_ftruncate64,
  /** @export */
  __syscall_getdents64: ___syscall_getdents64,
  /** @export */
  __syscall_ioctl: ___syscall_ioctl,
  /** @export */
  __syscall_lstat64: ___syscall_lstat64,
  /** @export */
  __syscall_mkdirat: ___syscall_mkdirat,
  /** @export */
  __syscall_newfstatat: ___syscall_newfstatat,
  /** @export */
  __syscall_openat: ___syscall_openat,
  /** @export */
  __syscall_renameat: ___syscall_renameat,
  /** @export */
  __syscall_rmdir: ___syscall_rmdir,
  /** @export */
  __syscall_stat64: ___syscall_stat64,
  /** @export */
  __syscall_unlinkat: ___syscall_unlinkat,
  /** @export */
  _abort_js: __abort_js,
  /** @export */
  _emscripten_throw_longjmp: __emscripten_throw_longjmp,
  /** @export */
  _gmtime_js: __gmtime_js,
  /** @export */
  _timegm_js: __timegm_js,
  /** @export */
  _tzset_js: __tzset_js,
  /** @export */
  clock_time_get: _clock_time_get,
  /** @export */
  emscripten_date_now: _emscripten_date_now,
  /** @export */
  emscripten_fiber_swap: _emscripten_fiber_swap,
  /** @export */
  emscripten_get_callstack: _emscripten_get_callstack,
  /** @export */
  emscripten_get_canvas_element_size: _emscripten_get_canvas_element_size,
  /** @export */
  emscripten_get_now: _emscripten_get_now,
  /** @export */
  emscripten_resize_heap: _emscripten_resize_heap,
  /** @export */
  emscripten_webgl_create_context: _emscripten_webgl_create_context,
  /** @export */
  emscripten_webgl_enable_extension: _emscripten_webgl_enable_extension,
  /** @export */
  emscripten_webgl_make_context_current: _emscripten_webgl_make_context_current,
  /** @export */
  environ_get: _environ_get,
  /** @export */
  environ_sizes_get: _environ_sizes_get,
  /** @export */
  exit: _exit,
  /** @export */
  fd_close: _fd_close,
  /** @export */
  fd_read: _fd_read,
  /** @export */
  fd_seek: _fd_seek,
  /** @export */
  fd_write: _fd_write,
  /** @export */
  glActiveTexture: _glActiveTexture,
  /** @export */
  glAttachShader: _glAttachShader,
  /** @export */
  glBindBuffer: _glBindBuffer,
  /** @export */
  glBindBufferRange: _glBindBufferRange,
  /** @export */
  glBindFramebuffer: _glBindFramebuffer,
  /** @export */
  glBindSampler: _glBindSampler,
  /** @export */
  glBindTexture: _glBindTexture,
  /** @export */
  glBindVertexArray: _glBindVertexArray,
  /** @export */
  glBlendColor: _glBlendColor,
  /** @export */
  glBlendEquationSeparate: _glBlendEquationSeparate,
  /** @export */
  glBlendFuncSeparate: _glBlendFuncSeparate,
  /** @export */
  glBlitFramebuffer: _glBlitFramebuffer,
  /** @export */
  glBufferData: _glBufferData,
  /** @export */
  glBufferSubData: _glBufferSubData,
  /** @export */
  glClearBufferfi: _glClearBufferfi,
  /** @export */
  glClearBufferfv: _glClearBufferfv,
  /** @export */
  glClearBufferiv: _glClearBufferiv,
  /** @export */
  glClearBufferuiv: _glClearBufferuiv,
  /** @export */
  glColorMask: _glColorMask,
  /** @export */
  glCompileShader: _glCompileShader,
  /** @export */
  glCompressedTexSubImage2D: _glCompressedTexSubImage2D,
  /** @export */
  glCompressedTexSubImage3D: _glCompressedTexSubImage3D,
  /** @export */
  glCopyBufferSubData: _glCopyBufferSubData,
  /** @export */
  glCopyTexSubImage2D: _glCopyTexSubImage2D,
  /** @export */
  glCopyTexSubImage3D: _glCopyTexSubImage3D,
  /** @export */
  glCreateProgram: _glCreateProgram,
  /** @export */
  glCreateShader: _glCreateShader,
  /** @export */
  glCullFace: _glCullFace,
  /** @export */
  glDeleteFramebuffers: _glDeleteFramebuffers,
  /** @export */
  glDeleteProgram: _glDeleteProgram,
  /** @export */
  glDeleteShader: _glDeleteShader,
  /** @export */
  glDepthFunc: _glDepthFunc,
  /** @export */
  glDepthMask: _glDepthMask,
  /** @export */
  glDepthRangef: _glDepthRangef,
  /** @export */
  glDisable: _glDisable,
  /** @export */
  glDisableVertexAttribArray: _glDisableVertexAttribArray,
  /** @export */
  glDrawArrays: _glDrawArrays,
  /** @export */
  glDrawArraysInstanced: _glDrawArraysInstanced,
  /** @export */
  glDrawBuffers: _glDrawBuffers,
  /** @export */
  glDrawElements: _glDrawElements,
  /** @export */
  glDrawElementsInstanced: _glDrawElementsInstanced,
  /** @export */
  glEnable: _glEnable,
  /** @export */
  glEnableVertexAttribArray: _glEnableVertexAttribArray,
  /** @export */
  glFramebufferTexture2D: _glFramebufferTexture2D,
  /** @export */
  glFramebufferTextureLayer: _glFramebufferTextureLayer,
  /** @export */
  glFrontFace: _glFrontFace,
  /** @export */
  glGenBuffers: _glGenBuffers,
  /** @export */
  glGenFramebuffers: _glGenFramebuffers,
  /** @export */
  glGenSamplers: _glGenSamplers,
  /** @export */
  glGenTextures: _glGenTextures,
  /** @export */
  glGenVertexArrays: _glGenVertexArrays,
  /** @export */
  glGetProgramInfoLog: _glGetProgramInfoLog,
  /** @export */
  glGetProgramiv: _glGetProgramiv,
  /** @export */
  glGetShaderInfoLog: _glGetShaderInfoLog,
  /** @export */
  glGetShaderiv: _glGetShaderiv,
  /** @export */
  glGetUniformBlockIndex: _glGetUniformBlockIndex,
  /** @export */
  glGetUniformLocation: _glGetUniformLocation,
  /** @export */
  glLinkProgram: _glLinkProgram,
  /** @export */
  glPixelStorei: _glPixelStorei,
  /** @export */
  glPolygonOffset: _glPolygonOffset,
  /** @export */
  glSamplerParameterf: _glSamplerParameterf,
  /** @export */
  glSamplerParameteri: _glSamplerParameteri,
  /** @export */
  glScissor: _glScissor,
  /** @export */
  glShaderSource: _glShaderSource,
  /** @export */
  glStencilFuncSeparate: _glStencilFuncSeparate,
  /** @export */
  glStencilMask: _glStencilMask,
  /** @export */
  glStencilOpSeparate: _glStencilOpSeparate,
  /** @export */
  glTexParameteri: _glTexParameteri,
  /** @export */
  glTexStorage2D: _glTexStorage2D,
  /** @export */
  glTexStorage3D: _glTexStorage3D,
  /** @export */
  glTexSubImage2D: _glTexSubImage2D,
  /** @export */
  glTexSubImage3D: _glTexSubImage3D,
  /** @export */
  glUniform1i: _glUniform1i,
  /** @export */
  glUniform1iv: _glUniform1iv,
  /** @export */
  glUniformBlockBinding: _glUniformBlockBinding,
  /** @export */
  glUseProgram: _glUseProgram,
  /** @export */
  glVertexAttrib4f: _glVertexAttrib4f,
  /** @export */
  glVertexAttribDivisor: _glVertexAttribDivisor,
  /** @export */
  glVertexAttribIPointer: _glVertexAttribIPointer,
  /** @export */
  glVertexAttribPointer: _glVertexAttribPointer,
  /** @export */
  glViewport: _glViewport,
  /** @export */
  host_gamepad: _host_gamepad,
  /** @export */
  host_lock_pointer: _host_lock_pointer,
  /** @export */
  host_page_int: _host_page_int,
  /** @export */
  host_query_flag: _host_query_flag,
  /** @export */
  host_query_hex: _host_query_hex,
  /** @export */
  host_query_int: _host_query_int,
  /** @export */
  host_rumble: _host_rumble,
  /** @export */
  host_show_cursor: _host_show_cursor,
  /** @export */
  inet_claims: _inet_claims,
  /** @export */
  inet_request: _inet_request,
  /** @export */
  inet_take: _inet_take,
  /** @export */
  invoke_iij,
  /** @export */
  invoke_iiji,
  /** @export */
  invoke_iijii,
  /** @export */
  invoke_iijj,
  /** @export */
  invoke_iijjj,
  /** @export */
  invoke_jijii,
  /** @export */
  invoke_vi,
  /** @export */
  invoke_vii,
  /** @export */
  invoke_viii,
  /** @export */
  invoke_viij,
  /** @export */
  invoke_vij,
  /** @export */
  invoke_viji,
  /** @export */
  js_audio_open: _js_audio_open,
  /** @export */
  js_audio_queued: _js_audio_queued,
  /** @export */
  js_audio_restart: _js_audio_restart,
  /** @export */
  js_audio_write: _js_audio_write,
  /** @export */
  net_avail: _net_avail,
  /** @export */
  net_claim: _net_claim,
  /** @export */
  net_close: _net_close,
  /** @export */
  net_open: _net_open,
  /** @export */
  net_recv: _net_recv,
  /** @export */
  net_send: _net_send,
  /** @export */
  uew_jit_compile: _uew_jit_compile,
  /** @export */
  uew_js_frame_request: _uew_js_frame_request,
  /** @export */
  uew_rf_find: _uew_rf_find,
  /** @export */
  uew_rf_list: _uew_rf_list,
  /** @export */
  uew_rf_read_cached: _uew_rf_read_cached,
  /** @export */
  uew_rf_ready: _uew_rf_ready,
  /** @export */
  uew_rf_start: _uew_rf_start,
  /** @export */
  uew_vpx_available: _uew_vpx_available,
  /** @export */
  uew_vpx_close: _uew_vpx_close,
  /** @export */
  uew_vpx_decode: _uew_vpx_decode,
  /** @export */
  uew_vpx_info: _uew_vpx_info,
  /** @export */
  uew_vpx_open: _uew_vpx_open,
  /** @export */
  uew_vpx_poll: _uew_vpx_poll,
  /** @export */
  uew_vpx_take: _uew_vpx_take,
  /** @export */
  uewg_begin_pass: _uewg_begin_pass,
  /** @export */
  uewg_bindgroup_bin: _uewg_bindgroup_bin,
  /** @export */
  uewg_bindgroup_create: _uewg_bindgroup_create,
  /** @export */
  uewg_buffer_copy: _uewg_buffer_copy,
  /** @export */
  uewg_buffer_copy_ring: _uewg_buffer_copy_ring,
  /** @export */
  uewg_buffer_create: _uewg_buffer_create,
  /** @export */
  uewg_buffer_write: _uewg_buffer_write,
  /** @export */
  uewg_clear: _uewg_clear,
  /** @export */
  uewg_clear_buffer: _uewg_clear_buffer,
  /** @export */
  uewg_compute_pipeline_create: _uewg_compute_pipeline_create,
  /** @export */
  uewg_copy_buffer: _uewg_copy_buffer,
  /** @export */
  uewg_copy_texture: _uewg_copy_texture,
  /** @export */
  uewg_dispatch: _uewg_dispatch,
  /** @export */
  uewg_draw: _uewg_draw,
  /** @export */
  uewg_expand_typed: _uewg_expand_typed,
  /** @export */
  uewg_flush: _uewg_flush,
  /** @export */
  uewg_gen_mips: _uewg_gen_mips,
  /** @export */
  uewg_gs: _uewg_gs,
  /** @export */
  uewg_has_feature: _uewg_has_feature,
  /** @export */
  uewg_init: _uewg_init,
  /** @export */
  uewg_layout_create: _uewg_layout_create,
  /** @export */
  uewg_max_dynamic_ubo: _uewg_max_dynamic_ubo,
  /** @export */
  uewg_max_storage: _uewg_max_storage,
  /** @export */
  uewg_pipe_ready: _uewg_pipe_ready,
  /** @export */
  uewg_present: _uewg_present,
  /** @export */
  uewg_readback_discard: _uewg_readback_discard,
  /** @export */
  uewg_readback_done: _uewg_readback_done,
  /** @export */
  uewg_readback_finish: _uewg_readback_finish,
  /** @export */
  uewg_readback_latest: _uewg_readback_latest,
  /** @export */
  uewg_readback_start: _uewg_readback_start,
  /** @export */
  uewg_release: _uewg_release,
  /** @export */
  uewg_render_pipeline_create: _uewg_render_pipeline_create,
  /** @export */
  uewg_retire: _uewg_retire,
  /** @export */
  uewg_ring_reset: _uewg_ring_reset,
  /** @export */
  uewg_ring_used_at: _uewg_ring_used_at,
  /** @export */
  uewg_sampler_create: _uewg_sampler_create,
  /** @export */
  uewg_shader_create: _uewg_shader_create,
  /** @export */
  uewg_submit: _uewg_submit,
  /** @export */
  uewg_texture_copy_ring: _uewg_texture_copy_ring,
  /** @export */
  uewg_texture_create: _uewg_texture_create,
  /** @export */
  uewg_texture_write: _uewg_texture_write,
  /** @export */
  uewg_timestamp: _uewg_timestamp,
  /** @export */
  uewg_timestamp_get: _uewg_timestamp_get,
  /** @export */
  uewg_view_create: _uewg_view_create,
  /** @export */
  web_canvas_h: _web_canvas_h,
  /** @export */
  web_canvas_w: _web_canvas_w,
  /** @export */
  web_input_init: _web_input_init,
  /** @export */
  web_next_event: _web_next_event,
  /** @export */
  web_trace_filter: _web_trace_filter
};
var wasmExports;
createWasm();
var ___wasm_call_ctors = () => (___wasm_call_ctors = wasmExports['__wasm_call_ctors'])();
var _malloc = (a0) => (_malloc = wasmExports['malloc'])(a0);
var _free = (a0) => (_free = wasmExports['free'])(a0);
var _uew_dynhot = Module['_uew_dynhot'] = () => (_uew_dynhot = Module['_uew_dynhot'] = wasmExports['uew_dynhot'])();
var _fflush = (a0) => (_fflush = wasmExports['fflush'])(a0);
var _emscripten_stack_get_current = () => (_emscripten_stack_get_current = wasmExports['emscripten_stack_get_current'])();
var _main = Module['_main'] = (a0, a1) => (_main = Module['_main'] = wasmExports['__main_argc_argv'])(a0, a1);
var _uew_threads = Module['_uew_threads'] = () => (_uew_threads = Module['_uew_threads'] = wasmExports['uew_threads'])();
var ___funcs_on_exit = () => (___funcs_on_exit = wasmExports['__funcs_on_exit'])();
var _setThrew = (a0, a1) => (_setThrew = wasmExports['setThrew'])(a0, a1);
var _emscripten_stack_set_limits = (a0, a1) => (_emscripten_stack_set_limits = wasmExports['emscripten_stack_set_limits'])(a0, a1);
var __emscripten_stack_restore = (a0) => (__emscripten_stack_restore = wasmExports['_emscripten_stack_restore'])(a0);
var __emscripten_stack_alloc = (a0) => (__emscripten_stack_alloc = wasmExports['_emscripten_stack_alloc'])(a0);
var dynCall_vi = Module['dynCall_vi'] = (a0, a1) => (dynCall_vi = Module['dynCall_vi'] = wasmExports['dynCall_vi'])(a0, a1);
var dynCall_vj = Module['dynCall_vj'] = (a0, a1) => (dynCall_vj = Module['dynCall_vj'] = wasmExports['dynCall_vj'])(a0, a1);
var dynCall_vii = Module['dynCall_vii'] = (a0, a1, a2) => (dynCall_vii = Module['dynCall_vii'] = wasmExports['dynCall_vii'])(a0, a1, a2);
var dynCall_iijii = Module['dynCall_iijii'] = (a0, a1, a2, a3, a4) => (dynCall_iijii = Module['dynCall_iijii'] = wasmExports['dynCall_iijii'])(a0, a1, a2, a3, a4);
var dynCall_iii = Module['dynCall_iii'] = (a0, a1, a2) => (dynCall_iii = Module['dynCall_iii'] = wasmExports['dynCall_iii'])(a0, a1, a2);
var dynCall_vij = Module['dynCall_vij'] = (a0, a1, a2) => (dynCall_vij = Module['dynCall_vij'] = wasmExports['dynCall_vij'])(a0, a1, a2);
var dynCall_iij = Module['dynCall_iij'] = (a0, a1, a2) => (dynCall_iij = Module['dynCall_iij'] = wasmExports['dynCall_iij'])(a0, a1, a2);
var dynCall_ii = Module['dynCall_ii'] = (a0, a1) => (dynCall_ii = Module['dynCall_ii'] = wasmExports['dynCall_ii'])(a0, a1);
var dynCall_iijj = Module['dynCall_iijj'] = (a0, a1, a2, a3) => (dynCall_iijj = Module['dynCall_iijj'] = wasmExports['dynCall_iijj'])(a0, a1, a2, a3);
var dynCall_viji = Module['dynCall_viji'] = (a0, a1, a2, a3) => (dynCall_viji = Module['dynCall_viji'] = wasmExports['dynCall_viji'])(a0, a1, a2, a3);
var dynCall_iijjj = Module['dynCall_iijjj'] = (a0, a1, a2, a3, a4) => (dynCall_iijjj = Module['dynCall_iijjj'] = wasmExports['dynCall_iijjj'])(a0, a1, a2, a3, a4);
var dynCall_viij = Module['dynCall_viij'] = (a0, a1, a2, a3) => (dynCall_viij = Module['dynCall_viij'] = wasmExports['dynCall_viij'])(a0, a1, a2, a3);
var dynCall_iiji = Module['dynCall_iiji'] = (a0, a1, a2, a3) => (dynCall_iiji = Module['dynCall_iiji'] = wasmExports['dynCall_iiji'])(a0, a1, a2, a3);
var dynCall_viii = Module['dynCall_viii'] = (a0, a1, a2, a3) => (dynCall_viii = Module['dynCall_viii'] = wasmExports['dynCall_viii'])(a0, a1, a2, a3);
var dynCall_viiijii = Module['dynCall_viiijii'] = (a0, a1, a2, a3, a4, a5, a6) => (dynCall_viiijii = Module['dynCall_viiijii'] = wasmExports['dynCall_viiijii'])(a0, a1, a2, a3, a4, a5, a6);
var dynCall_viifi = Module['dynCall_viifi'] = (a0, a1, a2, a3, a4) => (dynCall_viifi = Module['dynCall_viifi'] = wasmExports['dynCall_viifi'])(a0, a1, a2, a3, a4);
var dynCall_viiiiiii = Module['dynCall_viiiiiii'] = (a0, a1, a2, a3, a4, a5, a6, a7) => (dynCall_viiiiiii = Module['dynCall_viiiiiii'] = wasmExports['dynCall_viiiiiii'])(a0, a1, a2, a3, a4, a5, a6, a7);
var dynCall_viiiiiiii = Module['dynCall_viiiiiiii'] = (a0, a1, a2, a3, a4, a5, a6, a7, a8) => (dynCall_viiiiiiii = Module['dynCall_viiiiiiii'] = wasmExports['dynCall_viiiiiiii'])(a0, a1, a2, a3, a4, a5, a6, a7, a8);
var dynCall_viiii = Module['dynCall_viiii'] = (a0, a1, a2, a3, a4) => (dynCall_viiii = Module['dynCall_viiii'] = wasmExports['dynCall_viiii'])(a0, a1, a2, a3, a4);
var dynCall_v = Module['dynCall_v'] = (a0) => (dynCall_v = Module['dynCall_v'] = wasmExports['dynCall_v'])(a0);
var dynCall_i = Module['dynCall_i'] = (a0) => (dynCall_i = Module['dynCall_i'] = wasmExports['dynCall_i'])(a0);
var dynCall_viiijj = Module['dynCall_viiijj'] = (a0, a1, a2, a3, a4, a5) => (dynCall_viiijj = Module['dynCall_viiijj'] = wasmExports['dynCall_viiijj'])(a0, a1, a2, a3, a4, a5);
var dynCall_vjji = Module['dynCall_vjji'] = (a0, a1, a2, a3) => (dynCall_vjji = Module['dynCall_vjji'] = wasmExports['dynCall_vjji'])(a0, a1, a2, a3);
var dynCall_iiiii = Module['dynCall_iiiii'] = (a0, a1, a2, a3, a4) => (dynCall_iiiii = Module['dynCall_iiiii'] = wasmExports['dynCall_iiiii'])(a0, a1, a2, a3, a4);
var dynCall_iiii = Module['dynCall_iiii'] = (a0, a1, a2, a3) => (dynCall_iiii = Module['dynCall_iiii'] = wasmExports['dynCall_iiii'])(a0, a1, a2, a3);
var dynCall_jijii = Module['dynCall_jijii'] = (a0, a1, a2, a3, a4) => (dynCall_jijii = Module['dynCall_jijii'] = wasmExports['dynCall_jijii'])(a0, a1, a2, a3, a4);
var dynCall_iiiiii = Module['dynCall_iiiiii'] = (a0, a1, a2, a3, a4, a5) => (dynCall_iiiiii = Module['dynCall_iiiiii'] = wasmExports['dynCall_iiiiii'])(a0, a1, a2, a3, a4, a5);
var dynCall_iiiiiiiii = Module['dynCall_iiiiiiiii'] = (a0, a1, a2, a3, a4, a5, a6, a7, a8) => (dynCall_iiiiiiiii = Module['dynCall_iiiiiiiii'] = wasmExports['dynCall_iiiiiiiii'])(a0, a1, a2, a3, a4, a5, a6, a7, a8);
var dynCall_jiji = Module['dynCall_jiji'] = (a0, a1, a2, a3) => (dynCall_jiji = Module['dynCall_jiji'] = wasmExports['dynCall_jiji'])(a0, a1, a2, a3);
var dynCall_iidiiii = Module['dynCall_iidiiii'] = (a0, a1, a2, a3, a4, a5, a6) => (dynCall_iidiiii = Module['dynCall_iidiiii'] = wasmExports['dynCall_iidiiii'])(a0, a1, a2, a3, a4, a5, a6);
var _asyncify_start_unwind = (a0) => (_asyncify_start_unwind = wasmExports['asyncify_start_unwind'])(a0);
var _asyncify_stop_unwind = () => (_asyncify_stop_unwind = wasmExports['asyncify_stop_unwind'])();
var _asyncify_start_rewind = (a0) => (_asyncify_start_rewind = wasmExports['asyncify_start_rewind'])(a0);
var _asyncify_stop_rewind = () => (_asyncify_stop_rewind = wasmExports['asyncify_stop_rewind'])();

function invoke_vii(index,a1,a2) {
  var sp = stackSave();
  try {
    dynCall_vii(index,a1,a2);
  } catch(e) {
    stackRestore(sp);
    if (e !== e+0) throw e;
    _setThrew(1, 0);
  }
}

function invoke_iijii(index,a1,a2,a3,a4) {
  var sp = stackSave();
  try {
    return dynCall_iijii(index,a1,a2,a3,a4);
  } catch(e) {
    stackRestore(sp);
    if (e !== e+0) throw e;
    _setThrew(1, 0);
  }
}

function invoke_iijj(index,a1,a2,a3) {
  var sp = stackSave();
  try {
    return dynCall_iijj(index,a1,a2,a3);
  } catch(e) {
    stackRestore(sp);
    if (e !== e+0) throw e;
    _setThrew(1, 0);
  }
}

function invoke_vi(index,a1) {
  var sp = stackSave();
  try {
    dynCall_vi(index,a1);
  } catch(e) {
    stackRestore(sp);
    if (e !== e+0) throw e;
    _setThrew(1, 0);
  }
}

function invoke_viji(index,a1,a2,a3) {
  var sp = stackSave();
  try {
    dynCall_viji(index,a1,a2,a3);
  } catch(e) {
    stackRestore(sp);
    if (e !== e+0) throw e;
    _setThrew(1, 0);
  }
}

function invoke_vij(index,a1,a2) {
  var sp = stackSave();
  try {
    dynCall_vij(index,a1,a2);
  } catch(e) {
    stackRestore(sp);
    if (e !== e+0) throw e;
    _setThrew(1, 0);
  }
}

function invoke_iijjj(index,a1,a2,a3,a4) {
  var sp = stackSave();
  try {
    return dynCall_iijjj(index,a1,a2,a3,a4);
  } catch(e) {
    stackRestore(sp);
    if (e !== e+0) throw e;
    _setThrew(1, 0);
  }
}

function invoke_viij(index,a1,a2,a3) {
  var sp = stackSave();
  try {
    dynCall_viij(index,a1,a2,a3);
  } catch(e) {
    stackRestore(sp);
    if (e !== e+0) throw e;
    _setThrew(1, 0);
  }
}

function invoke_iiji(index,a1,a2,a3) {
  var sp = stackSave();
  try {
    return dynCall_iiji(index,a1,a2,a3);
  } catch(e) {
    stackRestore(sp);
    if (e !== e+0) throw e;
    _setThrew(1, 0);
  }
}

function invoke_iij(index,a1,a2) {
  var sp = stackSave();
  try {
    return dynCall_iij(index,a1,a2);
  } catch(e) {
    stackRestore(sp);
    if (e !== e+0) throw e;
    _setThrew(1, 0);
  }
}

function invoke_viii(index,a1,a2,a3) {
  var sp = stackSave();
  try {
    dynCall_viii(index,a1,a2,a3);
  } catch(e) {
    stackRestore(sp);
    if (e !== e+0) throw e;
    _setThrew(1, 0);
  }
}

function invoke_jijii(index,a1,a2,a3,a4) {
  var sp = stackSave();
  try {
    return dynCall_jijii(index,a1,a2,a3,a4);
  } catch(e) {
    stackRestore(sp);
    if (e !== e+0) throw e;
    _setThrew(1, 0);
    return 0n;
  }
}

// Argument name here must shadow the `wasmExports` global so
// that it is recognised by metadce and minify-import-export-names
// passes.
function applySignatureConversions(wasmExports) {
  // First, make a copy of the incoming exports object
  wasmExports = Object.assign({}, wasmExports);
  var makeWrapper_pp = (f) => (a0) => f(a0) >>> 0;
  var makeWrapper_p = (f) => () => f() >>> 0;

  wasmExports['malloc'] = makeWrapper_pp(wasmExports['malloc']);
  wasmExports['emscripten_stack_get_current'] = makeWrapper_p(wasmExports['emscripten_stack_get_current']);
  wasmExports['_emscripten_stack_alloc'] = makeWrapper_pp(wasmExports['_emscripten_stack_alloc']);
  return wasmExports;
}

// include: postamble.js
/**
 * @license
 * Copyright 2010 The Emscripten Authors
 * SPDX-License-Identifier: MIT
 */

// === Auto-generated postamble setup entry stuff ===

function callMain(args = []) {

  var entryFunction = _main;

  args.unshift(thisProgram);

  var argc = args.length;
  var argv = stackAlloc((argc + 1) * 4);
  var argv_ptr = argv;
  args.forEach((arg) => {
    HEAPU32[((argv_ptr)>>>2)] = stringToUTF8OnStack(arg);
    argv_ptr += 4;
  });
  HEAPU32[((argv_ptr)>>>2)] = 0;

  try {

    var ret = entryFunction(argc, argv);

    // if we're not running an evented main loop, it's time to exit
    exitJS(ret, /* implicit = */ true);
    return ret;
  } catch (e) {
    return handleException(e);
  }
}

function run(args = arguments_) {

  if (runDependencies > 0) {
    dependenciesFulfilled = run;
    return;
  }

  preRun();

  // a preRun added a dependency, run will be called later
  if (runDependencies > 0) {
    dependenciesFulfilled = run;
    return;
  }

  function doRun() {
    // run may have just been called through dependencies being fulfilled just in this very frame,
    // or while the async setStatus time below was happening
    Module['calledRun'] = true;

    if (ABORT) return;

    initRuntime();

    preMain();

    Module['onRuntimeInitialized']?.();

    var noInitialRun = Module['noInitialRun'] || false;
    if (!noInitialRun) callMain(args);

    postRun();
  }

  if (Module['setStatus']) {
    Module['setStatus']('Running...');
    setTimeout(() => {
      setTimeout(() => Module['setStatus'](''), 1);
      doRun();
    }, 1);
  } else
  {
    doRun();
  }
}

function preInit() {
  if (Module['preInit']) {
    if (typeof Module['preInit'] == 'function') Module['preInit'] = [Module['preInit']];
    while (Module['preInit'].length > 0) {
      Module['preInit'].shift()();
    }
  }
}

preInit();
run();

// end include: postamble.js

