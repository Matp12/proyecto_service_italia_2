import { NextResponse } from 'next/server'
import { HttpError } from './errors'
import { requireSession } from './auth'

export function json(data, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
}

export function route(handler, { auth = true } = {}) {
  return async (request, context) => {
    try {
      if (auth) requireSession(request)
      return await handler(request, context)
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message, ...error.extra }, error.status)
      if (error?.code === '23505' && String(error.constraint || '').includes('orders_one_active')) return json({ error: 'Ese producto ya tiene un pedido activo en depósito.' }, 409)
      console.error(error)
      return json({ error: 'Error interno del servidor.' }, 500)
    }
  }
}
