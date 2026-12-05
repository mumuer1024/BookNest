import { useEffect, useState } from 'react'
import { Download, FileDown, FolderOpen, RotateCcw, Trash2, XCircle } from 'lucide-react'
import { api } from '@/api/client'
import { useI18n } from '@/i18n/I18nContext'
import {
  DownloadTask,
  LocalLibraryFile,
  UpstreamHistoryItem,
  UserProfile,
} from '@/types/booknest'

type DownloadTab = 'tasks' | 'local' | 'history'

interface DownloadsViewProps {
  tasks: DownloadTask[]
  localFiles: LocalLibraryFile[]
  profile: UserProfile | null
  onCancelTask: (taskId: string) => void
  onRetryTask: (taskId: string) => void
  onClearFinishedTasks: () => void
  onDeleteLocalFile: (fileId: string) => void
  onRedownloadFromHistory: (item: UpstreamHistoryItem) => void
}

export function DownloadsView({
  tasks,
  localFiles,
  profile,
  onCancelTask,
  onRetryTask,
  onClearFinishedTasks,
  onDeleteLocalFile,
  onRedownloadFromHistory,
}: DownloadsViewProps) {
  const { t, format: fmt } = useI18n()
  const [tab, setTab] = useState<DownloadTab>('tasks')
  const [localFilter, setLocalFilter] = useState('')
  const [upstreamHistory, setUpstreamHistory] = useState<UpstreamHistoryItem[]>([])

  useEffect(() => {
    if (tab !== 'history') return
    void api.listHistory(1).then((res) => setUpstreamHistory(res.items)).catch(() => {})
  }, [tab])

  const filteredFiles = localFiles.filter((f) => {
    const q = localFilter.trim().toLowerCase()
    if (!q) return true
    return (
      f.bookName.toLowerCase().includes(q) ||
      f.fileName.toLowerCase().includes(q) ||
      f.authors.join(' ').toLowerCase().includes(q)
    )
  })

  const activeCount = tasks.filter((tk) => tk.status === 'downloading' || tk.status === 'queued').length

  const handleDeleteHistoryItem = async (id: string) => {
    await api.deleteHistory(id).catch(() => {})
    setUpstreamHistory((prev) => prev.filter((h) => h.id !== id))
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[var(--border-hairline)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
            {t.downloads.title}
          </h1>
          <p className="mt-1 text-body text-[var(--ink-secondary)]">
            {t.downloads.subtitle}
          </p>
        </div>

        {profile?.quotaKnown && (
          <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5 text-meta">
            <div className="text-[var(--ink-muted)]">{t.downloads.quotaLabel}</div>
            <div className="tabular-nums mt-0.5 text-body font-semibold text-[var(--ink-primary)]">
              {fmt(t.downloads.quotaRemaining, {
                remaining: profile.dailyRemaining,
                allowed: profile.dailyAllowed,
              })}
            </div>
          </div>
        )}
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Download sections"
          className="inline-flex max-w-full overflow-x-auto rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1 text-meta"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'tasks'}
            onClick={() => setTab('tasks')}
            className={`tabular-nums shrink-0 rounded-sm px-3 py-1.5 font-medium transition-colors duration-150 ${
              tab === 'tasks'
                ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {fmt(t.downloads.tabTasks, { count: activeCount })}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'local'}
            onClick={() => setTab('local')}
            className={`tabular-nums shrink-0 rounded-sm px-3 py-1.5 font-medium transition-colors duration-150 ${
              tab === 'local'
                ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {fmt(t.downloads.tabLocal, { count: localFiles.length })}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'history'}
            onClick={() => setTab('history')}
            className={`tabular-nums shrink-0 rounded-sm px-3 py-1.5 font-medium transition-colors duration-150 ${
              tab === 'history'
                ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {fmt(t.downloads.tabHistory, { count: upstreamHistory.length })}
          </button>
        </div>

        {tab === 'tasks' && tasks.some((tk) => tk.status === 'completed' || tk.status === 'cancelled') && (
          <button
            type="button"
            onClick={onClearFinishedTasks}
            className="text-meta font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          >
            {t.downloads.clearFinished}
          </button>
        )}
      </div>

      {/* Tab 1: Active & Queue Tasks */}
      {tab === 'tasks' && (
        <div className="divide-y divide-[var(--border-hairline)] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          {tasks.length === 0 ? (
            <div className="px-6 py-12 text-center text-body text-[var(--ink-secondary)]">
              {t.downloads.noTasks}
            </div>
          ) : (
            tasks.map((task) => (
              <div key={task.taskId} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                    <span className="font-display text-heading font-semibold text-[var(--ink-primary)]">
                      {task.bookName}
                    </span>
                    <span className="tabular-nums text-meta text-[var(--ink-muted)]">
                      {task.extension} · {task.size}
                    </span>
                  </div>

                  <div className="text-meta text-[var(--ink-secondary)]">
                    {task.authors.join(', ')} · {task.createdAt}
                  </div>

                  {(task.status === 'downloading' || task.status === 'queued') && (
                    <div className="pt-1">
                      <div className="h-1.5 w-full max-w-xl overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                        <div
                          className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-300"
                          style={{ width: `${task.progress}%` }}
                        />
                      </div>
                      <div className="tabular-nums mt-1.5 text-meta text-[var(--ink-muted)]">
                        {task.status === 'queued'
                          ? t.downloads.queuedStatus
                          : `${task.progress}% · ${t.downloads.downloadingLabel}`}
                      </div>
                    </div>
                  )}

                  {task.status === 'failed' && (
                    <div className="text-meta text-[var(--status-danger)]">
                      {task.errorMessage || t.downloads.downloadFailed}
                    </div>
                  )}

                  {task.status === 'completed' && (
                    <div className="text-meta text-[var(--status-success)]">
                      {t.downloads.savedToLocal}
                    </div>
                  )}

                  {task.status === 'cancelled' && (
                    <div className="text-meta text-[var(--ink-muted)]">
                      {t.downloads.cancelled}
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {(task.status === 'downloading' || task.status === 'queued') && (
                    <button
                      type="button"
                      onClick={() => onCancelTask(task.taskId)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-strong)] px-3 py-1.5 text-meta font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                    >
                      <XCircle className="h-4 w-4" />
                      {t.downloads.cancel}
                    </button>
                  )}
                  {(task.status === 'failed' || task.status === 'cancelled') && (
                    <button
                      type="button"
                      onClick={() => onRetryTask(task.taskId)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-1.5 text-meta font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
                    >
                      <RotateCcw className="h-4 w-4" />
                      {t.downloads.retry}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab 2: Local Library Files */}
      {tab === 'local' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <input
              type="search"
              value={localFilter}
              onChange={(e) => setLocalFilter(e.target.value)}
              placeholder={t.downloads.filterLocalPlaceholder}
              className="w-full max-w-lg rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-body text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="divide-y divide-[var(--border-hairline)] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            {filteredFiles.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-12 text-center">
                <FolderOpen className="h-7 w-7 text-[var(--ink-muted)]" />
                <p className="mt-2 text-body text-[var(--ink-secondary)]">
                  {t.downloads.noLocalFiles}
                </p>
              </div>
            ) : (
              filteredFiles.map((file) => (
                <div
                  key={file.fileId}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-display text-heading font-semibold text-[var(--ink-primary)]">
                      {file.bookName}
                    </div>
                    <div className="mt-0.5 truncate text-meta text-[var(--ink-secondary)]">
                      {file.fileName}
                    </div>
                    <div className="tabular-nums mt-1 text-meta text-[var(--ink-muted)]">
                      {file.extension} · {file.size} · {fmt(t.downloads.savedAt, { date: file.downloadedAt })}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <a
                      href={`/api/files/${encodeURIComponent(file.fileId)}/content`}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-strong)] px-3 py-1.5 text-meta font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
                    >
                      <FileDown className="h-4 w-4" />
                      {t.downloads.getFile}
                    </a>
                    <button
                      type="button"
                      onClick={() => onDeleteLocalFile(file.fileId)}
                      aria-label={file.fileName}
                      className="inline-flex items-center justify-center rounded-md p-2 text-[var(--ink-muted)] hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Upstream Account History */}
      {tab === 'history' && (
        <div className="space-y-3">
          <p className="text-meta text-[var(--ink-muted)]">
            {t.downloads.historyHint}
          </p>
          <div className="divide-y divide-[var(--border-hairline)] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            {upstreamHistory.length === 0 ? (
              <div className="px-6 py-12 text-center text-body text-[var(--ink-secondary)]">
                {t.downloads.noHistory}
              </div>
            ) : (
              upstreamHistory.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-display text-heading font-semibold text-[var(--ink-primary)]">
                      {item.name}
                    </div>
                    <div className="tabular-nums mt-1 text-meta text-[var(--ink-muted)]">
                      {item.authors.join(', ')} · {item.extension} · {item.size} · {item.date}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onRedownloadFromHistory(item)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-strong)] px-3 py-1.5 text-meta font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
                    >
                      <Download className="h-4 w-4" />
                      {t.downloads.redownload}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteHistoryItem(item.id)}
                      aria-label={item.name}
                      className="inline-flex items-center justify-center rounded-md p-2 text-[var(--ink-muted)] hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
