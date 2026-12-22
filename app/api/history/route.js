import { db } from '@/lib/db'
import { HttpError } from '@/lib/errors'
import { route, json } from '@/lib/server'

const TZ = 'America/Argentina/Buenos_Aires'
const DATE = /^\d{4}-\d{2}-\d{2}$/
const CURSOR = /^(\d{4}-\d{2}-\d{2}T[\d:.]+Z)\|([0-9a-f-]{36})$/i

const dateParam = (value, label) => {
  if (!value) return null
  if (!DATE.test(value) || Number.isNaN(Date.parse(value))) throw new HttpError(400, `La fecha "${label}" no es válida.`)
  return value
}

// Tandas ya retiradas, de la más reciente a la más antigua. Paginado por cursor (retired_at + id).
export const GET = route(async (request) => {
  const params = request.nextUrl.searchParams
  const q = (params.get('q') || '').trim().slice(0, 100)
  const from = dateParam(params.get('from'), 'desde')
  const to = dateParam(params.get('to'), 'hasta')
  const limit = Math.min(Math.max(Number(params.get('limit')) || 20, 1), 50)
  const rawCursor = params.get('cursor')
  const cursor = rawCursor ? CURSOR.exec(rawCursor) : null
  if (rawCursor && !cursor) throw new HttpError(400, 'El cursor de paginación no es válido.')
  const pattern = q ? `%${q.replace(/[\\%_]/g, '\\$&')}%` : null

  const pool = await db()
  const result = await pool.query(
    `select b.id, b.created_at, b.ready_at, b.retired_at,
            to_char(b.retired_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as cursor_at,
            coalesce(json_agg(json_build_object('id', o.id, 'name', o.name, 'code', o.code, 'quantity', o.quantity, 'requestedAt', o.requested_at)
                              order by o.requested_at desc) filter (where o.id is not null), '[]') as orders
       from batches b left join orders o on o.batch_id = b.id and o.status <> 'descartado'
      where b.status = 'retirado'
        and ($1::text is null or exists (select 1 from orders x where x.batch_id = b.id and (x.name ilike $1 or x.code ilike $1)))
        and ($2::date is null or (b.retired_at at time zone '${TZ}')::date >= $2::date)
        and ($3::date is null or (b.retired_at at time zone '${TZ}')::date <= $3::date)
        and ($4::timestamptz is null or (b.retired_at, b.id) < ($4::timestamptz, $5::uuid))
      group by b.id
      order by b.retired_at desc, b.id desc
      limit $6`,
    [pattern, from, to, cursor?.[1] ?? null, cursor?.[2] ?? null, limit + 1],
  )

  const rows = result.rows.slice(0, limit)
  const last = rows[rows.length - 1]
  return json({
    batches: rows.map((r) => ({ id: r.id, createdAt: r.created_at, readyAt: r.ready_at, retiredAt: r.retired_at, orders: r.orders })),
    nextCursor: result.rows.length > limit && last ? `${last.cursor_at}|${last.id}` : null,
  })
})
