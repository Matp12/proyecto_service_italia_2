'use client'

import { useEffect, useRef, useState } from 'react'
import { BrowserMultiFormatReader } from '@zxing/browser'
import { BarcodeFormat, DecodeHintType } from '@zxing/library'
import { Camera, ImagePlus, ScanLine, X, ArrowRight } from 'lucide-react'

const formatName = (result) => BarcodeFormat[result.getBarcodeFormat()]?.replaceAll('_', ' ') || 'Código de barras'

export default function Scanner({ onDetected }) {
  const [cameraOpen, setCameraOpen] = useState(false)
  const [error, setError] = useState('')
  const [manual, setManual] = useState('')
  const videoRef = useRef(null)
  const fileRef = useRef(null)

  useEffect(() => {
    if (!cameraOpen) return
    let controls
    let cancelled = false
    const hints = new Map([[DecodeHintType.TRY_HARDER, true]])
    const reader = new BrowserMultiFormatReader(hints)
    reader.decodeFromConstraints({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }, videoRef.current, (result) => {
      if (result && !cancelled) {
        cancelled = true
        controls?.stop()
        setCameraOpen(false)
        setError('')
        onDetected(result.getText(), formatName(result))
      }
    }).then((value) => {
      if (cancelled) { value.stop(); return }
      controls = value
      const track = videoRef.current?.srcObject?.getVideoTracks?.()[0]
      const capabilities = track?.getCapabilities?.()
      if (capabilities?.focusMode?.includes('continuous')) {
        track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {})
      }
    }).catch(() => {
      if (!cancelled) { setCameraOpen(false); setError('No pudimos acceder a la cámara. Revisá los permisos o subí una foto de la etiqueta.') }
    })
    return () => { cancelled = true; controls?.stop() }
  }, [cameraOpen, onDetected])

  async function readImage(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError('')
    const url = URL.createObjectURL(file)
    try {
      const reader = new BrowserMultiFormatReader()
      const result = await reader.decodeFromImageUrl(url)
      onDetected(result.getText(), formatName(result))
    } catch {
      setError('No encontramos un código de barras en esta imagen. Probá con una foto más nítida y bien iluminada.')
    } finally { URL.revokeObjectURL(url) }
  }

  function submitManual(event) {
    event.preventDefault()
    const code = manual.trim()
    if (!code) return
    setError('')
    setManual('')
    onDetected(code, 'Ingresado manualmente')
  }

  return <section className="scanner-panel" aria-labelledby="scanner-title">
    <div className="panel-heading"><div><div className="eyebrow"><span className="live-dot" /> PUNTO DE PARTIDA</div><h2 id="scanner-title">Escanear producto</h2><p>Sumá productos a tu inventario en segundos.</p></div><div className="heading-icon"><ScanLine size={20} /></div></div>
    <div className={`scan-window ${cameraOpen ? 'is-live' : ''}`}>
      {cameraOpen ? <><video ref={videoRef} autoPlay muted playsInline aria-label="Vista de la cámara" /><button className="camera-close" onClick={() => setCameraOpen(false)} aria-label="Cerrar cámara"><X size={19} /></button><div className="live-caption">Apuntá al código de barras</div></> : <><div className="scan-frame"><div className="barcode-art" aria-hidden="true" /></div><span className="scan-caption">LISTO PARA ESCANEAR</span></>}
    </div>
    <div className="scanner-actions"><button className="primary-button" onClick={() => { setError(''); setCameraOpen(true) }} disabled={cameraOpen}><Camera size={18} /> Abrir cámara</button><button className="secondary-button" onClick={() => fileRef.current?.click()}><ImagePlus size={18} /> Subir foto</button><input ref={fileRef} type="file" accept="image/*" className="visually-hidden" onChange={readImage} aria-label="Seleccionar foto de etiqueta" /></div>
    {error && <p className="error-message" role="alert">{error}</p>}
    {cameraOpen && <p className="scanner-hint" role="status">Ubicá todo el código dentro de la imagen, con buena luz. Alejá el celular lentamente hasta que se vea nítido.</p>}
    <div className="manual-divider"><span>O INGRESÁ EL CÓDIGO</span></div>
    <form className="manual-form" onSubmit={submitManual}><label className="visually-hidden" htmlFor="manual-code">Código de barras</label><input id="manual-code" value={manual} onChange={(event) => setManual(event.target.value)} placeholder="Escribí el código de barras" maxLength={200} /><button aria-label="Agregar código" type="submit"><ArrowRight size={18} /></button></form>
    <p className="scanner-hint">El código identifica al producto; podés agregar su nombre y cantidades después.</p>
  </section>
}
