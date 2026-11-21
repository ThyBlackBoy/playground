// IndexedDB persistence for Great Wide Naija (M8 / Verify Check #7).
//
// Stores player state, GPS bookmarks, selected wardrobe outfit, sky-ring records,
// and calendar settings across reloads, plus exposes a deterministic byte-identical
// round-trip check for tests/verify.mjs.

const DB_NAME = 'great-wide-naija-v1';
const STORE_NAME = 'saves';
const DB_VERSION = 1;
const MAIN_KEY = 'player-profile';

function openDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

async function putRecord(key, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(value, key);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error || new Error('IDB put failed')); };
  });
}

async function getRecord(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = () => { db.close(); resolve(req.result ?? null); };
    req.onerror = () => { db.close(); reject(req.error || new Error('IDB get failed')); };
  });
}

export function createPersistence() {
  const DEFAULT_PROFILE = {
    version: 1,
    outfit: 'explorer',
    month: 3,
    hour: 17.5,
    bookmarks: [
      { name: 'Victoria Island, Lagos', lat: 6.4281, lng: 3.4219 },
      { name: 'Lekki-Ikoyi Link Bridge', lat: 6.4474, lng: 3.4578 },
      { name: 'Abuja National Mosque', lat: 9.0609, lng: 7.4900 },
      { name: 'Olumo Rock, Abeokuta', lat: 7.1667, lng: 3.3489 },
      { name: 'Obudu Mountain Resort', lat: 6.3822, lng: 9.3736 }
    ],
    bestRingTimes: {},
    unlockedLandmarks: ['Zuma Rock'],
    lastLocation: null
  };

  let profile = JSON.parse(JSON.stringify(DEFAULT_PROFILE));
  let loaded = false;

  async function load() {
    try {
      const saved = await getRecord(MAIN_KEY);
      if (saved && typeof saved === 'object') {
        profile = {
          ...DEFAULT_PROFILE,
          ...saved,
          bookmarks: Array.isArray(saved.bookmarks) && saved.bookmarks.length > 0
            ? saved.bookmarks
            : DEFAULT_PROFILE.bookmarks,
          bestRingTimes: saved.bestRingTimes && typeof saved.bestRingTimes === 'object'
            ? saved.bestRingTimes
            : {},
          unlockedLandmarks: Array.isArray(saved.unlockedLandmarks)
            ? saved.unlockedLandmarks
            : DEFAULT_PROFILE.unlockedLandmarks
        };
      }
      loaded = true;
    } catch {
      loaded = true;
    }
    return profile;
  }

  async function save(patch = null) {
    if (patch && typeof patch === 'object') {
      Object.assign(profile, patch);
    }
    try {
      await putRecord(MAIN_KEY, profile);
      return true;
    } catch {
      return false;
    }
  }

  function addBookmark(name, lat, lng) {
    const cleanName = String(name || 'Saved Spot').trim().slice(0, 40) || 'Saved Spot';
    const existing = profile.bookmarks.findIndex((b) => b.name.toLowerCase() === cleanName.toLowerCase());
    const entry = { name: cleanName, lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) };
    if (existing >= 0) profile.bookmarks[existing] = entry;
    else profile.bookmarks.unshift(entry);
    if (profile.bookmarks.length > 16) profile.bookmarks.length = 16;
    save();
    return entry;
  }

  function removeBookmark(index) {
    if (index >= 0 && index < profile.bookmarks.length) {
      profile.bookmarks.splice(index, 1);
      save();
    }
  }

  function recordRingTime(courseId, seconds) {
    const prev = profile.bestRingTimes[courseId];
    if (prev == null || seconds < prev) {
      profile.bestRingTimes[courseId] = Number(seconds.toFixed(2));
      save();
      return true;
    }
    return false;
  }

  function unlockLandmark(name) {
    if (!name || profile.unlockedLandmarks.includes(name)) return false;
    profile.unlockedLandmarks.push(name);
    save();
    return true;
  }

  /** Deterministic byte-identical IndexedDB round-trip check for verify.mjs (#7). */
  async function verifyRoundTrip() {
    const testKey = 'verify-roundtrip-sentinel';
    const payload = {
      v: 1,
      seed: 20261121,
      outfit: 'super-eagle',
      month: 8,
      hour: 17.5,
      gps: { lat: 6.4281, lng: 3.4219, name: 'Victoria Island' },
      bookmarks: [{ name: 'Zuma Rock', lat: 9.1306, lng: 7.2336 }],
      bestRingTimes: { lagos: 42.15 }
    };
    const serializedIn = JSON.stringify(payload);
    await putRecord(testKey, payload);
    const readBack = await getRecord(testKey);
    const serializedOut = JSON.stringify(readBack);
    return {
      passed: serializedIn === serializedOut && serializedIn.length > 0,
      bytes: serializedIn.length
    };
  }

  return {
    get profile() { return profile; },
    get loaded() { return loaded; },
    load,
    save,
    addBookmark,
    removeBookmark,
    recordRingTime,
    unlockLandmark,
    verifyRoundTrip
  };
}
