import { randomUUID } from 'node:crypto'
import { tx } from '@/lib/db'
import { HttpError } from '@/lib/errors'
import { route, json } from '@/lib/server'
import { cleanProduct, isUuid, readJson } from '@/lib/validate'
import { ORDER_STATUSES } from '@/lib/constants'

const MAX_ROWS = 5000
const asList = (value) => (Array.isArray(value) ? value.slice(0, MAX_ROWS) : [])
const asDate = (value) => { const d = new Date(value); return Number.isNaN(d.getTime()) ? new Date() : d }

// Sube los datos que estaban guardados en un navegador. No pisa nada: si el código/id ya existe, se omite.
export const POST = route(async (request) => {
  const body = await readJson(request, 4_000_000)
  const counts = { products: 0, orders: 0, batches: 0 }

  await tx(async (client) => {
    const productIds = new Map() // id local -> id en la base
    for (const raw of asList(body?.products)) {
      let p
      try { p = cleanProduct(raw, { requireCode: true }) } catch { continue }
      const wanted = isUuid(raw.id) ? raw.id : randomUUID()
      const inserted = await client.query(
        `insert into products (id, code, format, name, priority, approximate, needed, current_qty)
         values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict do nothing returning id`,
        [wanted, p.code, p.format, p.name, p.priority, p.approximate, p.needed, p.current],
      )
      if (inserted.rows[0]) { counts.products += 1; productIds.set(raw.id, wanted) }
      else {
        const existing = await client.query('select id from products where code = $1', [p.code])
        if (existing.rows[0]) productIds.set(raw.id, existing.rows[0].id)
      }
    }

    const orderIds = new Map()
    for (const raw of asList(body?.orders)) {
      const quantity = Number(raw?.quantity)
      if (!raw || !Number.isInteger(quantity) || quantity < 1 || quantity > 9999 || !String(raw.code ?? '').trim()) continue
      const id = isUuid(raw.id) ? raw.id : randomUUID()
      const status = ORDER_STATUSES.includes(raw.status) ? raw.status : 'pedido'
      const inserted = await client.query(
        `insert into orders (id, product_id, name, code, quantity, status, requested_at)
         values ($1,$2,$3,$4,$5,$6,$7) on conflict (id) do nothing returning id`,
        [id, productIds.get(raw.productId) ?? (isUuid(raw.productId) ? raw.productId : null), String(raw.name ?? '').slice(0, 120), String(raw.code).slice(0, 100), quantity, status, asDate(raw.requestedAt ?? raw.createdAt)],
      )
      if (inserted.rows[0]) { counts.orders += 1; orderIds.set(raw.id, id) }
    }

    for (const raw of asList(body?.batches)) {
      const members = (Array.isArray(raw?.orderIds) ? raw.orderIds : []).map((oid) => orderIds.get(oid)).filter(Boolean)
      if (!members.length) continue
      const id = isUuid(raw.id) ? raw.id : randomUUID()
      const status = raw.status === 'listo' ? 'listo' : 'armado'
      const inserted = await client.query(
        `insert into batches (id, status, created_at, ready_at) values ($1,$2,$3,$4) on conflict (id) do nothing returning id`,
        [id, status, asDate(raw.createdAt), status === 'listo' ? asDate(raw.readyAt) : null],
      )
      if (!inserted.rows[0]) continue
      counts.batches += 1
      await client.query('update orders set batch_id = $1, status = $2 where id = any($3::uuid[])', [id, status, members])
    }
    // Pedidos importados como armado/listo sin tanda quedarían huérfanos: vuelven a "solicitado".
    await client.query(`update orders set status = 'pedido' where status in ('armado','listo') and batch_id is null`)
  })

  if (!counts.products && !counts.orders && !counts.batches) throw new HttpError(409, 'No había datos nuevos para subir (todo ya existía en el sistema compartido).')
  return json({ imported: counts }, 201)
})
