// Utilidades compartidas por las rutas que modifican pedidos y tandas (se usan dentro de una transacción).

// Productos (de la lista dada) que ya tienen un pedido activo: solicitado, armado o listo.
export async function productsWithActiveOrder(client, productIds) {
  if (!productIds.length) return []
  const result = await client.query(
    `select distinct o.product_id, p.name, p.code from orders o join products p on p.id = o.product_id
      where o.product_id = any($1::uuid[]) and o.status in ('pedido','armado','listo')`,
    [productIds],
  )
  return result.rows
}

// Si una tanda "armado" se quedó sin pedidos activos, se descarta.
export async function discardBatchIfEmpty(client, batchId) {
  if (!batchId) return
  await client.query(
    `update batches set status = 'descartado', discarded_at = now()
      where id = $1 and status = 'armado'
        and not exists (select 1 from orders where batch_id = $1 and status in ('armado','listo'))`,
    [batchId],
  )
}
