import Database from "better-sqlite3";
import * as sqliteVec from "sqlite-vec";
import { randomUUID } from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "node:url";
import os from "os";
import zlib from "zlib";
import { SYSTEM_MEMORYBLOCKS } from "./default-memoryblocks/index.js";

/** @typedef {import("better-sqlite3").Database} BetterSqlite3Database */

/**
 * @typedef {Object} SaveEntry
 * @property {string} namespace - Script namespace the save belongs to.
 * @property {string} scriptId - Script id the save belongs to.
 * @property {string} file - Save ID supplied when saving.
 * @property {string} saveName - Human-readable name of the save.
 * @property {any} metadata - Arbitrary JSON metadata, or null.
 */

/**
 * @typedef {Object} BlockEntry
 * @property {string} namespace - Script namespace the save belongs to.
 * @property {string} file - Memory block ID supplied when saving.
 * @property {string} blockName - Human-readable name of the block save.
 * @property {any} metadata - Arbitrary JSON metadata, or null.
 */


/** Extension appended to stored (gzip-compressed) database files. */
const ZIP_EXT = ".gz";

/** @type {Map<string, { db: BetterSqlite3Database, tempPath: string }>} */
const connections = new Map();

/** @type {Map<string, BetterSqlite3Database>} Maps a resolved saves root → its open index database. */
const indexDbs = new Map();

/**
 * @type {string | null}
 */
let cachedEmbeddingCacheDatabaseId = null;

/**
 * Open (creating if needed) the `index.sqlite` tracking database at the root of
 * a saves folder. The handle is cached per resolved saves root.
 * @param {string} savesRoot - Absolute path to the saves folder.
 * @returns {BetterSqlite3Database}
 */
function getIndexDb(savesRoot) {
  const resolved = path.resolve(savesRoot);
  const cached = indexDbs.get(resolved);
  if (cached) return cached;

  fs.mkdirSync(resolved, { recursive: true });
  const db = new Database(path.join(resolved, "index.sqlite"));
  db.pragma("journal_mode = WAL");
  db.exec(`
    CREATE TABLE IF NOT EXISTS saves (
      namespace TEXT NOT NULL,
      script_id TEXT NOT NULL,
      file TEXT NOT NULL,
      save_name TEXT NOT NULL,
      metadata  TEXT,
      PRIMARY KEY (namespace, script_id, file)
    );
    CREATE TABLE IF NOT EXISTS blocks (
      namespace TEXT NOT NULL,
      file TEXT NOT NULL,
      block_name TEXT NOT NULL,
      metadata TEXT,
      PRIMARY KEY (namespace, file)
    );
  `);
  indexDbs.set(resolved, db);
  return db;
}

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
 * Persist a pristine, gzip-compressed copy of an open database into the saves
 * folder and record it in the `index.sqlite` tracking database.
 *
 * Save files are stored under `<savesRoot>/<namespace>/<scriptId>/<fileName>.gz`.
 * Memory blocks omit the scriptId directory. Both overwrite existing files.
 *
 * @param {"savefile" | "memoryblock" | "system-memoryblock"} type - Type of save
 * @param {string} id - UUID of the open connection to snapshot.
 * @param {string} savesRoot - Absolute path to the saves folder.
 * @param {string} namespace - Script namespace (used as a subdirectory).
 * @param {string|null} scriptId - Script id (used as a subdirectory, if any).
 * @param {string} saveName - Human-readable name of the save.
 * @param {string} fileName - Base file name supplied by the user (no extension).
 * @param {any} [metadata] - Arbitrary JSON metadata to store alongside the save.
 * @param {boolean} [createOnly] - Fail if the destination already exists.
 * @returns {Promise<void>} The stored path, relative to savesRoot.
 */
export async function saveDatabase(type, id, savesRoot, namespace, scriptId, saveName, fileName, metadata, createOnly = false) {
  if (type === "savefile" && !scriptId) {
    throw new Error("scriptId is required for savefile type.");
  } else if ((type === "memoryblock" || type === "system-memoryblock") && scriptId) {
    throw new Error("scriptId must be null for memoryblock type.");
  }

  const entry = connections.get(id);
  if (!entry) {
    throw new Error(`No database connection found for id "${id}".`);
  }

  const relPath = scriptId ? path.join(namespace, scriptId, fileName + ZIP_EXT) : path.join(namespace, fileName + ZIP_EXT);
  const absPath = path.join(savesRoot, relPath);
  fs.mkdirSync(path.dirname(absPath), { recursive: true });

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

  if (type !== "system-memoryblock") {
    const index = getIndexDb(savesRoot);
    const metadataJson = metadata == null ? null : JSON.stringify(metadata);
    if (type === "memoryblock" && createOnly) {
      // Reserve the index entry and file exclusively so concurrent creates cannot overwrite a block.
      let created = false;
      try {
        index.transaction(() => {
          index.prepare(`
          INSERT INTO blocks (namespace, file, block_name, metadata)
          VALUES (?, ?, ?, ?)
        `).run(namespace, fileName, saveName, metadataJson);
          const fd = fs.openSync(absPath, "wx");
          created = true;
          try {
            fs.writeFileSync(fd, compressed);
          } finally {
            fs.closeSync(fd);
          }
        }).immediate();
      } catch (error) {
        if (created) fs.rmSync(absPath, { force: true });
        throw error;
      }
      return;
    }

    fs.writeFileSync(absPath, compressed);
    if (type === "savefile") {
      index
        .prepare(`
        INSERT INTO saves (namespace, script_id, file, save_name, metadata)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(namespace, script_id) DO UPDATE SET
          file      = excluded.file,
          save_name = excluded.save_name,
          metadata  = excluded.metadata;
      `)
        .run(namespace, scriptId, fileName, saveName, metadataJson);
    } else if (type === "memoryblock") {
      index
        .prepare(`
        INSERT INTO blocks (namespace, file, block_name, metadata)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(namespace, file) DO UPDATE SET
          file       = excluded.file,
          block_name = excluded.block_name,
          metadata  = excluded.metadata;
      `)
        .run(namespace, fileName, saveName, metadataJson);
    }
  }

  return;
}

