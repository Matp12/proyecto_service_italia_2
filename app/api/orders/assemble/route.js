import { randomUUID } from 'node:crypto'
import { toBatch, toOrder, tx } from '@/lib/db'
import { HttpError } from '@/lib/errors'
import { route, json } from '@/lib/server'
import { isUuid, readJson } from '@/lib/validate'

// Atómico: solo arma los pedidos que siguen "solicitados". Si otro dispositivo ya los tomó, se informan como omitidos.
export const POST = route(async (request) => {
  const body = await readJson(request, 100_000)
  const ids = Array.isArray(body?.orderIds) ? [...new Set(body.orderIds)] : []
  if (!ids.length || ids.length > 500 || !ids.every(isUuid)) throw new HttpError(400, 'Seleccioná al menos un pedido válido.')

  const result = await tx(async (client) => {
    const locked = await client.query(`select id from orders where id = any($1::uuid[]) and status = 'pedido' for update`, [ids])
    const available = new Set(locked.rows.map((r) => r.id))
    const assembledIds = ids.filter((id) => available.has(id))
    const skippedIds = ids.filter((id) => !available.has(id))
    if (!assembledIds.length) return { assembledIds, skippedIds, batch: null }
    const batchId = randomUUID()
    const batch = await client.query(`insert into batches (id, status) values ($1,'armado') returning *`, [batchId])
    await client.query(`update orders set status = 'armado', batch_id = $1 where id = any($2::uuid[])`, [batchId, assembledIds])
    return { assembledIds, skippedIds, batch: toBatch({ ...batch.rows[0], order_ids: assembledIds }) }
  })

  if (!result.batch) throw new HttpError(409, 'Esos pedidos ya fueron armados desde otro dispositivo. Actualizamos la lista.', { skippedIds: result.skippedIds })
  return json(result, 201)
})
