'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Archive, ArrowDownToLine, Box, Boxes, ChevronDown, ClipboardList, Edit3, PackageCheck, PackagePlus, Search, ShieldCheck, Trash2, Warehouse } from 'lucide-react'
import Scanner from './scanner'
import ProductDialog from './product-dialog'
import OrderDialog from './order-dialog'
import DepotWorkspace from './depot-workspace'

const STORAGE_KEY = 'service-italia-inventory-v1'
const ORDER_STORAGE_KEY = 'service-italia-depot-orders-v1'
const emptyProduct = (code, format) => ({ code, format, name: '', priority: 'Media', approximate: '', needed: '', current: '' })

export default function InventoryApp() {
  const [products, setProducts] = useState([])
  const [orders, setOrders] = useState([])
  const [batches, setBatches] = useState([])
  const [ready, setReady] = useState(false)
  const [storageError, setStorageError] = useState('')
  const [dialog, setDialog] = useState(null)
  const [orderProduct, setOrderProduct] = useState(null)
  const [activeWorkspace, setActiveWorkspace] = useState('gavetas')
  const [selectedOrders, setSelectedOrders] = useState(new Set())
  const [query, setQuery] = useState('')
  const [priority, setPriority] = useState('Todas')

  useEffect(() => {
    function loadInventory() {
      try {
        const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]')
        if (Array.isArray(saved)) setProducts(saved)
        else setStorageError('No se pudo leer el inventario guardado. No se sobrescribirá automáticamente.')
      } catch { setStorageError('No se pudo leer el inventario guardado. Revisá el almacenamiento del navegador.') }
      try {
        const savedOrders = JSON.parse(window.localStorage.getItem(ORDER_STORAGE_KEY) || '{"orders":[],"batches":[]}')
        if (Array.isArray(savedOrders.orders) && Array.isArray(savedOrders.batches)) {
          setOrders(savedOrders.orders)
          setBatches(savedOrders.batches)
        }
      } catch { setStorageError('No se pudieron leer los pedidos guardados en este navegador.') }
      setReady(true)
    }
    function handleStorage(event) {
      if (event.key === STORAGE_KEY && event.newValue) {
        try { setProducts(JSON.parse(event.newValue)) } catch { setStorageError('No se pudo sincronizar el inventario de otra ventana.') }
      }
      if (event.key === ORDER_STORAGE_KEY && event.newValue) {
        try {
          const savedOrders = JSON.parse(event.newValue)
          setOrders(savedOrders.orders)
          setBatches(savedOrders.batches)
        } catch { setStorageError('No se pudieron sincronizar los pedidos de otra ventana.') }
      }
    }
    loadInventory()
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [])

  const detected = useCallback((code, format) => {
    setProducts((current) => {
      const existing = current.find((item) => item.code === code)
      setDialog({ product: existing ? { ...existing, format: format === 'Ingresado manualmente' ? existing.format : format } : emptyProduct(code, format), duplicate: !!existing })
      return current
    })
  }, [])

  function persist(next) {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); setProducts(next); setStorageError(''); return true }
    catch { setStorageError('No se pudo guardar el inventario en este navegador. Revisá el espacio o los permisos de almacenamiento.'); return false }
  }
  function persistOrders(nextOrders, nextBatches) {
    try {
      window.localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify({ orders: nextOrders, batches: nextBatches }))
      setOrders(nextOrders)
      setBatches(nextBatches)
      setStorageError('')
      return true
    } catch {
      setStorageError('No se pudieron guardar los pedidos en este navegador. Revisá el espacio o los permisos de almacenamiento.')
      return false
    }
  }
  function saveProduct(product) {
    const next = product.id ? products.map((item) => item.id === product.id ? product : item) : [{ ...product, id: crypto.randomUUID() }, ...products]
    if (persist(next)) setDialog(null)
  }
  function removeProduct(product) {
    if (window.confirm(`¿Eliminar ${product.name || product.code} del inventario?`)) persist(products.filter((item) => item.id !== product.id))
  }
  function saveOrder(product, quantity) {
    const nextOrders = [{ id: crypto.randomUUID(), productId: product.id, name: product.name, code: product.code, quantity, status: 'pedido', batchId: null, requestedAt: new Date().toISOString() }, ...orders]
    if (persistOrders(nextOrders, batches)) setOrderProduct(null)
  }
  function assembleOrders(orderIds) {
    if (!orderIds.length) return
    const batchId = crypto.randomUUID()
    const nextOrders = orders.map((order) => orderIds.includes(order.id) ? { ...order, status: 'armado', batchId } : order)
    const nextBatches = [{ id: batchId, orderIds, status: 'armado', createdAt: new Date().toISOString() }, ...batches]
    if (persistOrders(nextOrders, nextBatches)) setSelectedOrders(new Set())
  }
  function markBatchReady(batchId) {
    const nextBatches = batches.map((batch) => batch.id === batchId ? { ...batch, status: 'listo', readyAt: new Date().toISOString() } : batch)
    const nextOrders = orders.map((order) => order.batchId === batchId ? { ...order, status: 'listo' } : order)
    persistOrders(nextOrders, nextBatches)
  }

  const filtered = useMemo(() => products.filter((product) => `${product.name} ${product.code}`.toLowerCase().includes(query.toLowerCase()) && (priority === 'Todas' || product.priority === priority)), [products, query, priority])
  const highCount = products.filter((item) => item.priority === 'Alta').length
  const pendingCount = orders.filter((order) => order.status === 'pedido').length
  function exportCsv() {
    const rows = [['Producto', 'Código', 'Formato', 'Prioridad', 'Cantidad aproximada', 'Cantidad necesaria', 'Cantidad actual exacta'], ...products.map((p) => [p.name, p.code, p.format, p.priority, p.approximate, p.needed, p.current])]
    const csv = rows.map((row) => row.map((value) => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a'); link.href = url; link.download = 'inventario-service-italia.csv'; link.click(); URL.revokeObjectURL(url)
  }

  const isDepot = activeWorkspace === 'deposito'
  return <div className="app-shell">
    <aside className="sidebar"><a className="brand" href="/" aria-label="Service Italia inicio"><div className="brand-mark"><span aria-hidden="true" style={{ width: '100%', height: '100%', borderRadius: '11px', backgroundImage: 'url(\"https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-G487sPIRaz0T98vMGFcy3IkmxO3kqk.png\")', backgroundSize: '151% auto', backgroundPosition: 'center 35%' }} /></div><div><strong>SERVICE <span>ITALIA</span></strong><small>GESTIÓN DE STOCK</small></div></a><div className="sidebar-label">ESPACIO DE TRABAJO</div><nav className="workspace-nav" aria-label="Espacios de trabajo"><button className={`nav-active ${!isDepot ? 'is-current' : 'is-idle'}`} type="button" aria-current={!isDepot ? 'page' : undefined} onClick={() => setActiveWorkspace('gavetas')}><ClipboardList size={18} /> Gestión gavetas <span /></button><button className={`nav-active ${isDepot ? 'is-current' : 'is-idle'}`} type="button" aria-current={isDepot ? 'page' : undefined} onClick={() => setActiveWorkspace('deposito')}><Warehouse size={18} /> Pedidos depósito {pendingCount > 0 && <span className="nav-count">{pendingCount}</span>}</button></nav><div className="side-bottom"><div className="side-account"><div className="avatar">SI</div><div><strong>Service Italia</strong><small>Espacio de trabajo</small></div><ChevronDown size={16} /></div></div></aside>
    <main className="main"><header className="topbar"><div><span>Espacio de trabajo</span><span className="crumb">/</span><strong>{isDepot ? 'PEDIDOS DE DEPÓSITO' : 'GESTIÓN GAVETAS'}</strong></div><div className="local-pill"><span className="live-dot" /> Guardado en este dispositivo</div></header>
      <div className="content" id={isDepot ? 'deposito' : 'inventario'}><div className="page-heading"><div><div className="eyebrow page-eyebrow">TU ESPACIO DE TRABAJO <span>/</span> {isDepot ? 'PEDIDOS DE DEPÓSITO' : 'GESTIÓN GAVETAS'}</div><h1>{isDepot ? <>Pedidos de depósito<span className="title-dot">.</span></> : <>Tu inventario, en orden<span className="title-dot">.</span></>}</h1>{isDepot && <p>Lo que falta en las gavetas, organizado para preparar y despachar.</p>}</div>{!isDepot && <button className="export-button" onClick={exportCsv} disabled={!products.length}><ArrowDownToLine size={17} /> Exportar listado</button>}</div>
        {!isDepot ? <><div className="overview"><div className="overview-intro"><div className="overview-icon"><Archive size={20} /></div><div><strong>Un vistazo a tu stock</strong></div></div><div className="overview-stat"><span>PRODUCTOS REGISTRADOS</span><strong>{String(products.length).padStart(2, '0')}</strong></div><div className="overview-stat"><span>PRIORIDAD ALTA</span><strong>{String(highCount).padStart(2, '0')}</strong></div><div className="overview-note"><ShieldCheck size={19} /><span>Tu información se guarda<br /><strong>solo en este navegador</strong></span></div></div>
        <div className="workspace"><Scanner onDetected={detected} /><section className="inventory-panel" aria-labelledby="list-title"><div className="list-heading"><div><div className="eyebrow">TU INVENTARIO</div><h2 id="list-title">Listado de productos a reponer <span className="count-badge">{products.length}</span></h2></div><div className="list-heading-icon"><Boxes size={20} /></div></div>
          <div className="filters"><div className="search"><Search size={18} /><label className="visually-hidden" htmlFor="search">Buscar producto o código</label><input id="search" placeholder="Buscar producto o código..." value={query} onChange={(event) => setQuery(event.target.value)} /></div><label className="visually-hidden" htmlFor="priority-filter">Filtrar por prioridad</label><select id="priority-filter" value={priority} onChange={(event) => setPriority(event.target.value)}><option value="Todas">Todas las prioridades</option><option value="Alta">Prioridad alta</option><option value="Media">Prioridad media</option><option value="Baja">Prioridad baja</option></select></div>
          {storageError && <p className="error-message storage-error" role="alert">{storageError}</p>}
          {!ready ? <div className="empty-state"><p>Cargando inventario...</p></div> : filtered.length === 0 ? <div className="empty-state"><div className="empty-illustration"><div className="empty-box"><Box size={31} strokeWidth={1.4} /></div><div className="empty-check"><PackageCheck size={17} /></div></div><h3>{products.length ? 'No encontramos productos' : 'Tu listado está esperando'}</h3><p>{products.length ? 'Probá con otra búsqueda o cambiá el filtro.' : 'Todavía no agregaste productos. Escaneá una etiqueta para empezar a organizar tu stock.'}</p></div> : <div className="product-list">{filtered.map((product) => <article className="product-row" key={product.id}><div className="product-main"><div className="product-icon"><Box size={20} /></div><div className="product-name"><h3>{product.name || 'Producto sin nombre'}</h3><span>{product.code} · {product.format}</span></div><span className={`priority priority-${product.priority.toLowerCase()}`}>{product.priority}</span><button className="icon-button" aria-label={`Editar ${product.name || product.code}`} onClick={() => setDialog({ product, duplicate: false })}><Edit3 size={17} /></button><button className="icon-button" aria-label={`Eliminar ${product.name || product.code}`} onClick={() => removeProduct(product)}><Trash2 size={17} /></button></div><div className="product-quantities"><div><span>APROXIMADA</span><strong>{product.approximate === '' ? '—' : product.approximate}</strong></div><div><span>NECESARIA</span><strong>{product.needed === '' ? '—' : product.needed}</strong></div><div><span>ACTUAL EXACTA</span><strong>{product.current === '' ? '—' : product.current}</strong></div></div><button className="request-button" type="button" onClick={() => setOrderProduct(product)}><PackagePlus size={15} /> Pedir a depósito</button></article>)}</div>}
          </section></div></> : <>{storageError && <p className="error-message storage-error" role="alert">{storageError}</p>}<DepotWorkspace orders={orders} batches={batches} selectedOrders={selectedOrders} onSelectionChange={setSelectedOrders} onAssemble={assembleOrders} onMarkReady={markBatchReady} /></>}
        <footer className="page-footer"><span>Service Italia <span>·</span> Gestión de inventario</span></footer></div></main>
    {dialog && <ProductDialog key={`${dialog.product.id || dialog.product.code}-${dialog.duplicate}`} product={dialog.product} duplicate={dialog.duplicate} onClose={() => setDialog(null)} onSave={saveProduct} />}
    {orderProduct && <OrderDialog key={orderProduct.id} product={orderProduct} onClose={() => setOrderProduct(null)} onSave={saveOrder} />}
  </div>
}
