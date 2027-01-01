import Database from "better-sqlite3";
import * as sqliteVec from "sqlite-vec";
import { randomUUID } from "crypto";
import fs from "fs";
import path from "path";
import os from "os";
import zlib from "zlib";
import { listPaths, listSourcePaths, resolveFile, sourceLocation } from "./source-files.js";

/** @typedef {import("better-sqlite3").Database} BetterSqlite3Database */
/** @typedef {NonNullable<ReturnType<typeof getSaveInfo>>} SaveEntry */
/** @typedef {NonNullable<ReturnType<typeof getMemoryBlockInfo>>} BlockEntry */

/** Extension appended to stored (gzip-compressed) database files. */
const ZIP_EXT = ".gz";

/** @type {Map<string, { db: BetterSqlite3Database, tempPath: string }>} */
const connections = new Map();

/**
 * @type {string | null}
 */
let cachedEmbeddingCacheDatabaseId = null;

/**
 * Create and open a brand new, empty SQLite database (with sqlite-vec loaded)
 * inside the OS temporary directory. This is the working database the caller
 * reads and writes through {@link runQuery} before persisting it with
 * {@link saveDatabase}.
 * @returns {{ id: string, db: BetterSqlite3Database }}
 */
export function newDatabase() {
  const id = randomUUID();
  const tempPath = path.join(os.tmpdir(), `dreamengine-${id}.sqlite`);

  console.log(`Creating new database at ${tempPath}`);

  const db = new Database(tempPath);
  sqliteVec.load(db);
  db.pragma("journal_mode = WAL");
  connections.set(id, { db, tempPath });
  return { id, db };
}

/**
 * Close the connection identified by the given UUID and delete its backing
 * temporary database file (including WAL/SHM sidecars).
 * @param {string} id - The UUID returned by newDatabase/loadDatabase.
 */
export function closeDatabase(id) {
  const entry = connections.get(id);
  if (!entry) return;
  entry.db.close();
  connections.delete(id);
  removeTemporaryDatabase(entry.tempPath);
}

/** @param {string} tempPath */
function removeTemporaryDatabase(tempPath) {
  for (const suffix of ["", "-wal", "-shm"]) {
    fs.rmSync(tempPath + suffix, { force: true });
  }
}

/**
 * Run a SQL query on the database identified by the given UUID.
 *
 * Return rows for queries and statements with RETURNING, or [] for statements without rows.
 *
 * @param {string} id - The UUID returned by newDatabase/loadDatabase.
 * @param {string} sql - The SQL statement to execute.
 * @param {any[] | Record<string, any>} [params=[]] - Positional or named parameters.
 * @returns {any[]}
 */
export function runQuery(id, sql, params = []) {
  const entry = connections.get(id);
  if (!entry) {
    throw new Error(`No database connection found for id "${id}".`);
  }
  const stmt = entry.db.prepare(sql);
  if (stmt.reader) return stmt.all(params);
  stmt.run(params);
  return [];
}

/**
 * The snapshot and its metadata share one extensionless path. Append the
 * suffix here so callers can use the same path for loading and inspection.
 * @param {string} root Absolute path to saves/ or sources/.
 * @param {string} key Path relative to that root.
 * @param {string} suffix One of .gz, .save.json or .memoryblock.json.
 */
function databaseFile(root, key, suffix) {
  if (typeof key !== "string" || !key || /[/. ]$|\.(gz|save\.json|memoryblock\.json)$/.test(key)) {
    throw new Error("Expected an extensionless database path");
  }
  return resolveFile(root, key + suffix);
}

/**
 * Save a snapshot under the script's full path. For example, script
 * `station/worlds/moon` and save name `Day 1` produce `Day 1.gz` and
 * `Day 1.save.json` in `saves/station/worlds/moon/`.
 * @param {string} root Absolute path to saves/.
 * @param {string} id Open database connection to snapshot.
 * @param {string} scriptPath Extensionless script path.
 * @param {string} saveName Single filename without the storage suffix.
 * @param {any} [metadata]
 */
