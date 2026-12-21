import { HttpError } from './errors'
import { PRIORITIES } from './constants'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isUuid = (value) => typeof value === 'string' && UUID.test(value)

export function requireUuid(value, label = 'id') {
  if (!isUuid(value)) throw new HttpError(400, `El ${label} no es válido.`)
  return value
}

function text(value, max, label, { required = false } = {}) {
  const clean = String(value ?? '').trim()
  if (required && !clean) throw new HttpError(400, `Falta ${label}.`)
  if (clean.length > max) throw new HttpError(400, `${label} es demasiado largo (máximo ${max} caracteres).`)
  return clean
}

function count(value, label) {
  if (value === '' || value == null) return ''
  const n = Number(value)
  if (!Number.isInteger(n) || n < 0 || n > 9_999_999) throw new HttpError(400, `${label} debe ser un número entero mayor o igual a 0.`)
  return String(n)
}

export function cleanProduct(input, { requireCode = false } = {}) {
  if (!input || typeof input !== 'object') throw new HttpError(400, 'Datos de producto inválidos.')
  const priority = input.priority ?? 'Media'
  if (!PRIORITIES.includes(priority)) throw new HttpError(400, 'La prioridad no es válida.')
  return {
    code: text(input.code, 100, 'el código', { required: requireCode }),
    format: text(input.format, 60, 'el formato'),
    name: text(input.name, 120, 'el nombre'),
    priority,
    approximate: text(input.approximate, 20, 'la cantidad aproximada'),
    needed: count(input.needed, 'La cantidad necesaria'),
    current: count(input.current, 'La cantidad actual'),
  }
}

export function cleanQuantity(value) {
  const n = Number(value)
  if (!Number.isInteger(n) || n < 1 || n > 9999) throw new HttpError(400, 'La cantidad debe ser un entero entre 1 y 9999.')
  return n
}

export async function readJson(request, maxBytes = 2_000_000) {
  const length = Number(request.headers.get('content-length') || 0)
  if (length > maxBytes) throw new HttpError(413, 'La solicitud es demasiado grande.')
  try { return await request.json() } catch { throw new HttpError(400, 'El cuerpo de la solicitud no es JSON válido.') }
}
