// Historia wiadomości w IndexedDB — wspólna dla strony (app.js) i service workera (sw.js).
const DB_NAME = 'rusticus';
const STORE = 'historia';
const KEEP = 100;

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function addMessage(msg) {
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    store.add(msg);
    // najstarsze ponad limit usuwamy
    const keys = store.getAllKeys();
    keys.onsuccess = () => {
      const extra = keys.result.length - KEEP;
      for (let i = 0; i < extra; i++) store.delete(keys.result[i]);
    };
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

async function allMessages() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE).objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result.reverse());
    req.onerror = () => reject(req.error);
  });
}
