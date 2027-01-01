// Ambient typing for window.electronAPI used by preload.js
// This file lets VS Code/TypeScript language service provide IntelliSense
// for JavaScript files without converting the project to TypeScript.

import { EngineWorkerClient } from "../worker-sandbox/client";

interface DESaveFileInfo {
  /** Extensionless path relative to saves/. */
  path: string;
  scriptPath: string;
  saveName: string;
  metadata: any;
}

interface DEMemoryBlockInfo {
  /** Extensionless path relative to sources/. */
  path: string;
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

  /** Extensionless script paths. Bundled entries start with @. */
  listScriptFiles(): Promise<string[]>;
  newScriptFile(path: string, header?: string): Promise<void>;
  moveScriptFile(oldPath: string, newPath: string): Promise<void>;
  deleteScriptFile(path: string): Promise<void>;
  updateScriptFile(path: string, content: string): Promise<void>;

  getConfigValue(key: string): Promise<any>;
  setConfigValue(key: string, value: any): Promise<void>;
  saveConfig(): Promise<void>;

  getDreamEnginePaths(): Promise<string[]>;
  /** Use a home-relative destination including sources/ and the file extension. */
  uploadFileToDEPath(dePath: string, file: File | Blob): Promise<boolean>;
  deleteFileFromDEPath(dePath: string): Promise<boolean>;
  onScriptsChanged(callback: (
    path: string,
    options?: { deleted?: boolean; moved?: { newPath: string } }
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
   * Returns rows for queries and statements with RETURNING, or [] for statements
   * without rows. BLOB columns are delivered as Uint8Array.
   *
   * @param id UUID returned by {@link newDatabase} / {@link loadSaveFile}.
   * @param sql SQL statement to execute.
   * @param params Bound parameters. Pass `Uint8Array` for binary / vector data.
   */
  runQuery(
    id: string,
    sql: string,
    params?: Array<string | number | bigint | Uint8Array | null>,
  ): Promise<any[]>;

  /** Store saves/<scriptPath>/<saveName>.gz and its .save.json metadata. */
  saveDatabaseAsSaveFile(
    id: string,
    scriptPath: string,
    saveName: string,
    metadata?: any,
  ): Promise<void>;
  loadSaveFile(savePath: string): Promise<string>;
  listSaveFiles(scriptPath?: string): Promise<DESaveFileInfo[]>;
  getSaveInfo(savePath: string): Promise<DESaveFileInfo | null>;
  deleteSaveFile(savePath: string): Promise<void>;

  /** Store sources/<blockPath>.gz and its .memoryblock.json metadata. */
  saveDatabaseAsMemoryBlock(
    id: string,
    blockPath: string,
    blockName: string,
    metadata?: any,
    createOnly?: boolean,
  ): Promise<void>;
  loadMemoryBlock(blockPath: string): Promise<string>;
  importMemoryBlock(id: string, blockPath: string): Promise<DEMemoryBlock>;
  listMemoryBlocks(): Promise<DEMemoryBlockInfo[]>;
  getMemoryBlockInfo(blockPath: string): Promise<DEMemoryBlockInfo | null>;
  deleteMemoryBlock(blockPath: string): Promise<void>;

  /** Get the embedding cache database ID. */
  getEmbeddingCacheDatabaseId(): Promise<string>;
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
      path: string,
      options?: { deleted?: boolean; moved?: { newPath: string } }
    ) => Promise<void>;
  }
}

export {};
