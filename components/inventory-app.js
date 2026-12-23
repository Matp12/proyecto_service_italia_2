'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Archive, CheckCircle2, ArrowDownToLine, Box, Boxes, ChevronDown, ClipboardList, Edit3, History, PackageCheck, PackagePlus, Search, ShieldCheck, Trash2, UploadCloud, Warehouse } from 'lucide-react'
import Scanner from './scanner'
import ProductDialog from './product-dialog'
import OrderDialog from './order-dialog'
import DepotWorkspace from './depot-workspace'
import HistoryWorkspace from './history-workspace'
import ReadyPickup from './ready-pickup'
import LoginGate from './login-gate'
import { api } from '@/lib/api'

const LEGACY_PRODUCTS_KEY = 'service-italia-inventory-v1'
const LEGACY_ORDERS_KEY = 'service-italia-depot-orders-v1'
const LEGACY_DONE_KEY = 'service-italia-legacy-imported-v1'
const POLL_MS = 5000

// Datos que la versión anterior guardaba solo en este navegador (localStorage).
function readLegacy() {
  try {
    if (window.localStorage.getItem(LEGACY_DONE_KEY)) return null
    const products = JSON.parse(window.localStorage.getItem(LEGACY_PRODUCTS_KEY) || '[]')
    const saved = JSON.parse(window.localStorage.getItem(LEGACY_ORDERS_KEY) || '{}')
    const data = { products: Array.isArray(products) ? products : [], orders: Array.isArray(saved.orders) ? saved.orders : [], batches: Array.isArray(saved.batches) ? saved.batches : [] }
    return data.products.length || data.orders.length ? data : null
  } catch { return null }
}
const emptyProduct = (code, format) => ({ code, format, name: '', priority: 'Media', approximate: '', needed: '', current: '' })

