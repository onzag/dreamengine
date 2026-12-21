// Ambient typing for window.electronAPI used by preload.js
// This file lets VS Code/TypeScript language service provide IntelliSense
// for JavaScript files without converting the project to TypeScript.

import { EngineWorkerClient } from "../worker-sandbox/client";

interface DESaveFileInfo {
  namespace: string;
  scriptId: string;
  /** Save ID to pass to loadSaveFile. */
  file: string;
  filePath: string;
  saveName: string;
  metadata: any;
}

interface DEMemoryBlockInfo {
  namespace: string;
  /** Memory block ID to pass to loadMemoryBlock. */
  file: string;
  filePath: string;
  blockName: string;
  metadata: any;
}

declare interface DEAPI {
  mode: 'electron' | 'web';
  /** Whether Electron is running an unpackaged app. */
  isDevelopment?: boolean;
  toggleFullScreen(): void | Promise<void>;
  openDevTools(): void;
  viewSource(fileUrl: string): Promise<void>;
  detectEditors(): Promise<Array<{id: string, name: string, cmd: string}>>;
  openInEditor(filePath: string, editorCmd?: string): Promise<void>;
  closeApp(): void;

  listScriptFiles(): Promise<Array<{ id: string; namespace: string; }>>;
  newScriptFile(namespace: string, id: string, header?: string): Promise<void>;
  moveScriptFile(oldNamespace: string, oldId: string, newNamespace: string, newId: string): Promise<void>;
  deleteScriptFile(namespace: string, id: string): Promise<void>;
  updateScriptFile(namespace: string, id: string, content: string): Promise<void>;

  getConfigValue(key: string): Promise<any>;
  setConfigValue(key: string, value: any): Promise<void>;
  saveConfig(): Promise<void>;

  getDreamEnginePaths(): Promise<string[]>;
  uploadFileToDEPath(dePath: string, file: File | Blob): Promise<boolean>;
  deleteFileFromDEPath(dePath: string): Promise<boolean>;
  onScriptsChanged(callback: (
    namespace: string,
    id: string,
    options?: { deleted?: boolean; moved?: { newNamespace: string; newId: string } }
  ) => void): void;

  listNarrators(language: string): Promise<Array<CharacterVoiceEntryWithLanguage>>;

  /**
   * Create a brand new, empty SQLite + sqlite-vec database in the OS temporary
   * directory. Read/write it through {@link runQuery}, then persist it with
   * {@link saveDatabaseAsSaveFile}.
   * @returns UUID that identifies this connection.
   */
  newDatabase(): Promise<string>;

  /**
   * Close the database connection identified by `id` and delete its temporary
   * backing file.
   */
  closeDatabase(id: string): Promise<void>;

  /**
   * Execute a SQL statement on the database identified by `id`.
   *
   * - **SELECT** → resolves with an array of plain row objects. BLOB columns
   *   are delivered as `Uint8Array` (pass vector embeddings in the same way).
   * - **INSERT / UPDATE / DELETE** → resolves with
   *   `{ changes: number, lastInsertRowid: number | bigint }`.
   *
   * @param id UUID returned by {@link newDatabase} / {@link loadSaveFile}.
   * @param sql SQL statement to execute.
   * @param params Bound parameters. Pass `Uint8Array` for binary / vector data.
   */
  runQuery(
    id: string,
    sql: string,
    params?: Array<string | number | bigint | Uint8Array | null>,
  ): Promise<any[] | { changes: number; lastInsertRowid: number | bigint }>;

  /**
   * Persist a gzip-compressed, pristine copy of an open database into the saves
   * folder and record it in the saves index. Overwrites any existing save at
   * the same location. The file is stored under
   * `saves/<namespace>/<scriptId>/<fileName>.gz`.
   * @param id UUID of the open connection to snapshot.
   * @param namespace Script namespace (used as a subdirectory).
   * @param scriptId Script id (used as a subdirectory).
   * @param saveName Human-readable name of the save.
   * @param fileName Base file name supplied by the user (no extension).
   * @param metadata Arbitrary JSON metadata to store with the save.
   * @returns void.
   */
  saveDatabaseAsSaveFile(
    id: string,
    namespace: string,
    scriptId: string,
    saveName: string,
    fileName: string,
    metadata?: any,
  ): Promise<void>;

  /**
   * Decompress a stored save into the temporary directory and open it,
   * returning a connection UUID usable with {@link runQuery} / {@link saveDatabaseAsSaveFile}.
   * @param namespace Script namespace the save belongs to.
   * @param scriptId Script id the save belongs to.
   * @param fileName Base file name supplied when saving (no extension).
   * @returns UUID that identifies the opened connection.
   */
  loadSaveFile(namespace: string, scriptId: string, fileName: string): Promise<string>;

  /**
   * List the saves recorded for a given script namespace/id.
   */
  listSaveFiles(
    namespace: string,
    scriptId: string,
  ): Promise<DESaveFileInfo[]>;

  /**
   * Delete a stored save from disk and remove its entry from the saves index.
   * @param namespace Script namespace the save belongs to.
   * @param scriptId Script id the save belongs to.
   * @param fileName Base file name supplied when saving (no extension).
   */
  deleteSaveFile(namespace: string, scriptId: string, fileName: string): Promise<void>;

  /**
   * Snapshot an open database to `memoryblocks/<namespace>/<fileName>.gz`.
   * @returns Stored path, relative to the memoryblocks folder.
   */
  saveDatabaseAsMemoryBlock(
    id: string,
    namespace: string,
    blockName: string,
    fileName: string,
    metadata?: any,
    createOnly?: boolean,
  ): Promise<void>;

  /** Open a memory block by its base file name and return its connection UUID. */
  loadMemoryBlock(namespace: string, fileName: string): Promise<string>;
  /** Import once per database and return the block's namespace/id. */
  importMemoryBlock(id: string, namespace: string, fileName: string): Promise<DEMemoryBlock>;

  /** List the memory blocks recorded for a namespace. */
  listMemoryBlocks(namespace: string): Promise<DEMemoryBlockInfo[]>;

  /** List the distinct namespaces of stored and system memory blocks. */
  listMemoryBlocksNamespaces(): Promise<string[]>;

  /**
   * Look up a stored database record by namespace and base file name (no extension).
   * Supply scriptId for a save file or omit it for a memory block.
   * @returns The matching record, or null if the path is unknown.
   */
  getDatabaseInfo(namespace: string, fileName: string, scriptId: string): Promise<DESaveFileInfo | null>;
  getDatabaseInfo(namespace: string, fileName: string, scriptId?: null): Promise<DEMemoryBlockInfo | null>;
  getDatabaseInfo(namespace: string, fileName: string, scriptId?: string | null): Promise<DESaveFileInfo | DEMemoryBlockInfo | null>;

  /** Delete a memory block by its base file name and remove its index entry. */
  deleteMemoryBlock(namespace: string, fileName: string): Promise<void>;
}

declare global {
  interface Window {
    API: DEAPI;
    DREAM_AMBIENCE_CHOSEN: string;
    DREAM_AMBIENCE_CHOSEN_VOLUME: number;
    DREAMENGINE_LANGUAGE: string;
    DREAMENGINE_HOME: string;
    DREAMENGINE_DEFAULT_SCRIPTS_HOME: string;
    ENGINE_WORKER_CLIENT: EngineWorkerClient;
    JS_ENGINE_UPDATE: (
      namespace: string,
      id: string,
      options?: { deleted?: boolean; moved?: { newNamespace: string; newId: string } }
    ) => Promise<void>;
  }
}

export {};
