import { redactUrls } from '../security.js'
import {
  BookDetail,
  BookSummary,
  DomainCheckItem,
  HistoryPage,
  SearchPage,
  UserProfile,
  ZlibAdapterError,
} from './types.js'

const VALID_ID_HASH = /^[^:\s]+:[^:\s]+$/

export function normalizeYear(raw: unknown): number | null {
  if (raw === undefined || raw === null) return null
  const num = Number(String(raw).trim())
  if (!Number.isInteger(num) || num <= 0 || num < 1000 || num > 9999) return null
  return num
}

export function normalizeBookId(rawId: unknown, rawHash?: unknown): string {
  const id = String(rawId ?? '').trim()
  const hash = String(rawHash ?? '').trim()
  if (VALID_ID_HASH.test(id)) return id
  if (id && hash) return `${id}:${hash}`
  return id
}

function toStringArray(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((v) => String(v).trim()).filter(Boolean)
  }
  if (typeof raw === 'string' && raw.trim()) {
    return [raw.trim()]
  }
  return []
}

export function normalizeBookSummary(raw: Record<string, unknown>, coverEndpointPrefix = '/api/covers?url='): BookSummary {
  const id = normalizeBookId(raw.id, raw.hash)
  const rawCover = typeof raw.cover === 'string' ? raw.cover.trim() : ''
  const coverUrl =
    rawCover.startsWith('https://') ? `${coverEndpointPrefix}${encodeURIComponent(rawCover)}` : undefined

  return {
    id,
    name: String(raw.name ?? 'Untitled'),
    authors: toStringArray(raw.authors),
    publisher: String(raw.publisher ?? ''),
    year: normalizeYear(raw.year),
    language: String(raw.language ?? ''),
    extension: String(raw.extension ?? '').toUpperCase(),
    size: String(raw.size ?? ''),
    rating: String(raw.rating ?? ''),
    coverUrl,
    isbn: raw.isbn ? String(raw.isbn) : undefined,
    isbn10: raw.isbn_10 ? String(raw.isbn_10) : undefined,
    isbn13: raw.isbn_13 ? String(raw.isbn_13) : undefined,
  }
}

export function normalizeSearchPage(raw: Record<string, unknown>): SearchPage {
  const booksRaw = Array.isArray(raw.books) ? raw.books : []
  return {
    books: booksRaw
      .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
      .map((b) => normalizeBookSummary(b)),
    page: Math.max(1, Number(raw.page || 1)),
    totalPages: Math.max(1, Number(raw.total_pages || 1)),
  }
}

export function normalizeBookDetail(raw: Record<string, unknown>): BookDetail {
  const base = normalizeBookSummary(raw)
  return {
    ...base,
    edition: raw.edition ? String(raw.edition) : undefined,
    pages: raw.pages ? String(raw.pages) : undefined,
    categories: raw.categories ? String(raw.categories) : undefined,
    description: raw.description ? String(raw.description) : undefined,
  }
}

export function normalizeUserProfile(raw: Record<string, unknown>, activeDomain = ''): UserProfile {
  return {
    name: String(raw.name || 'Z-Library Account'),
    email: String(raw.email || ''),
    dailyAmount: Number(raw.daily_amount || 0),
    dailyAllowed: Number(raw.daily_allowed || 0),
    dailyRemaining: Number(raw.daily_remaining || 0),
    quotaKnown: Boolean(raw.quota_known),
    domain: activeDomain,
  }
}

export function normalizeHistoryPage(raw: Record<string, unknown>): HistoryPage {
  const itemsRaw = Array.isArray(raw.items) ? raw.items : []
  return {
    items: itemsRaw
      .filter((i): i is Record<string, unknown> => Boolean(i && typeof i === 'object'))
      .map((i) => ({
        id: normalizeBookId(i.id, i.hash),
        name: String(i.name ?? 'Untitled'),
        authors: toStringArray(i.authors),
        extension: String(i.extension ?? '').toUpperCase(),
        size: String(i.size ?? ''),
        date: String(i.date ?? ''),
      })),
    page: Math.max(1, Number(raw.page || 1)),
    totalPages: Math.max(1, Number(raw.total_pages || 1)),
  }
}

export function normalizeDomainChecks(raw: unknown): DomainCheckItem[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((d): d is Record<string, unknown> => Boolean(d && typeof d === 'object'))
    .map((d) => ({
      domain: String(d.domain || d.url || ''),
      status: String(d.status || 'unavailable'),
      httpStatus: typeof d.http_status === 'number' ? d.http_status : null,
      finalUrl: d.final_url ? redactUrls(String(d.final_url)) : undefined,
      latencyMs: typeof d.latency_ms === 'number' ? d.latency_ms : null,
      reason: d.reason ? redactUrls(String(d.reason)) : undefined,
    }))
}

export function mapCliExitError(exitCode: number | null, stderr: string): ZlibAdapterError {
  const cleanMsg = redactUrls(stderr.trim() || `zlib exited with code ${exitCode ?? 'unknown'}`)
  if (exitCode === 3) {
    const lower = cleanMsg.toLowerCase()
    if (lower.includes('not logged in')) {
      return new ZlibAdapterError('AUTH_REQUIRED', 'Z-Library account is not logged in.', 401)
    }
    return new ZlibAdapterError('SESSION_EXPIRED', 'Z-Library session expired or was revoked.', 401)
  }
  if (exitCode === 4) {
    return new ZlibAdapterError('NETWORK_BLOCKED', cleanMsg, 503)
  }
  if (exitCode === 2) {
    return new ZlibAdapterError('INVALID_ARGUMENT', cleanMsg, 400)
  }
  if (exitCode === 130) {
    return new ZlibAdapterError('CANCELLED', 'Operation cancelled', 499)
  }
  return new ZlibAdapterError('UPSTREAM_ERROR', cleanMsg, 502)
}

export function mapMcpErrorText(text: string): ZlibAdapterError {
  const clean = redactUrls(text.trim())
  const lower = clean.toLowerCase()
  if (lower.includes('not logged in')) {
    return new ZlibAdapterError('AUTH_REQUIRED', 'Z-Library account is not logged in.', 401)
  }
  if (lower.includes('session expired') || lower.includes('revoked') || lower.includes('unauthorized')) {
    return new ZlibAdapterError('SESSION_EXPIRED', 'Z-Library session expired or was revoked.', 401)
  }
  if (lower.includes('quota') || lower.includes('daily limit')) {
    return new ZlibAdapterError('QUOTA_EXHAUSTED', clean, 429)
  }
  if (lower.includes('invalid argument')) {
    return new ZlibAdapterError('INVALID_ARGUMENT', clean, 400)
  }
  return new ZlibAdapterError('UPSTREAM_ERROR', clean, 502)
}
