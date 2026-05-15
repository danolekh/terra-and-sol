import { drizzle } from 'drizzle-orm/node-postgres'
import { Client } from 'pg'
import { relations } from './relations'
import * as schema from './schema'

export function createDb(connectionString: string) {
  const client = new Client({ connectionString })
  const db = drizzle({ client, schema, relations })
  return { db, client }
}
