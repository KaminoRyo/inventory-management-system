import { PrismaNeon } from '@prisma/adapter-neon'
import { PrismaClient } from '../../../generated/prisma/client'

const connectionString = process.env.DATABASE_URL
if (!connectionString) throw new Error('DATABASE_URL が設定されていない')

export const prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString }) })