export function saveAsSaveFile(root, id, scriptPath, saveName, metadata) {
  if (typeof scriptPath !== "string" || !scriptPath || scriptPath.endsWith(".js")) {
    throw new Error("Expected an extensionless script path");
  }
  if (typeof saveName !== "string" || !saveName || saveName.includes("/")) {
    throw new Error("Invalid save filename");
  }
  return saveDatabase(root, id, scriptPath + "/" + saveName, "save", saveName, metadata);
}

/**
 * Store a memory block alongside the other files in its repository.
 * @param {string} root Absolute path to sources/.
 * @param {string} id Open database connection to snapshot.
 * @param {string} blockPath Extensionless path, with @ for system blocks.
 * @param {string} blockName Display name stored in the JSON metadata.
 * @param {any} [metadata]
 * @param {boolean} [createOnly] Fail if either destination file already exists.
 * @param {boolean} [allowSystemWrite] Only the unpackaged Electron memory builder can edit system blocks.
 */
export function saveAsMemoryBlock(root, id, blockPath, blockName, metadata, createOnly, allowSystemWrite = false) {
  const location = sourceLocation(root, blockPath);
  if (blockPath.startsWith("@") && !allowSystemWrite) throw new Error("System memory blocks are read-only");
  return saveDatabase(location.root, id, location.key, "memoryblock", blockName, metadata, createOnly);
}

/**
 * @param {string} root
 * @param {string} id
 * @param {string} key
 * @param {"save" | "memoryblock"} type
 * @param {string} name
 * @param {any} metadata
 * @param {boolean} [createOnly]
 */
async function saveDatabase(root, id, key, type, name, metadata, createOnly = false) {
  if (typeof name !== "string" || !name) throw new Error("Invalid display name");
  const entry = connections.get(id);
  if (!entry) {
    throw new Error(`No database connection found for id "${id}".`);
  }

  const nameField = type === "save" ? "saveName" : "blockName";
  const json = JSON.stringify({ [nameField]: name, metadata: metadata ?? null }, null, 2);

  // Take a consistent, pristine copy via SQLite's online backup API, then
  // gzip it into place. The backup correctly accounts for WAL state.
  const backupPath = path.join(os.tmpdir(), `dreamengine-backup-${randomUUID()}.sqlite`);
  let compressed;
  try {
    await entry.db.backup(backupPath);
    compressed = zlib.gzipSync(fs.readFileSync(backupPath));
  } finally {
    fs.rmSync(backupPath, { force: true });
  }

  // Listings discover entries by their JSON files. Publish metadata last so
  // a new entry becomes visible only once its snapshot is in place.
  const absPath = databaseFile(root, key, ZIP_EXT);
  const sidecar = databaseFile(root, key, "." + type + ".json");
  for (const file of [absPath, sidecar]) {
    if (fs.existsSync(file) && !fs.statSync(file).isFile()) throw new Error("Expected a file");
  }
  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  const temp = absPath + "." + randomUUID();
  const tempInfo = temp + ".json";
  try {
    fs.writeFileSync(temp, compressed, { flag: "wx" });
    fs.writeFileSync(tempInfo, json, { flag: "wx" });
    if (createOnly) {
      fs.copyFileSync(temp, absPath, fs.constants.COPYFILE_EXCL);
      try {
        fs.copyFileSync(tempInfo, sidecar, fs.constants.COPYFILE_EXCL);
      } catch (error) {
        fs.unlinkSync(absPath);
        throw error;
      }
    } else {
      // The two renames are separate operations. Keep the old snapshot so
      // we can restore it if replacing the metadata fails.
      const previous = fs.existsSync(absPath) ? temp + ".previous" : null;
      if (previous) fs.renameSync(absPath, previous);
      try {
        fs.renameSync(temp, absPath);
        fs.renameSync(tempInfo, sidecar);
      } catch (error) {
        if (previous) fs.renameSync(previous, absPath);
        else if (!fs.existsSync(temp)) fs.unlinkSync(absPath);
        throw error;
      }
      if (previous) fs.unlinkSync(previous);
    }
  } finally {
    fs.rmSync(temp, { force: true });
    fs.rmSync(tempInfo, { force: true });
  }
}

