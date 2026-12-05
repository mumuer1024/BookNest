import { createApp } from './app.js'
import { loadConfig } from './config.js'

const config = loadConfig()
const app = createApp({ config })

try {
  await app.listen({ port: config.port, host: config.host })
  console.log(`BookNest server listening on http://${config.host}:${config.port}`)
} catch (err) {
  console.error(err)
  process.exit(1)
}
