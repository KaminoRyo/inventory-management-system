import { Hono } from 'hono'
import { type AppEnv, json, readBody, readId } from '../../fw/http'
import {
  addUnitsSchema,
  registerPurchaseSchema,
  registerSaleSchema,
  splitUnitSchema,
  updateUnitSchema,
} from './parse'
import {
  addUnitsToPurchaseWorkflow,
  cancelPurchaseWorkflow,
  cancelSaleWorkflow,
  cancelSplitWorkflow,
  getUnitWorkflow,
  listSalesWorkflow,
  listUnitsWorkflow,
  registerPurchaseWorkflow,
  registerSaleWorkflow,
  removeUnitWorkflow,
  splitUnitWorkflow,
  updateUnitWorkflow,
} from './workflow'

export const unitRoutes = new Hono<AppEnv>()
  .get('/units', async (c) => json(c, await listUnitsWorkflow(c.var.principal)))
  .get('/units/:id', async (c) => json(c, await getUnitWorkflow(c.var.principal, readId(c))))
  .patch('/units/:id', async (c) =>
    json(c, await updateUnitWorkflow(c.var.principal, readId(c), await readBody(c, updateUnitSchema))),
  )
  .post('/units/:id/split', async (c) => {
    const { children } = await readBody(c, splitUnitSchema)
    return json(c, await splitUnitWorkflow(c.var.principal, readId(c), children), 201)
  })
  // 登録の取り消し。消してよい条件は workflow.ts
  .delete('/units/:id/split', async (c) => json(c, await cancelSplitWorkflow(c.var.principal, readId(c))))
  .delete('/units/:id', async (c) => json(c, await removeUnitWorkflow(c.var.principal, readId(c))))
  .delete('/purchases/:id', async (c) => json(c, await cancelPurchaseWorkflow(c.var.principal, readId(c))))
  .delete('/sales/:id', async (c) => json(c, await cancelSaleWorkflow(c.var.principal, readId(c))))
  .get('/sales', async (c) => json(c, await listSalesWorkflow(c.var.principal)))
  .post('/sales', async (c) =>
    json(c, await registerSaleWorkflow(c.var.principal, await readBody(c, registerSaleSchema)), 201),
  )
  .post('/purchases', async (c) =>
    json(c, await registerPurchaseWorkflow(c.var.principal, await readBody(c, registerPurchaseSchema)), 201),
  )
  .post('/purchases/:id/units', async (c) => {
    const { units } = await readBody(c, addUnitsSchema)
    return json(c, await addUnitsToPurchaseWorkflow(c.var.principal, readId(c), units), 201)
  })
