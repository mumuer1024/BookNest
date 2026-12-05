import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { validateExternalCoverUrlWithDns } from '../security.js'

const MAX_COVER_BYTES = 2 * 1024 * 1024 // 2 MiB

export class CoverProxyService {
  constructor(private readonly cacheDir: string) {}

  async fetchCover(rawUrl: string): Promise<{ buffer: Buffer; contentType: string }> {
    const validated = await validateExternalCoverUrlWithDns(rawUrl)
    const key = crypto.createHash('sha256').update(validated.toString()).digest('hex')
    const binPath = path.join(this.cacheDir, `${key}.bin`)
    const metaPath = path.join(this.cacheDir, `${key}.meta.json`)

    if (fs.existsSync(binPath) && fs.existsSync(metaPath)) {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as { contentType: string }
      return {
        buffer: fs.readFileSync(binPath),
        contentType: meta.contentType || 'image/jpeg',
      }
    }

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 6000)

    try {
      const resp = await fetch(validated.toString(), {
        signal: controller.signal,
        redirect: 'manual',
      })
      if (!resp.ok || !resp.body) {
        throw new Error('Cover unavailable')
      }
      const contentType = resp.headers.get('content-type') || 'image/jpeg'
      if (!contentType.startsWith('image/')) {
        throw new Error('Invalid cover content type')
      }
      const contentLength = Number(resp.headers.get('content-length') || 0)
      if (contentLength > MAX_COVER_BYTES) {
        throw new Error('Cover exceeds size limit')
      }

      const chunks: Buffer[] = []
      let totalBytes = 0
      const reader = resp.body.getReader()
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        totalBytes += value.byteLength
        if (totalBytes > MAX_COVER_BYTES) {
          controller.abort()
          throw new Error('Cover exceeds size limit')
        }
        chunks.push(Buffer.from(value))
      }

      const buffer = Buffer.concat(chunks)
      fs.writeFileSync(binPath, buffer)
      fs.writeFileSync(metaPath, JSON.stringify({ contentType }))
      return { buffer, contentType }
    } finally {
      clearTimeout(timer)
    }
  }
}
