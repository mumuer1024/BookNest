export type BookExtension = 'EPUB' | 'PDF' | 'MOBI' | 'AZW3' | 'TXT'

export type ShelfCategory = 'recommended' | 'popular' | 'favorites'

export type ViewMode = 'grid' | 'list'

export interface CoverPalette {
  bg: string
  fg: string
  accent: string
  pattern: 'bands' | 'frame' | 'diagonal' | 'circle' | 'arch'
}

/**
 * Mirrors normalized BookSummary + BookDetail from zlib (search --json + MCP get_book)
 */
export interface BookRecord {
  id: string // composite id:hash format
  name: string
  authors: string[]
  publisher: string
  year: number | null
  language: string
  extension: BookExtension
  size: string
  sizeBytes?: number
  rating: string
  coverUrl?: string
  isbn10?: string
  isbn13?: string
  edition?: string
  pages?: string
  categories?: string
  description?: string
  shelves?: ShelfCategory[]
  coverPalette: CoverPalette
}

export type DownloadStatus = 'queued' | 'downloading' | 'completed' | 'failed' | 'cancelled'

export interface DownloadTask {
  taskId: string
  bookId: string
  bookName: string
  authors: string[]
  extension: BookExtension
  size: string
  progress: number // 0 - 100
  speedLabel?: string
  status: DownloadStatus
  errorMessage?: string
  createdAt: string
  targetPath?: string
}

export interface LocalLibraryFile {
  fileId: string
  bookId: string
  fileName: string
  bookName: string
  authors: string[]
  extension: BookExtension
  size: string
  downloadedAt: string
  path: string
}

export interface UpstreamHistoryItem {
  id: string
  name: string
  authors: string[]
  extension: BookExtension
  size: string
  date: string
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

export interface DomainCheckItem {
  domain: string
  status: string
  httpStatus?: number | null
  finalUrl?: string
  latencyMs: number | null
  reason?: string
}

export type DuplicatePolicy = 'rename' | 'skip' | 'overwrite'
