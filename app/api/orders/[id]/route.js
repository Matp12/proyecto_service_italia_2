import { db, toOrder } from '@/lib/db'
import { HttpError } from '@/lib/errors'
import { route, json } from '@/lib/server'
import { cleanQuantity, readJson, requireUuid } from '@/lib/validate'

// Editar la cantidad: solo mientras el pedido está solicitado o armado.
export const PATCH = route(async (request, { params }) => {
  const id = requireUuid((await params).id, 'pedido')
  const quantity = cleanQuantity((await readJson(request, 10_000))?.quantity)
  const pool = await db()
  const updated = await pool.query(`update orders set quantity = $2 where id = $1 and status in ('pedido','armado') returning *`, [id, quantity])
  if (!updated.rows[0]) {
    const exists = await pool.query('select 1 from orders where id = $1', [id])
    throw new HttpError(exists.rows[0] ? 409 : 404, 'Ese pedido ya no se puede editar. Actualizamos la lista.')
  }
  return json({ order: toOrder(updated.rows[0]) })
})
