'use client'

import { Truck } from 'lucide-react'

// Vista de solo lectura para el local principal: tandas que ya están listas para retirar en el depósito.
export default function ReadyPickup({ batches, orders }) {
  const ready = batches.filter((batch) => batch.status === 'listo')
  if (!ready.length) return null
  const byId = new Map(orders.map((order) => [order.id, order]))
  const total = ready.reduce((sum, batch) => sum + batch.orderIds.length, 0)

  return <section className="ready-panel" aria-labelledby="ready-title">
    <div className="ready-heading">
      <div className="ready-icon"><Truck size={20} /></div>
      <div><div className="eyebrow">EN EL DEPÓSITO</div><h2 id="ready-title">Listo para retirar</h2><p>{ready.length === 1 ? 'Hay un armado preparado' : `Hay ${ready.length} armados preparados`} con {total} producto{total === 1 ? '' : 's'}. Pasá a buscarlos cuando puedas.</p></div>
    </div>
    <div className="ready-batches">{ready.map((batch, index) => <article className="ready-batch" key={batch.id}>
      <header><strong>Armado {String(index + 1).padStart(2, '0')}</strong><small>Listo {batch.readyAt ? new Date(batch.readyAt).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' }) : ''}</small></header>
      <ul>{batch.orderIds.map((id) => byId.get(id)).filter(Boolean).map((order) => <li key={order.id}><span>{order.name || order.code}</span><strong>×{order.quantity}</strong></li>)}</ul>
    </article>)}</div>
  </section>
}
