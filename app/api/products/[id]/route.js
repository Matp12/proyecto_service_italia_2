import { db, toProduct } from '@/lib/db'
import { HttpError } from '@/lib/errors'
import { route, json } from '@/lib/server'
import { cleanProduct, readJson, requireUuid } from '@/lib/validate'

// El código de barras no se modifica: identifica al producto.
export const PUT = route(async (request, { params }) => {
  const id = requireUuid((await params).id)
  const p = cleanProduct(await readJson(request))
  const pool = await db()
  const updated = await pool.query(
    `update products set format=$2, name=$3, priority=$4, approximate=$5, needed=$6, current_qty=$7, updated_at=now()
     where id=$1 returning *`,
    [id, p.format, p.name, p.priority, p.approximate, p.needed, p.current],
  )
  if (!updated.rows[0]) throw new HttpError(404, 'El producto ya no existe. Actualizamos la lista.')
  return json({ product: toProduct(updated.rows[0]) })
})

export const DELETE = route(async (_request, { params }) => {
  const id = requireUuid((await params).id)
  const pool = await db()
  await pool.query('delete from products where id = $1', [id])
  return json({ ok: true })
})
