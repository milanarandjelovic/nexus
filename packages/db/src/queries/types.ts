import type { Db } from '../client'

export type { Db }

/** A transaction handle, as passed to `db.transaction(async (tx) => …)`. */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

/** Query helpers accept either, so they can join a caller's transaction. */
export type DbOrTx = Db | Tx
