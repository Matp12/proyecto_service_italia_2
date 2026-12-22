// Utilidades compartidas por las rutas que modifican pedidos y tandas (se usan dentro de una transacción).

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
