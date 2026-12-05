import crypto from 'node:crypto'
import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import path from 'node:path'
import { AppConfig } from '../config.js'
import { BookNestDb, DownloadTaskRow, LocalFileRow } from '../db.js'
import { resolveSafeChildPath } from '../security.js'
import { ZlibAdapter } from '../zlib/adapter.js'

export type DuplicatePolicy = 'rename' | 'skip' | 'overwrite'

export interface EnqueueInput {
  bookId: string
  bookName: string
  authors: string[]
  extension: string
  size: string
}

export class DownloadManager extends EventEmitter {
  private readonly activeControllers = new Map<string, AbortController>()
  private readonly maxConcurrent = 2
  private runningCount = 0

  constructor(
    private readonly config: AppConfig,
    private readonly db: BookNestDb,
    private readonly adapter: ZlibAdapter,
  ) {
    super()
  }

  getDuplicatePolicy(): DuplicatePolicy {
    const val = this.db.getSetting('duplicate_policy')
    if (val === 'skip' || val === 'overwrite' || val === 'rename') return val
    return 'rename'
  }

  setDuplicatePolicy(policy: DuplicatePolicy): void {
    this.db.setSetting('duplicate_policy', policy)
  }

  enqueue(input: EnqueueInput): DownloadTaskRow {
    const task: DownloadTaskRow = {
      taskId: `task-${crypto.randomUUID().slice(0, 8)}`,
      bookId: input.bookId,
      bookName: input.bookName,
      authors: input.authors,
      extension: input.extension,
      size: input.size,
      progress: 0,
      status: 'queued',
      createdAt: new Date().toISOString(),
    }
    this.db.upsertTask(task)
    this.emit('task', task)
    this.pumpQueue()
    return task
  }

  cancel(taskId: string): boolean {
    const controller = this.activeControllers.get(taskId)
    if (controller) {
      controller.abort()
      this.activeControllers.delete(taskId)
    }
    const existing = this.db.listTasks().find((t) => t.taskId === taskId)
    if (!existing) return false
    if (existing.status === 'queued' || existing.status === 'downloading') {
      const updated: DownloadTaskRow = { ...existing, status: 'cancelled' }
      this.db.upsertTask(updated)
      this.emit('task', updated)
      return true
    }
    return false
  }

  retry(taskId: string): DownloadTaskRow | undefined {
    const existing = this.db.listTasks().find((t) => t.taskId === taskId)
    if (!existing) return undefined
    const updated: DownloadTaskRow = {
      ...existing,
      status: 'queued',
      progress: 0,
      errorMessage: undefined,
    }
    this.db.upsertTask(updated)
    this.emit('task', updated)
    this.pumpQueue()
    return updated
  }

  pauseAllQueuedOnAuthExpired(): void {
    for (const [taskId, controller] of this.activeControllers.entries()) {
      controller.abort()
      this.activeControllers.delete(taskId)
    }
  }

  private pumpQueue(): void {
    if (this.runningCount >= this.maxConcurrent) return
    const tasks = this.db.listTasks()
    const queued = tasks.filter((t) => t.status === 'queued').reverse()
    for (const task of queued) {
      if (this.runningCount >= this.maxConcurrent) break
      void this.runTask(task)
    }
  }

  private resolveTargetFilename(originalName: string): { targetPath: string; fileName: string; skipped: boolean } {
    const policy = this.getDuplicatePolicy()
    const baseName = path.basename(originalName)
    const candidate = resolveSafeChildPath(this.config.downloadsDir, baseName)

    if (!fs.existsSync(candidate)) {
      return { targetPath: candidate, fileName: baseName, skipped: false }
    }
    if (policy === 'skip') {
      return { targetPath: candidate, fileName: baseName, skipped: true }
    }
    if (policy === 'overwrite') {
      return { targetPath: candidate, fileName: baseName, skipped: false }
    }

    const ext = path.extname(baseName)
    const stem = path.basename(baseName, ext)
    let counter = 2
    while (counter < 1000) {
      const renamed = `${stem} (${counter})${ext}`
      const nextCandidate = resolveSafeChildPath(this.config.downloadsDir, renamed)
      if (!fs.existsSync(nextCandidate)) {
        return { targetPath: nextCandidate, fileName: renamed, skipped: false }
      }
      counter++
    }
    throw new Error('Could not resolve unique filename')
  }

  private async runTask(task: DownloadTaskRow): Promise<void> {
    this.runningCount++
    const controller = new AbortController()
    this.activeControllers.set(task.taskId, controller)
    const taskStageDir = path.join(this.config.stagingDir, task.taskId)
    fs.mkdirSync(taskStageDir, { recursive: true })

    try {
      const activeTask: DownloadTaskRow = { ...task, status: 'downloading', progress: 5 }
      this.db.upsertTask(activeTask)
      this.emit('task', activeTask)

      const result = await this.adapter.downloadBook(
        task.bookId,
        taskStageDir,
        (progress, total) => {
          const pct = total && total > 0 ? Math.min(99, Math.round((progress / total) * 100)) : Math.min(95, progress)
          const updated: DownloadTaskRow = { ...activeTask, progress: pct }
          this.db.upsertTask(updated)
          this.emit('task', updated)
        },
        controller.signal,
      )

      const stagedFile = result.path || fs.readdirSync(taskStageDir).map((f) => path.join(taskStageDir, f))[0]
      if (!stagedFile || !fs.existsSync(stagedFile)) {
        throw new Error('Downloaded file not found in staging directory')
      }

      const { targetPath, fileName, skipped } = this.resolveTargetFilename(path.basename(stagedFile))
      if (!skipped) {
        fs.renameSync(stagedFile, targetPath)
        const stat = fs.statSync(targetPath)
        const fileRow: LocalFileRow = {
          fileId: `file-${crypto.randomUUID().slice(0, 8)}`,
          bookId: task.bookId,
          fileName,
          bookName: task.bookName,
          authors: task.authors,
          extension: task.extension,
          size: task.size || `${(stat.size / (1024 * 1024)).toFixed(1)} MB`,
          downloadedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
          relativePath: fileName,
        }
        this.db.insertLocalFile(fileRow)
        this.emit('file', fileRow)
      }

      const doneTask: DownloadTaskRow = { ...activeTask, progress: 100, status: 'completed' }
      this.db.upsertTask(doneTask)
      this.emit('task', doneTask)
    } catch (err: unknown) {
      if (controller.signal.aborted) {
        const cancelled: DownloadTaskRow = { ...task, status: 'cancelled' }
        this.db.upsertTask(cancelled)
        this.emit('task', cancelled)
      } else {
        const failed: DownloadTaskRow = {
          ...task,
          status: 'failed',
          errorMessage: ZlibAdapter.safeErrorMessage(err),
        }
        this.db.upsertTask(failed)
        this.emit('task', failed)
      }
    } finally {
      this.activeControllers.delete(task.taskId)
      fs.rmSync(taskStageDir, { recursive: true, force: true })
      this.runningCount--
      this.pumpQueue()
    }
  }
}
