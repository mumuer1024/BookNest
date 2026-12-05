import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {
  hashPassword,
  isDisallowedIp,
  redactUrls,
  resolveSafeChildPath,
  resolveSafeExistingChildPath,
  signSessionToken,
  validateExternalCoverUrl,
  verifyPassword,
  verifySessionToken,
} from '../src/security.js'
import { buildSearchArgs } from '../src/zlib/adapter.js'
import {
  mapCliExitError,
  mapMcpErrorText,
  normalizeBookDetail,
  normalizeDomainChecks,
  normalizeHistoryPage,
  normalizeSearchPage,
  normalizeUserProfile,
  normalizeYear,
} from '../src/zlib/normalize.js'

test('redactUrls strips credentials, path, and query string', () => {
  const raw = 'GET https://user:secret@cdn.example.com:8443/dl/book.epub?token=xyz123 failed'
  assert.equal(redactUrls(raw), 'GET https://cdn.example.com:8443 failed')
})

test('password hashing and HMAC session token verification', () => {
  const hash = hashPassword('correct-horse-battery-staple')
  assert.equal(verifyPassword('correct-horse-battery-staple', hash), true)
  assert.equal(verifyPassword('wrong-password', hash), false)

  const secret = 'test-secret-key'
  const validToken = signSessionToken(secret, Date.now() + 60_000)
  const expiredToken = signSessionToken(secret, Date.now() - 1000)
  assert.equal(verifySessionToken(secret, validToken), true)
  assert.equal(verifySessionToken(secret, expiredToken), false)
  assert.equal(verifySessionToken(secret, `${validToken}tamper`), false)
})

test('resolveSafeChildPath and resolveSafeExistingChildPath block traversal', () => {
  const root = path.resolve('/tmp/booknest-downloads')
  const safe = resolveSafeChildPath(root, 'Dune - Frank Herbert.epub')
  assert.equal(safe, path.join(root, 'Dune - Frank Herbert.epub'))

  assert.throws(() => resolveSafeChildPath(root, '../secret.txt'))
  assert.throws(() => resolveSafeChildPath(root, '/etc/passwd'))

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'booknest-safe-'))
  try {
    const filePath = path.join(tmpDir, 'real.epub')
    fs.writeFileSync(filePath, 'ok')
    assert.equal(resolveSafeExistingChildPath(tmpDir, 'real.epub'), fs.realpathSync(filePath))
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('validateExternalCoverUrl and isDisallowedIp block private/local/IPv6/CGNAT', () => {
  assert.equal(validateExternalCoverUrl('https://covers.example.com/a.jpg').hostname, 'covers.example.com')
  assert.throws(() => validateExternalCoverUrl('http://covers.example.com/a.jpg'))
  assert.throws(() => validateExternalCoverUrl('https://127.0.0.1/a.jpg'))
  assert.throws(() => validateExternalCoverUrl('https://192.168.1.10/a.jpg'))
  assert.throws(() => validateExternalCoverUrl('https://localhost/a.jpg'))

  assert.equal(isDisallowedIp('10.0.0.1'), true)
  assert.equal(isDisallowedIp('100.64.0.1'), true)
  assert.equal(isDisallowedIp('::1'), true)
  assert.equal(isDisallowedIp('fe80::1'), true)
  assert.equal(isDisallowedIp('fc00::1'), true)
  assert.equal(isDisallowedIp('::ffff:127.0.0.1'), true)
  assert.equal(isDisallowedIp('8.8.8.8'), false)
})

test('buildSearchArgs generates exact CLI flags expected by zlib', () => {
  const args = buildSearchArgs({
    query: 'Dune',
    page: 2,
    count: 24,
    extensions: ['EPUB'],
    languages: ['english'],
    fromYear: 1965,
    toYear: 2024,
    exact: true,
    order: 'popular',
  })
  assert.deepEqual(args, [
    'search',
    'Dune',
    '--json',
    '--page',
    '2',
    '--count',
    '24',
    '--ext',
    'EPUB',
    '--language',
    'english',
    '--from-year',
    '1965',
    '--to-year',
    '2024',
    '--exact',
    '--order',
    'popular',
  ])
})

test('normalizers and error mappers handle fixed upstream samples and faults', () => {
  assert.equal(normalizeYear('0'), null)
  assert.equal(normalizeYear('2021'), 2021)

  const page = normalizeSearchPage({
    page: 2,
    total_pages: 5,
    books: [
      {
        id: '123',
        hash: 'abc',
        name: 'Test Book',
        authors: ['Alice'],
        year: '0',
        extension: 'epub',
        cover: 'https://covers.example.com/123.jpg',
      },
    ],
  })
  assert.equal(page.page, 2)
  assert.equal(page.books[0]?.id, '123:abc')
  assert.equal(page.books[0]?.year, null)
  assert.equal(page.books[0]?.extension, 'EPUB')
  assert.equal(page.books[0]?.coverUrl, '/api/covers?url=https%3A%2F%2Fcovers.example.com%2F123.jpg')

  const detail = normalizeBookDetail({
    id: '123:abc',
    name: 'Test Book',
    edition: '2nd',
    pages: '320',
    description: 'A detailed summary.',
  })
  assert.equal(detail.edition, '2nd')
  assert.equal(detail.pages, '320')

  const profile = normalizeUserProfile(
    { name: 'Alice', email: 'a@example.com', daily_amount: 2, daily_allowed: 10, daily_remaining: 8, quota_known: true },
    'https://z-lib.gd',
  )
  assert.equal(profile.dailyRemaining, 8)
  assert.equal(profile.domain, 'https://z-lib.gd')

  const history = normalizeHistoryPage({
    page: 1,
    total_pages: 2,
    items: [{ id: '999', hash: 'xyz', name: 'Dune', authors: ['Frank Herbert'], extension: 'epub', size: '3.2 MB', date: '2026-12-01' }],
  })
  assert.equal(history.items[0]?.id, '999:xyz')
  assert.equal(history.items[0]?.extension, 'EPUB')

  const domains = normalizeDomainChecks([
    { domain: 'https://z-lib.gd', status: 'healthy', http_status: 200, final_url: 'https://z-lib.gd/eapi/info/domains' },
  ])
  assert.equal(domains[0]?.status, 'healthy')
  assert.equal(domains[0]?.httpStatus, 200)
  assert.equal(domains[0]?.latencyMs, null)

  assert.equal(mapCliExitError(3, 'session expired or was revoked').code, 'SESSION_EXPIRED')
  assert.equal(mapCliExitError(4, 'no usable domain').code, 'NETWORK_BLOCKED')
  assert.equal(mapMcpErrorText('not logged in').code, 'AUTH_REQUIRED')
  assert.equal(mapMcpErrorText('daily limit reached').code, 'QUOTA_EXHAUSTED')
  assert.equal(mapMcpErrorText('invalid argument "count"').code, 'INVALID_ARGUMENT')
})
