import { api } from '@/api/client'
import { BookRecord, ShelfCategory } from '@/types/booknest'

export type ShelfTab = 'all' | ShelfCategory

export interface DiscoverQueryState {
  query: string
  submittedQuery: string
  shelf: ShelfTab
  formatFilter: string
  language: string
  yearFrom: string
  yearTo: string
  sortBy: string
  exactMatch: boolean
  page: number
  scrollY: number
}

export const DEFAULT_DISCOVER_STATE: DiscoverQueryState = {
  query: '',
  submittedQuery: '',
  shelf: 'all',
  formatFilter: 'ALL',
  language: 'ALL',
  yearFrom: '',
  yearTo: '',
  sortBy: 'popular',
  exactMatch: false,
  page: 1,
  scrollY: 0,
}

export interface DiscoverCacheEntry {
  books: BookRecord[]
  totalPages: number
  fetchedAt: number
}

const MAX_CACHE_ENTRIES = 30
const CACHE_TTL_MS = 5 * 60 * 1000 // 5 minutes

const cache = new Map<string, DiscoverCacheEntry>()
const inflight = new Map<string, Promise<DiscoverCacheEntry>>()

export function buildDiscoverCacheKey(state: DiscoverQueryState): string {
  return JSON.stringify({
    q: state.submittedQuery.trim(),
    s: state.shelf,
    ext: state.formatFilter,
    lang: state.language,
    fy: state.yearFrom.trim(),
    ty: state.yearTo.trim(),
    sort: state.sortBy,
    exact: state.exactMatch,
    page: state.page,
  })
}

export function getCachedDiscoverEntry(state: DiscoverQueryState): DiscoverCacheEntry | null {
  const key = buildDiscoverCacheKey(state)
  const entry = cache.get(key)
  if (!entry) return null
  if (Date.now() - entry.fetchedAt > CACHE_TTL_MS) {
    cache.delete(key)
    return null
  }
  // Refresh LRU order
  cache.delete(key)
  cache.set(key, entry)
  return entry
}

export function invalidateDiscoverCache(): void {
  cache.clear()
  inflight.clear()
}

export async function fetchDiscoverCatalogue(
  state: DiscoverQueryState,
  options: { forceRefresh?: boolean } = {},
): Promise<DiscoverCacheEntry> {
  const key = buildDiscoverCacheKey(state)

  if (!options.forceRefresh) {
    const hit = getCachedDiscoverEntry(state)
    if (hit) return hit

    const pending = inflight.get(key)
    if (pending) return pending
  }

  const reqPromise = (async (): Promise<DiscoverCacheEntry> => {
    const res = state.submittedQuery.trim()
      ? await api.searchBooks({
          query: state.submittedQuery.trim(),
          page: state.page,
          count: 24,
          ext: state.formatFilter,
          lang: state.language,
          fromYear: state.yearFrom || undefined,
          toYear: state.yearTo || undefined,
          exact: state.exactMatch,
          order: state.sortBy,
        })
      : await api.getFeed(
          state.shelf === 'recommended'
            ? 'recommended'
            : state.shelf === 'favorites'
              ? 'favorites'
              : 'most-popular',
          state.page,
        )

    const entry: DiscoverCacheEntry = {
      books: res.books,
      totalPages: res.totalPages,
      fetchedAt: Date.now(),
    }

    if (cache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = cache.keys().next().value
      if (oldestKey) cache.delete(oldestKey)
    }
    cache.set(key, entry)
    return entry
  })()

  inflight.set(key, reqPromise)
  try {
    return await reqPromise
  } finally {
    if (inflight.get(key) === reqPromise) {
      inflight.delete(key)
    }
  }
}
