import crypto from 'node:crypto'
import dns from 'node:dns/promises'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'

const URL_REGEX = /[A-Za-z][A-Za-z0-9+.-]*:\/\/[^\s"'<>]+/g

/**
 * Strips query parameters, paths, and embedded credentials from URLs in error messages.
 */
export function redactUrls(input: string): string {
  return input.replace(URL_REGEX, (raw) => {
    const trimmed = raw.replace(/[.,;:)\]}]+$/, '')
    const suffix = raw.slice(trimmed.length)
    try {
      const u = new URL(trimmed)
      if (!u.hostname) return '[URL hidden]'
      return `${u.protocol}//${u.host}${suffix}`
    } catch {
      return '[URL hidden]'
    }
  })
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex')
  const derived = crypto.scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${derived}`
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':')
  if (!salt || !keyHex) return false
  const keyBuf = Buffer.from(keyHex, 'hex')
  const derivedBuf = crypto.scryptSync(password, salt, 64)
  if (keyBuf.length !== derivedBuf.length) return false
  return crypto.timingSafeEqual(keyBuf, derivedBuf)
}

export function signSessionToken(secret: string, expiresAtMs: number): string {
  const payload = String(expiresAtMs)
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex')
  return `${payload}.${sig}`
}

export function verifySessionToken(secret: string, token: string | undefined): boolean {
  if (!token) return false
  const [payload, sig] = token.split('.')
  if (!payload || !sig) return false
  const expiresAt = Number(payload)
  if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) return false
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex')
  const sigBuf = Buffer.from(sig, 'utf8')
  const expBuf = Buffer.from(expected, 'utf8')
  if (sigBuf.length !== expBuf.length) return false
  return crypto.timingSafeEqual(sigBuf, expBuf)
}

/**
 * Prevents path traversal by ensuring resolved target lies strictly within rootDir.
 */
export function resolveSafeChildPath(rootDir: string, relativeOrName: string): string {
  const resolvedRoot = path.resolve(rootDir)
  const resolvedTarget = path.resolve(resolvedRoot, relativeOrName)
  const rel = path.relative(resolvedRoot, resolvedTarget)
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error('Invalid file path outside allowed root')
  }
  return resolvedTarget
}

/**
 * Prevents symlink-based escapes for existing files on disk.
 */
export function resolveSafeExistingChildPath(rootDir: string, relativeOrName: string): string {
  const lexicalTarget = resolveSafeChildPath(rootDir, relativeOrName)
  const realRoot = fs.realpathSync(rootDir)
  const realTarget = fs.realpathSync(lexicalTarget)
  const rel = path.relative(realRoot, realTarget)
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error('Symlink points outside allowed root')
  }
  return realTarget
}

export function isDisallowedIp(ip: string): boolean {
  const ipVersion = net.isIP(ip)
  if (ipVersion === 4) {
    const parts = ip.split('.').map(Number)
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true
    if (parts[0] === 169 && parts[1] === 254) return true
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true
    if (parts[0] === 192 && parts[1] === 168) return true
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true // CGNAT
    return false
  }
  if (ipVersion === 6) {
    const lower = ip.toLowerCase()
    if (lower === '::1' || lower === '::') return true
    if (lower.startsWith('fe80:') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
      return true
    }
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true
    if (lower.startsWith('::ffff:')) {
      return isDisallowedIp(lower.slice(7))
    }
    return false
  }
  return true
}

function isDisallowedHostname(host: string): boolean {
  if (net.isIP(host)) return isDisallowedIp(host)
  const lower = host.toLowerCase()
  return lower === 'localhost' || lower.endsWith('.localhost') || lower.endsWith('.local') || lower.endsWith('.internal')
}

export function validateExternalCoverUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl)
  if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password || parsed.port) {
    throw new Error('Invalid cover URL')
  }
  if (isDisallowedHostname(parsed.hostname)) {
    throw new Error('Cover URL points to disallowed local/private host')
  }
  return parsed
}

export async function validateExternalCoverUrlWithDns(rawUrl: string): Promise<URL> {
  const parsed = validateExternalCoverUrl(rawUrl)
  if (net.isIP(parsed.hostname)) return parsed

  const records = await dns.lookup(parsed.hostname, { all: true })
  if (records.length === 0) {
    throw new Error('Cover host did not resolve')
  }
  for (const rec of records) {
    if (isDisallowedIp(rec.address)) {
      throw new Error('Cover host resolved to disallowed IP')
    }
  }
  return parsed
}
