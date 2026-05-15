import { env } from 'cloudflare:workers'
import { createDb } from './index'

type Db = ReturnType<typeof createDb>['db']

export async function withDb<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  const { db, client } = createDb(env.HYPERDRIVE.connectionString)
  await client.connect()
  try {
    return await fn(db)
  } finally {
    await client.end()
  }
}
