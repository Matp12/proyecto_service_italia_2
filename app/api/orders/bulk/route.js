import { randomUUID } from 'node:crypto'
import { toOrder, tx } from '@/lib/db'
import { productsWithActiveOrder } from '@/lib/orders'
import { HttpError } from '@/lib/errors'
import { route, json } from '@/lib/server'
import { cleanQuantity, isUuid, readJson, requireUuid } from '@/lib/validate'

const MAX_LINES = 50

// Carga varios productos de una vez desde depósito. Cada línea puede ser un producto del
// inventario (productId) o uno que todavía no está cargado (code + name).
// Con batchId se agregan a una tanda armada existente; con assemble se crea una tanda nueva.
export const POST = route(async (request) => {
  const body = await readJson(request, 200_000)
  const lines = Array.isArray(body?.lines) ? body.lines : []
  if (!lines.length || lines.length > MAX_LINES) throw new HttpError(400, `Cargá entre 1 y ${MAX_LINES} productos.`)
  const targetBatch = body.batchId ? requireUuid(body.batchId, 'identificador de tanda') : null

  const merged = new Map() // un mismo producto repetido en las líneas se suma en una sola
  const clean = lines.map((line) => {
    const quantity = cleanQuantity(line?.quantity)
    if (line?.productId) return { productId: requireUuid(line.productId, 'producto'), quantity }
    const code = String(line?.code ?? '').trim()
    const name = String(line?.name ?? '').trim()
    if (!code) throw new HttpError(400, 'Cada producto nuevo necesita un código.')
    if (code.length > 100 || name.length > 120) throw new HttpError(400, 'El código o el nombre son demasiado largos.')
    return { productId: null, code, name: name || code, quantity }
  })

  const unique = []
  for (const line of clean) {
    if (!line.productId) { unique.push(line); continue }
    if (merged.has(line.productId)) merged.get(line.productId).quantity = Math.min(9999, merged.get(line.productId).quantity + line.quantity)
    else { merged.set(line.productId, line); unique.push(line) }
  }

  const result = await tx(async (client) => {
    const ids = [...new Set(unique.filter((l) => l.productId).map((l) => l.productId))]
    const found = ids.length ? await client.query('select id, name, code from products where id = any($1::uuid[])', [ids]) : { rows: [] }
    const byId = new Map(found.rows.map((r) => [r.id, r]))
    if (ids.some((id) => !byId.has(id))) throw new HttpError(404, 'Alguno de los productos ya no existe. Actualizamos la lista.')
    const blocked = await productsWithActiveOrder(client, ids)
    if (blocked.length) throw new HttpError(409, `Ya tiene un pedido activo: ${blocked.map((r) => r.name || r.code).join(', ')}. Editá la cantidad del pedido existente en lugar de cargarlo de nuevo.`, { blockedProductIds: blocked.map((r) => r.product_id) })

    let batchId = null
    if (targetBatch) {
      const batch = await client.query('select id, status from batches where id = $1 for update', [targetBatch])
      if (!batch.rows[0] || batch.rows[0].status !== 'armado') throw new HttpError(409, 'Esa tanda ya no está en armado. Actualizamos la lista.')
      batchId = targetBatch
    } else if (body.assemble) {
      batchId = randomUUID()
      await client.query(`insert into batches (id, status) values ($1,'armado')`, [batchId])
    }

    const orders = []
    for (const line of unique) {
      const source = line.productId ? byId.get(line.productId) : line
      const inserted = await client.query(
        `insert into orders (id, product_id, name, code, quantity, status, batch_id) values ($1,$2,$3,$4,$5,$6,$7) returning *`,
        [randomUUID(), line.productId, source.name, source.code, line.quantity, batchId ? 'armado' : 'pedido', batchId],
      )
      orders.push(toOrder(inserted.rows[0]))
    }
    return { orders, batchId }
  })
  return json(result, 201)
})
