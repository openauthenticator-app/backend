import { useDatabase } from 'nitro/database'
import { useDatabaseWithMetadata } from '~/utils/db'
import { schemaUpgrade } from './schema'

let upgraded = false

/** Upgrade initialized installations on first use, including hosts that initialized an older release. */
export async function ensureSchemaUpgrade() {
  if (upgraded) return
  const database = useDatabase()
  if (['node-sqlite', 'better-sqlite3', 'sqlite3'].includes(database.connector)) {
    await database.exec('PRAGMA busy_timeout = 5000')
  }
  const db = useDatabaseWithMetadata()
  for (const sql of schemaUpgrade) {
    if (!(await db.prepare(sql).run()).success) throw new Error('Could not upgrade database schema.')
  }
  upgraded = true
}
