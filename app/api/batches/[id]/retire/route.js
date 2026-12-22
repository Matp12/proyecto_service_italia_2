import { BATCH_SELECT, toBatch, tx } from '@/lib/db'
import { HttpError } from '@/lib/errors'
import { route, json } from '@/lib/server'
import { requireUuid } from '@/lib/validate'

// "Retirado" no borra nada: la tanda y sus pedidos quedan guardados con la fecha de retiro
// (historial) y simplemente dejan de aparecer en las vistas activas.
export const POST = route(async (_request, { params }) => {
  const id = requireUuid((await params).id, 'identificador de tanda')
  const batch = await tx(async (client) => {
    const found = await client.query('select id, status from batches where id = $1 for update', [id])
    if (!found.rows[0]) throw new HttpError(404, 'La tanda ya no existe. Actualizamos la lista.')
    const status = found.rows[0].status
    if (status === 'descartado') throw new HttpError(409, 'Esa tanda ya fue deshecha. Actualizamos la lista.')
    if (status === 'armado') throw new HttpError(409, 'Esa tanda todavía no está lista para envío. Actualizamos la lista.')
    if (status === 'listo') {
      await client.query(`update batches set status = 'retirado', retired_at = now() where id = $1`, [id])
      await client.query(`update orders set status = 'retirado', retired_at = now() where batch_id = $1 and status = 'listo'`, [id])
      await client.query(
        `update products set restock = true, updated_at = now()
          where id in (select product_id from orders where batch_id = $1 and status = 'retirado' and product_id is not null)`, [id])
    }
    const final = await client.query(`${BATCH_SELECT} where b.id = $1 group by b.id`, [id])
    return toBatch(final.rows[0])
  })
  return json({ batch })
})
