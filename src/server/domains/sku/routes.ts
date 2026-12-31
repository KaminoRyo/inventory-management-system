import { Hono } from 'hono'
import { type AppEnv, json, readBody, readId } from '../../fw/http'
import {
  createCategorySchema,
  createPageSchema,
  createSkuSchema,
  updatePageSchema,
  updateSiteSchema,
  updateSkuSchema,
} from './parse'
import {
  createCategoryWorkflow,
  createPageWorkflow,
  createSkuWorkflow,
  deletePageWorkflow,
  listPagesWorkflow,
  listSkuCatalogWorkflow,
  updatePageWorkflow,
  updateSiteWorkflow,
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
  .get('/product-pages', async (c) => json(c, await listPagesWorkflow(c.var.principal)))
  .post('/skus/:id/pages', async (c) =>
    json(c, await createPageWorkflow(c.var.principal, readId(c), await readBody(c, createPageSchema)), 201),
  )
  .patch('/product-pages/:id', async (c) =>
    json(c, await updatePageWorkflow(c.var.principal, readId(c), await readBody(c, updatePageSchema))),
  )
  .delete('/product-pages/:id', async (c) => json(c, await deletePageWorkflow(c.var.principal, readId(c))))
  .patch('/sites/:id', async (c) =>
    json(c, await updateSiteWorkflow(c.var.principal, readId(c), await readBody(c, updateSiteSchema))),
  )
  .post('/categories', async (c) =>
    json(c, await createCategoryWorkflow(c.var.principal, (await readBody(c, createCategorySchema)).name), 201),
  )
