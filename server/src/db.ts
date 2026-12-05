import crypto from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'

export interface DownloadTaskRow {
  taskId: string
  bookId: string
  bookName: string
  authors: string[]
  extension: string
  size: string
  progress: number
  status: 'queued' | 'downloading' | 'completed' | 'failed' | 'cancelled'
  errorMessage?: string
  createdAt: string
}

export interface LocalFileRow {
  fileId: string
  bookId: string
  fileName: string
  bookName: string
  authors: string[]
  extension: string
  size: string
  downloadedAt: string
  relativePath: string
}

export class BookNestDb {
  readonly db: DatabaseSync

  constructor(dbPath: string) {
    this.db = new DatabaseSync(dbPath)
    this.db.exec('PRAGMA journal_mode = WAL;')
    this.migrate()
  }

  private migrate() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS download_tasks (
        task_id TEXT PRIMARY KEY,
        book_id TEXT NOT NULL,
        book_name TEXT NOT NULL,
        authors_json TEXT NOT NULL,
        extension TEXT NOT NULL,
        size TEXT NOT NULL,
        progress INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL,
        error_message TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS local_files (
        file_id TEXT PRIMARY KEY,
        book_id TEXT NOT NULL,
        file_name TEXT NOT NULL,
        book_name TEXT NOT NULL,
        authors_json TEXT NOT NULL,
        extension TEXT NOT NULL,
        size TEXT NOT NULL,
        downloaded_at TEXT NOT NULL,
        relative_path TEXT NOT NULL
      );
    `)
  }

  getSetting(key: string): string | undefined {
    const row = this.db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as
      | { value: string }
      | undefined
    return row?.value
  }

  setSetting(key: string, value: string): void {
    this.db
      .prepare('INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run(key, value)
  }

  getOrCreateSessionSecret(): string {
    const existing = this.getSetting('session_secret')
    if (existing) return existing
    const secret = crypto.randomBytes(32).toString('hex')
    this.setSetting('session_secret', secret)
    return secret
  }

  listTasks(): DownloadTaskRow[] {
    const rows = this.db
      .prepare('SELECT * FROM download_tasks ORDER BY created_at DESC LIMIT 100')
      .all() as Array<Record<string, unknown>>
    return rows.map((r) => ({
      taskId: String(r.task_id),
      bookId: String(r.book_id),
      bookName: String(r.book_name),
      authors: JSON.parse(String(r.authors_json || '[]')),
      extension: String(r.extension),
      size: String(r.size),
      progress: Number(r.progress),
      status: r.status as DownloadTaskRow['status'],
      errorMessage: r.error_message ? String(r.error_message) : undefined,
      createdAt: String(r.created_at),
    }))
  }

  upsertTask(task: DownloadTaskRow): void {
    const now = new Date().toISOString()
    this.db
      .prepare(`
        INSERT INTO download_tasks (task_id, book_id, book_name, authors_json, extension, size, progress, status, error_message, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(task_id) DO UPDATE SET
          progress = excluded.progress,
          status = excluded.status,
          error_message = excluded.error_message,
          updated_at = excluded.updated_at
      `)
      .run(
        task.taskId,
        task.bookId,
        task.bookName,
        JSON.stringify(task.authors),
        task.extension,
        task.size,
        task.progress,
        task.status,
        task.errorMessage ?? null,
        task.createdAt,
        now,
      )
  }

  clearFinishedTasks(): void {
    this.db.prepare("DELETE FROM download_tasks WHERE status IN ('completed', 'cancelled')").run()
  }

  listLocalFiles(): LocalFileRow[] {
    const rows = this.db
      .prepare('SELECT * FROM local_files ORDER BY downloaded_at DESC')
      .all() as Array<Record<string, unknown>>
    return rows.map((r) => ({
      fileId: String(r.file_id),
      bookId: String(r.book_id),
      fileName: String(r.file_name),
      bookName: String(r.book_name),
      authors: JSON.parse(String(r.authors_json || '[]')),
      extension: String(r.extension),
      size: String(r.size),
      downloadedAt: String(r.downloaded_at),
      relativePath: String(r.relative_path),
    }))
  }

  getLocalFile(fileId: string): LocalFileRow | undefined {
    const r = this.db.prepare('SELECT * FROM local_files WHERE file_id = ?').get(fileId) as
      | Record<string, unknown>
      | undefined
    if (!r) return undefined
    return {
      fileId: String(r.file_id),
      bookId: String(r.book_id),
      fileName: String(r.file_name),
      bookName: String(r.book_name),
      authors: JSON.parse(String(r.authors_json || '[]')),
      extension: String(r.extension),
      size: String(r.size),
      downloadedAt: String(r.downloaded_at),
      relativePath: String(r.relative_path),
    }
  }

  insertLocalFile(file: LocalFileRow): void {
    this.db
      .prepare(`
        INSERT INTO local_files (file_id, book_id, file_name, book_name, authors_json, extension, size, downloaded_at, relative_path)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(file_id) DO UPDATE SET
          file_name = excluded.file_name,
          downloaded_at = excluded.downloaded_at,
          relative_path = excluded.relative_path
      `)
      .run(
        file.fileId,
        file.bookId,
        file.fileName,
        file.bookName,
        JSON.stringify(file.authors),
        file.extension,
        file.size,
        file.downloadedAt,
        file.relativePath,
      )
  }

  deleteLocalFile(fileId: string): void {
    this.db.prepare('DELETE FROM local_files WHERE file_id = ?').run(fileId)
  }
}
