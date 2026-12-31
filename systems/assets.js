const store = () => (globalThis.__ASSETS = globalThis.__ASSETS || {});
const loaded = new Map();
const hashes = typeof __PACK_HASHES__ !== "undefined" ? __PACK_HASHES__ : {};

export function loadPack(name) {
  if (loaded.has(name)) return loaded.get(name);
  const promise = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    const v = hashes[name];
    s.src = v ? `packs/${name}.js?v=${v}` : `packs/${name}.js`;
    s.async = true;
    s.onload = () => {
      s.remove();
      resolve();
    };
    s.onerror = () => {
      s.remove();
      loaded.delete(name);
      reject(new Error(`Failed to load asset pack: ${name}`));
    };
    document.head.appendChild(s);
  });
  loaded.set(name, promise);
  return promise;
}

export function yieldFrame() {
  return new Promise((r) => setTimeout(r, 0));
}

export function takeText(key) {
  const s = store();
  const val = s[key];
  delete s[key];
  if (val === undefined) throw new Error(`Missing text asset: ${key}`);
  return val;
}

export function takeDataURL(key) {
  const s = store();
  const val = s[key];
  delete s[key];
  if (val === undefined) throw new Error(`Missing image asset: ${key}`);
  return val;
}

export function takeBytes(key) {
  const b64 = takeText(key);
  const bin = atob(b64);
  const len = bin.length;
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) out[i] = bin.charCodeAt(i);
  return out;
}
