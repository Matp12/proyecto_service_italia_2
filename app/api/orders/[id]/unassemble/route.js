import { tx } from '@/lib/db'
import { HttpError } from '@/lib/errors'
import { discardBatchIfEmpty } from '@/lib/orders'
import { route, json } from '@/lib/server'
import { requireUuid } from '@/lib/validate'

// Saca un pedido de su tanda "armado" y lo devuelve a "solicitados".
export const POST = route(async (_request, { params }) => {
  const id = requireUuid((await params).id, 'pedido')
  await tx(async (client) => {
    const found = await client.query('select id, status, batch_id from orders where id = $1 for update', [id])
    const order = found.rows[0]
    if (!order) throw new HttpError(404, 'El pedido ya no existe. Actualizamos la lista.')
    if (order.status !== 'armado') throw new HttpError(409, 'Ese pedido ya no está en una tanda armada. Actualizamos la lista.')
    await client.query(`update orders set status = 'pedido', batch_id = null where id = $1`, [id])
    await discardBatchIfEmpty(client, order.batch_id)
  })
  return json({ ok: true })
})
