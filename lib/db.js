import pg from 'pg'
import { HttpError } from './errors'

const SCHEMA = `
create table if not exists products (
  id uuid primary key,
  code text not null unique,
  format text not null default '',
  name text not null default '',
  priority text not null default 'Media',
  approximate text not null default '',
  needed text not null default '',
  current_qty text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists batches (
  id uuid primary key,
  status text not null default 'armado',
  created_at timestamptz not null default now(),
  ready_at timestamptz
);
create table if not exists orders (
  id uuid primary key,
  product_id uuid,
  name text not null default '',
  code text not null,
  quantity integer not null check (quantity between 1 and 9999),
  status text not null default 'pedido',
  batch_id uuid references batches(id),
  requested_at timestamptz not null default now()
);
alter table batches add column if not exists retired_at timestamptz;
alter table batches add column if not exists discarded_at timestamptz;
alter table batches add column if not exists merged_into uuid;
alter table orders add column if not exists discarded_at timestamptz;
alter table products add column if not exists restock boolean not null default false;
alter table orders add column if not exists retired_at timestamptz;
create index if not exists orders_status_idx on orders (status);
do $$ begin
  create unique index if not exists orders_one_active_per_product on orders (product_id)
    where product_id is not null and status in ('pedido','armado','listo');
exception when unique_violation then null;
end $$;
create index if not exists orders_batch_idx on orders (batch_id);
`

const g = globalThis

function getPool() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL
  if (!url) throw new HttpError(503, 'Falta configurar la base de datos: no existe la variable DATABASE_URL.')
  if (!g.__siPool) g.__siPool = new pg.Pool({ connectionString: url, max: 3, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 8_000 })
  return g.__siPool
}

async function initSchema(pool) {
  const client = await pool.connect()
  try {
    await client.query('begin')
    await client.query('select pg_advisory_xact_lock(727001)')
    await client.query(SCHEMA)
    await client.query('commit')
  } catch (error) {
    await client.query('rollback').catch(() => {})
    throw error
  } finally {
    client.release()
  }
}

export async function db() {
  const pool = getPool()
  if (!g.__siSchema) g.__siSchema = initSchema(pool).catch((error) => { g.__siSchema = null; throw error })
  await g.__siSchema
  return pool
}

export async function tx(fn, { readOnly = false } = {}) {
  const pool = await db()
  const client = await pool.connect()
  try {
    await client.query(readOnly ? 'begin isolation level repeatable read read only' : 'begin')
    const result = await fn(client)
    await client.query('commit')
    return result
  } catch (error) {
    await client.query('rollback').catch(() => {})
    throw error
  } finally {
    client.release()
  }
}

export const toProduct = (r) => ({ id: r.id, code: r.code, format: r.format, name: r.name, priority: r.priority, approximate: r.approximate, needed: r.needed, current: r.current_qty, restock: r.restock, createdAt: r.created_at, updatedAt: r.updated_at })
export const toOrder = (r) => ({ id: r.id, productId: r.product_id, name: r.name, code: r.code, quantity: r.quantity, status: r.status, batchId: r.batch_id, requestedAt: r.requested_at, retiredAt: r.retired_at })
export const toBatch = (r) => ({ id: r.id, status: r.status, orderIds: r.order_ids || [], createdAt: r.created_at, readyAt: r.ready_at, retiredAt: r.retired_at })

export const BATCH_SELECT = `
  select b.*, coalesce(array_agg(o.id order by o.requested_at desc) filter (where o.id is not null), '{}') as order_ids
  from batches b left join orders o on o.batch_id = b.id and o.status <> 'descartado'`
