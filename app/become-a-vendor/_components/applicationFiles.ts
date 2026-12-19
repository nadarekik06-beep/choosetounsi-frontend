/**
 * The seller's photos, kept in IndexedDB only for the Google sign-in round trip (the page
 * leaves for Google and comes back, so memory is lost). Saved when the account modal opens,
 * restored once after the return, then deleted. Every function fails quietly: without
 * IndexedDB (private mode, old browser) the seller simply re-adds the photos, as before.
 */
const DB = 'ct_vendor_apply_files'
const STORE = 'files'
const KEY = 'pending'
const MAX_AGE_MS = 60 * 60 * 1000   // a sign-in takes minutes, not days

export interface PendingFiles {
  profile: File | null
  samples: { file: File; caption: string }[]
  savedAt: number
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE) }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(db => new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode)
    const req = fn(tx.objectStore(STORE))
    tx.oncomplete = () => { db.close(); resolve(req.result) }
    tx.onerror = tx.onabort = () => { db.close(); reject(tx.error) }
  }))
}

export async function savePendingFiles(profile: File | null, samples: { file: File | null; caption: string }[]): Promise<void> {
  try {
    const mine = samples.filter((s): s is { file: File; caption: string } => !!s.file)
    if (!profile && mine.length === 0) { await clearPendingFiles(); return }
    await run('readwrite', s => s.put({ profile, samples: mine.map(m => ({ file: m.file, caption: m.caption })), savedAt: Date.now() } satisfies PendingFiles, KEY))
  } catch { /* the seller re-adds the photos */ }
}

/** Reads the saved photos and deletes them in the same go. */
export async function takePendingFiles(): Promise<PendingFiles | null> {
  try {
    const v = await run<PendingFiles | undefined>('readonly', s => s.get(KEY))
    await clearPendingFiles()
    if (!v || Date.now() - v.savedAt > MAX_AGE_MS) return null
    return v
  } catch { return null }
}

export async function clearPendingFiles(): Promise<void> {
  try { await run('readwrite', s => s.delete(KEY)) } catch { /* nothing to clear */ }
}
