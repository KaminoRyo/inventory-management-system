import { Hono } from 'hono'
import { type AppEnv, json, readBody, readId } from '../../fw/http'
import { createWishSchema, updateWishSchema } from './parse'
import { createWishWorkflow, listWishesWorkflow, updateWishWorkflow } from './workflow'

export const wishRoutes = new Hono<AppEnv>()
  .get('/wishes', async (c) => json(c, await listWishesWorkflow(c.var.principal)))
  .post('/wishes', async (c) =>
    json(c, await createWishWorkflow(c.var.principal, await readBody(c, createWishSchema)), 201),
  )
  .patch('/wishes/:id', async (c) =>
    json(c, await updateWishWorkflow(c.var.principal, readId(c), await readBody(c, updateWishSchema))),
  )
