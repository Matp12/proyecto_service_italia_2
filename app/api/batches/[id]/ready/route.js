import { BATCH_SELECT, toBatch, tx } from '@/lib/db'
import { HttpError } from '@/lib/errors'
import { route, json } from '@/lib/server'
import { requireUuid } from '@/lib/validate'

export const POST = route(async (_request, { params }) => {
  const id = requireUuid((await params).id, 'identificador de tanda')
  const batch = await tx(async (client) => {
    const found = await client.query('select id, status from batches where id = $1 for update', [id])
    if (!found.rows[0]) throw new HttpError(404, 'La tanda ya no existe. Actualizamos la lista.')
    if (found.rows[0].status === 'descartado') throw new HttpError(409, 'Esa tanda ya fue deshecha. Actualizamos la lista.')
    if (found.rows[0].status === 'armado') {
      await client.query(`update batches set status = 'listo', ready_at = now() where id = $1`, [id])
      await client.query(`update orders set status = 'listo' where batch_id = $1`, [id])
    }
    const final = await client.query(`${BATCH_SELECT} where b.id = $1 group by b.id`, [id])
    return toBatch(final.rows[0])
  })
  return json({ batch })
})