/** Open a temporary copy of a compressed snapshot.
 * @param {string} root
 * @param {string} key
 */
export async function loadDatabase(root, key) {
  const raw = zlib.gunzipSync(fs.readFileSync(databaseFile(root, key, ZIP_EXT)));
  const id = randomUUID();
  const tempPath = path.join(os.tmpdir(), `dreamengine-${id}.sqlite`);
  let db;
  try {
    fs.writeFileSync(tempPath, raw);
    db = new Database(tempPath);
    sqliteVec.load(db);
    db.pragma("journal_mode = WAL");
    connections.set(id, { db, tempPath });
    return { id, db };
  } catch (error) {
    db?.close();
    removeTemporaryDatabase(tempPath);
    throw error;
  }
}

/** Resolve @ only for memory blocks. Saves for system worlds still live under saves/.
 * @param {string} sources
 * @param {string} blockPath
 */
export function loadMemoryBlock(sources, blockPath) {
  const { root, key } = sourceLocation(sources, blockPath);
  return loadDatabase(root, key);
}

/** @param {string} name */
function quoteIdentifier(name) {
  return '"' + name.replace(/"/g, '""') + '"';
}

/**
 * Append collective memories and their holders with fresh memory IDs, keeping blobs and 64-bit integers
 * in-process. The transaction nests as a savepoint in an active game transaction.
 * @param {string} id
 * @param {string} memoryBlocksRoot
 * @param {string} blockPath
 * @returns {Promise<DEMemoryBlock>}
 */
export async function importMemoryBlock(id, memoryBlocksRoot, blockPath) {
  const target = connections.get(id)?.db;
  if (!target) throw new Error(`No database connection found for id "${id}".`);
  const block = { id: blockPath };
  const imported = target.prepare("SELECT 1 FROM main.collective_memory WHERE source_block_id = ? LIMIT 1");
  if (imported.get(block.id)) return block;

  const source = await loadMemoryBlock(memoryBlocksRoot, blockPath);
  try {
    // first let's check that the table exists at all, if it doesn't exist then it is technically valid but empty and we can just return the block id
    const tableExists = source.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='collective_memory'").get();
    if (!tableExists) {
      return block;
    }

    // table_info omits generated and hidden columns. Use the same names on both
    // sides so column order can change and destination-only defaults still apply.
    const columns = /** @type {string[]} */ (
      source.db.prepare("SELECT name FROM pragma_table_info('collective_memory')").pluck().all()
    );
    if (!columns.includes("memory_id")) {
      throw new Error("Expected a collective_memory table with a memory_id column.");
    }
    // Assign fresh numeric IDs and override any provenance in the source.
    const fields = columns.filter(name => name !== "memory_id" && name !== "source_block_id").map(quoteIdentifier);
    const read = source.db.prepare(
      `SELECT ${["memory_id", ...fields].join(", ")} FROM main.collective_memory ORDER BY memory_id`
    ).raw().safeIntegers();
    const names = ["source_block_id", ...fields];
    const insert = target.prepare(
      `INSERT INTO main.collective_memory (${names.join(", ")}) VALUES (${names.map(() => "?").join(", ")})`
    ).safeIntegers();
    const readHolders = source.db.prepare(`
      SELECT character_id, confidence, acquired_from, learned_time, learned_at, learned_at_location_id, level
      FROM main.collective_memory_holders WHERE memory_id = ?
    `).raw().safeIntegers();
    const insertHolder = target.prepare(`
      INSERT INTO main.collective_memory_holders (
        memory_id, character_id, confidence, acquired_from, learned_time, learned_at, learned_at_location_id, level
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    target.transaction(() => {
      // Another caller may have finished while the source was opening.
      if (imported.get(block.id)) return;
      for (const row of read.iterate()) {
        const [sourceMemoryId, ...values] = /** @type {any[]} */ (row);
        const { lastInsertRowid: memoryId } = insert.run(block.id, ...values);
        for (const holder of readHolders.iterate(sourceMemoryId)) {
          insertHolder.run(memoryId, .../** @type {any[]} */ (holder));
        }
      }
    })();
    return block;
  } finally {
    closeDatabase(source.id);
  }
}

/** @param {string} root @param {string} key @param {string} suffix */
function readInfo(root, key, suffix) {
  const file = databaseFile(root, key, suffix);
  if (!fs.existsSync(file)) return null;
  const info = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!info || typeof info !== "object" || Array.isArray(info)) throw new Error("Invalid metadata");
  return info;
}

/**
 * Derive both names from the current path so moving or renaming the file
 * pair takes effect without editing the JSON.
 * @param {string} root
 * @param {string} savePath
 */
export function getSaveInfo(root, savePath) {
  const info = readInfo(root, savePath, ".save.json");
  if (!info) return null;
  const scriptPath = path.posix.dirname(savePath);
  return { path: savePath, scriptPath, saveName: path.posix.basename(savePath), metadata: info.metadata ?? null };
}

/** @param {string} root @param {string} blockPath */
export function getMemoryBlockInfo(root, blockPath) {
  const location = sourceLocation(root, blockPath);
  const info = readInfo(location.root, location.key, ".memoryblock.json");
  if (!info) return null;
  return { path: blockPath, blockName: info.blockName, metadata: info.metadata ?? null };
}

/**
 * Read the matching JSON files without decompressing any databases.
 * A malformed entry should leave the rest of the listing available.
 * @template T
 * @param {string} root
 * @param {Iterable<string>} keys
 * @param {(root: string, key: string) => T | null} getInfo
 */
function listInfo(root, keys, getInfo) {
  const entries = [];
  for (const key of keys) {
    try {
      const info = getInfo(root, key);
      if (info) entries.push(info);
    } catch (error) {
      console.warn("Skipping unreadable metadata", key, error);
    }
  }
  return entries;
}

/** List all saves or only those belonging to an exact script path.
 * @param {string} root
 * @param {string} [scriptPath]
 */
export function listSaveFiles(root, scriptPath) {
  return listInfo(root, listPaths(root, ".save.json"), getSaveInfo)
    .filter(info => scriptPath == null || info.scriptPath === scriptPath)
    .sort((a, b) => String(a.saveName).localeCompare(String(b.saveName)));
}

/** @param {string} root */
export function listMemoryBlocks(root) {
  return listInfo(root, listSourcePaths(root, ".memoryblock.json"), getMemoryBlockInfo)
    .sort((a, b) => String(a.blockName).localeCompare(String(b.blockName)));
}

/**
 * Require the matching metadata before deleting a snapshot. A repository
 * can also contain unrelated .gz assets.
 * @param {string} root
 * @param {string} key
 * @param {"save" | "memoryblock"} type
 */
export function deleteDatabase(root, key, type) {
  if (type === "memoryblock" && key.startsWith("@")) throw new Error("System memory blocks are read-only");
  const file = databaseFile(root, key, ZIP_EXT);
  const sidecar = databaseFile(root, key, "." + type + ".json");
  if (!fs.existsSync(sidecar)) throw new Error("Database metadata not found");
  fs.rmSync(file, { force: true });
  fs.unlinkSync(sidecar);
}

/**
 * @param {string} root - Absolute path to the root folder containing the embedding cache database.
 * @returns {Promise<string>} - The ID of the embedding cache database.
 */
export async function getEmbeddingCacheDatabaseId(root) {
  if (cachedEmbeddingCacheDatabaseId) {
    return cachedEmbeddingCacheDatabaseId;
  }

  const id = randomUUID();

  // create the database at root/embedding_cache.sqlite if it doesn't exist
  const embeddingCacheDbPath = path.join(root, "embedding_cache.sqlite");

  const db = new Database(embeddingCacheDbPath);
  sqliteVec.load(db);
  db.pragma("journal_mode = WAL");

  db.exec(`
    CREATE TABLE IF NOT EXISTS embeddings (
      hash BLOB NOT NULL,
      model TEXT NOT NULL,
      embedding BLOB NOT NULL,
      PRIMARY KEY (hash, model)
    );
  `);

  connections.set(id, { db, tempPath: embeddingCacheDbPath });

  cachedEmbeddingCacheDatabaseId = id;
  return cachedEmbeddingCacheDatabaseId;
}