/**
 * Load a previously saved database from the store: decompress it, write the
 * copy to the OS temporary directory and open it (with sqlite-vec loaded). The
 * returned id can be used with {@link runQuery} and passed back to
 * {@link saveDatabase} to overwrite the stored copy.
 *
 * @param {"savefile" | "memoryblock"} type - Type of save
 * @param {string} savesRoot - Absolute path to the saves folder.
 * @param {string} namespace - Script namespace the save belongs to.
 * @param {string | null} scriptId - Script id the save belongs to.
 * @param {string} fileName - Base file name supplied when saving (no extension).
 * @returns {Promise<{ id: string, db: BetterSqlite3Database }>}
 */
export async function loadDatabase(type, savesRoot, namespace, scriptId, fileName) {
  if (type === "savefile" && !scriptId) {
    throw new Error("scriptId is required for savefile type.");
  } else if (type === "memoryblock" && scriptId) {
    throw new Error("scriptId must be null for memoryblock type.");
  }

  let relPath = scriptId ? path.join(namespace, scriptId, fileName + ZIP_EXT) : path.join(namespace, fileName + ZIP_EXT);
  let resolvedRoot = path.resolve(savesRoot);
  let absPath = path.resolve(resolvedRoot, relPath);
  /** @param {string} root @param {string} target */
  const assertInsideRoot = (root, target) => {
    const relative = path.relative(root, target);
    if (!relative || relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
      throw new Error("File must be inside " + savesRoot + ": " + relPath.split(path.sep).join("/"));
    }
  };
  assertInsideRoot(resolvedRoot, absPath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`File does not exist: ${absPath.split(path.sep).join("/")}`);
  }

  // Resolve symlinks and junctions as well, so an in-root link cannot escape.
  const realRoot = fs.realpathSync(resolvedRoot);
  const realPath = fs.realpathSync(absPath);
  assertInsideRoot(realRoot, realPath);

  const raw = zlib.gunzipSync(fs.readFileSync(realPath));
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

