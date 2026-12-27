import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { app } from './app/route'

const port = Number(process.env.PORT ?? 3000)

// ビルドした画面を配る。開発中は Vite の画面（npm run dev:web）を使ってもよい
app.get('*', serveStatic({ root: './dist/web' }))

// ログインができるまでは、このPCからの接続だけを受け付ける
serve({ fetch: app.fetch, port, hostname: '127.0.0.1' }, (info) => {
  console.log(`http://localhost:${info.port}`)
})
