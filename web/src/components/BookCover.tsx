import { useEffect, useState } from 'react'
import { BookRecord } from '@/types/booknest'

interface BookCoverProps {
  book: BookRecord
  className?: string
  size?: 'xs' | 'sm' | 'md' | 'lg'
}

export function BookCover({ book, className = '', size = 'md' }: BookCoverProps) {
  const { bg, fg, accent, pattern } = book.coverPalette
  const [imgState, setImgState] = useState<'idle' | 'loading' | 'loaded' | 'error'>(
    book.coverUrl ? 'loading' : 'idle',
  )

  useEffect(() => {
    setImgState(book.coverUrl ? 'loading' : 'idle')
  }, [book.coverUrl])

  const titleClass =
    size === 'xs'
      ? 'text-[10px] leading-tight'
      : size === 'sm'
        ? 'text-[13px] leading-snug'
        : size === 'lg'
          ? 'text-[18px] leading-tight'
          : 'text-[15px] leading-snug'

  const showImage = Boolean(book.coverUrl) && imgState !== 'error'

  return (
    <div
      className={`relative aspect-[2/3] w-full overflow-hidden rounded-sm select-none shadow-[0_2px_8px_rgba(0,0,0,0.08)] ${className}`}
      style={{ backgroundColor: showImage ? 'var(--bg-subtle)' : bg, color: fg }}
      aria-hidden="true"
    >
      {showImage && (
        <>
          {imgState === 'loading' && (
            <div className="absolute inset-0 animate-pulse bg-[var(--bg-subtle)]" />
          )}
          <img
            src={book.coverUrl}
            alt=""
            loading="lazy"
            onLoad={() => setImgState('loaded')}
            onError={() => setImgState('error')}
            className={`relative z-10 h-full w-full object-contain transition-opacity duration-200 ${
              imgState === 'loaded' ? 'opacity-100' : 'opacity-0'
            }`}
          />
        </>
      )}

      {/* Fallback / Default Typographic Cover */}
      {!showImage && (
        <>
          <div
            className="pointer-events-none absolute inset-y-0 left-0 w-2.5 opacity-25"
            style={{
              background:
                'linear-gradient(90deg, rgba(0,0,0,0.38) 0%, rgba(255,255,255,0.14) 55%, transparent 100%)',
            }}
          />

          <svg
            viewBox="0 0 200 300"
            className="pointer-events-none absolute inset-0 h-full w-full"
            preserveAspectRatio="none"
          >
            {pattern === 'bands' && (
              <>
                <rect x="0" y="218" width="200" height="10" fill={accent} opacity="0.92" />
                <rect x="0" y="236" width="200" height="3" fill={fg} opacity="0.28" />
              </>
            )}
            {pattern === 'frame' && (
              <rect
                x="10"
                y="10"
                width="180"
                height="280"
                fill="none"
                stroke={accent}
                strokeWidth="1.5"
                opacity="0.65"
              />
            )}
            {pattern === 'circle' && (
              <circle cx="136" cy="212" r="54" fill={accent} opacity="0.88" />
            )}
            {pattern === 'diagonal' && (
              <polygon points="0,255 200,175 200,300 0,300" fill={accent} opacity="0.85" />
            )}
            {pattern === 'arch' && (
              <path
                d="M 42 300 L 42 195 A 58 58 0 0 1 158 195 L 158 300 Z"
                fill={accent}
                opacity="0.82"
              />
            )}
          </svg>

          {size !== 'xs' && (
            <div className="relative z-10 flex h-full flex-col justify-between p-5 pl-6">
              <div className="space-y-1.5">
                <div className="font-display line-clamp-4 font-semibold tracking-[-0.015em]">
                  <span className={titleClass}>{book.name}</span>
                </div>
                <div className="line-clamp-2 text-[12px] opacity-80">
                  {book.authors.join(', ')}
                </div>
              </div>

              <div className="flex items-end justify-between text-[11px] opacity-75">
                <span className="truncate pr-2">{book.publisher}</span>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
