import { expect, test } from 'vitest'
import { app } from './route'

test('存在しないパスには Problem Details 形式の 404 を返す', async () => {
  const res = await app.request('/api/unknown')

  expect(res.status).toBe(404)
  expect(res.headers.get('Content-Type')).toBe('application/problem+json')
  expect(await res.json()).toEqual({ title: 'Not Found', status: 404 })
})
