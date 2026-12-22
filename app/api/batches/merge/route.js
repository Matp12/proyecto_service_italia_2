import { BATCH_SELECT, toBatch, tx } from '@/lib/db'
import { HttpError } from '@/lib/errors'
import { route, json } from '@/lib/server'
import { isUuid, readJson } from '@/lib/validate'

// Agrupa varias tandas armadas en una sola (la más antigua). Las demás se marcan como unidas.
export const POST = route(async (request) => {
  const body = await readJson(request, 20_000)
  const ids = Array.isArray(body?.batchIds) ? [...new Set(body.batchIds)] : []
  if (ids.length < 2 || ids.length > 20 || !ids.every(isUuid)) throw new HttpError(400, 'Seleccioná al menos dos tandas armadas para agrupar.')

  const batch = await tx(async (client) => {
    const locked = await client.query(`select id, created_at from batches where id = any($1::uuid[]) and status = 'armado' order by id for update`, [ids])
    if (locked.rows.length < 2) throw new HttpError(409, 'Alguna de las tandas ya cambió de estado. Actualizamos la lista.')
    const [target, ...others] = [...locked.rows].sort((a, b) => a.created_at - b.created_at).map((r) => r.id)
    await client.query(`update orders set batch_id = $1 where batch_id = any($2::uuid[]) and status = 'armado'`, [target, others])
    await client.query(`update batches set status = 'descartado', merged_into = $1, discarded_at = now() where id = any($2::uuid[])`, [target, others])
    const final = await client.query(`${BATCH_SELECT} where b.id = $1 group by b.id`, [target])
    return toBatch(final.rows[0])
  })
  return json({ batch })
})
