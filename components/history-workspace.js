'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Archive, CheckCircle2, History, PackageCheck, Search } from 'lucide-react'
import { api } from '@/lib/api'

const formatDateTime = (value) => (value ? new Date(value).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' }) : '—')

export default function HistoryWorkspace({ onUnauthorized }) {
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [batches, setBatches] = useState([])
  const [nextCursor, setNextCursor] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const unauthorized = useRef(onUnauthorized)
  useEffect(() => { unauthorized.current = onUnauthorized })

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), 350)
    return () => window.clearTimeout(timer)
  }, [query])

  const buildUrl = useCallback((cursor) => {
    const params = new URLSearchParams()
    if (debounced) params.set('q', debounced)
    if (from) params.set('from', from)
    if (to) params.set('to', to)
    if (cursor) params.set('cursor', cursor)
    const text = params.toString()
    return `/api/history${text ? `?${text}` : ''}`
  }, [debounced, from, to])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    api(buildUrl(null))
      .then((data) => { if (!cancelled) { setBatches(data.batches); setNextCursor(data.nextCursor) } })
      .catch((err) => { if (cancelled) return; if (err.status === 401) unauthorized.current?.(); else setError(err.message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [buildUrl, reloadKey])

  async function loadMore() {
    setLoadingMore(true)
    setError('')
    try {
      const data = await api(buildUrl(nextCursor))
      setBatches((current) => [...current, ...data.batches])
      setNextCursor(data.nextCursor)
    } catch (err) {
      if (err.status === 401) unauthorized.current?.()
      else setError(err.message)
    } finally { setLoadingMore(false) }
  }

  const units = batches.reduce((total, batch) => total + batch.orders.reduce((sum, order) => sum + order.quantity, 0), 0)
  const filtered = Boolean(debounced || from || to)

  return <section className="depot-panel" aria-labelledby="history-title">
    <div className="depot-heading"><div><div className="eyebrow">MERCADERÍA RETIRADA</div><h2 id="history-title">Historial de retiros</h2><p>Tandas armadas que ya fueron retiradas del depósito. Se guardan para consultarlas cuando haga falta.</p></div><div className="depot-heading-icon"><History size={21} /></div></div>
    <div className="history-filters">
      <label className="history-search"><Search size={16} /><input type="search" placeholder="Buscar producto o código..." value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <label>Retirada desde<input type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} /></label>
      <label>Hasta<input type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} /></label>
      {filtered && <button type="button" className="secondary-button" onClick={() => { setQuery(''); setDebounced(''); setFrom(''); setTo('') }}>Limpiar filtros</button>}
      <button type="button" className="secondary-button" onClick={() => setReloadKey((key) => key + 1)} disabled={loading}>Actualizar</button>
    </div>
    {error && <p className="error-message storage-error" role="alert">{error}</p>}
    <div className="depot-list">
      {loading ? <div className="depot-empty"><p>Cargando historial…</p></div>
        : batches.length === 0 ? <div className="depot-empty"><div><PackageCheck size={24} /></div><strong>{filtered ? 'No encontramos retiros con esos filtros' : 'Todavía no hay retiros'}</strong><p>{filtered ? 'Probá con otra búsqueda o ampliá el rango de fechas.' : 'Cuando marques una tanda como retirada en Pedidos depósito, va a aparecer acá.'}</p></div>
        : <>
          <p className="history-summary">{batches.length} tanda{batches.length === 1 ? '' : 's'} mostrada{batches.length === 1 ? '' : 's'} · {units} unidad{units === 1 ? '' : 'es'}{nextCursor ? ' · hay más resultados' : ''}</p>
          <div className="batch-list">{batches.map((batch) => <article className="batch-card" key={batch.id}>
            <div className="batch-heading"><div><span className="eyebrow">TANDA RETIRADA</span><h3>{formatDateTime(batch.retiredAt)}</h3><small>Armada {formatDateTime(batch.createdAt)} · Lista {formatDateTime(batch.readyAt)}</small></div><span className="status-pill status-retirado"><CheckCircle2 size={14} />Retirado</span></div>
            <div className="batch-items">{batch.orders.map((order) => <div className="batch-item" key={order.id}>
              <div className="depot-product"><div className="depot-product-icon"><Archive size={17} /></div><div><strong>{order.name || 'Producto sin nombre'}</strong><span>{order.code} · Solicitado {new Date(order.requestedAt).toLocaleDateString('es-AR')}</span></div></div>
              <div className="order-quantity"><span>CANTIDAD</span><strong>{order.quantity}</strong></div>
            </div>)}</div>
          </article>)}</div>
          {nextCursor && <div className="history-more"><button type="button" className="secondary-button" onClick={loadMore} disabled={loadingMore}>{loadingMore ? 'Cargando…' : 'Cargar más'}</button></div>}
        </>}
    </div>
  </section>
}