export default function InventoryApp() {
  const [products, setProducts] = useState([])
  const [orders, setOrders] = useState([])
  const [batches, setBatches] = useState([])
  const [ready, setReady] = useState(false)
  const [session, setSession] = useState('checking')
  const [syncState, setSyncState] = useState('syncing')
  const [syncError, setSyncError] = useState('')
  const [actionError, setActionError] = useState('')
  const [info, setInfo] = useState('')
  const [dialogError, setDialogError] = useState('')
  const [saving, setSaving] = useState(false)
  const [legacy, setLegacy] = useState(null)
  const [importing, setImporting] = useState(false)
  const [dialog, setDialog] = useState(null)
  const [orderProduct, setOrderProduct] = useState(null)
  const [activeWorkspace, setActiveWorkspace] = useState('gavetas')
  const [selectedOrders, setSelectedOrders] = useState(new Set())
  const [query, setQuery] = useState('')
  const [priority, setPriority] = useState('Todas')

  const latest = useRef(0)

  const refresh = useCallback(async () => {
    const id = ++latest.current
    try {
      const data = await api('/api/state')
      if (id !== latest.current) return
      setProducts(data.products)
      setOrders(data.orders)
      setBatches(data.batches)
      setSelectedOrders((previous) => {
        const pending = new Set(data.orders.filter((order) => order.status === 'pedido').map((order) => order.id))
        const next = new Set([...previous].filter((orderId) => pending.has(orderId)))
        return next.size === previous.size ? previous : next
      })
      setSyncError('')
      setSyncState('ok')
      setSession('ok')
      setReady(true)
    } catch (error) {
      if (id !== latest.current) return
      if (error.status === 401) { setSession('login'); return }
      setSyncError(error.message || 'Sin conexión con el servidor.')
      setSyncState('error')
      setSession('ok')
      setReady(true)
    }
  }, [])

  useEffect(() => { refresh() }, [refresh])

  useEffect(() => {
    if (session !== 'ok') return undefined
    setLegacy(readLegacy())
    const tick = () => { if (document.visibilityState === 'visible') refresh() }
    const timer = window.setInterval(tick, POLL_MS)
    window.addEventListener('focus', tick)
    window.addEventListener('online', tick)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', tick)
      window.removeEventListener('online', tick)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [session, refresh])

  const detected = useCallback((code, format) => {
    setProducts((current) => {
      const existing = current.find((item) => item.code === code)
      setDialog({ product: existing ? { ...existing, format: format === 'Ingresado manualmente' ? existing.format : format } : emptyProduct(code, format), duplicate: !!existing })
      return current
    })
  }, [])

  // Ejecuta una operación contra el servidor y vuelve a leer el estado compartido.
  async function mutate(action, { inDialog = false } = {}) {
    setActionError('')
    setInfo('')
    setSyncState('syncing')
    try {
      const data = await action()
      await refresh()
      return { ok: true, data }
    } catch (error) {
      if (error.status === 401) { setSession('login'); return { ok: false, message: error.message } }
      await refresh()
      if (!inDialog) setActionError(error.message || 'No se pudo completar la operación.')
      return { ok: false, message: error.message || 'No se pudo completar la operación.' }
    }
  }

  async function saveProduct(product) {
    setSaving(true)
    setDialogError('')
    const result = await mutate(() => product.id ? api(`/api/products/${product.id}`, { method: 'PUT', body: product }) : api('/api/products', { method: 'POST', body: product }), { inDialog: true })
    setSaving(false)
    if (result.ok) setDialog(null)
    else setDialogError(result.message)
  }
  async function removeProduct(product) {
    if (window.confirm(`¿Eliminar ${product.name || product.code} del inventario?`)) await mutate(() => api(`/api/products/${product.id}`, { method: 'DELETE' }))
  }
  async function saveOrder(product, quantity) {
    setSaving(true)
    setDialogError('')
    const result = await mutate(() => api('/api/orders', { method: 'POST', body: { productId: product.id, quantity } }), { inDialog: true })
    setSaving(false)
    if (result.ok) setOrderProduct(null)
    else setDialogError(result.message)
  }
  async function assembleOrders(orderIds) {
    if (!orderIds.length) return
    const result = await mutate(() => api('/api/orders/assemble', { method: 'POST', body: { orderIds } }))
    if (!result.ok) return
    setSelectedOrders(new Set())
    const skipped = result.data?.skippedIds?.length || 0
    if (skipped) setActionError(`${skipped} pedido${skipped === 1 ? '' : 's'} ya había${skipped === 1 ? '' : 'n'} sido armado${skipped === 1 ? '' : 's'} desde otro dispositivo y no se incluyó en la tanda.`)
  }
  async function markBatchReady(batchId) {
    await mutate(() => api(`/api/batches/${batchId}/ready`, { method: 'POST' }))
  }
  async function retireBatch(batchId) {
    if (!window.confirm('¿Confirmás que esta tanda ya fue retirada? Va a dejar de mostrarse en las listas (queda guardada en el historial).')) return
    await mutate(() => api(`/api/batches/${batchId}/retire`, { method: 'POST' }))
  }
  async function markRestocked(product) {
    await mutate(() => api(`/api/products/${product.id}/restocked`, { method: 'POST' }))
  }
  const depotActions = {
    discardOrder: (id) => mutate(() => api(`/api/orders/${id}/discard`, { method: 'POST' })),
    unassemble: (id) => mutate(() => api(`/api/orders/${id}/unassemble`, { method: 'POST' })),
    editQuantity: (id, quantity) => mutate(() => api(`/api/orders/${id}`, { method: 'PATCH', body: { quantity } }), { inDialog: true }),
    createOrders: (lines, options) => mutate(() => api('/api/orders/bulk', { method: 'POST', body: { lines, ...options } }), { inDialog: true }),
    merge: (batchIds) => mutate(() => api('/api/batches/merge', { method: 'POST', body: { batchIds } })),
    disband: (id) => mutate(() => api(`/api/batches/${id}/disband`, { method: 'POST' })),
  }
  async function importLegacy() {
    setImporting(true)
    const result = await mutate(() => api('/api/import', { method: 'POST', body: legacy }))
    setImporting(false)
    if (!result.ok) return
    const { products: p, orders: o } = result.data.imported
    window.localStorage.setItem(LEGACY_DONE_KEY, new Date().toISOString())
    setLegacy(null)
    setInfo(`Se subieron ${p} producto${p === 1 ? '' : 's'} y ${o} pedido${o === 1 ? '' : 's'} al sistema compartido.`)
  }
  function dismissLegacy() {
    window.localStorage.setItem(LEGACY_DONE_KEY, new Date().toISOString())
    setLegacy(null)
  }
  async function logout() {
    try { await api('/api/session', { method: 'DELETE' }) } catch {}
    setSession('login')
  }

  const orderedProductIds = useMemo(() => new Set(orders.map((order) => order.productId).filter(Boolean)), [orders])
  const filtered = useMemo(() => products.filter((product) => {
    if (!`${product.name} ${product.code}`.toLowerCase().includes(query.toLowerCase())) return false
    if (priority === 'Todas') return true
    if (priority === 'Pedido a depo') return orderedProductIds.has(product.id)
    if (priority === 'A reponer') return product.restock && !orderedProductIds.has(product.id)
    return product.priority === priority
  }), [products, query, priority, orderedProductIds])
  const highCount = products.filter((item) => item.priority === 'Alta').length
  const pendingCount = orders.filter((order) => order.status === 'pedido').length
  function exportCsv() {
    const rows = [['Producto', 'Código', 'Formato', 'Prioridad', 'Cantidad aproximada', 'Cantidad necesaria', 'Cantidad actual exacta'], ...products.map((p) => [p.name, p.code, p.format, p.priority, p.approximate, p.needed, p.current])]
    const csv = rows.map((row) => row.map((value) => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a'); link.href = url; link.download = 'inventario-service-italia.csv'; link.click(); URL.revokeObjectURL(url)
  }

  const notice = actionError || syncError
  if (session === 'checking') return <div className="login-screen"><p className="login-loading">Conectando…</p></div>
  if (session === 'login') return <LoginGate onSuccess={() => { setSession('checking'); refresh() }} />
  const isDepot = activeWorkspace === 'deposito'
  const isHistory = activeWorkspace === 'historial'
  const workspaceLabel = isHistory ? 'HISTORIAL' : isDepot ? 'PEDIDOS DE DEPÓSITO' : 'GESTIÓN GAVETAS'
  return <div className="app-shell">
    <aside className="sidebar"><a className="brand" href="/" aria-label="Service Italia inicio"><div className="brand-mark"><span aria-hidden="true" style={{ width: '100%', height: '100%', borderRadius: '11px', backgroundImage: 'url(\"https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-G487sPIRaz0T98vMGFcy3IkmxO3kqk.png\")', backgroundSize: '151% auto', backgroundPosition: 'center 35%' }} /></div><div><strong>SERVICE <span>ITALIA</span></strong><small>GESTIÓN DE STOCK</small></div></a><div className="sidebar-label">ESPACIO DE TRABAJO</div><nav className="workspace-nav" aria-label="Espacios de trabajo"><button className={`nav-active ${activeWorkspace === 'gavetas' ? 'is-current' : 'is-idle'}`} type="button" aria-current={activeWorkspace === 'gavetas' ? 'page' : undefined} onClick={() => setActiveWorkspace('gavetas')}><ClipboardList size={18} /> Gestión gavetas <span /></button><button className={`nav-active ${isDepot ? 'is-current' : 'is-idle'}`} type="button" aria-current={isDepot ? 'page' : undefined} onClick={() => setActiveWorkspace('deposito')}><Warehouse size={18} /> Pedidos depósito {pendingCount > 0 && <span className="nav-count">{pendingCount}</span>}</button><button className={`nav-active ${isHistory ? 'is-current' : 'is-idle'}`} type="button" aria-current={isHistory ? 'page' : undefined} onClick={() => setActiveWorkspace('historial')}><History size={18} /> Historial</button></nav><div className="side-bottom"><div className="side-account"><div className="avatar">SI</div><div><strong>Service Italia</strong><small>Espacio de trabajo</small></div><ChevronDown size={16} /></div></div></aside>
    <main className="main"><header className="topbar"><div><span>Espacio de trabajo</span><span className="crumb">/</span><strong>{workspaceLabel}</strong></div><div className="topbar-actions"><div className="local-pill" role="status"><span className={`live-dot${syncState === 'error' ? ' is-error' : syncState === 'syncing' ? ' is-syncing' : ''}`} /> {syncState === 'error' ? 'Sin conexión' : syncState === 'syncing' ? 'Sincronizando…' : 'Sincronizado'}</div><button type="button" className="link-button" onClick={logout}>Cerrar sesión</button></div></header>
      <div className="content" id={isDepot ? 'deposito' : 'inventario'}>{legacy && <div className="legacy-banner" role="status"><UploadCloud size={22} /><div><strong>Encontramos datos guardados solo en este dispositivo</strong><span>{legacy.products.length} productos y {legacy.orders.length} pedidos. Subilos para compartirlos con los demás dispositivos; no se borra nada de este navegador.</span></div><div className="legacy-actions"><button type="button" className="secondary-button" onClick={dismissLegacy}>Descartar</button><button type="button" className="primary-button" onClick={importLegacy} disabled={importing}>{importing ? 'Subiendo…' : 'Subir datos'}</button></div></div>}<div className="page-heading"><div><div className="eyebrow page-eyebrow">TU ESPACIO DE TRABAJO <span>/</span> {workspaceLabel}</div><h1>{isHistory ? <>Historial<span className="title-dot">.</span></> : isDepot ? <>Pedidos de depósito<span className="title-dot">.</span></> : <>Tu inventario, en orden<span className="title-dot">.</span></>}</h1>{isDepot && <p>Lo que falta en las gavetas, organizado para preparar y despachar.</p>}{isHistory && <p>Consultá los pedidos armados que ya fueron retirados.</p>}</div>{!isDepot && !isHistory && <button className="export-button" onClick={exportCsv} disabled={!products.length}><ArrowDownToLine size={17} /> Exportar listado</button>}</div>
        {isHistory ? <HistoryWorkspace onUnauthorized={() => setSession('login')} /> : !isDepot ? <><div className="overview"><div className="overview-intro"><div className="overview-icon"><Archive size={20} /></div><div><strong>Un vistazo a tu stock</strong></div></div><div className="overview-stat"><span>PRODUCTOS REGISTRADOS</span><strong>{String(products.length).padStart(2, '0')}</strong></div><div className="overview-stat"><span>PRIORIDAD ALTA</span><strong>{String(highCount).padStart(2, '0')}</strong></div><div className="overview-note"><ShieldCheck size={19} /><span>Tu información se comparte<br /><strong>entre todos los dispositivos</strong></span></div></div>
        <ReadyPickup batches={batches} orders={orders} />
        <div className="workspace"><Scanner onDetected={detected} /><section className="inventory-panel" aria-labelledby="list-title"><div className="list-heading"><div><div className="eyebrow">TU INVENTARIO</div><h2 id="list-title">Listado de productos a reponer <span className="count-badge">{products.length}</span></h2></div><div className="list-heading-icon"><Boxes size={20} /></div></div>
          <div className="filters"><div className="search"><Search size={18} /><label className="visually-hidden" htmlFor="search">Buscar producto o código</label><input id="search" placeholder="Buscar producto o código..." value={query} onChange={(event) => setQuery(event.target.value)} /></div><label className="visually-hidden" htmlFor="priority-filter">Filtrar por prioridad o estado</label><select id="priority-filter" value={priority} onChange={(event) => setPriority(event.target.value)}><option value="Todas">Todos</option><optgroup label="Prioridad"><option value="Alta">Prioridad alta</option><option value="Media">Prioridad media</option><option value="Baja">Prioridad baja</option></optgroup><optgroup label="Estado"><option value="Pedido a depo">Pedido a depo</option><option value="A reponer">A reponer</option></optgroup></select></div>
          {notice && <p className="error-message storage-error" role="alert">{notice}</p>}{info && <p className="info-message storage-error" role="status">{info}</p>}
          {!ready ? <div className="empty-state"><p>Cargando inventario...</p></div> : filtered.length === 0 ? <div className="empty-state"><div className="empty-illustration"><div className="empty-box"><Box size={31} strokeWidth={1.4} /></div><div className="empty-check"><PackageCheck size={17} /></div></div><h3>{products.length ? 'No encontramos productos' : 'Tu listado está esperando'}</h3><p>{products.length ? 'Probá con otra búsqueda o cambiá el filtro.' : 'Todavía no agregaste productos. Escaneá una etiqueta para empezar a organizar tu stock.'}</p></div> : <div className="product-list">{filtered.map((product) => <article className="product-row" key={product.id}><div className="product-main"><div className="product-icon"><Box size={20} /></div><div className="product-name"><h3>{product.name || 'Producto sin nombre'}</h3><span>{product.code} · {product.format}</span></div>{orderedProductIds.has(product.id) ? <span className="priority priority-depo">Pedido a depo</span> : product.restock ? <span className="priority priority-reponer">A reponer</span> : <span className={`priority priority-${product.priority.toLowerCase()}`}>{product.priority}</span>}<button className="icon-button" aria-label={`Editar ${product.name || product.code}`} onClick={() => setDialog({ product, duplicate: false })}><Edit3 size={17} /></button><button className="icon-button" aria-label={`Eliminar ${product.name || product.code}`} onClick={() => removeProduct(product)}><Trash2 size={17} /></button></div><div className="product-quantities"><div><span>APROXIMADA</span><strong>{product.approximate === '' ? '—' : product.approximate}</strong></div><div><span>NECESARIA</span><strong>{product.needed === '' ? '—' : product.needed}</strong></div><div><span>ACTUAL EXACTA</span><strong>{product.current === '' ? '—' : product.current}</strong></div></div>{orderedProductIds.has(product.id) ? <button className="request-button" type="button" disabled title="Este producto ya tiene un pedido activo en depósito"><CheckCircle2 size={15} /> Ya pedido a depósito</button> : <button className="request-button" type="button" onClick={() => setOrderProduct(product)}><PackagePlus size={15} /> Pedir a depósito</button>}{product.restock && !orderedProductIds.has(product.id) && <button className="request-button restock-button" type="button" onClick={() => markRestocked(product)}><CheckCircle2 size={15} /> Marcar repuesto</button>}</article>)}</div>}
          </section></div></> : <>{notice && <p className="error-message storage-error" role="alert">{notice}</p>}{info && <p className="info-message storage-error" role="status">{info}</p>}<DepotWorkspace orders={orders} batches={batches} products={products} orderedProductIds={orderedProductIds} actions={depotActions} selectedOrders={selectedOrders} onSelectionChange={setSelectedOrders} onAssemble={assembleOrders} onMarkReady={markBatchReady} onRetire={retireBatch} /></>}
        <footer className="page-footer"><span>Service Italia <span>·</span> Gestión de inventario</span></footer></div></main>
    {dialog && <ProductDialog key={`${dialog.product.id || dialog.product.code}-${dialog.duplicate}`} product={dialog.product} duplicate={dialog.duplicate} onClose={() => { setDialog(null); setDialogError('') }} onSave={saveProduct} error={dialogError} busy={saving} />}
    {orderProduct && <OrderDialog key={orderProduct.id} product={orderProduct} onClose={() => { setOrderProduct(null); setDialogError('') }} onSave={saveOrder} error={dialogError} busy={saving} />}
  </div>
}
