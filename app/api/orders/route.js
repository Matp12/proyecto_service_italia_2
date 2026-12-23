import { randomUUID } from 'node:crypto'
import { db, toOrder } from '@/lib/db'
import { productsWithActiveOrder } from '@/lib/orders'
import { HttpError } from '@/lib/errors'
import { route, json } from '@/lib/server'
import { cleanQuantity, readJson, requireUuid } from '@/lib/validate'

// El nombre y el código se copian del producto en el servidor: el pedido conserva su "foto" aunque el producto cambie.
export const POST = route(async (request) => {
  const body = await readJson(request, 10_000)
  const productId = requireUuid(body?.productId, 'producto')
  const quantity = cleanQuantity(body?.quantity)
  const pool = await db()
  const product = await pool.query('select id, name, code from products where id = $1', [productId])
  if (!product.rows[0]) throw new HttpError(404, 'El producto ya no existe. Actualizamos la lista.')
  const { name, code } = product.rows[0]
  if ((await productsWithActiveOrder(pool, [productId])).length) throw new HttpError(409, 'Ese producto ya tiene un pedido activo en depósito. Actualizamos la lista.')
  const inserted = await pool.query(
    `insert into orders (id, product_id, name, code, quantity, status) values ($1,$2,$3,$4,$5,'pedido') returning *`,
    [randomUUID(), productId, name, code, quantity],
  )
  return json({ order: toOrder(inserted.rows[0]) }, 201)
})
