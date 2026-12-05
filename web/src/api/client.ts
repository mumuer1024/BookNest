import {
  BookExtension,
  BookRecord,
  CoverPalette,
  DomainCheckItem,
  DownloadTask,
  DuplicatePolicy,
  LocalLibraryFile,
  UpstreamHistoryItem,
  UserProfile,
} from '@/types/booknest'

const PALETTES: CoverPalette[] = [
  { bg: '#1D3557', fg: '#F1FAEE', accent: '#E63946', pattern: 'bands' },
  { bg: '#F4F1EA', fg: '#1F1D1A', accent: '#9B2226', pattern: 'frame' },
  { bg: '#14171C', fg: '#EAE6DF', accent: '#C89B3C', pattern: 'circle' },
  { bg: '#264653', fg: '#F4F1DE', accent: '#E9C46A', pattern: 'arch' },
  { bg: '#2B2D42', fg: '#EDF2F4', accent: '#D90429', pattern: 'diagonal' },
  { bg: '#1B4332', fg: '#F8F9FA', accent: '#95D5B2', pattern: 'frame' },
]

export function paletteForBook(id: string): CoverPalette {
  let hash = 0
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0
  }
  return PALETTES[Math.abs(hash) % PALETTES.length]
}

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
  ) {
    super(message)
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(url, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  })
  if (!resp.ok) {
    let code = 'UPSTREAM_ERROR'
    let message = `Request failed (${resp.status})`
    try {
      const body = (await resp.json()) as { error?: { code?: string; message?: string } }
      if (body.error?.code) code = body.error.code
      if (body.error?.message) message = body.error.message
    } catch {
      // ignore non-json error body
    }
    throw new ApiError(code, message, resp.status)
  }
  return (await resp.json()) as T
}

export function normalizeApiBook(raw: Record<string, unknown>): BookRecord {
  const id = String(raw.id || '')
  return {
    id,
    name: String(raw.name || 'Untitled'),
    authors: Array.isArray(raw.authors) ? raw.authors.map(String) : [],
    publisher: String(raw.publisher || ''),
    year: typeof raw.year === 'number' ? raw.year : null,
    language: String(raw.language || ''),
    extension: (String(raw.extension || 'EPUB').toUpperCase() || 'EPUB') as BookExtension,
    size: String(raw.size || ''),
    rating: String(raw.rating || ''),
    coverUrl: raw.coverUrl ? String(raw.coverUrl) : undefined,
    isbn10: raw.isbn10 ? String(raw.isbn10) : undefined,
    isbn13: raw.isbn13 ? String(raw.isbn13) : undefined,
    edition: raw.edition ? String(raw.edition) : undefined,
    pages: raw.pages ? String(raw.pages) : undefined,
    categories: raw.categories ? String(raw.categories) : undefined,
    description: raw.description ? String(raw.description) : undefined,
    coverPalette: paletteForBook(id),
  }
}

