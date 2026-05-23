import { drizzle } from 'drizzle-orm/d1'
import { relations } from './relations'
import * as schema from './schema'

export function createDb(d1: D1Database) {
  return drizzle(d1, { schema, relations })
}
