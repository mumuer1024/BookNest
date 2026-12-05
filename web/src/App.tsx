import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, BookMarked, Download, Languages, Moon, Settings, Sun } from 'lucide-react'
import { api, paletteForBook } from '@/api/client'
import { AuthModal } from '@/components/AuthModal'
import { BookDetailDrawer } from '@/components/BookDetailDrawer'
import { PrivateLoginGate } from '@/components/PrivateLoginGate'
import { useI18n } from '@/i18n/I18nContext'
import { DiscoverView } from '@/pages/DiscoverView'
import { DownloadsView } from '@/pages/DownloadsView'
import { SettingsView } from '@/pages/SettingsView'
import {
  DEFAULT_DISCOVER_STATE,
  DiscoverQueryState,
  invalidateDiscoverCache,
} from '@/state/discoverCache'
import {
  BookExtension,
  BookRecord,
  DownloadTask,
  DuplicatePolicy,
  LocalLibraryFile,
  UpstreamHistoryItem,
  UserProfile,
} from '@/types/booknest'

type NavPage = 'discover' | 'downloads' | 'settings'

export function App() {
  const { t, locale, setLocale } = useI18n()
  const [page, setPage] = useState<NavPage>('discover')
  const [darkMode, setDarkMode] = useState(false)

  const [authStatus, setAuthStatus] = useState<{ loading: boolean; configured: boolean; authenticated: boolean }>({
    loading: true,
    configured: true,
    authenticated: false,
  })

  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [sessionExpired, setSessionExpired] = useState(false)
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [cacheGeneration, setCacheGeneration] = useState(0)
  const [discoverState, setDiscoverState] = useState<DiscoverQueryState>(DEFAULT_DISCOVER_STATE)

  const [selectedBook, setSelectedBook] = useState<BookRecord | null>(null)
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() => new Set())

  const [tasks, setTasks] = useState<DownloadTask[]>([])
  const [localFiles, setLocalFiles] = useState<LocalLibraryFile[]>([])
  const [duplicatePolicy, setDuplicatePolicy] = useState<DuplicatePolicy>('rename')

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode)
  }, [darkMode])

  const checkAuth = async () => {
    try {
      const s = await api.authStatus()
      setAuthStatus({ loading: false, configured: s.configured, authenticated: s.authenticated })
    } catch {
      setAuthStatus({ loading: false, configured: true, authenticated: false })
    }
  }

  useEffect(() => {
    void checkAuth()
  }, [])

  const loadWorkspaceData = async () => {
    try {
      const [profRes, tasksRes, filesRes, settingsRes] = await Promise.all([
        api.getProfile().catch(() => null),
        api.listTasks(),
        api.listFiles(),
        api.getSettings(),
      ])
      if (profRes) {
        setProfile(profRes.profile)
        setSessionExpired(profRes.sessionState !== 'authenticated')
      } else {
        setSessionExpired(settingsRes.sessionState !== 'authenticated')
      }
      setTasks(tasksRes.tasks)
      setLocalFiles(filesRes.files)
      setDuplicatePolicy(settingsRes.duplicatePolicy)
    } catch {
      // handled per-request
    }
  }

  useEffect(() => {
    if (!authStatus.authenticated) return
    void loadWorkspaceData()

    const evtSource = new EventSource('/api/events', { withCredentials: true })
    evtSource.addEventListener('task', (e) => {
      const updated = JSON.parse((e as MessageEvent).data) as DownloadTask
      setTasks((prev) => {
        const exists = prev.some((tk) => tk.taskId === updated.taskId)
        if (exists) return prev.map((tk) => (tk.taskId === updated.taskId ? updated : tk))
        return [updated, ...prev]
      })
    })
    evtSource.addEventListener('file', (e) => {
      const added = JSON.parse((e as MessageEvent).data) as LocalLibraryFile
      setLocalFiles((prev) => [added, ...prev.filter((f) => f.fileId !== added.fileId)])
    })

    return () => evtSource.close()
  }, [authStatus.authenticated])

  const handleSelectBook = async (book: BookRecord) => {
    setSelectedBook(book)
    try {
      const detailed = await api.getBookDetail(book.id)
      setSelectedBook((curr) => (curr?.id === book.id ? { ...book, ...detailed, coverUrl: book.coverUrl || detailed.coverUrl } : curr))
    } catch {
      // keep summary fields if detail lookup fails
    }
  }

  const localBookIds = useMemo(() => new Set(localFiles.map((f) => f.bookId)), [localFiles])
  const activeBookIds = useMemo(
    () =>
      new Set(
        tasks
          .filter((tk) => tk.status === 'downloading' || tk.status === 'queued')
          .map((tk) => tk.bookId),
      ),
    [tasks],
  )
  const activeTaskCount = useMemo(
    () => tasks.filter((tk) => tk.status === 'downloading' || tk.status === 'queued').length,
    [tasks],
  )

  const handleToggleFavorite = (bookId: string) => {
    setFavoriteIds((prev) => {
      const next = new Set(prev)
      if (next.has(bookId)) next.delete(bookId)
      else next.add(bookId)
      return next
    })
  }

  const enqueueDownload = async (book: BookRecord) => {
    if (sessionExpired) {
      setAuthModalOpen(true)
      return
    }
    if (activeBookIds.has(book.id)) return
    const res = await api.enqueueDownload(book)
    setTasks((prev) => [res.task, ...prev.filter((tk) => tk.taskId !== res.task.taskId)])
  }

  const handleCancelTask = async (taskId: string) => {
    await api.cancelTask(taskId)
  }

  const handleRetryTask = async (taskId: string) => {
    if (sessionExpired) {
      setAuthModalOpen(true)
      return
    }
    await api.retryTask(taskId)
  }

  const handleRedownloadFromHistory = async (item: UpstreamHistoryItem) => {
    await enqueueDownload({
      id: item.id,
      name: item.name,
      authors: item.authors,
      publisher: '',
      year: null,
      language: '',
      extension: item.extension as BookExtension,
      size: item.size,
      rating: '',
      coverPalette: paletteForBook(item.id),
    })
    setPage('downloads')
  }

  if (authStatus.loading) {
    return <div className="min-h-screen bg-[var(--bg-page)]" />
  }

  if (!authStatus.authenticated) {
    return (
      <PrivateLoginGate
        configured={authStatus.configured}
        onAuthenticated={() => setAuthStatus({ loading: false, configured: true, authenticated: true })}
      />
    )
  }

  const existingFileForSelected = selectedBook
    ? localFiles.find((f) => f.bookId === selectedBook.id)
    : undefined

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-page)] text-[var(--ink-primary)]">
      {/* Compact Single-Line Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6 sm:gap-8">
            <button
              type="button"
              onClick={() => setPage('discover')}
              className="font-display flex items-center gap-2 text-[22px] font-semibold tracking-[-0.025em] text-[var(--ink-primary)]"
            >
              <BookMarked className="h-5 w-5 text-[var(--accent)]" />
              <span>BookNest</span>
            </button>

            <nav aria-label="Primary navigation" className="hidden items-center gap-1 sm:flex">
              <button
                type="button"
                onClick={() => setPage('discover')}
                className={`rounded-md px-3 py-1.5 text-body font-medium transition-colors duration-150 ${
                  page === 'discover'
                    ? 'bg-[var(--bg-subtle)] text-[var(--ink-primary)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {t.nav.discover}
              </button>
              <button
                type="button"
                onClick={() => setPage('downloads')}
                className={`tabular-nums inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-body font-medium transition-colors duration-150 ${
                  page === 'downloads'
                    ? 'bg-[var(--bg-subtle)] text-[var(--ink-primary)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <span>{t.nav.downloads}</span>
                {activeTaskCount > 0 && (
                  <span className="rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-[var(--accent-ink)]">
                    {activeTaskCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setPage('settings')}
                className={`rounded-md px-3 py-1.5 text-body font-medium transition-colors duration-150 ${
                  page === 'settings'
                    ? 'bg-[var(--bg-subtle)] text-[var(--ink-primary)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {t.nav.settings}
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            {profile?.quotaKnown && (
              <div className="tabular-nums hidden pr-1 text-meta text-[var(--ink-secondary)] md:block">
                {t.nav.quota} <span className="font-semibold text-[var(--ink-primary)]">{profile.dailyRemaining}</span>/{profile.dailyAllowed}
              </div>
            )}

            <button
              type="button"
              onClick={() => setLocale(locale === 'zh-CN' ? 'en' : 'zh-CN')}
              aria-label={t.nav.switchLang}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[var(--border-hairline)] px-2.5 text-meta font-medium text-[var(--ink-secondary)] transition-colors duration-150 hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
            >
              <Languages className="h-4 w-4" />
              <span>{locale === 'zh-CN' ? 'EN' : '中文'}</span>
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? t.nav.switchToLight : t.nav.switchToDark}
              className="flex h-9 w-9 items-center justify-center rounded-md border border-[var(--border-hairline)] text-[var(--ink-secondary)] transition-colors duration-150 hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Session Expired / Unauthenticated Alert Banner */}
      {sessionExpired && (
        <div className="border-b border-[var(--border-hairline)] bg-[var(--status-warning-bg)]">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-meta text-[var(--status-warning)] sm:px-6 lg:px-8">
            <div className="flex items-center gap-2 font-medium">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{t.banner.sessionExpired}</span>
            </div>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="rounded-md bg-[var(--status-warning)] px-3 py-1 text-meta font-medium text-white hover:opacity-90"
            >
              {t.banner.reauth}
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 pb-24 sm:px-6 sm:py-8 sm:pb-12 lg:px-8">
        {page === 'discover' && (
          <DiscoverView
            state={discoverState}
            onChangeState={setDiscoverState}
            localBookIds={localBookIds}
            activeBookIds={activeBookIds}
            onSelectBook={(b) => void handleSelectBook(b)}
            onQuickDownload={(b) => void enqueueDownload(b)}
            onSessionExpired={() => setSessionExpired(true)}
            cacheGeneration={cacheGeneration}
          />
        )}

        {page === 'downloads' && (
          <DownloadsView
            tasks={tasks}
            localFiles={localFiles}
            profile={profile}
            onCancelTask={(id) => void handleCancelTask(id)}
            onRetryTask={(id) => void handleRetryTask(id)}
            onClearFinishedTasks={() => {
              void api.clearFinishedTasks()
              setTasks((prev) => prev.filter((tk) => tk.status === 'downloading' || tk.status === 'queued'))
            }}
            onDeleteLocalFile={(fileId) => {
              void api.deleteFile(fileId)
              setLocalFiles((prev) => prev.filter((f) => f.fileId !== fileId))
            }}
            onRedownloadFromHistory={(item) => void handleRedownloadFromHistory(item)}
          />
        )}

        {page === 'settings' && (
          <SettingsView
            profile={profile}
            sessionExpired={sessionExpired}
            onOpenAuthModal={() => setAuthModalOpen(true)}
            duplicatePolicy={duplicatePolicy}
            onChangeDuplicatePolicy={setDuplicatePolicy}
            onSettingsUpdated={() => {
              invalidateDiscoverCache()
              setCacheGeneration((g) => g + 1)
              void loadWorkspaceData()
            }}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="hidden border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] py-4 text-meta text-[var(--ink-muted)] sm:block">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between px-6 lg:px-8">
          <span>{t.footer.prototypeNote}</span>
          <span className="tabular-nums">{t.footer.baseline}</span>
        </div>
      </footer>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-sm sm:hidden"
      >
        <button
          type="button"
          onClick={() => setPage('discover')}
          className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[12px] font-medium ${
            page === 'discover' ? 'text-[var(--accent)]' : 'text-[var(--ink-secondary)]'
          }`}
        >
          <BookMarked className="h-4 w-4" />
          <span>{t.nav.discover}</span>
        </button>
        <button
          type="button"
          onClick={() => setPage('downloads')}
          className={`relative flex flex-col items-center justify-center gap-1 py-2.5 text-[12px] font-medium ${
            page === 'downloads' ? 'text-[var(--accent)]' : 'text-[var(--ink-secondary)]'
          }`}
        >
          <Download className="h-4 w-4" />
          <span>
            {t.nav.downloads}{activeTaskCount > 0 ? ` (${activeTaskCount})` : ''}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setPage('settings')}
          className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[12px] font-medium ${
            page === 'settings' ? 'text-[var(--accent)]' : 'text-[var(--ink-secondary)]'
          }`}
        >
          <Settings className="h-4 w-4" />
          <span>{t.nav.settings}</span>
        </button>
      </nav>

      {/* Slide-over Book Detail Drawer */}
      <BookDetailDrawer
        book={selectedBook}
        open={Boolean(selectedBook)}
        onOpenChange={(open) => {
          if (!open) setSelectedBook(null)
        }}
        isFavorited={selectedBook ? favoriteIds.has(selectedBook.id) : false}
        onToggleFavorite={handleToggleFavorite}
        onDownload={(b) => void enqueueDownload(b)}
        existingLocalFile={existingFileForSelected}
        isQueuedOrDownloading={selectedBook ? activeBookIds.has(selectedBook.id) : false}
        sessionExpired={sessionExpired}
        onOpenAuth={() => setAuthModalOpen(true)}
      />

      {/* Re-authentication Modal */}
      <AuthModal
        open={authModalOpen}
        onOpenChange={setAuthModalOpen}
        currentDomain={profile?.domain || 'https://z-lib.gd'}
        onAuthenticated={() => {
          setSessionExpired(false)
          invalidateDiscoverCache()
          setCacheGeneration((g) => g + 1)
          void loadWorkspaceData()
        }}
      />
    </div>
  )
}

export default App
