import { useCallback, useEffect, useRef, useState } from 'react'
import * as Switch from '@radix-ui/react-switch'
import {
  AlertCircle,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  LayoutGrid,
  List,
  RefreshCw,
  Search,
  X,
} from 'lucide-react'
import { ApiError } from '@/api/client'
import { BookCover } from '@/components/BookCover'
import { useI18n } from '@/i18n/I18nContext'
import {
  buildDiscoverCacheKey,
  DiscoverQueryState,
  fetchDiscoverCatalogue,
  getCachedDiscoverEntry,
} from '@/state/discoverCache'
import { BookRecord, ViewMode } from '@/types/booknest'

const VIEW_MODE_KEY = 'booknest:view-mode'

function getInitialViewMode(): ViewMode {
  try {
    const saved = localStorage.getItem(VIEW_MODE_KEY)
    if (saved === 'list' || saved === 'grid') return saved
  } catch {
    // ignore storage errors
  }
  return 'grid'
}

interface DiscoverViewProps {
  state: DiscoverQueryState
  onChangeState: (updater: (prev: DiscoverQueryState) => DiscoverQueryState) => void
  localBookIds: Set<string>
  activeBookIds: Set<string>
  onSelectBook: (book: BookRecord) => void
  onQuickDownload: (book: BookRecord) => void
  onSessionExpired: () => void
  cacheGeneration: number
}

