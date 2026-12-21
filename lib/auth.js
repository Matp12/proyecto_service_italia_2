import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { HttpError } from './errors'

export const SESSION_COOKIE = 'si_session'
const MAX_AGE_SECONDS = 60 * 60 * 24 * 30

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: MAX_AGE_SECONDS,
}

export const authConfigured = () => Boolean(process.env.APP_PASSWORD)

function sign(payload) {
  const base = process.env.SESSION_SECRET || process.env.APP_PASSWORD || ''
  const key = createHash('sha256').update(`service-italia:${base}`).digest()
  return createHmac('sha256', key).update(payload).digest('hex')
}

export function checkPassword(candidate) {
  if (!authConfigured()) return false
  const a = createHash('sha256').update(String(candidate ?? '')).digest()
  const b = createHash('sha256').update(process.env.APP_PASSWORD).digest()
  return timingSafeEqual(a, b)
}

export function createSessionToken() {
  const expires = Date.now() + MAX_AGE_SECONDS * 1000
  const payload = `v1.${expires}`
  return `${payload}.${sign(payload)}`
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return false
  const parts = token.split('.')
  if (parts.length !== 3 || parts[0] !== 'v1') return false
  const expires = Number(parts[1])
  if (!Number.isFinite(expires) || expires < Date.now()) return false
  const expected = Buffer.from(sign(`v1.${parts[1]}`))
  const received = Buffer.from(parts[2])
  return expected.length === received.length && timingSafeEqual(expected, received)
}

// En producción exige APP_PASSWORD; en desarrollo local sin contraseña la API queda abierta.
export function requireSession(request) {
  if (!authConfigured()) {
    if (process.env.NODE_ENV === 'production') throw new HttpError(503, 'Falta configurar la variable APP_PASSWORD en Vercel.')
    return
  }
  if (!verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value)) throw new HttpError(401, 'Iniciá sesión para continuar.')
}
