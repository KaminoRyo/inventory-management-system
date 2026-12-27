import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { orderRoutes } from '../domains/order/routes'
import { skuRoutes } from '../domains/sku/routes'
import { unitRoutes } from '../domains/unit/routes'
import { wishRoutes } from '../domains/wish/routes'
import { type AppEnv, problem } from '../fw/http'
import { localOnly, principal } from './middleware'

// 各ドメインの routes.ts を集約する。ここに直接ルートを定義しない
const api = new Hono<AppEnv>()
  .use(principal)
  .route('/', skuRoutes)
  .route('/', orderRoutes)
  .route('/', unitRoutes)
  .route('/', wishRoutes)

export const app = new Hono().use(localOnly).route('/api', api)

app.notFound(() => problem(404))

app.onError((e) => {
  if (e instanceof HTTPException) return e.getResponse()
  console.error(e)
  return problem(500)
})
