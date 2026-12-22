import { db, toProduct } from '@/lib/db'
import { HttpError } from '@/lib/errors'
import { route, json } from '@/lib/server'
import { requireUuid } from '@/lib/validate'

// Se confirma que la mercadería retirada ya se repuso en la gaveta.
export const POST = route(async (_request, { params }) => {
  const id = requireUuid((await params).id)
  const pool = await db()
  const updated = await pool.query('update products set restock = false, updated_at = now() where id = $1 returning *', [id])
  if (!updated.rows[0]) throw new HttpError(404, 'El producto ya no existe. Actualizamos la lista.')
  return json({ product: toProduct(updated.rows[0]) })
})
