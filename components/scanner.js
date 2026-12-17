'use client'

import { useEffect, useRef, useState } from 'react'
import { Camera, ImagePlus, ScanLine, X, ArrowRight } from 'lucide-react'

let code39ReaderPromise
function loadCode39Reader() {
  if (!code39ReaderPromise) {
    code39ReaderPromise = import('zxing-wasm/reader').then((reader) => {
      reader.prepareZXingModule({ overrides: { locateFile: () => '/zxing_reader.wasm' } })
      return reader
    }).catch((error) => { code39ReaderPromise = undefined; throw error })
  }
  return code39ReaderPromise
}

async function readCode39(image, thorough = true) {
  const { readBarcodes } = await loadCode39Reader()
  const binarizers = thorough ? ['LocalAverage', 'GlobalHistogram', 'FixedThreshold'] : ['LocalAverage']
  for (const binarizer of binarizers) {
    const [result] = await readBarcodes(image, {
      formats: ['Code39'],
      tryHarder: true,
      tryRotate: true,
      tryInvert: true,
      tryDownscale: true,
      maxNumberOfSymbols: 1,
      binarizer,
    })
    if (result?.isValid && result.text) return result
  }
  return null
}

function createEnhancedImageData(bitmap, cropToBarcode = false, rotation = 0) {
  const sourceY = cropToBarcode ? Math.floor(bitmap.height * 0.55) : 0
  const sourceHeight = bitmap.height - sourceY
  const maxWidth = 2200
  const scale = Math.min(1, maxWidth / bitmap.width)
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(sourceHeight * scale))
  const radians = rotation * Math.PI / 180
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width * Math.abs(Math.cos(radians)) + height * Math.abs(Math.sin(radians)))
  canvas.height = Math.ceil(height * Math.abs(Math.cos(radians)) + width * Math.abs(Math.sin(radians)))
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return null
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.translate(canvas.width / 2, canvas.height / 2)
  context.rotate(radians)
  context.drawImage(bitmap, 0, sourceY, bitmap.width, sourceHeight, -width / 2, -height / 2, width, height)
  context.setTransform(1, 0, 0, 1, 0, 0)
  const imageData = context.getImageData(0, 0, canvas.width, canvas.height)
  const { width: imageWidth, height: imageHeight } = imageData
  const histogram = new Uint32Array(256)
  const luminance = new Uint8Array(imageWidth * imageHeight)
  for (let index = 0; index < luminance.length; index += 1) {
    const pixel = index * 4
    const value = Math.round(imageData.data[pixel] * 0.299 + imageData.data[pixel + 1] * 0.587 + imageData.data[pixel + 2] * 0.114)
    luminance[index] = value
    histogram[value] += 1
  }
  const percentile = (target) => {
    let accumulated = 0
    for (let value = 0; value < histogram.length; value += 1) {
      accumulated += histogram[value]
      if (accumulated >= target) return value
    }
    return 255
  }
  const low = percentile(luminance.length * 0.03)
  const high = percentile(luminance.length * 0.97)
  const range = Math.max(1, high - low)
  for (let index = 0; index < luminance.length; index += 1) {
    const value = Math.max(0, Math.min(255, Math.round((luminance[index] - low) * 255 / range)))
    const pixel = index * 4
    imageData.data[pixel] = value
    imageData.data[pixel + 1] = value
    imageData.data[pixel + 2] = value
    imageData.data[pixel + 3] = 255
  }
  return imageData
}

async function readLabelCode39(file) {
  const direct = await readCode39(file)
  if (direct) return direct
  const bitmap = await createImageBitmap(file)
  try {
    const candidates = [
      [false, 0], [false, -8], [false, 8],
      [true, 0],
    ]
    for (const [cropToBarcode, rotation] of candidates) {
      const enhanced = createEnhancedImageData(bitmap, cropToBarcode, rotation)
      if (!enhanced) continue
      const result = await readCode39(enhanced)
      if (result) return result
    }
    return null
  } finally {
    bitmap.close()
  }
}

export default function Scanner({ onDetected }) {
  const [cameraOpen, setCameraOpen] = useState(false)
  const [error, setError] = useState('')
  const [manual, setManual] = useState('')
  const videoRef = useRef(null)
  const fileRef = useRef(null)

  useEffect(() => {
    if (!cameraOpen) return
    let stream
    let cancelled = false
    let timer
    const finish = (text) => {
      if (cancelled) return
      cancelled = true
      clearTimeout(timer)
      stream?.getTracks().forEach((track) => track.stop())
      setCameraOpen(false)
      setError('')
      onDetected(text, 'Code 39')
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
            const result = await readCode39(context.getImageData(0, 0, canvas.width, canvas.height), false)
            if (result) { finish(result.text); return }
          } catch {
            if (!cancelled) timer = setTimeout(scanFrame, 800)
            return
          }
        }
      }
      if (!cancelled) timer = setTimeout(scanFrame, 800)
    }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }).then((mediaStream) => {
      if (cancelled) { mediaStream.getTracks().forEach((track) => track.stop()); return }
      stream = mediaStream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        const track = stream.getVideoTracks()[0]
        const capabilities = track?.getCapabilities?.()
        if (capabilities?.focusMode?.includes('continuous')) {
          track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {})
        }
        scanFrame()
      }
    }).catch(() => {
      if (!cancelled) { setCameraOpen(false); setError('No pudimos acceder a la cámara. Revisá los permisos o subí una foto de la etiqueta.') }
    })
    return () => { cancelled = true; clearTimeout(timer); stream?.getTracks().forEach((track) => track.stop()) }
  }, [cameraOpen, onDetected])

  async function readImage(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError('')
    try {
      if (!file.type.startsWith('image/')) throw new Error('invalid-image')
      if (file.size > 15 * 1024 * 1024) throw new Error('large-image')
      const result = await readLabelCode39(file)
      if (result) onDetected(result.text, 'Code 39')
      else setError('No encontramos el código Code 39. Probá otra foto con la etiqueta completa, aunque tenga sombras o esté inclinada.')
    } catch (readError) {
      setError(readError.message === 'large-image' ? 'La imagen supera 15 MB. Elegí una foto más liviana.' : 'No pudimos procesar la imagen. Probá otra foto o ingresá el código manualmente.')
    }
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
