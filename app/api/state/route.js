import { BATCH_SELECT, toBatch, toOrder, toProduct, tx } from '@/lib/db'
import { route, json } from '@/lib/server'

export const GET = route(async () => {
  const state = await tx(async (client) => {
    const products = await client.query('select * from products order by created_at desc')
    const orders = await client.query(`select * from orders where status in ('pedido','armado','listo') order by requested_at desc`)
    const batches = await client.query(`${BATCH_SELECT} where b.status in ('armado','listo') group by b.id order by b.created_at desc`)
    return { products: products.rows.map(toProduct), orders: orders.rows.map(toOrder), batches: batches.rows.map(toBatch) }
  }, { readOnly: true })
  return json({ ...state, serverTime: new Date().toISOString() })
})
