import fs from 'node:fs'
import path from 'node:path'
import cookie from '@fastify/cookie'
import fastifyStatic from '@fastify/static'
import Fastify, { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { AppConfig } from './config.js'
import { BookNestDb } from './db.js'
import {
  hashPassword,
  redactUrls,
  resolveSafeExistingChildPath,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './security.js'
import { CoverProxyService } from './services/coverProxy.js'
import { DownloadManager } from './services/downloadManager.js'
import { ZlibAdapter } from './zlib/adapter.js'
import { ZlibAdapterError } from './zlib/types.js'

const SESSION_COOKIE_NAME = 'booknest_session'
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000
const LOGIN_WINDOW_MS = 60 * 1000
const LOGIN_MAX_ATTEMPTS = 5

function isHttpsRequest(req: FastifyRequest): boolean {
  const proto = req.headers['x-forwarded-proto']
  return req.protocol === 'https' || proto === 'https'
}

export interface AppDependencies {
  config: AppConfig
  db?: BookNestDb
  adapter?: ZlibAdapter
}

export function createApp(deps: AppDependencies): FastifyInstance {
  const { config } = deps
  const db = deps.db ?? new BookNestDb(config.dbPath)
  const sessionSecret = db.getOrCreateSessionSecret()

  if (config.initialPassword && !db.getSetting('admin_password_hash')) {
    db.setSetting('admin_password_hash', hashPassword(config.initialPassword))
  }

  let downloadManager: DownloadManager
  const adapter =
    deps.adapter ??
    new ZlibAdapter(config, () => {
      downloadManager?.pauseAllQueuedOnAuthExpired()
    })
  downloadManager = new DownloadManager(config, db, adapter)
  const coverProxy = new CoverProxyService(config.coverCacheDir)

  const app = Fastify({ logger: false })
  app.register(cookie)
  const loginAttempts = new Map<string, { count: number; resetAt: number }>()

  // Global error handler with URL redaction
  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof ZlibAdapterError) {
      return reply.status(err.statusCode).send({
        error: { code: err.code, message: redactUrls(err.message) },
      })
    }
    if (err instanceof z.ZodError) {
      return reply.status(400).send({
        error: { code: 'INVALID_ARGUMENT', message: err.errors[0]?.message || 'Invalid request' },
      })
    }
    const status = typeof (err as { statusCode?: number }).statusCode === 'number'
      ? (err as { statusCode: number }).statusCode
      : 500
    const msg = err instanceof Error ? redactUrls(err.message) : 'Internal server error'
    return reply.status(status).send({ error: { code: 'INTERNAL_ERROR', message: msg } })
  })

  // Health endpoint (public)
  app.get('/api/health', async () => ({ ok: true }))

  // BookNest Private Auth endpoints (public)
  app.get('/api/auth/status', async (req) => {
    const configured = Boolean(db.getSetting('admin_password_hash'))
    const authenticated = configured
      ? verifySessionToken(sessionSecret, req.cookies[SESSION_COOKIE_NAME])
      : false
    return { configured, authenticated }
  })

  app.post('/api/auth/setup', async (req, reply) => {
    if (db.getSetting('admin_password_hash')) {
      return reply.status(409).send({ error: { code: 'ALREADY_CONFIGURED', message: 'Password already configured' } })
    }
    const body = z.object({ password: z.string().min(6) }).parse(req.body)
    db.setSetting('admin_password_hash', hashPassword(body.password))
    const token = signSessionToken(sessionSecret, Date.now() + SESSION_TTL_MS)
    reply.setCookie(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttpsRequest(req),
      path: '/',
      maxAge: SESSION_TTL_MS / 1000,
    })
    return { ok: true }
  })

  app.post('/api/auth/login', async (req, reply) => {
    const ip = req.ip || 'unknown'
    const now = Date.now()
    const attempt = loginAttempts.get(ip)
    if (attempt && now < attempt.resetAt && attempt.count >= LOGIN_MAX_ATTEMPTS) {
      return reply.status(429).send({ error: { code: 'RATE_LIMITED', message: 'Too many login attempts. Try again later.' } })
    }

    const storedHash = db.getSetting('admin_password_hash')
    if (!storedHash) {
      return reply.status(400).send({ error: { code: 'NOT_CONFIGURED', message: 'Initial setup required' } })
    }
    const body = z.object({ password: z.string().min(1) }).parse(req.body)
    if (!verifyPassword(body.password, storedHash)) {
      const nextCount = attempt && now < attempt.resetAt ? attempt.count + 1 : 1
      loginAttempts.set(ip, { count: nextCount, resetAt: attempt && now < attempt.resetAt ? attempt.resetAt : now + LOGIN_WINDOW_MS })
      return reply.status(401).send({ error: { code: 'INVALID_CREDENTIALS', message: 'Invalid password' } })
    }
    loginAttempts.delete(ip)
    const token = signSessionToken(sessionSecret, Date.now() + SESSION_TTL_MS)
    reply.setCookie(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttpsRequest(req),
      path: '/',
      maxAge: SESSION_TTL_MS / 1000,
    })
    return { ok: true }
  })

  app.post('/api/auth/logout', async (_req, reply) => {
    reply.clearCookie(SESSION_COOKIE_NAME, { path: '/' })
    return { ok: true }
  })

  // Auth Guard for all protected /api/* routes
  app.addHook('preHandler', async (req: FastifyRequest, reply: FastifyReply) => {
    if (!req.url.startsWith('/api/')) return
    if (req.url === '/api/health' || req.url.startsWith('/api/auth/')) return

    const storedHash = db.getSetting('admin_password_hash')
    if (!storedHash) {
      return reply.status(401).send({ error: { code: 'SETUP_REQUIRED', message: 'Initial setup required' } })
    }
    if (!verifySessionToken(sessionSecret, req.cookies[SESSION_COOKIE_NAME])) {
      return reply.status(401).send({ error: { code: 'UNAUTHENTICATED', message: 'Authentication required' } })
    }
  })

  // Books: Search & Feeds & Details
  app.get('/api/books/search', async (req) => {
    const q = z
      .object({
        query: z.string().min(1),
        page: z.coerce.number().int().min(1).optional(),
        count: z.coerce.number().int().min(1).max(50).optional(),
        ext: z.string().optional(),
        lang: z.string().optional(),
        fromYear: z.coerce.number().int().min(1000).max(9999).optional(),
        toYear: z.coerce.number().int().min(1000).max(9999).optional(),
        exact: z.enum(['true', 'false']).optional(),
        order: z.string().optional(),
      })
      .parse(req.query)

    return adapter.searchBooks({
      query: q.query,
      page: q.page,
      count: q.count,
      extensions: q.ext ? q.ext.split(',').filter(Boolean) : undefined,
      languages: q.lang ? q.lang.split(',').filter(Boolean) : undefined,
      fromYear: q.fromYear,
      toYear: q.toYear,
      exact: q.exact === 'true',
      order: q.order,
    })
  })

  app.get('/api/books/feed', async (req) => {
    const q = z
      .object({
        type: z.enum(['recommended', 'most-popular', 'favorites']),
        page: z.coerce.number().int().min(1).optional(),
      })
      .parse(req.query)
    return adapter.getFeed(q.type, q.page)
  })

  app.get('/api/books/:id', async (req) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params)
    return adapter.getBookDetail(id)
  })

  // Profile & Quota
  app.get('/api/profile', async () => {
    return {
      sessionState: adapter.getSessionState(),
      profile: adapter.getSessionState() === 'authenticated' ? await adapter.getProfile() : null,
    }
  })

  // Download Tasks
  app.get('/api/downloads/tasks', async () => ({
    tasks: db.listTasks(),
  }))

  app.post('/api/downloads/tasks', async (req, reply) => {
    const body = z
      .object({
        bookId: z.string().min(1),
        bookName: z.string().min(1),
        authors: z.array(z.string()).default([]),
        extension: z.string().default('EPUB'),
        size: z.string().default(''),
      })
      .parse(req.body)
    const task = downloadManager.enqueue(body)
    return reply.status(201).send({ task })
  })

  app.post('/api/downloads/tasks/:taskId/cancel', async (req, reply) => {
    const { taskId } = z.object({ taskId: z.string().min(1) }).parse(req.params)
    const ok = downloadManager.cancel(taskId)
    if (!ok) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Task not active' } })
    return { ok: true }
  })

  app.post('/api/downloads/tasks/:taskId/retry', async (req, reply) => {
    const { taskId } = z.object({ taskId: z.string().min(1) }).parse(req.params)
    const task = downloadManager.retry(taskId)
    if (!task) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Task not found' } })
    return { task }
  })

  app.post('/api/downloads/tasks/clear', async () => {
    db.clearFinishedTasks()
    return { ok: true }
  })

  // Local Files
  app.get('/api/files', async () => ({
    files: db.listLocalFiles(),
  }))

  app.get('/api/files/:fileId/content', async (req, reply) => {
    const { fileId } = z.object({ fileId: z.string().min(1) }).parse(req.params)
    const file = db.getLocalFile(fileId)
    if (!file) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'File not found' } })
    let safePath: string
    try {
      safePath = resolveSafeExistingChildPath(config.downloadsDir, file.relativePath)
    } catch {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'File missing or invalid path' } })
    }
    reply.header('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(file.fileName)}`)
    return reply.send(fs.createReadStream(safePath))
  })

  app.delete('/api/files/:fileId', async (req, reply) => {
    const { fileId } = z.object({ fileId: z.string().min(1) }).parse(req.params)
    const file = db.getLocalFile(fileId)
    if (!file) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'File not found' } })
    try {
      const safePath = resolveSafeExistingChildPath(config.downloadsDir, file.relativePath)
      fs.rmSync(safePath, { force: true })
    } catch {
      // ignore missing/invalid symlink on disk while removing DB index
    }
    db.deleteLocalFile(fileId)
    return { ok: true }
  })

  // Upstream History
  app.get('/api/history', async (req) => {
    const q = z
      .object({
        page: z.coerce.number().int().min(1).optional(),
        format: z.string().optional(),
      })
      .parse(req.query)
    return adapter.getHistory(q.page, q.format)
  })

  app.delete('/api/history/:id', async (req) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params)
    await adapter.deleteHistory(id)
    return { ok: true }
  })

  // Cover Image Proxy & Cache
  app.get('/api/covers', async (req, reply) => {
    const { url } = z.object({ url: z.string().url() }).parse(req.query)
    try {
      const { buffer, contentType } = await coverProxy.fetchCover(url)
      reply.header('Content-Type', contentType)
      reply.header('Cache-Control', 'public, max-age=86400')
      return reply.send(buffer)
    } catch {
      return reply.status(404).send({ error: { code: 'COVER_UNAVAILABLE', message: 'Cover unavailable' } })
    }
  })

  // Settings, Doctor, Z-Library Auth
  app.get('/api/settings', async () => {
    const env = adapter.readDotEnv()
    let zlibVersion = 'unknown'
    try {
      zlibVersion = await adapter.getVersion()
    } catch {
      // ignore if binary missing in mock unit test
    }
    return {
      sessionState: adapter.getSessionState(),
      activeDomain: adapter.getActiveDomain(),
      proxy: env.ZLIB_PROXY || '',
      downloadDir: config.downloadsDir,
      duplicatePolicy: downloadManager.getDuplicatePolicy(),
      zlibVersion,
      appVersion: 'v0.1.0',
    }
  })

  app.patch('/api/settings', async (req) => {
    const body = z
      .object({
        proxy: z.string().optional(),
        duplicatePolicy: z.enum(['rename', 'skip', 'overwrite']).optional(),
      })
      .parse(req.body)

    if (body.duplicatePolicy) {
      downloadManager.setDuplicatePolicy(body.duplicatePolicy)
    }
    if (body.proxy !== undefined) {
      await adapter.updateDotEnv({ ZLIB_PROXY: body.proxy.trim() || undefined })
    }
    return { ok: true }
  })

  app.post('/api/settings/doctor', async (req) => {
    const body = z.object({ proxy: z.string().optional() }).parse(req.body ?? {})
    const domains = await adapter.doctor(body.proxy?.trim() || undefined)
    return { domains }
  })

  app.post('/api/settings/zlib-login', async (req) => {
    const body = z
      .discriminatedUnion('mode', [
        z.object({
          mode: z.literal('cookies'),
          domain: z.string().url(),
          cookies: z.string().min(10),
        }),
        z.object({
          mode: z.literal('password'),
          domain: z.string().url(),
          email: z.string().email(),
          password: z.string().min(1),
        }),
      ])
      .parse(req.body)

    if (body.mode === 'cookies') {
      await adapter.loginWithCookies(body.domain, body.cookies)
    } else {
      await adapter.loginWithPassword(body.domain, body.email, body.password)
    }
    return { ok: true, sessionState: adapter.getSessionState(), domain: adapter.getActiveDomain() }
  })

  app.post('/api/settings/zlib-logout', async () => {
    await adapter.logout()
    return { ok: true, sessionState: adapter.getSessionState() }
  })

  // SSE Events
  app.get('/api/events', async (req, reply) => {
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    })
    const sendEvent = (event: string, data: unknown) => {
      reply.raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
    }
    const onTask = (task: unknown) => sendEvent('task', task)
    const onFile = (file: unknown) => sendEvent('file', file)
    downloadManager.on('task', onTask)
    downloadManager.on('file', onFile)

    const heartbeat = setInterval(() => {
      reply.raw.write(': keepalive\n\n')
    }, 25000)

    req.raw.on('close', () => {
      clearInterval(heartbeat)
      downloadManager.off('task', onTask)
      downloadManager.off('file', onFile)
    })
  })

  // Serve built frontend in production
  if (fs.existsSync(config.webDistDir)) {
    app.register(fastifyStatic, {
      root: config.webDistDir,
      prefix: '/',
      wildcard: false,
    })
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/')) {
        return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Route not found' } })
      }
      return reply.sendFile('index.html', path.resolve(config.webDistDir))
    })
  }

  return app
}
