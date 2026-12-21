'use client'

import { useEffect, useRef, useState } from 'react'
import { PackagePlus, X } from 'lucide-react'

export default function OrderDialog({ product, onClose, onSave, error, busy }) {
  const suggestedQuantity = Math.max(1, Number(product.needed || 0) - Number(product.current || 0))
  const [quantity, setQuantity] = useState(String(suggestedQuantity))
  const dialogRef = useRef(null)
  useEffect(() => { dialogRef.current?.showModal() }, [])

  function submit(event) {
    event.preventDefault()
    const parsedQuantity = Number(quantity)
    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 1 || parsedQuantity > 9999) return
    onSave(product, parsedQuantity)
  }

  return <dialog ref={dialogRef} className="dialog order-dialog" onCancel={onClose} onClick={(event) => { if (event.target === dialogRef.current) onClose() }}>
    <div className="dialog-header"><div><div className="eyebrow">SOLICITUD A DEPÓSITO</div><h2>Agregar a pedidos</h2><p>El producto quedará en la lista de pedidos para preparar.</p></div><button className="icon-button" onClick={onClose} aria-label="Cerrar"><X size={20} /></button></div>
    <div className="detected-code"><PackagePlus size={22} /><div><span>PRODUCTO SELECCIONADO</span><strong>{product.name || 'Producto sin nombre'}</strong><small>Código {product.code}</small></div></div>
    <form onSubmit={submit}>
      <label className="field">Cantidad a pedir<input autoFocus type="number" min="1" max="9999" step="1" required value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label>
      <p className="order-quantity-hint">Sugerida según la diferencia entre cantidad necesaria y stock actual.</p>
      {error && <p className="error-message" role="alert">{error}</p>}
      <div className="dialog-footer"><button type="button" className="secondary-button" onClick={onClose}>Cancelar</button><button className="primary-button" type="submit" disabled={busy}>Enviar a pedidos</button></div>
    </form>
  </dialog>
}
