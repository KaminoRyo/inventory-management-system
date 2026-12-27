import { expect, test } from 'vitest'
import { app } from './route'

// 持ち主を DB から探さないようにする
process.env.OWNER_ID = '1'

const json = { 'Content-Type': 'application/json' }

test('存在しないパスには Problem Details 形式の 404 を返す', async () => {
  const res = await app.request('/api/unknown')

  expect(res.status).toBe(404)
  expect(res.headers.get('Content-Type')).toBe('application/problem+json')
  expect(await res.json()).toEqual({ title: 'Not Found', status: 404 })
})

test('このPC以外の名前で届いた要求を拒む', async () => {
  const res = await app.request('/api/unknown', { headers: { Host: 'example.com' } })
  expect(res.status).toBe(403)
})

test('JSON 以外の書き込みを拒む', async () => {
  const res = await app.request('/api/sales', {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: '{}',
  })
  expect(res.status).toBe(415)
})

test('入力の誤りは、項目の名前を付けて 400 で返す', async () => {
  const res = await app.request('/api/units/1', {
    method: 'PATCH',
    headers: json,
    body: JSON.stringify({ statusRank: 6 }),
  })
  expect(res.status).toBe(400)
  expect(await res.json()).toMatchObject({ code: 'INVALID_INPUT', errors: [{ path: 'statusRank' }] })
})

test('壊れた JSON と、整数でない番号を拒む', async () => {
  const broken = await app.request('/api/units/1', { method: 'PATCH', headers: json, body: '{' })
  expect(broken.status).toBe(400)
  expect((await app.request('/api/units/abc')).status).toBe(404)
})