/** @param {string} name */
function quoteIdentifier(name) {
  return '"' + name.replace(/"/g, '""') + '"';
}

/**
 * Append collective memories and their holders with fresh memory IDs, keeping blobs and 64-bit integers
 * in-process. The transaction nests as a savepoint in an active game transaction.
 * @param {string} id
 * @param {string} memoryBlocksRoot
 * @param {string} namespace
 * @param {string} fileName
 * @returns {Promise<DEMemoryBlock>}
 */
export async function importMemoryBlock(id, memoryBlocksRoot, namespace, fileName) {
  const target = connections.get(id)?.db;
  if (!target) throw new Error(`No database connection found for id "${id}".`);
  const block = { id: `${namespace}/${fileName}` };
  const imported = target.prepare("SELECT 1 FROM main.collective_memory WHERE source_block_id = ? LIMIT 1");
  if (imported.get(block.id)) return block;

  const source = await loadDatabase("memoryblock", memoryBlocksRoot, namespace, null, fileName);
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

/**
 * List the saves recorded in `index.sqlite` for a given script namespace/id.
 * @param {"savefile" | "memoryblock"} type - Type of save
 * @param {string} savesRoot - Absolute path to the saves folder.
 * @param {string} namespace - Script namespace to filter by.
 * @param {string|null} scriptId - Script id to filter by.
 * @returns {SaveEntry[] | BlockEntry[]}
 */
export function listDatabases(type, savesRoot, namespace, scriptId) {
  if (type === "savefile" && !scriptId) {
    throw new Error("scriptId is required for savefile type.");
  } else if (type === "memoryblock" && scriptId) {
    throw new Error("scriptId must be null for memoryblock type.");
  }

  if (type === "savefile") {
    const rows = /** @type {any[]} */ (
      getIndexDb(savesRoot)
        .prepare(`
        SELECT namespace, script_id, file, save_name, metadata
        FROM saves
        WHERE namespace = ? AND script_id = ?
        ORDER BY save_name;
      `)
        .all([namespace, scriptId])
    );
    return rows.map((r) => ({
      namespace: r.namespace,
      scriptId: r.script_id,
      file: r.file,
      saveName: r.save_name,
      metadata: r.metadata ? JSON.parse(r.metadata) : null,
    }));
  } else {
    const rows = /** @type {any[]} */ (
      getIndexDb(savesRoot)
        .prepare(type === "memoryblock" ? `
        SELECT namespace, file, block_name, metadata
        FROM blocks
        WHERE namespace = ?
        ORDER BY block_name;
      ` : `
        SELECT namespace, script_id, file, save_name, metadata
        FROM saves
        WHERE namespace = ? AND script_id = ?
        ORDER BY save_name;
      `)
        .all(type === "memoryblock" ? [namespace] : [namespace, scriptId])
    );
    /**
     * @type {BlockEntry[]}
     */
    const resultsExpecting = rows.map((r) => ({
      namespace: r.namespace,
      file: r.file,
      blockName: r.block_name,
      metadata: r.metadata ? JSON.parse(r.metadata) : null,
    }));

    const systemMemoryBlocksFiltered = SYSTEM_MEMORYBLOCKS.filter((block) => block.namespace === namespace);

    // because these are memory blocks there are actually also system memoryblocks
    return [...resultsExpecting, ...systemMemoryBlocksFiltered];
  }
}

/**
 * Look up the indexed record for a stored database path.
 * @param {string} savesRoot - Absolute path to the saves or memoryblocks folder.
 * @param {string} namespace
 * @param {string} fileName - Base file name supplied when saving (no extension).
 * @param {string | null} [scriptId] - Script id for a save file. Omit for a memory block.
 * @returns {SaveEntry | BlockEntry | null}
 */
export function getDatabaseInfo(savesRoot, namespace, fileName, scriptId) {
  const index = getIndexDb(savesRoot);
  if (scriptId != null) {
    const entry = /** @type {SaveEntry | undefined} */ (index.prepare(`
      SELECT namespace, script_id AS scriptId, file, save_name AS saveName, metadata
      FROM saves
      WHERE namespace = ? AND script_id = ? AND file = ?
    `).get(namespace, scriptId, fileName));
    return entry ? { ...entry, metadata: entry.metadata ? JSON.parse(entry.metadata) : null } : null;
  }

  const entry = /** @type {BlockEntry | undefined} */ (index.prepare(`
    SELECT namespace, file, block_name AS blockName, metadata
    FROM blocks
    WHERE namespace = ? AND file = ?
  `).get(namespace, fileName));
  if (entry) {
    return { ...entry, metadata: entry.metadata ? JSON.parse(entry.metadata) : null };
  }
  return SYSTEM_MEMORYBLOCKS.find(block => block.namespace === namespace && block.file === fileName) ?? null;
}

/**
 * List the distinct namespaces of stored and system memory blocks.
 * @param {string} memoryBlocksRoot - Absolute path to the memoryblocks folder.
 * @returns {string[]}
 */
export function listMemoryBlocksNamespaces(memoryBlocksRoot) {
  const rows = /** @type {{ namespace: string }[]} */ (
    getIndexDb(memoryBlocksRoot).prepare("SELECT DISTINCT namespace FROM blocks").all()
  );
  const namespaces = new Set(rows.map(({ namespace }) => namespace));
  for (const { namespace } of SYSTEM_MEMORYBLOCKS) {
    namespaces.add(namespace);
  }
  return [...namespaces].sort();
}

/**
 * Delete a stored save from disk and remove its entry from the `index.sqlite`
 * tracking database.
 *
 * @param {"savefile" | "memoryblock"} type - Type of save
 * @param {string} savesRoot - Absolute path to the saves folder.
 * @param {string} namespace - Script namespace the save belongs to.
 * @param {string|null} scriptId - Script id the save belongs to.
 * @param {string} fileName - Base file name supplied when saving (no extension).
 * @returns {void}
 */
export function deleteDatabase(type, savesRoot, namespace, scriptId, fileName) {
  if (type === "savefile" && !scriptId) {
    throw new Error("scriptId is required for savefile type.");
  } else if (type === "memoryblock" && scriptId) {
    throw new Error("scriptId must be null for memoryblock type.");
  }

  const relPath = scriptId ? path.join(namespace, scriptId, fileName + ZIP_EXT) : path.join(namespace, fileName + ZIP_EXT);
  const absPath = path.join(savesRoot, relPath);
  const relPosix = relPath.split(path.sep).join("/");

  fs.rmSync(absPath, { force: true });

  if (type === "savefile") {
    getIndexDb(savesRoot)
      .prepare(`
      DELETE FROM saves
      WHERE namespace = ? AND script_id = ? AND file = ?;
    `)
      .run(namespace, scriptId, fileName);
  } else if (type === "memoryblock") {
    getIndexDb(savesRoot)
      .prepare(`
        DELETE FROM blocks
        WHERE namespace = ? AND file = ?;
      `)
      .run(namespace, fileName);
  }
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
