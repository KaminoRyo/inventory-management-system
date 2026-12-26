import { Hono } from 'hono'

// 各ドメインの routes.ts を集約する。ここに直接ルートを定義しない
export const app = new Hono()

app.notFound((c) =>
  c.json({ title: 'Not Found', status: 404 }, 404, {
    'Content-Type': 'application/problem+json',
  }),
)
