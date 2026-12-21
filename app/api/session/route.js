import { NextResponse } from 'next/server'
import { SESSION_COOKIE, authConfigured, checkPassword, createSessionToken, sessionCookieOptions, verifySessionToken } from '@/lib/auth'
import { readJson } from '@/lib/validate'
import { route, json } from '@/lib/server'

export const GET = route(async (request) => {
  if (!authConfigured()) return json({ authenticated: process.env.NODE_ENV !== 'production', configured: false })
  return json({ authenticated: verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value), configured: true })
}, { auth: false })

export const POST = route(async (request) => {
  if (!authConfigured()) return json({ error: 'Falta configurar la variable APP_PASSWORD en Vercel.' }, 503)
  const body = await readJson(request, 10_000)
  if (!checkPassword(body?.password)) {
    await new Promise((resolve) => setTimeout(resolve, 700))
    return json({ error: 'Contraseña incorrecta.' }, 401)
  }
  const response = NextResponse.json({ authenticated: true }, { headers: { 'Cache-Control': 'no-store' } })
  response.cookies.set(SESSION_COOKIE, createSessionToken(), sessionCookieOptions)
  return response
}, { auth: false })

export const DELETE = route(async () => {
  const response = NextResponse.json({ authenticated: false }, { headers: { 'Cache-Control': 'no-store' } })
  response.cookies.set(SESSION_COOKIE, '', { ...sessionCookieOptions, maxAge: 0 })
  return response
}, { auth: false })
