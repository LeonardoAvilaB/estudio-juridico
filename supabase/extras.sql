-- ============================================================================
-- Sección "Extras": ganancias extra y deudores por trabajos externos
--
-- Correr en el SQL Editor de Supabase. Es idempotente: se puede correr de nuevo
-- sin perder datos. Va aparte de rls.sql porque crea tablas nuevas.
--
--   ingresos_extra  ganancias que no vienen de un cliente (nota, monto, fecha,
--                   Efectivo o QR)
--   deudores        abogados o personas que le deben al estudio por un trabajo
--                   externo; no cuentan para el límite de clientes del plan
--   abonos_deudor   lo que va pagando cada deudor
--
-- El estado "Pagado" de un deudor no se guarda: la app lo calcula cuando la
-- suma de sus abonos llega al monto adeudado.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Tablas
-- ---------------------------------------------------------------------------
create table if not exists public.ingresos_extra (
  id          uuid primary key default gen_random_uuid(),
  abogado_id  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nota        text,
  monto       numeric(12, 2) not null check (monto > 0),
  fecha       date not null default current_date,
  tipo_pago   text not null default 'Efectivo' check (tipo_pago in ('Efectivo', 'QR')),
  created_at  timestamptz not null default now()
);

create table if not exists public.deudores (
  id              uuid primary key default gen_random_uuid(),
  abogado_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nombre          text not null check (length(trim(nombre)) > 0),
  telefono        text,
  descripcion     text,
  monto_total     numeric(12, 2) not null check (monto_total >= 0),
  fecha_registro  date not null default current_date,
  created_at      timestamptz not null default now()
);

create table if not exists public.abonos_deudor (
  id          uuid primary key default gen_random_uuid(),
  deudor_id   uuid not null references public.deudores(id) on delete cascade,
  monto       numeric(12, 2) not null check (monto > 0),
  fecha_pago  date not null default current_date,
  tipo_pago   text not null default 'Efectivo' check (tipo_pago in ('Efectivo', 'QR')),
  notas       text,
  created_at  timestamptz not null default now()
);

create index if not exists ingresos_extra_abogado_fecha on public.ingresos_extra (abogado_id, fecha desc);
create index if not exists deudores_abogado on public.deudores (abogado_id);
create index if not exists abonos_deudor_deudor_fecha on public.abonos_deudor (deudor_id, fecha_pago desc);

-- ---------------------------------------------------------------------------
-- 2. Row Level Security: cada abogado ve solo lo suyo
-- ---------------------------------------------------------------------------
alter table public.ingresos_extra enable row level security;
alter table public.deudores       enable row level security;
alter table public.abonos_deudor  enable row level security;

drop policy if exists "extras propios"   on public.ingresos_extra;
drop policy if exists "deudores propios" on public.deudores;
drop policy if exists "abonos propios"   on public.abonos_deudor;

create policy "extras propios"
  on public.ingresos_extra for all
  using (abogado_id = auth.uid())
  with check (abogado_id = auth.uid());

create policy "deudores propios"
  on public.deudores for all
  using (abogado_id = auth.uid())
  with check (abogado_id = auth.uid());

-- Los abonos cuelgan del deudor, así que heredan su dueño (igual que pagos y
-- notas con es_cliente_propio en rls.sql).
create or replace function public.es_deudor_propio(id_deudor uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.deudores d
    where d.id = id_deudor and d.abogado_id = auth.uid()
  );
$$;

create policy "abonos propios"
  on public.abonos_deudor for all
  using (public.es_deudor_propio(deudor_id))
  with check (public.es_deudor_propio(deudor_id));
