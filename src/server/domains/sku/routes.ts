import { Hono } from 'hono'
import { type AppEnv, json, readBody, readId } from '../../fw/http'
import { createCategorySchema, createSkuSchema, updateSkuSchema } from './parse'
import {
  createCategoryWorkflow,
  createSkuWorkflow,
  listSkuCatalogWorkflow,
  updateSkuWorkflow,
} from './workflow'

export const skuRoutes = new Hono<AppEnv>()
  .get('/skus', async (c) => json(c, await listSkuCatalogWorkflow(c.var.principal)))
  .post('/skus', async (c) =>
    json(c, await createSkuWorkflow(c.var.principal, await readBody(c, createSkuSchema)), 201),
  )
  .patch('/skus/:id', async (c) =>
    json(c, await updateSkuWorkflow(c.var.principal, readId(c), await readBody(c, updateSkuSchema))),
  )
  .post('/categories', async (c) =>
    json(c, await createCategoryWorkflow(c.var.principal, (await readBody(c, createCategorySchema)).name), 201),
  )
