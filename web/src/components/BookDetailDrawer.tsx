import * as Dialog from '@radix-ui/react-dialog'
import { Bookmark, Check, Download, FileCheck2, X } from 'lucide-react'
import { BookCover } from '@/components/BookCover'
import { useI18n } from '@/i18n/I18nContext'
import { BookRecord, LocalLibraryFile } from '@/types/booknest'

interface BookDetailDrawerProps {
  book: BookRecord | null
  open: boolean
  onOpenChange: (open: boolean) => void
  isFavorited: boolean
  onToggleFavorite: (bookId: string) => void
  onDownload: (book: BookRecord) => void
  existingLocalFile?: LocalLibraryFile
  isQueuedOrDownloading: boolean
  sessionExpired: boolean
  onOpenAuth: () => void
}

export function BookDetailDrawer({
  book,
  open,
  onOpenChange,
  isFavorited,
  onToggleFavorite,
  onDownload,
  existingLocalFile,
  isQueuedOrDownloading,
  sessionExpired,
  onOpenAuth,
}: BookDetailDrawerProps) {
  const { t } = useI18n()
  if (!book) return null

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px] transition-opacity duration-200" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-2xl outline-none"
        >
          {/* Drawer Header */}
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-6 py-4">
            <Dialog.Title className="text-body font-semibold text-[var(--ink-primary)]">
              {t.drawer.title}
            </Dialog.Title>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label={t.drawer.close}
                className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--ink-secondary)] transition-colors duration-150 hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto px-6 py-6">
            <div className="flex flex-col gap-6 sm:flex-row">
              <div className="w-36 shrink-0 sm:w-40">
                <BookCover book={book} size="lg" />
              </div>

              <div className="min-w-0 flex-1 space-y-3">
                <h2 className="font-display text-2xl font-semibold leading-tight tracking-[-0.02em] text-[var(--ink-primary)]">
                  {book.name}
                </h2>
                <p className="text-body text-[var(--ink-secondary)]">
                  {book.authors.join(', ')}
                </p>

                <div className="tabular-nums text-meta text-[var(--ink-muted)]">
                  {book.extension} · {book.size}
                  {book.year ? ` · ${book.year}` : ''} · {book.language}
                  {book.rating ? ` · ${t.drawer.rating} ${book.rating}` : ''}
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  {sessionExpired ? (
                    <button
                      type="button"
                      onClick={onOpenAuth}
                      className="inline-flex items-center gap-2 rounded-md bg-[var(--status-warning)] px-4 py-2 text-body font-medium text-white transition-opacity duration-150 hover:opacity-90"
                    >
                      {t.drawer.reauthToDownload}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isQueuedOrDownloading}
                      onClick={() => onDownload(book)}
                      className="inline-flex items-center gap-2 rounded-md bg-[var(--accent)] px-4 py-2 text-body font-medium text-[var(--accent-ink)] transition-colors duration-150 hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isQueuedOrDownloading ? (
                        <>
                          <Check className="h-4 w-4" />
                          {t.drawer.addedToQueue}
                        </>
                      ) : (
                        <>
                          <Download className="h-4 w-4" />
                          {t.drawer.downloadToLibrary}
                        </>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onToggleFavorite(book.id)}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-3.5 py-2 text-body font-medium transition-colors duration-150 ${
                      isFavorited
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-strong)] bg-transparent text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <Bookmark className="h-4 w-4" fill={isFavorited ? 'currentColor' : 'none'} />
                    {isFavorited ? t.drawer.saved : t.drawer.save}
                  </button>
                </div>

                {existingLocalFile && (
                  <div className="mt-2 flex items-start gap-2.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-meta text-[var(--ink-secondary)]">
                    <FileCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-success)]" />
                    <div>
                      <div className="font-medium text-[var(--ink-primary)]">
                        {t.drawer.alreadyLocal}
                      </div>
                      <div className="break-all text-[var(--ink-muted)]">
                        {existingLocalFile.fileName}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {book.description && (
              <div className="mt-8 border-t border-[var(--border-hairline)] pt-6">
                <h3 className="text-heading font-semibold text-[var(--ink-primary)]">
                  {t.drawer.synopsis}
                </h3>
                <p className="mt-2.5 max-w-[65ch] text-body text-[var(--ink-secondary)]">
                  {book.description}
                </p>
              </div>
            )}

            <div className="mt-8 border-t border-[var(--border-hairline)] pt-6">
              <h3 className="text-heading font-semibold text-[var(--ink-primary)]">
                {t.drawer.record}
              </h3>
              <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 text-body sm:grid-cols-2">
                <div>
                  <dt className="text-meta text-[var(--ink-muted)]">{t.drawer.publisher}</dt>
                  <dd className="text-[var(--ink-primary)]">{book.publisher || t.drawer.unknown}</dd>
                </div>
                <div>
                  <dt className="text-meta text-[var(--ink-muted)]">{t.drawer.refId}</dt>
                  <dd className="tabular-nums text-[var(--ink-primary)]">{book.id}</dd>
                </div>
                {book.isbn13 && (
                  <div>
                    <dt className="text-meta text-[var(--ink-muted)]">ISBN-13</dt>
                    <dd className="tabular-nums text-[var(--ink-primary)]">{book.isbn13}</dd>
                  </div>
                )}
                {book.isbn10 && (
                  <div>
                    <dt className="text-meta text-[var(--ink-muted)]">ISBN-10</dt>
                    <dd className="tabular-nums text-[var(--ink-primary)]">{book.isbn10}</dd>
                  </div>
                )}
                {book.edition && (
                  <div>
                    <dt className="text-meta text-[var(--ink-muted)]">{t.drawer.edition}</dt>
                    <dd className="text-[var(--ink-primary)]">{book.edition}</dd>
                  </div>
                )}
                {book.pages && (
                  <div>
                    <dt className="text-meta text-[var(--ink-muted)]">{t.drawer.pages}</dt>
                    <dd className="tabular-nums text-[var(--ink-primary)]">{book.pages}</dd>
                  </div>
                )}
                {book.categories && (
                  <div className="sm:col-span-2">
                    <dt className="text-meta text-[var(--ink-muted)]">{t.drawer.subjects}</dt>
                    <dd className="text-[var(--ink-primary)]">{book.categories}</dd>
                  </div>
                )}
              </dl>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
