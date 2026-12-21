import { randomUUID } from 'node:crypto'
import { db, toProduct } from '@/lib/db'
import { HttpError } from '@/lib/errors'
import { route, json } from '@/lib/server'
import { cleanProduct, readJson } from '@/lib/validate'

export const POST = route(async (request) => {
  const p = cleanProduct(await readJson(request), { requireCode: true })
  const pool = await db()
  const inserted = await pool.query(
    `insert into products (id, code, format, name, priority, approximate, needed, current_qty)
     values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict (code) do nothing returning *`,
    [randomUUID(), p.code, p.format, p.name, p.priority, p.approximate, p.needed, p.current],
  )
  if (!inserted.rows[0]) {
    const existing = await pool.query('select * from products where code = $1', [p.code])
    throw new HttpError(409, 'Ya existe un producto con ese código. Actualizamos la lista.', { product: existing.rows[0] ? toProduct(existing.rows[0]) : null })
  }
  return json({ product: toProduct(inserted.rows[0]) }, 201)
})