export function DiscoverView({
  state,
  onChangeState,
  localBookIds,
  activeBookIds,
  onSelectBook,
  onQuickDownload,
  onSessionExpired,
  cacheGeneration,
}: DiscoverViewProps) {
  const { t, format: fmt } = useI18n()
  const [viewMode, setViewModeState] = useState<ViewMode>(getInitialViewMode)

  const initialCache = getCachedDiscoverEntry(state)
  const [books, setBooks] = useState<BookRecord[]>(() => initialCache?.books ?? [])
  const [totalPages, setTotalPages] = useState<number>(() => initialCache?.totalPages ?? 1)
  const [loading, setLoading] = useState<boolean>(() => !initialCache)
  const [refreshing, setRefreshing] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const scrollYRef = useRef(state.scrollY)
  const queryKey = buildDiscoverCacheKey(state)

  const setViewMode = (mode: ViewMode) => {
    setViewModeState(mode)
    try {
      localStorage.setItem(VIEW_MODE_KEY, mode)
    } catch {
      // ignore
    }
  }

  // Restore scroll position on mount and track scroll position without causing re-renders
  useEffect(() => {
    const savedTop = state.scrollY
    if (savedTop > 0) {
      requestAnimationFrame(() => {
        window.scrollTo({ top: savedTop, behavior: 'instant' as ScrollBehavior })
      })
    }

    const onScroll = () => {
      scrollYRef.current = window.scrollY
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      const finalY = scrollYRef.current
      onChangeState((prev) => (prev.scrollY === finalY ? prev : { ...prev, scrollY: finalY }))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const loadCatalogue = useCallback(
    async (forceRefresh = false) => {
      if (!forceRefresh) {
        const hit = getCachedDiscoverEntry(state)
        if (hit) {
          setBooks(hit.books)
          setTotalPages(hit.totalPages)
          setErrorMsg(null)
          setLoading(false)
          return
        }
        setLoading(true)
      } else {
        setRefreshing(true)
      }

      setErrorMsg(null)
      try {
        const entry = await fetchDiscoverCatalogue(state, { forceRefresh })
        setBooks(entry.books)
        setTotalPages(entry.totalPages)
      } catch (err) {
        if (err instanceof ApiError && (err.code === 'SESSION_EXPIRED' || err.code === 'AUTH_REQUIRED')) {
          onSessionExpired()
        }
        setErrorMsg(err instanceof ApiError ? err.message : t.discover.errorDesc)
        setBooks([])
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [queryKey, cacheGeneration],
  )

  useEffect(() => {
    void loadCatalogue(false)
  }, [loadCatalogue])

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onChangeState((prev) => ({ ...prev, page: 1, scrollY: 0, submittedQuery: prev.query }))
  }

  const resetFilters = () => {
    onChangeState((prev) => ({
      ...prev,
      query: '',
      submittedQuery: '',
      formatFilter: 'ALL',
      language: 'ALL',
      yearFrom: '',
      yearTo: '',
      exactMatch: false,
      sortBy: 'popular',
      page: 1,
      scrollY: 0,
    }))
  }

  const hasActiveFilters =
    state.submittedQuery.trim() !== '' ||
    state.formatFilter !== 'ALL' ||
    state.language !== 'ALL' ||
    state.yearFrom !== '' ||
    state.yearTo !== '' ||
    state.exactMatch

  return (
    <div className="space-y-6">
      {/* Search & Filter Stage */}
      <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <form onSubmit={handleSearchSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
            <input
              type="search"
              value={state.query}
              onChange={(e) => onChangeState((prev) => ({ ...prev, query: e.target.value }))}
              placeholder={t.discover.searchPlaceholder}
              aria-label={t.discover.searchPlaceholder}
              className="w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-page)] py-2.5 pl-10 pr-9 text-body text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] outline-none transition-colors duration-150 focus:border-[var(--accent)]"
            />
            {state.query && (
              <button
                type="button"
                onClick={() =>
                  onChangeState((prev) => ({
                    ...prev,
                    query: '',
                    submittedQuery: '',
                    page: 1,
                    scrollY: 0,
                  }))
                }
                aria-label={t.discover.clearSearch}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 self-end sm:self-auto">
            <label className="flex cursor-pointer items-center gap-2 text-meta text-[var(--ink-secondary)] select-none">
              <Switch.Root
                checked={state.exactMatch}
                onCheckedChange={(checked) =>
                  onChangeState((prev) => ({ ...prev, exactMatch: checked, page: 1, scrollY: 0 }))
                }
                className="relative h-5 w-9 rounded-full bg-[var(--border-strong)] transition-colors duration-150 data-[state=checked]:bg-[var(--accent)]"
              >
                <Switch.Thumb className="block h-4 w-4 translate-x-0.5 rounded-full bg-white shadow-xs transition-transform duration-150 data-[state=checked]:translate-x-[18px]" />
              </Switch.Root>
              {t.discover.exactMatch}
            </label>
          </div>
        </form>

        {/* Filter Controls */}
        <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-2.5 border-t border-[var(--border-hairline)] pt-3.5 text-meta">
          <label className="flex items-center gap-2 text-[var(--ink-secondary)]">
            <span>{t.discover.format}</span>
            <select
              value={state.formatFilter}
              onChange={(e) =>
                onChangeState((prev) => ({ ...prev, formatFilter: e.target.value, page: 1, scrollY: 0 }))
              }
              className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-page)] px-2.5 py-1.5 text-meta text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
            >
              <option value="ALL">{t.discover.allFormats}</option>
              <option value="EPUB">EPUB</option>
              <option value="PDF">PDF</option>
              <option value="MOBI">MOBI</option>
              <option value="AZW3">AZW3</option>
            </select>
          </label>

          <label className="flex items-center gap-2 text-[var(--ink-secondary)]">
            <span>{t.discover.language}</span>
            <select
              value={state.language}
              onChange={(e) =>
                onChangeState((prev) => ({ ...prev, language: e.target.value, page: 1, scrollY: 0 }))
              }
              className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-page)] px-2.5 py-1.5 text-meta text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
            >
              <option value="ALL">{t.discover.allLanguages}</option>
              <option value="english">English</option>
              <option value="chinese">Chinese</option>
              <option value="german">German</option>
            </select>
          </label>

          <div className="flex items-center gap-1.5 text-[var(--ink-secondary)]">
            <span>{t.discover.years}</span>
            <input
              type="number"
              inputMode="numeric"
              min={1000}
              max={9999}
              placeholder={t.discover.yearFrom}
              value={state.yearFrom}
              onChange={(e) =>
                onChangeState((prev) => ({ ...prev, yearFrom: e.target.value, page: 1, scrollY: 0 }))
              }
              className="tabular-nums w-20 rounded-md border border-[var(--border-strong)] bg-[var(--bg-page)] px-2 py-1.5 text-meta text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
            />
            <span className="text-[var(--ink-muted)]">{t.discover.to}</span>
            <input
              type="number"
              inputMode="numeric"
              min={1000}
              max={9999}
              placeholder={t.discover.yearTo}
              value={state.yearTo}
              onChange={(e) =>
                onChangeState((prev) => ({ ...prev, yearTo: e.target.value, page: 1, scrollY: 0 }))
              }
              className="tabular-nums w-20 rounded-md border border-[var(--border-strong)] bg-[var(--bg-page)] px-2 py-1.5 text-meta text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
            />
          </div>

          <label className="flex items-center gap-2 text-[var(--ink-secondary)]">
            <span>{t.discover.sort}</span>
            <select
              value={state.sortBy}
              onChange={(e) =>
                onChangeState((prev) => ({ ...prev, sortBy: e.target.value, page: 1, scrollY: 0 }))
              }
              className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-page)] px-2.5 py-1.5 text-meta text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
            >
              <option value="popular">{t.discover.sortPopular}</option>
              <option value="year">{t.discover.sortYear}</option>
              <option value="title">{t.discover.sortTitle}</option>
              <option value="filesize">{t.discover.sortSizeDesc}</option>
              <option value="filesizeA">{t.discover.sortSizeAsc}</option>
            </select>
          </label>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-meta font-medium text-[var(--accent)] hover:underline"
            >
              {t.discover.clearFilters}
            </button>
          )}
        </div>
      </section>

      {/* Shelf Navigation + Refresh + View Mode */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Library shelves"
          className="inline-flex max-w-full overflow-x-auto rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1 text-meta"
        >
          {(
            [
              { id: 'all', label: t.discover.shelfCatalogue },
              { id: 'recommended', label: t.discover.shelfRecommended },
              { id: 'popular', label: t.discover.shelfPopular },
              { id: 'favorites', label: t.discover.shelfSaved },
            ] as const
          ).map((item) => {
            const active = state.shelf === item.id
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() =>
                  onChangeState((prev) => ({
                    ...prev,
                    shelf: item.id,
                    query: '',
                    submittedQuery: '',
                    page: 1,
                    scrollY: 0,
                  }))
                }
                className={`shrink-0 rounded-sm px-2.5 py-1.5 font-medium transition-colors duration-150 sm:px-3 ${
                  active
                    ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {item.label}
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-meta text-[var(--ink-muted)]">
          <span className="tabular-nums">
            {fmt(t.discover.volumesCount, { count: books.length })}
          </span>

          <button
            type="button"
            onClick={() => void loadCatalogue(true)}
            disabled={loading || refreshing}
            title={t.discover.refresh}
            aria-label={t.discover.refresh}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-meta font-medium text-[var(--ink-secondary)] transition-colors duration-150 hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{refreshing ? t.discover.refreshing : t.discover.refresh}</span>
          </button>

          <div
            role="group"
            aria-label="View mode"
            className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5"
          >
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-pressed={viewMode === 'grid'}
              title={t.discover.viewGrid}
              aria-label={t.discover.viewGrid}
              className={`inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-meta font-medium transition-colors duration-150 ${
                viewMode === 'grid'
                  ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span className="hidden md:inline">{t.discover.viewGrid}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-pressed={viewMode === 'list'}
              title={t.discover.viewList}
              aria-label={t.discover.viewList}
              className={`inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-meta font-medium transition-colors duration-150 ${
                viewMode === 'list'
                  ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span className="hidden md:inline">{t.discover.viewList}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Results Area */}
      {loading ? (
        <div className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
          {Array.from({ length: 12 }).map((_, idx) => (
            <div key={idx} className="space-y-3">
              <div className="aspect-[2/3] w-full animate-pulse rounded-sm bg-[var(--bg-subtle)]" />
              <div className="h-4 w-4/5 animate-pulse rounded bg-[var(--bg-subtle)]" />
              <div className="h-3.5 w-1/2 animate-pulse rounded bg-[var(--bg-subtle)]" />
            </div>
          ))}
        </div>
      ) : errorMsg ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-6 py-16 text-center">
          <AlertCircle className="h-8 w-8 text-[var(--status-danger)]" />
          <h2 className="mt-3 text-heading font-semibold text-[var(--ink-primary)]">
            {t.discover.errorTitle}
          </h2>
          <p className="mt-1.5 max-w-md text-body text-[var(--ink-secondary)]">
            {errorMsg}
          </p>
          <button
            type="button"
            onClick={() => void loadCatalogue(true)}
            className="mt-5 rounded-md bg-[var(--accent)] px-4 py-2 text-body font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
          >
            {t.discover.retry}
          </button>
        </div>
      ) : books.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-6 py-16 text-center">
          <BookOpen className="h-8 w-8 text-[var(--ink-muted)]" />
          <h2 className="mt-3 text-heading font-semibold text-[var(--ink-primary)]">
            {t.discover.emptyTitle}
          </h2>
          <p className="mt-1.5 max-w-md text-body text-[var(--ink-secondary)]">
            {t.discover.emptyDesc}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-5 rounded-md border border-[var(--border-strong)] px-4 py-2 text-body font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
            >
              {t.discover.resetFilters}
            </button>
          )}
        </div>
      ) : (
        <>
          {viewMode === 'grid' ? (
            <div className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
              {books.map((book) => {
                const inLibrary = localBookIds.has(book.id)
                const downloading = activeBookIds.has(book.id)
                return (
                  <article key={book.id} className="group flex flex-col">
                    <button
                      type="button"
                      onClick={() => onSelectBook(book)}
                      className="block w-full text-left outline-none"
                    >
                      <div className="transition-transform duration-200 ease-out group-hover:-translate-y-1">
                        <BookCover book={book} />
                      </div>

                      <h3 className="font-display mt-3 line-clamp-2 text-[17px] font-semibold leading-snug text-[var(--ink-primary)] group-hover:text-[var(--accent)]">
                        {book.name}
                      </h3>
                      <p className="mt-1 line-clamp-1 text-meta text-[var(--ink-secondary)]">
                        {book.authors.join(', ')}
                      </p>
                    </button>

                    <div className="mt-2 flex items-center justify-between gap-2 pt-0.5 text-meta text-[var(--ink-muted)]">
                      <span className="tabular-nums truncate">
                        {book.extension} · {book.size}
                        {book.year ? ` · ${book.year}` : ''}
                      </span>

                      <button
                        type="button"
                        onClick={() => onQuickDownload(book)}
                        disabled={downloading}
                        title={inLibrary ? t.discover.alreadyInLibrary : t.discover.downloadBook}
                        aria-label={`${t.discover.downloadBook}: ${book.name}`}
                        className="shrink-0 rounded p-1.5 text-[var(--ink-secondary)] transition-colors duration-150 hover:bg-[var(--bg-subtle)] hover:text-[var(--accent)] disabled:opacity-40"
                      >
                        <Download className="h-4 w-4" />
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
              <table className="w-full text-left text-meta">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 text-[var(--ink-muted)]">
                    <th className="px-4 py-3 font-medium">{t.discover.colTitle}</th>
                    <th className="hidden px-4 py-3 font-medium md:table-cell">{t.discover.colPublisher}</th>
                    <th className="hidden px-4 py-3 font-medium sm:table-cell">{t.discover.colLanguage}</th>
                    <th className="hidden px-4 py-3 font-medium sm:table-cell">{t.discover.colYear}</th>
                    <th className="px-4 py-3 font-medium">{t.discover.colFormat}</th>
                    <th className="px-4 py-3 font-medium text-right">{t.discover.colSize}</th>
                    <th className="px-4 py-3 font-medium text-right">{t.discover.colAction}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {books.map((book) => {
                    const inLibrary = localBookIds.has(book.id)
                    const downloading = activeBookIds.has(book.id)
                    return (
                      <tr
                        key={book.id}
                        className="transition-colors duration-150 hover:bg-[var(--bg-subtle)]/40"
                      >
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => onSelectBook(book)}
                            className="flex items-center gap-3.5 text-left outline-none"
                          >
                            <div className="w-9 shrink-0">
                              <BookCover book={book} size="xs" />
                            </div>
                            <div className="min-w-0">
                              <div className="font-display line-clamp-1 text-body font-semibold text-[var(--ink-primary)] hover:text-[var(--accent)]">
                                {book.name}
                              </div>
                              <div className="line-clamp-1 text-meta text-[var(--ink-secondary)]">
                                {book.authors.join(', ')}
                              </div>
                            </div>
                          </button>
                        </td>
                        <td className="hidden px-4 py-3 text-[var(--ink-secondary)] md:table-cell">
                          {book.publisher || '-'}
                        </td>
                        <td className="hidden px-4 py-3 text-[var(--ink-secondary)] sm:table-cell">
                          {book.language}
                        </td>
                        <td className="tabular-nums hidden px-4 py-3 text-[var(--ink-secondary)] sm:table-cell">
                          {book.year ?? '-'}
                        </td>
                        <td className="px-4 py-3 font-medium text-[var(--ink-primary)]">
                          {book.extension}
                        </td>
                        <td className="tabular-nums px-4 py-3 text-right text-[var(--ink-secondary)]">
                          {book.size}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => onQuickDownload(book)}
                            disabled={downloading}
                            title={inLibrary ? t.discover.alreadyInLibrary : t.discover.downloadBook}
                            aria-label={`${t.discover.downloadBook}: ${book.name}`}
                            className="inline-flex items-center justify-center rounded-md p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--accent)] disabled:opacity-40"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-[var(--border-hairline)] pt-5 text-meta text-[var(--ink-secondary)]">
              <span className="tabular-nums">
                {fmt(t.discover.pageInfo, { page: state.page, total: totalPages })}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={state.page <= 1}
                  onClick={() =>
                    onChangeState((prev) => ({ ...prev, page: Math.max(1, prev.page - 1), scrollY: 0 }))
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] px-3 py-1.5 font-medium hover:bg-[var(--bg-subtle)] disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  {t.discover.prevPage}
                </button>
                <button
                  type="button"
                  disabled={state.page >= totalPages}
                  onClick={() =>
                    onChangeState((prev) => ({
                      ...prev,
                      page: Math.min(totalPages, prev.page + 1),
                      scrollY: 0,
                    }))
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] px-3 py-1.5 font-medium hover:bg-[var(--bg-subtle)] disabled:opacity-40"
                >
                  {t.discover.nextPage}
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
