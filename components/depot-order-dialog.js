'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Boxes, PackagePlus, Plus, Search, Trash2, X } from 'lucide-react'

// Carga de productos desde depósito: sirve para un pedido nuevo o para sumar productos a una tanda armada.
export default function DepotOrderDialog({ products, orderedProductIds, batchLabel, onClose, onSubmit, error, busy }) {
  const dialogRef = useRef(null)
  const [search, setSearch] = useState('')
  const [lines, setLines] = useState([])
  const [manualOpen, setManualOpen] = useState(false)
  const [manual, setManual] = useState({ code: '', name: '' })
  const [localError, setLocalError] = useState('')
  useEffect(() => { dialogRef.current?.showModal() }, [])

  const results = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return []
    return products.filter((product) => `${product.name} ${product.code}`.toLowerCase().includes(query)).slice(0, 6)
  }, [products, search])

  function addLine(line) {
    setLocalError('')
    setLines((current) => {
      const index = current.findIndex((item) => item.key === line.key)
      if (index >= 0) return current.map((item, i) => i === index ? { ...item, quantity: String(Math.min(9999, Number(item.quantity || 0) + 1)) } : item)
      return [...current, line]
    })
  }
  const isOrdered = (product) => orderedProductIds?.has(product.id)
  function addProduct(product) {
    if (isOrdered(product)) { setLocalError(`${product.name || product.code} ya tiene un pedido activo: editá su cantidad en lugar de cargarlo de nuevo.`); setSearch(''); return }
    addLine({ key: `p-${product.id}`, productId: product.id, code: product.code, name: product.name, quantity: String(Math.max(1, Number(product.needed || 0) - Number(product.current || 0))) })
    setSearch('')
  }
  function addManual(event) {
    event.preventDefault()
    const code = manual.code.trim()
    if (!code) { setLocalError('El producto nuevo necesita un código.'); return }
    const known = products.find((product) => product.code.toLowerCase() === code.toLowerCase())
    if (known) addProduct(known)
    else addLine({ key: `m-${code.toLowerCase()}`, productId: null, code, name: manual.name.trim() || code, quantity: '1' })
    setManual({ code: '', name: '' })
    setManualOpen(false)
  }
  function setQuantity(key, quantity) { setLines((current) => current.map((line) => line.key === key ? { ...line, quantity } : line)) }
  function removeLine(key) { setLines((current) => current.filter((line) => line.key !== key)) }

  function submit(assemble) {
    if (!lines.length) { setLocalError('Agregá al menos un producto.'); return }
    const invalid = lines.find((line) => { const n = Number(line.quantity); return !Number.isInteger(n) || n < 1 || n > 9999 })
    if (invalid) { setLocalError(`La cantidad de "${invalid.name}" debe ser un entero entre 1 y 9999.`); return }
    setLocalError('')
    onSubmit(lines.map((line) => line.productId ? { productId: line.productId, quantity: Number(line.quantity) } : { code: line.code, name: line.name, quantity: Number(line.quantity) }), assemble)
  }

  const shownError = localError || error
  return <dialog ref={dialogRef} className="dialog depot-order-dialog" onCancel={onClose} onClick={(event) => { if (event.target === dialogRef.current) onClose() }}>
    <div className="dialog-header"><div><div className="eyebrow">{batchLabel ? 'AGREGAR A UN ARMADO' : 'NUEVO PEDIDO EN DEPÓSITO'}</div><h2>{batchLabel ? `Agregar productos a ${batchLabel}` : 'Cargar productos'}</h2><p>Buscá productos del inventario o cargá uno que todavía no esté registrado.</p></div><button className="icon-button" type="button" onClick={onClose} aria-label="Cerrar"><X size={20} /></button></div>
    <div className="line-search"><Search size={16} /><input autoFocus type="search" placeholder="Buscar producto o código..." value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); if (results[0]) addProduct(results[0]) } }} /></div>
    {results.length > 0 && <ul className="line-results">{results.map((product) => <li key={product.id}><button type="button" disabled={isOrdered(product)} onClick={() => addProduct(product)}><Plus size={15} /><span><strong>{product.name || 'Producto sin nombre'}</strong><small>{product.code}{isOrdered(product) ? ' · ya tiene un pedido activo' : ''}</small></span></button></li>)}</ul>}
    {search.trim() && results.length === 0 && <p className="order-quantity-hint">No hay productos con ese texto. Podés cargarlo como producto nuevo.</p>}
    {manualOpen
      ? <form className="manual-line" onSubmit={addManual}><label className="field">Código<input value={manual.code} maxLength={100} onChange={(event) => setManual({ ...manual, code: event.target.value })} autoFocus /></label><label className="field">Nombre<input value={manual.name} maxLength={120} onChange={(event) => setManual({ ...manual, name: event.target.value })} /></label><div className="manual-line-actions"><button type="button" className="secondary-button" onClick={() => setManualOpen(false)}>Cancelar</button><button type="submit" className="primary-button">Agregar</button></div></form>
      : <button type="button" className="link-button add-manual" onClick={() => { setManual({ code: '', name: search.trim() }); setManualOpen(true) }}><PackagePlus size={14} /> Cargar producto que no está en el inventario</button>}
    <div className="line-list">
      {lines.length === 0 ? <p className="order-quantity-hint">Todavía no agregaste productos.</p> : lines.map((line) => <div className="line-item" key={line.key}>
        <div><strong>{line.name || line.code}</strong><small>{line.code}{line.productId ? '' : ' · producto nuevo'}</small></div>
        <input type="number" min="1" max="9999" step="1" aria-label={`Cantidad de ${line.name || line.code}`} value={line.quantity} onChange={(event) => setQuantity(line.key, event.target.value)} />
        <button type="button" className="icon-button" aria-label={`Quitar ${line.name || line.code}`} onClick={() => removeLine(line.key)}><Trash2 size={16} /></button>
      </div>)}
    </div>
    {shownError && <p className="error-message" role="alert">{shownError}</p>}
    <div className="dialog-footer">
      <button type="button" className="secondary-button" onClick={onClose}>Cancelar</button>
      {batchLabel
        ? <button type="button" className="primary-button" disabled={busy} onClick={() => submit(false)}><Boxes size={16} /> Agregar al armado</button>
        : <><button type="button" className="secondary-button" disabled={busy} onClick={() => submit(false)}>Cargar como solicitados</button><button type="button" className="primary-button" disabled={busy} onClick={() => submit(true)}><Boxes size={16} /> Armar directamente</button></>}
    </div>
  </dialog>
}
