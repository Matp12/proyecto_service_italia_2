'use client'

import { useState } from 'react'
import { Lock } from 'lucide-react'
import { api } from '@/lib/api'

export default function LoginGate({ onSuccess }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api('/api/session', { method: 'POST', body: { password } })
      onSuccess()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return <main className="login-screen">
    <form className="login-card" onSubmit={submit}>
      <div className="brand-mark" aria-hidden="true"><Lock size={20} /></div>
      <div className="eyebrow">SERVICE ITALIA</div>
      <h1>Ingresá para continuar</h1>
      <p>Usá la contraseña compartida del equipo para acceder al inventario y a los pedidos.</p>
      <label className="field">Contraseña<input type="password" autoFocus autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
      {error && <p className="error-message" role="alert">{error}</p>}
      <div className="dialog-footer"><button className="primary-button" type="submit" disabled={busy || !password}>{busy ? 'Verificando…' : 'Ingresar'}</button></div>
    </form>
  </main>
}
