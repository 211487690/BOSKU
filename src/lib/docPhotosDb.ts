export interface DocPhotoItem {
  id: string;
  name: string;
  dataUrl: string;
  addedAt: number;
}

export interface NotaDocPhotosRecord {
  notaId: string;
  photos: DocPhotoItem[];
  updatedAt: number;
}

const DB_NAME = 'bosku_doc_photos_db';
const DB_VERSION = 1;
const STORE_NAME = 'nota_photos';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Browser tidak mendukung IndexedDB.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'notaId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Gagal membuka penyimpanan foto.'));
  });
}

export async function getAllDocPhotos(): Promise<Record<string, DocPhotoItem[]>> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const result: Record<string, DocPhotoItem[]> = {};
        const rows = (req.result || []) as NotaDocPhotosRecord[];
        rows.forEach((row) => {
          if (row && row.notaId) {
            result[row.notaId] = Array.isArray(row.photos) ? row.photos : [];
          }
        });
        resolve(result);
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return {};
  }
}

export async function saveDocPhotos(notaId: string, photos: DocPhotoItem[]): Promise<void> {
  const db = await openDb();
  return await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    if (photos.length === 0) {
      store.delete(notaId);
    } else {
      const record: NotaDocPhotosRecord = {
        notaId,
        photos,
        updatedAt: Date.now(),
      };
      store.put(record);
    }
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Gagal menyimpan foto dokumentasi.'));
    };
  });
}

export async function deleteDocPhotosByKeys(keys: string[]): Promise<void> {
  const uniqueKeys = Array.from(new Set(keys.filter(Boolean)));
  if (uniqueKeys.length === 0) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      uniqueKeys.forEach((key) => {
        store.delete(key);
      });
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error || new Error('Gagal menghapus foto dokumentasi.'));
      };
    });
  } catch {
    // IndexedDB unavailable — ignore gracefully
  }
}

export async function clearAllDocPhotos(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error || new Error('Gagal mengosongkan arsip foto dokumentasi.'));
      };
    });
  } catch {
    // IndexedDB unavailable — ignore gracefully
  }
}

/**
 * Compresses an uploaded or pasted image file to a crisp, lightweight JPEG data URL
 * (max edge 1400px, quality 0.82) suitable for A4 printing and fast IndexedDB storage.
 */
export function compressDocPhoto(file: File | Blob, maxEdge = 1400, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca berkas foto.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak valid.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > height && width > maxEdge) {
          height = Math.round((height * maxEdge) / width);
          width = maxEdge;
        } else if (height >= width && height > maxEdge) {
          width = Math.round((width * maxEdge) / height);
          height = maxEdge;
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia.'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
