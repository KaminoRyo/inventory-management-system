import { config } from 'dotenv'
import { defineConfig, env } from 'prisma/config'

config({ path: ['.env.local', '.env'], quiet: true })

// Prisma のコマンドは直接の接続を使う。プール経由だとマイグレーションのロックが残ることがある
export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    url: env('DATABASE_URL_UNPOOLED'),
  },
})
