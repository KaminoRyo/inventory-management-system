import { Hono } from 'hono'
import { type AppEnv, json, readBody, readId } from '../../fw/http'
import { createDealMethodSchema, updateOrderSchema } from './parse'
import { createDealMethodWorkflow, listOrdersWorkflow, updateOrderWorkflow } from './workflow'

export const orderRoutes = new Hono<AppEnv>()
  .get('/orders', async (c) => json(c, await listOrdersWorkflow(c.var.principal)))
  .patch('/orders/:id', async (c) =>
    json(c, await updateOrderWorkflow(c.var.principal, readId(c), await readBody(c, updateOrderSchema))),
  )
  .post('/deal-methods', async (c) =>
    json(
      c,
      await createDealMethodWorkflow(c.var.principal, (await readBody(c, createDealMethodSchema)).name),
      201,
    ),
  )
