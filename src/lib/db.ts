/**
 * IndexedDB：已看标记。
 * 数据落在 youtube.com 页面源下，内容脚本与页面同源，读写不经过网络。
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

export interface WatchedEntry {
  videoId: string;
  position: number;
  duration: number;
  ratio: number;
  updatedAt: number;
}

interface YewlyDB extends DBSchema {
  watched: {
    key: string;
    value: WatchedEntry;
  };
}

const DB_NAME = 'yewlycat';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<YewlyDB>> | null = null;

function getDb(): Promise<IDBPDatabase<YewlyDB>> {
  if (!dbPromise) {
    dbPromise = openDB<YewlyDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('watched')) {
          db.createObjectStore('watched', { keyPath: 'videoId' });
        }
      },
    }).catch((error) => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

export async function saveWatched(entry: WatchedEntry): Promise<void> {
  try {
    const db = await getDb();
    await db.put('watched', entry);
  } catch (error) {
    console.warn('[YewlyCat:db] 写入已看记录失败', error);
  }
}

export async function getWatchedMany(videoIds: string[]): Promise<Map<string, WatchedEntry>> {
  const result = new Map<string, WatchedEntry>();
  if (videoIds.length === 0) return result;
  try {
    const db = await getDb();
    const tx = db.transaction('watched', 'readonly');
    await Promise.all(
      videoIds.map(async (id) => {
        const entry = await tx.store.get(id);
        if (entry) result.set(id, entry);
      }),
    );
    await tx.done;
  } catch (error) {
    console.warn('[YewlyCat:db] 批量读取失败', error);
  }
  return result;
}

export async function clearWatched(): Promise<void> {
  try {
    const db = await getDb();
    await db.clear('watched');
  } catch (error) {
    console.warn('[YewlyCat:db] 清空失败', error);
  }
}
