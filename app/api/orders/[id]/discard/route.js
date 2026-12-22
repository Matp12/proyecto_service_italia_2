import { tx } from '@/lib/db'
import { HttpError } from '@/lib/errors'
import { discardBatchIfEmpty } from '@/lib/orders'
import { route, json } from '@/lib/server'
import { requireUuid } from '@/lib/validate'

// Descartar no borra: el pedido queda guardado como "descartado" y deja de mostrarse.
export const POST = route(async (_request, { params }) => {
  const id = requireUuid((await params).id, 'pedido')
  await tx(async (client) => {
    const found = await client.query('select id, status, batch_id from orders where id = $1 for update', [id])
    const order = found.rows[0]
    if (!order) throw new HttpError(404, 'El pedido ya no existe. Actualizamos la lista.')
    if (order.status === 'descartado') return
    if (!['pedido', 'armado'].includes(order.status)) throw new HttpError(409, 'Ese pedido ya está listo o retirado y no se puede descartar. Actualizamos la lista.')
    await client.query(`update orders set status = 'descartado', discarded_at = now() where id = $1`, [id])
    await discardBatchIfEmpty(client, order.batch_id)
  })
  return json({ ok: true })
})
