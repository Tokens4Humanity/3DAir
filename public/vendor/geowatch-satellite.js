/* 3DAir adaptation of the Geowatch viewport renderer.
   Use the shared imagery selector, pause during Air mode and keep a
   progressive preview during flight transitions. See vendor/NOTICE. */
(() => {
  const wrap = (v, n) => ((v % n) + n) % n;
  const tile = (z, x, y) => ({
    z,
    x: wrap(x, 2 ** z),
    y,
    key: z + "/" + y + "/" + wrap(x, 2 ** z),
  });
  const parent = ({ z, x, y }) => tile(z - 1, x >> 1, y >> 1);
  const phone = matchMedia("(max-width:740px)").matches;
  const maxDecoded = phone ? 128 : 320;
  function remember(map, key, value, limit) {
    map.delete(key);
    map.set(key, value);
    if (map.size > limit) map.delete(map.keys().next().value);
  }
  function visible(view, z) {
    const side = 256 * 2 ** (view.zoom - z),
      n = 2 ** z,
      result = [];
    const { left, top, w, h } = view;
    const firstRow = Math.max(0, Math.floor(top / side)),
      endRow = Math.min(n, Math.ceil((top + h) / side));
    for (let y = firstRow; y < endRow; y++) {
      for (
        let x = Math.floor(left / side);
        x < Math.ceil((left + w) / side);
        x++
      ) {
        let dx = x * side - left,
          dy = y * side - top;
        result.push({
          ...tile(z, x, y),
          dx,
          dy,
          side,
          dist: (dx + side / 2 - w / 2) ** 2 + (dy + side / 2 - h / 2) ** 2,
        });
      }
    }
    return result.sort((a, b) => a.dist - b.dist);
  }
  const Satellite = L.Layer.extend({
    initialize(sources, read, credit) {
      this.sources = sources;
      this.read = read;
      this.credit = credit;
      this.noData = new Map();
      this.urls = new Map();
      this.images = new Map();
      this.decoded = 0;
    },
    candidates(t) {
      if (!this.urls.has(t.key))
        remember(this.urls, t.key, this.sources(t), 2048);
      return this.urls.get(t.key);
    },
    onAdd(map) {
      this.canvas = L.DomUtil.create("canvas", "sat", map.getPane("tilePane"));
      this.canvas.setAttribute("aria-hidden", "true");
      this.ctx = this.canvas.getContext("2d", { alpha: false });
      this.running = new Map();
      this.plans = new Map();
      this.active = true;
      this.change();
    },
    getEvents() {
      return {
        move: this.change,
        resize: this.change,
        viewreset: this.change,
        moveend: this.change,
      };
    },
    onRemove() {
      this.active = false;
      cancelAnimationFrame(this.frame);
      clearTimeout(this.idle);
      clearTimeout(this.retry);
      for (const req of this.running.values()) req.abort();
      for (const { image } of this.images.values()) image.close?.();
      this.images.clear();
      this.decoded = 0;
      this.canvas.remove();
      this.canvas.width = this.canvas.height = 1;
    },
    change() {
      const map = this._map,
        { x: w, y: h } = map.getSize();
      if (!w || !h) return;
      const { x: left, y: top } = map.getPixelBounds().min,
        zoom = map.getZoom();
      const z = Math.min(17, Math.round(zoom));
      const dpr = Math.min(
        2,
        Math.max(1, window.devicePixelRatio || 1),
        Math.sqrt(10000000 / (w * h)),
      );
      this.view = { w, h, left, top, zoom, z, dpr };
      L.DomUtil.setPosition(
        this.canvas,
        map.containerPointToLayerPoint([0, 0]),
      );
      this.canvas.style.width = w + "px";
      this.canvas.style.height = h + "px";
      if (this.canvas.width !== Math.round(w * dpr))
        this.canvas.width = Math.round(w * dpr);
      if (this.canvas.height !== Math.round(h * dpr))
        this.canvas.height = Math.round(h * dpr);
      this.settled = false;
      clearTimeout(this.idle);
      this.idle = setTimeout(() => {
        this.settled = true;
        this.schedule();
      }, 165);
      this.schedule();
    },
    suspend(value) {
      this.suspended = value;
      if (value) {
        this.plans.clear();
        for (const req of this.running.values()) req.abort();
        cancelAnimationFrame(this.frame);
        this.frame = 0;
      } else {
        this.change();
      }
    },
    schedule() {
      if (!this.active || this.suspended || this.frame) return;
      this.frame = requestAnimationFrame(() => {
        this.frame = 0;
        this.render();
      });
    },
    render() {
      const v = this.view,
        { z, dpr } = v;
      const ctx = this.ctx;
      ctx.fillStyle = "#112d48";
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.imageSmoothingEnabled = true;
      const images = this.images;
      const plans = new Map();
      const providers = new Set();
      const missing = (t) =>
        this.noData.get(t.key) > Date.now() || !this.candidates(t).length;
      const request = (t, priority) => {
        if (images.has(t.key) || plans.has(t.key) || missing(t)) return;
        plans.set(t.key, { t, priority });
      };
      const keep = new Set();
      // Paint every zoom level back to front so a missing child can never
      // obscure its parent, even at mixed coverage boundaries.
      for (let depth = 0; depth <= Math.min(18, z + 2); depth++) {
        for (const t of visible(v, depth)) {
          const item = images.get(t.key);
          if (!item) continue;
          const { image: img, source, underlay } = item;
          providers.add(source);
          if (underlay && depth > 11) {
            let backing = t;
            while (backing.z > 11) backing = parent(backing);
            request(backing, 0);
          }
          keep.add(t.key);
          const x = Math.round(t.dx * dpr),
            y = Math.round(t.dy * dpr);
          const right = Math.round((t.dx + t.side) * dpr),
            bottom = Math.round((t.dy + t.side) * dpr);
          if (right <= x || bottom <= y) continue;
          if (depth < z - 3) {
            const x1 = Math.max(0, x),
              y1 = Math.max(0, y);
            const w = Math.min(this.canvas.width, right) - x1,
              h = Math.min(this.canvas.height, bottom) - y1;
            const sx = img.width / (right - x),
              sy = img.height / (bottom - y);
            if (w > 0 && h > 0)
              ctx.drawImage(
                img,
                (x1 - x) * sx,
                (y1 - y) * sy,
                w * sx,
                h * sy,
                x1,
                y1,
                w,
                h,
              );
          } else ctx.drawImage(img, x, y, right - x, bottom - y);
        }
      }
      this.credit(providers);
      for (const t of visible(v, z)) {
        if (images.has(t.key)) continue;
        let best = t;
        while (best.z > 0 && missing(best)) best = parent(best);
        if (images.has(best.key)) continue;
        let p = parent(t);
        while (p.z > 0 && !images.has(p.key)) p = parent(p);
        if (!images.has(p.key) || (!this.settled && p.z < z - 2)) {
          let quick = parent(parent(t));
          while (quick.z > 0 && missing(quick)) quick = parent(quick);
          request(quick, 0);
        }
        // If we already have a preview, rapid zoom steps need no extra work.
        if (this.settled || !images.has(p.key) || this.running.has(best.key))
          request(best, 1);
      }
      // Limit secondary requests while scrolling. Preserve the previous
      // high-density level on settled views and skip unavailable districts.
      if (this.settled && !this.flying) {
        for (const t of visible(v, z + 1)) {
          const source = this.candidates(t)[0]?.source;
          if (source === "geosampa" || source === "rio" || (source === "mapterhorn" && dpr <= 1.5))
            continue;
          request(t, 3);
        }
      }
      if (this.decoded > maxDecoded) {
        // Retain recent zoom levels before old, unrelated views.
        for (const key of keep) {
          const img = images.get(key);
          images.delete(key);
          images.set(key, img);
        }
      }
      this.plans = plans;
      for (const [key, req] of this.running) {
        if (!plans.has(key)) req.abort();
      }
      // Never evict the current frame to make room for a previous one.
      for (const [key, { image: img, size }] of images) {
        if (this.decoded <= maxDecoded) break;
        if (keep.has(key)) continue;
        this.decoded -= size;
        img.close?.();
        images.delete(key);
      }
      this.pump();
    },
    pump() {
      const limit = phone ? 6 : 9;
      for (const [key, job] of [...this.plans].sort(
        (a, b) => a[1].priority - b[1].priority,
      )) {
        if (this.running.size >= limit) break;
        if (this.running.has(key)) continue;
        this.plans.delete(key);
        const controller = new AbortController();
        this.running.set(key, controller);
        this.load(key, job, controller);
      }
    },
    async load(key, { t }, controller) {
      const signal = controller.signal;
      let timeout = false;
      const timer = setTimeout(() => {
        timeout = true;
        controller.abort();
      }, 11000);
      try {
        const item = await this.read(t, signal, this.candidates(t));
        if (signal.aborted || !this.active) {
          item.image.close?.();
          return;
        }
        item.size = (item.image.width * item.image.height) / (256 * 256);
        this.decoded += item.size;
        this.images.set(key, item);
      } catch {
        if (this.active && (!signal.aborted || timeout)) {
          remember(this.noData, key, Date.now() + 30000, 1024);
          if (!this.retry)
            this.retry = setTimeout(() => {
              this.retry = null;
              this.schedule();
            }, 31000);
        }
      } finally {
        clearTimeout(timer);
        this.running.delete(key);
        if (this.active) this.schedule();
      }
    },
  });
  window.geowatchSatellite = (...args) => new Satellite(...args);
})();
