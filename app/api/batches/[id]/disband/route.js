import { tx } from '@/lib/db'
import { HttpError } from '@/lib/errors'
import { route, json } from '@/lib/server'
import { requireUuid } from '@/lib/validate'

// Deshace una tanda armada: sus pedidos vuelven a "solicitados".
export const POST = route(async (_request, { params }) => {
  const id = requireUuid((await params).id, 'identificador de tanda')
  await tx(async (client) => {
    const found = await client.query('select id, status from batches where id = $1 for update', [id])
    if (!found.rows[0]) throw new HttpError(404, 'La tanda ya no existe. Actualizamos la lista.')
    if (found.rows[0].status !== 'armado') throw new HttpError(409, 'Esa tanda ya no está en armado. Actualizamos la lista.')
    await client.query(`update orders set status = 'pedido', batch_id = null where batch_id = $1 and status = 'armado'`, [id])
    await client.query(`update batches set status = 'descartado', discarded_at = now() where id = $1`, [id])
  })
  return json({ ok: true })
})
