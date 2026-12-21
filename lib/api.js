export class ApiError extends Error {
  constructor(status, message, data) {
    super(message)
    this.status = status
    this.data = data
  }
}

export async function api(path, { method = 'GET', body } = {}) {
  let response
  try {
    response = await fetch(path, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined, cache: 'no-store', credentials: 'same-origin' })
  } catch {
    throw new ApiError(0, 'Sin conexión con el servidor. Reintentando…')
  }
  let data = null
  try { data = await response.json() } catch {}
  if (!response.ok) throw new ApiError(response.status, data?.error || 'No se pudo completar la operación.', data)
  return data
}
