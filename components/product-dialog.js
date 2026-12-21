'use client'

import { useEffect, useRef, useState } from 'react'
import { Barcode, X } from 'lucide-react'

export default function ProductDialog({ product, duplicate, onClose, onSave, error, busy }) {
  const [form, setForm] = useState(product)
  const ranges = ['1-5', '5-10', '10-20', '20-30', '30-40', '40-50']
  const dialogRef = useRef(null)
  useEffect(() => { dialogRef.current?.showModal() }, [])
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }))
  function save(event) { event.preventDefault(); onSave(form) }
  return <dialog ref={dialogRef} className="dialog" onCancel={onClose} onClick={(event) => { if (event.target === dialogRef.current) onClose() }}>
    <div className="dialog-header"><div><div className="eyebrow">{duplicate ? 'PRODUCTO EXISTENTE' : product.id ? 'EDITAR PRODUCTO' : 'NUEVO PRODUCTO'}</div><h2>{duplicate ? 'Este código ya está en tu lista' : product.id ? 'Editar producto' : 'Completá los detalles'}</h2><p>{duplicate ? 'Revisá los datos y confirmá si querés reemplazar el registro existente.' : 'Agregá la información que necesitás para organizar tu stock.'}</p></div><button className="icon-button" onClick={onClose} aria-label="Cerrar"><X size={20} /></button></div>
    <form onSubmit={save}>
      <div className="detected-code"><Barcode size={22} /><div><span>CÓDIGO {duplicate ? 'YA REGISTRADO' : 'DETECTADO'}</span><strong>{form.code}</strong><small>{form.format}</small></div></div>
      <label className="field">Nombre del producto <span>Opcional</span><input autoFocus maxLength={120} value={form.name || ''} onChange={(e) => update('name', e.target.value)} placeholder="Ej. Filtro de aceite" /></label>
      <label className="field">Prioridad<select value={form.priority} onChange={(e) => update('priority', e.target.value)}><option value="Alta">Alta</option><option value="Media">Media</option><option value="Baja">Baja</option></select></label>
      <div className="quantity-grid"><label className="field">Cantidad aproximada<select value={form.approximate ?? ''} onChange={(e) => update('approximate', e.target.value)}><option value="">Seleccioná un rango</option>{form.approximate !== '' && form.approximate != null && !ranges.includes(String(form.approximate)) && <option value={form.approximate}>{form.approximate} (valor anterior)</option>}{ranges.map((range) => <option key={range} value={range}>{range}</option>)}</select></label><label className="field">Cantidad necesaria<input type="number" min="0" step="1" value={form.needed} onChange={(e) => update('needed', e.target.value)} placeholder="0" /></label><label className="field">Cantidad actual exacta<input type="number" min="0" step="1" value={form.current} onChange={(e) => update('current', e.target.value)} placeholder="0" /></label></div>
      {error && <p className="error-message" role="alert">{error}</p>}
      <div className="dialog-footer"><button type="button" className="secondary-button" onClick={onClose}>Cancelar</button><button className="primary-button" type="submit" disabled={busy}>{duplicate ? 'Reemplazar producto' : 'Guardar producto'}</button></div>
    </form>
  </dialog>
}
