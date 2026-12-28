'use strict';

/* =========================================================================
   GitHub-Sync – app-unabhängiges Modul
   Speichert eine JSON-Datei pro App in einem (privaten) GitHub-Repository
   über die Contents-API. Die Zugangsdaten liegen unter einem gemeinsamen
   Schlüssel, damit alle eigenen Apps unter derselben Adresse
   (z. B. <name>.github.io/…) denselben Token nutzen – pro Gerät nur einmal eingeben.
   ========================================================================= */

const GHSync = (() => {
  const CONFIG_KEY = 'ghsync.config.v1';
  const API = 'https://api.github.com';
  const API_TIMEOUT_MS = 45000; // ganze Antwort, auch große Dateien der Radkarte bei langsamem Netz

  class SyncError extends Error {
    constructor(code, message, status) {
      super(message);
      this.code = code; // auth | notfound | conflict | network | ratelimit | invalid | other
      this.status = status;
    }
  }

  function getConfig() {
    try {
      const c = JSON.parse(localStorage.getItem(CONFIG_KEY) || 'null');
      return c && c.owner && c.repo && c.token ? c : null;
    } catch {
      return null;
    }
  }
  function setConfig(c) {
    try { localStorage.setItem(CONFIG_KEY, JSON.stringify(c)); return true; } catch { return false; }
  }
  function clearConfig() {
    try { localStorage.removeItem(CONFIG_KEY); } catch { /* egal */ }
    lists.clear(); texts.clear();
    try { caches.delete(DATA_CACHE).catch(() => {}); } catch { /* egal */ }
  }

  /* ---------- Nur Geändertes laden (v118) ----------
     Statt jede Datei bei jedem Start ganz zu holen, fragt GHSync je Ordner einmal die Dateiliste mit Prüfsummen (sha) ab und
     lädt nur Dateien, deren sha neu ist. Inhalte liegen im Cache „ghsync-data-v1“ (offline hilft er nicht mit – dafür hat jede App
     ihren eigenen Zwischenspeicher). Eine Liste gilt LIST_MS lang; refresh() holt sie sofort neu. Veraltet ist nie gefährlich:
     Beim Schreiben prüft GitHub den sha, bei einem Konflikt liest syncFile alles neu. */
  const LIST_DIRS = ['', 'health', 'training', 'radkarte'];
  const LIST_MS = 10000;
  const DATA_CACHE = 'ghsync-data-v1';
  const lists = new Map(); // "owner/repo:Ordner" → { at, promise → Map(Dateiname → sha) | null }
  const texts = new Map(); // "owner/repo/Pfad" → { sha, text }
  const repoId = (cfg) => `${cfg.owner}/${cfg.repo}`;
  const splitPath = (p) => { const i = p.lastIndexOf('/'); return i < 0 ? ['', p] : [p.slice(0, i), p.slice(i + 1)]; };
  function refresh() { lists.clear(); }

  /** Dateiliste eines Ordners; null = nicht verfügbar (dann wird die Datei direkt geholt). Netz- und Limitfehler gehen durch. */
  function listDir(cfg, dir) {
    const key = `${repoId(cfg)}:${dir}`;
    const hit = lists.get(key);
    if (hit && Date.now() - hit.at < LIST_MS) return hit.promise;
    const promise = repoApi(cfg, 'GET', `/git/trees/HEAD${dir ? `:${encodeURIComponent(dir)}` : ''}`)
      .then((r) => (Array.isArray(r?.tree) && !r.truncated ? new Map(r.tree.filter((x) => x.type === 'blob').map((x) => [x.path, x.sha])) : null))
      .catch((e) => {
        if (lists.get(key)?.promise === promise) lists.delete(key);
        if (e.code === 'network' || e.code === 'ratelimit' || e.code === 'auth') throw e;
        return null;
      });
    lists.set(key, { at: Date.now(), promise });
    return promise;
  }
  const cacheUrl = (id) => `./__ghsync/${id.split('/').map(encodeURIComponent).join('/')}`;
  async function cachedText(id, sha) {
    const mem = texts.get(id);
    if (mem) return mem.sha === sha ? mem.text : null;
    try {
      const res = await (await caches.open(DATA_CACHE)).match(cacheUrl(id));
      if (!res || res.headers.get('X-Sha') !== sha) return null;
      const text = await res.text();
      if (text.length < 400000) texts.set(id, { sha, text });
      return text;
    } catch { return null; }
  }
  async function keepText(id, sha, text) {
    if (text.length < 400000) texts.set(id, { sha, text }); else texts.delete(id); // große Kartendaten nur im Cache, nicht im Arbeitsspeicher
    try {
      await (await caches.open(DATA_CACHE)).put(cacheUrl(id), new Response(text, { headers: { 'Content-Type': 'application/json', 'X-Sha': sha } }));
    } catch { /* ohne Cache wird beim nächsten Start neu geladen */ }
  }

  const encPath = (p) => p.split('/').map(encodeURIComponent).join('/');

  function b64encodeUtf8(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function b64decodeUtf8(b64) {
    const bin = atob(b64.replace(/\s/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  async function api(cfg, method, url, body) {
    let res;
    // Zeitgrenze (v118): Bei toter Leitung bliebe der Abgleich sonst für immer „beschäftigt“
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), API_TIMEOUT_MS);
    try {
      res = await fetch(`${API}${url}`, {
        method,
        signal: ctl.signal,
        cache: 'no-store',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${cfg.token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (res.ok) return res.status === 204 ? null : await res.json();
    } catch {
      throw new SyncError('network', 'Keine Verbindung zu GitHub.');
    } finally {
      clearTimeout(timer);
    }
    let detail = '';
    try { detail = (await res.json()).message || ''; } catch { /* egal */ }
    if (res.status === 401) throw new SyncError('auth', 'Token ungültig oder abgelaufen.', 401);
    if (res.status === 403 && /rate limit/i.test(detail)) throw new SyncError('ratelimit', 'GitHub-Limit erreicht, später erneut versuchen.', 403);
    if (res.status === 403) throw new SyncError('auth', 'Token hat keine Schreibrechte (Contents: Read and write).', 403);
    if (res.status === 404) throw new SyncError('notfound', 'Repository oder Datei nicht gefunden – oder der Token hat keinen Zugriff darauf.', 404);
    if (res.status === 409 || res.status === 422) throw new SyncError('conflict', 'Gleichzeitige Änderung – erneuter Versuch.', res.status);
    throw new SyncError('other', `GitHub-Fehler ${res.status}${detail ? `: ${detail}` : ''}`, res.status);
  }

  /** Beliebiger Aufruf der GitHub-API für das verbundene Repository (Pfad ab /repos/<owner>/<repo>). */
  function repoApi(cfg, method, path, body) {
    return api(cfg, method, `/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}${path}`, body);
  }

  /** Prüft Zugriff auf das Repository. Liefert { private, fullName }. */
  async function testRepo(cfg) {
    const r = await api(cfg, 'GET', `/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}`);
    return { private: !!r.private, fullName: r.full_name };
  }

  /** Liest die JSON-Datei. Liefert { data, sha } oder null, wenn sie noch nicht existiert. */
  async function readFile(cfg, path) {
    const base = `/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}`;
    const id = `${repoId(cfg)}/${path}`;
    const [dir, name] = splitPath(path);
    const list = LIST_DIRS.includes(dir) ? await listDir(cfg, dir) : null;
    if (list) {
      const sha = list.get(name);
      if (!sha) return null; // Ordner gelesen, Datei gibt es (noch) nicht
      const text = await cachedText(id, sha);
      if (text != null) {
        try { return { data: JSON.parse(text), sha }; } catch { /* beschädigt → neu laden */ }
      }
    }
    let meta;
    try {
      meta = await api(cfg, 'GET', `${base}/contents/${encPath(path)}`);
    } catch (e) {
      if (e.code === 'notfound') {
        await testRepo(cfg); // wirft, falls das Repo selbst fehlt → sonst existiert nur die Datei noch nicht
        return null;
      }
      throw e;
    }
    let text;
    if (meta.content && meta.encoding === 'base64') {
      text = b64decodeUtf8(meta.content);
    } else {
      // Dateien > 1 MB liefert die Contents-API ohne Inhalt → über die Blob-API holen
      const blob = await api(cfg, 'GET', `${base}/git/blobs/${meta.sha}`);
      text = b64decodeUtf8(blob.content);
    }
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new SyncError('invalid', `${path} im Repository ist kein gültiges JSON.`);
    }
    if (list) await keepText(id, meta.sha, text);
    return { data, sha: meta.sha };
  }

  /** Lädt eine beliebige Datei (z. B. Audio) roh als ArrayBuffer – bis 100 MB. */
  async function readRaw(cfg, path) {
    let res;
    try {
      res = await fetch(`${API}/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${encPath(path)}`, {
        cache: 'no-store',
        headers: {
          Accept: 'application/vnd.github.raw',
          Authorization: `Bearer ${cfg.token}`,
          'X-GitHub-Api-Version': '2022-11-28',
        },
      });
    } catch {
      throw new SyncError('network', 'Keine Verbindung zu GitHub.');
    }
    if (res.status === 401) throw new SyncError('auth', 'Token ungültig oder abgelaufen.', 401);
    if (res.status === 404) throw new SyncError('notfound', `${path} nicht gefunden.`, 404);
    if (!res.ok) throw new SyncError('other', `GitHub-Fehler ${res.status}`, res.status);
    return res.arrayBuffer();
  }

  async function writeFile(cfg, path, data, sha, message) {
    const base = `/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}`;
    const text = JSON.stringify(data, null, 1);
    const [dir, name] = splitPath(path);
    let r;
    try {
      r = await api(cfg, 'PUT', `${base}/contents/${encPath(path)}`, { message, content: b64encodeUtf8(text), ...(sha ? { sha } : {}) });
    } catch (e) {
      lists.delete(`${repoId(cfg)}:${dir}`); // Konflikt oder unklar, ob es ankam → Liste neu holen
      throw e;
    }
    const newSha = r.content.sha;
    if (LIST_DIRS.includes(dir)) {
      const list = await lists.get(`${repoId(cfg)}:${dir}`)?.promise.catch(() => null);
      list?.set(name, newSha);
      await keepText(`${repoId(cfg)}/${path}`, newSha, text);
    }
    return newSha;
  }

  /**
   * Holt den Stand, führt ihn mit dem lokalen zusammen und schreibt zurück, falls sich etwas geändert hat.
   * @param {string} path  Datei im Repo, z. B. "dehn.json"
   * @param {object} opts  { local, merge(local, remote) → merged, equals(a, b) → bool, message }
   * @returns {Promise<{ data: object, pushed: boolean, pulled: boolean }>}
   */
  async function syncFile(path, { local, merge, equals, message = 'Sync' }) {
    const cfg = getConfig();
    if (!cfg) throw new SyncError('auth', 'Sync ist nicht eingerichtet.');
    for (let attempt = 0; attempt < 3; attempt++) {
      const remote = await readFile(cfg, path);
      const merged = remote ? merge(local, remote.data) : local;
      const pulled = !!remote && !equals(merged, local);
      if (remote && equals(merged, remote.data)) return { data: merged, pushed: false, pulled };
      try {
        await writeFile(cfg, path, merged, remote?.sha, message);
        return { data: merged, pushed: true, pulled };
      } catch (e) {
        if (e.code === 'conflict' && attempt < 2) continue; // anderes Gerät war schneller → neu lesen und mergen
        throw e;
      }
    }
    throw new SyncError('conflict', 'Abgleich fehlgeschlagen (mehrfache gleichzeitige Änderung).');
  }

  return { getConfig, setConfig, clearConfig, testRepo, readFile, readRaw, writeFile, syncFile, repoApi, refresh, SyncError };
})();
