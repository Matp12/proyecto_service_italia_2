'use client'

import { useEffect, useRef, useState } from 'react'
import { Archive, X } from 'lucide-react'

export default function QuantityDialog({ order, onClose, onSave, error, busy }) {
  const [quantity, setQuantity] = useState(String(order.quantity))
  const dialogRef = useRef(null)
  useEffect(() => { dialogRef.current?.showModal() }, [])

  function submit(event) {
    event.preventDefault()
    const parsed = Number(quantity)
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 9999) return
    onSave(parsed)
  }

  return <dialog ref={dialogRef} className="dialog order-dialog" onCancel={onClose} onClick={(event) => { if (event.target === dialogRef.current) onClose() }}>
    <div className="dialog-header"><div><div className="eyebrow">PEDIDO DE DEPÓSITO</div><h2>Editar cantidad</h2><p>El cambio se ve enseguida en todos los dispositivos.</p></div><button className="icon-button" type="button" onClick={onClose} aria-label="Cerrar"><X size={20} /></button></div>
    <div className="detected-code"><Archive size={22} /><div><span>PRODUCTO</span><strong>{order.name || 'Producto sin nombre'}</strong><small>Código {order.code}</small></div></div>
    <form onSubmit={submit}>
      <label className="field">Cantidad<input autoFocus type="number" min="1" max="9999" step="1" required value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label>
      {error && <p className="error-message" role="alert">{error}</p>}
      <div className="dialog-footer"><button type="button" className="secondary-button" onClick={onClose}>Cancelar</button><button className="primary-button" type="submit" disabled={busy}>Guardar</button></div>
    </form>
  </dialog>
}
