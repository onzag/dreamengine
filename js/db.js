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
/** @typedef {import("better-sqlite3").RunResult} RunResult */

/**
 * @typedef {Object} SaveEntry
 * @property {string} namespace - Script namespace the save belongs to.
 * @property {string} scriptId - Script id the save belongs to.
 * @property {string} file - Save ID supplied when saving.
 * @property {string} filePath - Stored file path, relative to the saves root (POSIX separators).
 * @property {string} saveName - Human-readable name of the save.
 * @property {any} metadata - Arbitrary JSON metadata, or null.
 */

/**
 * @typedef {Object} BlockEntry
 * @property {string} namespace - Script namespace the save belongs to.
 * @property {string} file - Memory block ID supplied when saving.
 * @property {string} filePath - Stored file path, relative to the saves root (POSIX separators).
 * @property {string} blockName - Human-readable name of the block save.
 * @property {any} metadata - Arbitrary JSON metadata, or null.
 */


/** Extension appended to stored (gzip-compressed) database files. */
const ZIP_EXT = ".gz";
const systemMemoryBlocksRoot = fileURLToPath(new URL("./default-memoryblocks/", import.meta.url));

/** @type {Map<string, { db: BetterSqlite3Database, tempPath: string }>} */
const connections = new Map();

/** @type {Map<string, BetterSqlite3Database>} Maps a resolved saves root → its open index database. */
const indexDbs = new Map();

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
      file_path TEXT NOT NULL,
      save_name TEXT NOT NULL,
      metadata  TEXT,
      PRIMARY KEY (namespace, script_id, file_path)
    );
    CREATE TABLE IF NOT EXISTS blocks (
      namespace TEXT NOT NULL,
      file TEXT NOT NULL,
      file_path TEXT NOT NULL,
      block_name TEXT NOT NULL,
      metadata TEXT,
      PRIMARY KEY (namespace, file_path)
    );
  `);
  // Add file IDs to existing indexes before reading or writing records.
  db.transaction(() => {
    for (const [table, directory] of [
      ["saves", "namespace || '/' || script_id || '/'"],
      ["blocks", "namespace || '/'"],
    ]) {
      const columns = /** @type {{ name: string }[]} */ (db.pragma(`table_info(${table})`));
      if (columns.some(({ name }) => name === "file")) continue;
      db.exec(`
        ALTER TABLE ${table} ADD COLUMN file TEXT NOT NULL DEFAULT '';
        UPDATE ${table}
        SET file = substr(substr(file_path, 1, length(file_path) - ${ZIP_EXT.length}), length(${directory}) + 1);
      `);
    }
  }).immediate();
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
 * - SELECT statements return an array of row objects.
 * - INSERT/UPDATE/DELETE return `{ changes, lastInsertRowid }`.
 *
 * @param {string} id - The UUID returned by newDatabase/loadDatabase.
 * @param {string} sql - The SQL statement to execute.
 * @param {any[] | Record<string, any>} [params=[]] - Positional or named parameters.
 * @returns {any[] | RunResult}
 */
export function runQuery(id, sql, params = []) {
  const entry = connections.get(id);
  if (!entry) {
    throw new Error(`No database connection found for id "${id}".`);
  }
  const stmt = entry.db.prepare(sql);
  if (stmt.reader) {
    return stmt.all(params);
  }
  return stmt.run(params);
}

/**
 * Persist a pristine, gzip-compressed copy of an open database into the saves
 * folder and record it in the `index.sqlite` tracking database.
 *
 * Save files are stored under `<savesRoot>/<namespace>/<scriptId>/<fileName>.gz`.
 * Memory blocks omit the scriptId directory. Both overwrite existing files.
 *
 * @param {"savefile" | "memoryblock"} type - Type of save
 * @param {string} id - UUID of the open connection to snapshot.
 * @param {string} savesRoot - Absolute path to the saves folder.
 * @param {string} namespace - Script namespace (used as a subdirectory).
 * @param {string|null} scriptId - Script id (used as a subdirectory, if any).
 * @param {string} saveName - Human-readable name of the save.
 * @param {string} fileName - Base file name supplied by the user (no extension).
 * @param {any} [metadata] - Arbitrary JSON metadata to store alongside the save.
 * @param {boolean} [createOnly] - Fail if the destination already exists.
 * @returns {Promise<{ filePath: string }>} The stored path, relative to savesRoot.
 */
export async function saveDatabase(type, id, savesRoot, namespace, scriptId, saveName, fileName, metadata, createOnly = false) {
  if (type === "savefile" && !scriptId) {
    throw new Error("scriptId is required for savefile type.");
  } else if (type === "memoryblock" && scriptId) {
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

  const relPosix = relPath.split(path.sep).join("/");
  const index = getIndexDb(savesRoot);
  const metadataJson = metadata == null ? null : JSON.stringify(metadata);
  if (type === "memoryblock" && createOnly) {
    // Reserve the index entry and file exclusively so concurrent creates cannot overwrite a block.
    let created = false;
    try {
      index.transaction(() => {
        index.prepare(`
          INSERT INTO blocks (namespace, file, file_path, block_name, metadata)
          VALUES (?, ?, ?, ?, ?)
        `).run(namespace, fileName, relPosix, saveName, metadataJson);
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
    return { filePath: relPosix };
  }

  fs.writeFileSync(absPath, compressed);
  if (type === "savefile") {
    index
      .prepare(`
        INSERT INTO saves (namespace, script_id, file, file_path, save_name, metadata)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(namespace, script_id, file_path) DO UPDATE SET
          file      = excluded.file,
          save_name = excluded.save_name,
          metadata  = excluded.metadata;
      `)
      .run(namespace, scriptId, fileName, relPosix, saveName, metadataJson);
  } else if (type === "memoryblock") {
    index
      .prepare(`
        INSERT INTO blocks (namespace, file, file_path, block_name, metadata)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(namespace, file_path) DO UPDATE SET
          file       = excluded.file,
          block_name = excluded.block_name,
          metadata  = excluded.metadata;
      `)
      .run(namespace, fileName, relPosix, saveName, metadataJson);
  }

  return { filePath: relPosix };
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
      throw new Error("Save file must be inside savesRoot.");
    }
  };
  assertInsideRoot(resolvedRoot, absPath);
  // Local blocks take precedence, as in getDatabaseInfo. Bundled paths come only from the registry.
  if (type === "memoryblock" && !fs.existsSync(absPath)) {
    const block = SYSTEM_MEMORYBLOCKS.find(entry => entry.namespace === namespace && entry.file === fileName);
    if (block) {
      resolvedRoot = systemMemoryBlocksRoot;
      relPath = block.filePath;
      absPath = path.resolve(resolvedRoot, relPath);
      assertInsideRoot(resolvedRoot, absPath);
    }
  }
  if (!fs.existsSync(absPath)) {
    throw new Error(`Save file does not exist: ${relPath.split(path.sep).join("/")}`);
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
 * Copy the block in-process so blobs and 64-bit integers never cross the worker
 * boundary. A nested better-sqlite3 transaction uses a savepoint in the game.
 * @param {string} id
 * @param {string} memoryBlocksRoot
 * @param {string} namespace
 * @param {string} fileName
 */
export async function importMemoryBlock(id, memoryBlocksRoot, namespace, fileName) {
  const target = connections.get(id)?.db;
  if (!target) throw new Error(`No database connection found for id "${id}".`);
  const source = await loadDatabase("memoryblock", memoryBlocksRoot, namespace, null, fileName);
  try {
    // SQLite creates internal and virtual-table shadow tables itself.
    const schema = /** @type {{name: string, sql: string, wr: number, type: string}[]} */ (
      source.db.prepare(`
        SELECT s.name, s.sql, t.wr, t.type
        FROM sqlite_schema s JOIN pragma_table_list t ON t.name = s.name
        WHERE t.schema = 'main' AND t.type IN ('table', 'virtual')
          AND s.type = 'table' AND s.name NOT GLOB 'sqlite_*'
      `).all()
    );
    const indexes = source.db.prepare(
      "SELECT sql FROM sqlite_schema WHERE type = 'index' AND tbl_name = ? AND sql IS NOT NULL"
    ).pluck();
    target.transaction(() => {
      const exists = target.prepare("SELECT 1 FROM sqlite_schema WHERE name = ? COLLATE NOCASE");
      for (const table of schema) {
        if (exists.get(table.name)) throw new Error(`Table already exists: ${table.name}`);
      }
      // Some sqlite-vec shadow tables are reported as ordinary tables. Skip
      // any storage tables that creating the virtual tables just generated.
      for (const table of schema) {
        if (table.type === "virtual") target.prepare(table.sql).run();
      }
      const tables = schema.filter(table => table.type === "virtual" || !exists.get(table.name));
      for (const table of tables) {
        if (table.type === "table") target.prepare(table.sql).run();
      }
      const deferred = target.pragma("defer_foreign_keys", { simple: true });
      if (!deferred) target.pragma("defer_foreign_keys = ON");
      try {
        for (const table of tables) {
          const name = quoteIdentifier(table.name);
          const columns = /** @type {string[]} */ (source.db.prepare(
            "SELECT name FROM pragma_table_xinfo(?) WHERE hidden = 0"
          ).pluck().all(table.name));
          // Preserve implicit row IDs, including gaps left by deleted rows.
          if (!table.wr && table.type === "table") {
            const rowId = ["rowid", "_rowid_", "oid"].find(alias => !columns.some(c => c.toLowerCase() === alias));
            if (rowId) columns.unshift(rowId);
          }
          const fields = columns.map(quoteIdentifier).join(", ");
          const read = source.db.prepare(`SELECT ${fields} FROM ${name}`).raw().safeIntegers();
          const write = target.prepare(`INSERT INTO ${name} (${fields}) VALUES (${columns.map(() => "?").join(", ")})`);
          for (const row of read.iterate()) write.run(/** @type {any[]} */ (row));
          for (const sql of indexes.all(table.name)) target.prepare(/** @type {string} */ (sql)).run();
        }
        // Deleted rows can leave an AUTOINCREMENT counter above the largest surviving ID.
        if (source.db.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'sqlite_sequence'").get()) {
          const counter = source.db.prepare("SELECT seq FROM sqlite_sequence WHERE name = ?").pluck().safeIntegers();
          for (const table of tables) {
            const seq = counter.get(table.name);
            if (seq === undefined) continue;
            target.prepare("DELETE FROM sqlite_sequence WHERE name = ?").run(table.name);
            target.prepare("INSERT INTO sqlite_sequence(name, seq) VALUES (?, ?)").run(table.name, seq);
          }
        }
        for (const table of tables) {
          if (target.prepare("SELECT 1 FROM pragma_foreign_key_check(?) LIMIT 1").get(table.name)) {
            throw new Error(`Invalid foreign key in imported table ${table.name}.`);
          }
        }
      } finally {
        if (!deferred) target.pragma("defer_foreign_keys = OFF");
      }
    })();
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
        SELECT namespace, script_id, file, file_path, save_name, metadata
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
      filePath: r.file_path,
      saveName: r.save_name,
      metadata: r.metadata ? JSON.parse(r.metadata) : null,
    }));
  } else {
    const rows = /** @type {any[]} */ (
      getIndexDb(savesRoot)
        .prepare(type === "memoryblock" ? `
        SELECT namespace, file, file_path, block_name, metadata
        FROM blocks
        WHERE namespace = ?
        ORDER BY block_name;
      ` : `
        SELECT namespace, script_id, file, file_path, save_name, metadata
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
      filePath: r.file_path,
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
    const filePath = path.posix.join(namespace, scriptId, fileName + ZIP_EXT);
    const entry = /** @type {SaveEntry | undefined} */ (index.prepare(`
      SELECT namespace, script_id AS scriptId, file, file_path AS filePath, save_name AS saveName, metadata
      FROM saves
      WHERE namespace = ? AND script_id = ? AND file_path = ?
    `).get(namespace, scriptId, filePath));
    return entry ? { ...entry, metadata: entry.metadata ? JSON.parse(entry.metadata) : null } : null;
  }

  const filePath = path.posix.join(namespace, fileName + ZIP_EXT);
  const entry = /** @type {BlockEntry | undefined} */ (index.prepare(`
    SELECT namespace, file, file_path AS filePath, block_name AS blockName, metadata
    FROM blocks
    WHERE namespace = ? AND file_path = ?
  `).get(namespace, filePath));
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
      WHERE namespace = ? AND script_id = ? AND file_path = ?;
    `)
      .run(namespace, scriptId, relPosix);
  } else if (type === "memoryblock") {
    getIndexDb(savesRoot)
      .prepare(`
        DELETE FROM blocks
        WHERE namespace = ? AND file_path = ?;
      `)
      .run(namespace, relPosix);
  }
}