export const api = {
  authStatus: () => request<{ configured: boolean; authenticated: boolean }>('/api/auth/status'),
  authSetup: (password: string) =>
    request<{ ok: boolean }>('/api/auth/setup', { method: 'POST', body: JSON.stringify({ password }) }),
  authLogin: (password: string) =>
    request<{ ok: boolean }>('/api/auth/login', { method: 'POST', body: JSON.stringify({ password }) }),
  authLogout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST', body: '{}' }),

  searchBooks: async (params: {
    query: string
    page?: number
    count?: number
    ext?: string
    lang?: string
    fromYear?: string
    toYear?: string
    exact?: boolean
    order?: string
  }) => {
    const qs = new URLSearchParams({ query: params.query })
    if (params.page) qs.set('page', String(params.page))
    if (params.count) qs.set('count', String(params.count))
    if (params.ext && params.ext !== 'ALL') qs.set('ext', params.ext)
    if (params.lang && params.lang !== 'ALL') qs.set('lang', params.lang)
    if (params.fromYear) qs.set('fromYear', params.fromYear)
    if (params.toYear) qs.set('toYear', params.toYear)
    if (params.exact) qs.set('exact', 'true')
    if (params.order) qs.set('order', params.order)
    const data = await request<{ books: Array<Record<string, unknown>>; page: number; totalPages: number }>(
      `/api/books/search?${qs.toString()}`,
    )
    return {
      books: data.books.map(normalizeApiBook),
      page: data.page,
      totalPages: data.totalPages,
    }
  },

  getFeed: async (type: 'recommended' | 'most-popular' | 'favorites', page = 1) => {
    const data = await request<{ books: Array<Record<string, unknown>>; page: number; totalPages: number }>(
      `/api/books/feed?type=${encodeURIComponent(type)}&page=${page}`,
    )
    return {
      books: data.books.map(normalizeApiBook),
      page: data.page,
      totalPages: data.totalPages,
    }
  },

  getBookDetail: async (id: string) => {
    const raw = await request<Record<string, unknown>>(`/api/books/${encodeURIComponent(id)}`)
    return normalizeApiBook(raw)
  },

  getProfile: () =>
    request<{ sessionState: 'authenticated' | 'session_expired' | 'unauthenticated'; profile: UserProfile | null }>(
      '/api/profile',
    ),

  listTasks: () => request<{ tasks: DownloadTask[] }>('/api/downloads/tasks'),
  enqueueDownload: (book: BookRecord) =>
    request<{ task: DownloadTask }>('/api/downloads/tasks', {
      method: 'POST',
      body: JSON.stringify({
        bookId: book.id,
        bookName: book.name,
        authors: book.authors,
        extension: book.extension,
        size: book.size,
      }),
    }),
  cancelTask: (taskId: string) =>
    request<{ ok: boolean }>(`/api/downloads/tasks/${encodeURIComponent(taskId)}/cancel`, {
      method: 'POST',
      body: '{}',
    }),
  retryTask: (taskId: string) =>
    request<{ task: DownloadTask }>(`/api/downloads/tasks/${encodeURIComponent(taskId)}/retry`, {
      method: 'POST',
      body: '{}',
    }),
  clearFinishedTasks: () =>
    request<{ ok: boolean }>('/api/downloads/tasks/clear', { method: 'POST', body: '{}' }),

  listFiles: () => request<{ files: LocalLibraryFile[] }>('/api/files'),
  deleteFile: (fileId: string) =>
    request<{ ok: boolean }>(`/api/files/${encodeURIComponent(fileId)}`, { method: 'DELETE' }),

  listHistory: (page = 1) =>
    request<{ items: UpstreamHistoryItem[]; page: number; totalPages: number }>(`/api/history?page=${page}`),
  deleteHistory: (id: string) =>
    request<{ ok: boolean }>(`/api/history/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getSettings: () =>
    request<{
      sessionState: 'authenticated' | 'session_expired' | 'unauthenticated'
      activeDomain: string
      proxy: string
      downloadDir: string
      duplicatePolicy: DuplicatePolicy
      zlibVersion: string
      appVersion: string
    }>('/api/settings'),

  updateSettings: (body: { proxy?: string; duplicatePolicy?: DuplicatePolicy }) =>
    request<{ ok: boolean }>('/api/settings', { method: 'PATCH', body: JSON.stringify(body) }),

  runDoctor: (proxy?: string) =>
    request<{ domains: DomainCheckItem[] }>('/api/settings/doctor', {
      method: 'POST',
      body: JSON.stringify({ proxy }),
    }),

  zlibLogin: (
    payload:
      | { mode: 'cookies'; domain: string; cookies: string }
      | { mode: 'password'; domain: string; email: string; password: string },
  ) => request<{ ok: boolean; sessionState: string; domain: string }>('/api/settings/zlib-login', {
    method: 'POST',
    body: JSON.stringify(payload),
  }),

  zlibLogout: () =>
    request<{ ok: boolean }>('/api/settings/zlib-logout', { method: 'POST', body: '{}' }),
}
