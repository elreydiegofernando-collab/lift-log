// Key-value storage on the phone: IndexedDB first, localStorage if IndexedDB is not available.
// Everything is read into memory once at startup; writes go to memory and then to disk.
import { DB_NAME } from './config.js';

const STORE = 'kv';
const LS_PREFIX = DB_NAME + ':data:';
const cache = new Map();
let db = null;
export let backend = 'memory';

function openDB() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in self) || !self.indexedDB) { reject(new Error('no indexedDB')); return; }
    let req;
    try { req = indexedDB.open(DB_NAME, 1); } catch (e) { reject(e); return; }
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('indexedDB blocked'));
  });
}

const asPromise = (r) => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
const txDone = (tx) => new Promise((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); });

function loadFromLocalStorage() {
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith(LS_PREFIX)) {
      try { cache.set(k.slice(LS_PREFIX.length), JSON.parse(localStorage.getItem(k))); } catch { /* skip a damaged entry */ }
    }
  }
}

export async function init() {
  try {
    db = await openDB();
    const os = db.transaction(STORE, 'readonly').objectStore(STORE);
    const [keys, values] = await Promise.all([asPromise(os.getAllKeys()), asPromise(os.getAll())]);
    keys.forEach((k, i) => cache.set(k, values[i]));
    backend = 'indexeddb';
  } catch {
    db = null;
    try { loadFromLocalStorage(); backend = 'localstorage'; } catch { backend = 'memory'; }
  }
  // Ask the browser to keep this data (no prompt on most phones; a quiet no if refused).
  try { navigator.storage?.persist?.().catch(() => {}); } catch { /* ignore */ }
}

export function get(key, fallback) {
  return cache.has(key) ? JSON.parse(JSON.stringify(cache.get(key))) : fallback;
}

export async function set(key, value) {
  const copy = JSON.parse(JSON.stringify(value));
  cache.set(key, copy);
  if (db) {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(copy, key);
      await txDone(tx);
      return;
    } catch { /* fall through to localStorage */ }
  }
  if (backend !== 'memory') {
    try { localStorage.setItem(LS_PREFIX + key, JSON.stringify(copy)); } catch { /* storage full or blocked */ }
  }
}

export async function del(key) {
  cache.delete(key);
  if (db) {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(key);
      await txDone(tx);
    } catch { /* ignore */ }
  }
  try { localStorage.removeItem(LS_PREFIX + key); } catch { /* ignore */ }
}
