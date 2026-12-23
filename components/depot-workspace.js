'use client'

import { useMemo, useState } from 'react'
import { Archive, Boxes, Check, CheckCircle2, Circle, Layers, PackageCheck, PackageOpen, PackagePlus, PackageX, Pencil, Trash2, Truck, Undo2 } from 'lucide-react'
import DepotOrderDialog from './depot-order-dialog'
import QuantityDialog from './quantity-dialog'

const views = [
  { id: 'pedido', label: 'Solicitados', icon: PackageOpen },
  { id: 'armado', label: 'Armado', icon: Boxes },
  { id: 'listo', label: 'Listo para envío', icon: Truck },
]

export default function DepotWorkspace({ orders, batches, products, orderedProductIds, selectedOrders, onSelectionChange, onAssemble, onMarkReady, onRetire, actions }) {
  const [view, setView] = useState('pedido')
  const [dialog, setDialog] = useState(null) // { type: 'new' } | { type: 'add', batch, label } | { type: 'qty', order }
  const [dialogError, setDialogError] = useState('')
  const [busy, setBusy] = useState(false)
  const [selectedBatches, setSelectedBatches] = useState(new Set())
  const pending = useMemo(() => orders.filter((order) => order.status === 'pedido'), [orders])
  const assembledBatches = useMemo(() => batches.filter((batch) => batch.status === 'armado'), [batches])
  const readyBatches = useMemo(() => batches.filter((batch) => batch.status === 'listo'), [batches])
  const displayedBatches = view === 'armado' ? assembledBatches : readyBatches
  const chosenBatches = assembledBatches.filter((batch) => selectedBatches.has(batch.id))

  function closeDialog() { setDialog(null); setDialogError('') }
  async function runInDialog(action, onDone) {
    setBusy(true)
    setDialogError('')
    const result = await action()
    setBusy(false)
    if (result.ok) { closeDialog(); onDone?.(result) } else setDialogError(result.message)
  }
  const submitLines = (lines, assemble) => runInDialog(
    () => actions.createOrders(lines, dialog.type === 'add' ? { batchId: dialog.batch.id } : { assemble }),
    () => { if (dialog.type === 'new') setView(assemble ? 'armado' : 'pedido') },
  )
  const submitQuantity = (quantity) => runInDialog(() => actions.editQuantity(dialog.order.id, quantity))
  async function discardOrder(order) {
    if (window.confirm(`¿Descartar el pedido de ${order.name || order.code}? Deja de mostrarse (queda guardado en el registro).`)) await actions.discardOrder(order.id)
  }
  async function disbandBatch(batch, label) {
    if (window.confirm(`¿Deshacer ${label}? Sus pedidos vuelven a Solicitados.`)) await actions.disband(batch.id)
  }
  async function mergeBatches() {
    if (chosenBatches.length < 2) return
    if (!window.confirm(`¿Agrupar ${chosenBatches.length} armados en uno solo?`)) return
    const result = await actions.merge(chosenBatches.map((batch) => batch.id))
    if (result.ok) setSelectedBatches(new Set())
  }
  function toggleBatch(id) {
    const next = new Set(selectedBatches)
    next.has(id) ? next.delete(id) : next.add(id)
    setSelectedBatches(next)
  }

  function toggleOrder(id) {
    const next = new Set(selectedOrders)
    next.has(id) ? next.delete(id) : next.add(id)
    onSelectionChange(next)
  }

  function batchOrders(batch) {
    return batch.orderIds.map((id) => orders.find((order) => order.id === id)).filter(Boolean)
  }

  return <section className="depot-panel" aria-labelledby="depot-title">
    <div className="depot-heading"><div><div className="eyebrow">FLUJO DE ABASTECIMIENTO</div><h2 id="depot-title">Pedidos de depósito</h2><p>Pasá faltantes desde las gavetas, preparalos y dejalos listos para despacho.</p></div><div className="depot-heading-actions"><button className="primary-button" type="button" onClick={() => setDialog({ type: 'new' })}><PackagePlus size={16} /> Nuevo pedido</button><div className="depot-heading-icon"><Archive size={21} /></div></div></div>
    <div className="depot-overview"><div><span>PENDIENTES</span><strong>{pending.length}</strong></div><div><span>EN ARMADO</span><strong>{assembledBatches.reduce((total, batch) => total + batch.orderIds.length, 0)}</strong></div><div><span>LISTOS PARA ENVÍO</span><strong>{readyBatches.reduce((total, batch) => total + batch.orderIds.length, 0)}</strong></div></div>
    <div className="depot-tabs" role="tablist" aria-label="Estado de pedidos">
      {views.map(({ id, label, icon: Icon }) => {
        const count = id === 'pedido' ? pending.length : id === 'armado' ? assembledBatches.reduce((total, batch) => total + batch.orderIds.length, 0) : readyBatches.reduce((total, batch) => total + batch.orderIds.length, 0)
        return <button key={id} role="tab" type="button" aria-selected={view === id} className={`depot-tab ${view === id ? 'is-selected' : ''}`} onClick={() => setView(id)}><Icon size={16} />{label}<span>{count}</span></button>
      })}
    </div>
    <div className="depot-list" role="tabpanel" aria-label={views.find((item) => item.id === view)?.label}>
      {view === 'pedido' && <>
        {pending.length > 0 && <div className="depot-list-toolbar"><span>Seleccioná uno o más pedidos para agruparlos en un armado.</span><button className="primary-button" type="button" onClick={() => onAssemble(pending.filter((order) => selectedOrders.has(order.id)).map((order) => order.id))} disabled={!selectedOrders.size}><Boxes size={16} /> Armar selección{selectedOrders.size ? ` (${selectedOrders.size})` : ''}</button></div>}
        {pending.length === 0 ? <EmptyState title="No hay pedidos pendientes" text="Desde Gestión gavetas, elegí un producto faltante y enviá la cantidad que necesitás al depósito, o cargá un pedido nuevo con el botón de arriba." /> : <div className="depot-order-list">{pending.map((order) => <article className="depot-order-row" key={order.id}>
          <button className={`order-select ${selectedOrders.has(order.id) ? 'is-checked' : ''}`} type="button" aria-label={`${selectedOrders.has(order.id) ? 'Quitar' : 'Seleccionar'} ${order.name || order.code}`} aria-pressed={selectedOrders.has(order.id)} onClick={() => toggleOrder(order.id)}>{selectedOrders.has(order.id) ? <Check size={16} /> : <Circle size={16} />}</button>
          <ProductDetails order={order} />
          <div className="order-quantity"><span>CANTIDAD</span><strong>{order.quantity}</strong></div>
          <span className="status-pill status-pedido">Pendiente</span>
          <RowActions><IconAction label={`Editar cantidad de ${order.name || order.code}`} onClick={() => setDialog({ type: 'qty', order })}><Pencil size={16} /></IconAction><IconAction label={`Descartar pedido de ${order.name || order.code}`} onClick={() => discardOrder(order)}><Trash2 size={16} /></IconAction></RowActions>
        </article>)}</div>}
      </>}
      {view === 'armado' && assembledBatches.length > 1 && <div className="depot-list-toolbar"><span>Seleccioná dos o más armados para agruparlos en uno solo.</span><button className="primary-button" type="button" onClick={mergeBatches} disabled={chosenBatches.length < 2}><Layers size={16} /> Agrupar selección{chosenBatches.length ? ` (${chosenBatches.length})` : ''}</button></div>}
      {view !== 'pedido' && (displayedBatches.length === 0 ? <EmptyState title={view === 'armado' ? 'Todavía no hay armados' : 'Todavía no hay pedidos listos'} text={view === 'armado' ? 'Agrupá pedidos pendientes para crear una tanda de armado.' : 'Los armados completados aparecerán aquí hasta que se retiren.'} /> : <div className="batch-list">{displayedBatches.map((batch, index) => <article className="batch-card" key={batch.id}>
        <div className="batch-heading">{batch.status === 'armado' && assembledBatches.length > 1 && <button className={`order-select ${selectedBatches.has(batch.id) ? 'is-checked' : ''}`} type="button" aria-label={`${selectedBatches.has(batch.id) ? 'Quitar' : 'Seleccionar'} Armado ${String(index + 1).padStart(2, '0')}`} aria-pressed={selectedBatches.has(batch.id)} onClick={() => toggleBatch(batch.id)}>{selectedBatches.has(batch.id) ? <Check size={16} /> : <Circle size={16} />}</button>}<div className="batch-heading-title"><span className="eyebrow">TANDA DE PREPARACIÓN</span><h3>Armado {String(index + 1).padStart(2, '0')}</h3><small>{new Date(batch.createdAt).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' })}</small></div><span className={`status-pill ${batch.status === 'listo' ? 'status-listo' : 'status-armado'}`}>{batch.status === 'listo' ? <><CheckCircle2 size={14} />Listo para envío</> : <><Boxes size={14} />Armado</>}</span></div>
        <div className="batch-items">{batchOrders(batch).map((order) => <div className="batch-item" key={order.id}><ProductDetails order={order} /><div className="order-quantity"><span>CANTIDAD</span><strong>{order.quantity}</strong></div>{batch.status === 'armado' && <RowActions><IconAction label={`Editar cantidad de ${order.name || order.code}`} onClick={() => setDialog({ type: 'qty', order })}><Pencil size={16} /></IconAction><IconAction label={`Sacar ${order.name || order.code} del armado (vuelve a Solicitados)`} onClick={() => actions.unassemble(order.id)}><Undo2 size={16} /></IconAction><IconAction label={`Descartar pedido de ${order.name || order.code}`} onClick={() => discardOrder(order)}><Trash2 size={16} /></IconAction></RowActions>}</div>)}</div>
        {batch.status === 'listo' && <div className="batch-footer"><span>Cuando se retire la mercadería, marcá la tanda como retirada.</span><button className="primary-button" type="button" onClick={() => onRetire(batch.id)}><PackageX size={16} /> Marcar retirado</button></div>}
        {batch.status === 'armado' && <div className="batch-footer"><div className="batch-footer-actions"><button className="secondary-button" type="button" onClick={() => setDialog({ type: 'add', batch, label: `Armado ${String(index + 1).padStart(2, '0')}` })}><PackagePlus size={15} /> Agregar productos</button><button className="secondary-button" type="button" onClick={() => disbandBatch(batch, `Armado ${String(index + 1).padStart(2, '0')}`)}><Undo2 size={15} /> Deshacer armado</button></div><button className="primary-button" type="button" onClick={() => onMarkReady(batch.id)}><PackageCheck size={16} /> Marcar listo para envío</button></div>}
      </article>)}</div>)}
    </div>
    {dialog?.type === 'qty' && <QuantityDialog key={dialog.order.id} order={dialog.order} onClose={closeDialog} onSave={submitQuantity} error={dialogError} busy={busy} />}
    {(dialog?.type === 'new' || dialog?.type === 'add') && <DepotOrderDialog key={dialog.type === 'add' ? dialog.batch.id : 'new'} products={products} orderedProductIds={orderedProductIds} batchLabel={dialog.type === 'add' ? dialog.label : null} onClose={closeDialog} onSubmit={submitLines} error={dialogError} busy={busy} />}
  </section>
}

function RowActions({ children }) {
  return <div className="row-actions">{children}</div>
}

function IconAction({ label, onClick, children }) {
  return <button className="icon-button" type="button" aria-label={label} title={label} onClick={onClick}>{children}</button>
}

function ProductDetails({ order }) {
  return <div className="depot-product"><div className="depot-product-icon"><Archive size={17} /></div><div><strong>{order.name || 'Producto sin nombre'}</strong><span>{order.code} · Solicitado {new Date(order.requestedAt).toLocaleDateString('es-AR')}</span></div></div>
}

function EmptyState({ title, text }) {
  return <div className="depot-empty"><div><PackageCheck size={24} /></div><strong>{title}</strong><p>{text}</p></div>
}
