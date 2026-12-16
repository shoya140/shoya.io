const { spawn } = require('child_process')
const fs = require('fs')
const http = require('http')
const path = require('path')

const port = Number(process.env.PORT) || 3000
const reloadPort = port + 1
const clients = new Set()

http
  .createServer((req, res) => {
    res.writeHead(200, {
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store',
      'Content-Type': 'text/event-stream',
    })
    res.flushHeaders()
    clients.add(res)
    req.on('close', () => clients.delete(res))
  })
  .listen(reloadPort, 'localhost')

let timer
fs.watch(path.join(process.cwd(), 'contents'), { recursive: true }, () => {
  clearTimeout(timer)
  timer = setTimeout(() => {
    for (const res of clients) res.write('data: reload\n\n')
  }, 100)
})

const next = spawn('next', ['dev', '-p', String(port)], {
  stdio: 'inherit',
  env: {
    ...process.env,
    NEXT_PUBLIC_CONTENT_RELOAD_URL: `http://localhost:${reloadPort}`,
  },
})
next.on('exit', (code) => process.exit(code ?? 0))
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => next.kill(signal))
}
