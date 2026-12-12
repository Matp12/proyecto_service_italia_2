'use client'

import { useEffect, useRef, useState } from 'react'
import { BrowserMultiFormatReader } from '@zxing/browser'
import { BarcodeFormat, DecodeHintType } from '@zxing/library'
import { Camera, ImagePlus, ScanLine, X, ArrowRight } from 'lucide-react'

const formatName = (result) => BarcodeFormat[result.getBarcodeFormat()]?.replaceAll('_', ' ') || 'Código de barras'

let robustReaderPromise
function loadRobustReader() {
  if (!robustReaderPromise) {
    robustReaderPromise = import('zxing-wasm/reader').then((reader) => {
      reader.prepareZXingModule({ overrides: { locateFile: () => '/zxing_reader.wasm' } })
      return reader
    }).catch((error) => { robustReaderPromise = undefined; throw error })
  }
  return robustReaderPromise
}

async function readRobustBarcode(image) {
  const { readBarcodes } = await loadRobustReader()
  const results = await readBarcodes(image, { tryHarder: true, maxNumberOfSymbols: 1 })
  return results.find((result) => result.isValid && result.text) || null
}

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
    let timer
    const hints = new Map([[DecodeHintType.TRY_HARDER, true]])
    const reader = new BrowserMultiFormatReader(hints)
    const finish = (text, format) => {
      if (cancelled) return
      cancelled = true
      clearTimeout(timer)
      controls?.stop()
      setCameraOpen(false)
      setError('')
      onDetected(text, format)
    }
    const scanFrame = async () => {
      if (cancelled) return
      const video = videoRef.current
      if (video?.videoWidth && video.videoHeight) {
        const canvas = document.createElement('canvas')
        canvas.width = video.videoWidth
        canvas.height = video.videoHeight
        const context = canvas.getContext('2d', { willReadFrequently: true })
        if (context) {
          context.drawImage(video, 0, 0)
          try {
            const result = await readRobustBarcode(context.getImageData(0, 0, canvas.width, canvas.height))
            if (result) { finish(result.text, result.format); return }
          } catch {
            return
          }
        }
      }
      if (!cancelled) timer = setTimeout(scanFrame, 800)
    }
    reader.decodeFromConstraints({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }, videoRef.current, (result) => {
      if (result) finish(result.getText(), formatName(result))
    }).then((value) => {
      if (cancelled) { value.stop(); return }
      controls = value
      const track = videoRef.current?.srcObject?.getVideoTracks?.()[0]
      const capabilities = track?.getCapabilities?.()
      if (capabilities?.focusMode?.includes('continuous')) {
        track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {})
      }
      scanFrame()
    }).catch(() => {
      if (!cancelled) { setCameraOpen(false); setError('No pudimos acceder a la cámara. Revisá los permisos o subí una foto de la etiqueta.') }
    })
    return () => { cancelled = true; clearTimeout(timer); controls?.stop() }
  }, [cameraOpen, onDetected])

  async function readImage(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError('')
    const url = URL.createObjectURL(file)
    try {
      const hints = new Map([[DecodeHintType.TRY_HARDER, true]])
      const reader = new BrowserMultiFormatReader(hints)
      const result = await reader.decodeFromImageUrl(url)
      onDetected(result.getText(), formatName(result))
    } catch {
      try {
        const result = await readRobustBarcode(file)
        if (result) onDetected(result.text, result.format)
        else setError('No encontramos un código de barras en esta imagen. Probá con una foto más nítida y bien iluminada.')
      } catch {
        setError('No pudimos procesar la imagen. Probá otra foto o ingresá el código manualmente.')
      }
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
    <div className="panel-heading"><div><h2 id="scanner-title">Escanear producto</h2></div><div className="heading-icon"><ScanLine size={20} /></div></div>
    <div className={`scan-window ${cameraOpen ? 'is-live' : ''}`}>
      {cameraOpen ? <><video ref={videoRef} autoPlay muted playsInline aria-label="Vista de la cámara" /><button className="camera-close" onClick={() => setCameraOpen(false)} aria-label="Cerrar cámara"><X size={19} /></button><div className="live-caption">Apuntá al código de barras</div></> : <><div className="scan-frame"><div className="barcode-art" aria-hidden="true" /></div><span className="scan-caption">LISTO PARA ESCANEAR</span></>}
    </div>
    <div className="scanner-actions"><button className="primary-button" onClick={() => { setError(''); setCameraOpen(true) }} disabled={cameraOpen}><Camera size={18} /> Abrir cámara</button><button className="secondary-button" onClick={() => fileRef.current?.click()}><ImagePlus size={18} /> Subir foto</button><input ref={fileRef} type="file" accept="image/*" className="visually-hidden" onChange={readImage} aria-label="Seleccionar foto de etiqueta" /></div>
    {error && <p className="error-message" role="alert">{error}</p>}
    {cameraOpen && <p className="scanner-hint" role="status">Ubicá todo el código dentro de la imagen, con buena luz. Alejá el celular lentamente hasta que se vea nítido.</p>}
    <div className="manual-divider"><span>O INGRESÁ EL CÓDIGO</span></div>
    <form className="manual-form" onSubmit={submitManual}><label className="visually-hidden" htmlFor="manual-code">Código de barras</label><input id="manual-code" value={manual} onChange={(event) => setManual(event.target.value)} placeholder="Escribí el código de barras" maxLength={200} /><button aria-label="Agregar código" type="submit"><ArrowRight size={18} /></button></form>
  </section>
}
