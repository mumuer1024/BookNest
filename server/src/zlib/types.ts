export type BookExtension = 'EPUB' | 'PDF' | 'MOBI' | 'AZW3' | 'TXT' | string

export type ZlibErrorCode =
  | 'AUTH_REQUIRED'
  | 'SESSION_EXPIRED'
  | 'NETWORK_BLOCKED'
  | 'QUOTA_EXHAUSTED'
  | 'INVALID_ARGUMENT'
  | 'CANCELLED'
  | 'UPSTREAM_ERROR'

export class ZlibAdapterError extends Error {
  constructor(
    public readonly code: ZlibErrorCode,
    message: string,
    public readonly statusCode: number = 502,
  ) {
    super(message)
    this.name = 'ZlibAdapterError'
  }
}

export interface BookSummary {
  id: string // id:hash
  name: string
  authors: string[]
  publisher: string
  year: number | null
  language: string
  extension: BookExtension
  size: string
  rating: string
  coverUrl?: string
  isbn?: string
  isbn10?: string
  isbn13?: string
}

export interface BookDetail extends BookSummary {
  edition?: string
  pages?: string
  categories?: string
  description?: string
}

export interface SearchPage {
  books: BookSummary[]
  page: number
  totalPages: number
}

export interface UserProfile {
  name: string
  email: string
  dailyAmount: number
  dailyAllowed: number
  dailyRemaining: number
  quotaKnown: boolean
  domain: string
}

export interface HistoryItem {
  id: string
  name: string
  authors: string[]
  extension: string
  size: string
  date: string
}

export interface HistoryPage {
  items: HistoryItem[]
  page: number
  totalPages: number
}

export interface DomainCheckItem {
  domain: string
  status: string
  httpStatus?: number | null
  finalUrl?: string
  latencyMs: number | null
  reason?: string
}

export interface SearchParams {
  query: string
  page?: number
  count?: number
  extensions?: string[]
  languages?: string[]
  fromYear?: number
  toYear?: number
  exact?: boolean
  order?: string
}
