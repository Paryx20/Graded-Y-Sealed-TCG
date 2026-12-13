create extension if not exists pgcrypto with schema extensions;
create extension if not exists supabase_vault;

create schema if not exists seguridad;
revoke all on schema seguridad from public, anon, authenticated;

create table if not exists seguridad.roles (
  codigo       varchar(30) primary key,
  nombre       varchar(40) not null,
  descripcion  text not null,
  es_empleado  boolean not null,
  horas_sesion integer not null check (horas_sesion > 0),
  orden        smallint not null
);

create table if not exists seguridad.permisos (
  codigo      varchar(40) primary key,
  descripcion text not null
);

create table if not exists seguridad.rol_permisos (
  rol     varchar(30) not null references seguridad.roles (codigo) on delete cascade,
  permiso varchar(40) not null references seguridad.permisos (codigo) on delete cascade,
  primary key (rol, permiso)
);

create table if not exists seguridad.intentos (
  clave           text primary key,
  fallos          smallint not null default 0,
  ultimo_fallo    timestamptz not null default now(),
  bloqueado_hasta timestamptz
);

create table if not exists seguridad.auditoria (
  auditoria_id bigserial primary key,
  ocurrido_en  timestamptz not null default clock_timestamp(),
  actor_id     uuid,
  actor_rol    varchar(30),
  accion       varchar(40) not null,
  objetivo     text,
  detalle      jsonb not null default '{}'::jsonb
);
create index if not exists auditoria_fecha_idx on seguridad.auditoria (ocurrido_en desc);
create index if not exists auditoria_objetivo_idx on seguridad.auditoria (objetivo);

alter table seguridad.roles enable row level security;
alter table seguridad.permisos enable row level security;
alter table seguridad.rol_permisos enable row level security;
alter table seguridad.intentos enable row level security;
alter table seguridad.auditoria enable row level security;

insert into seguridad.roles (codigo, nombre, descripcion, es_empleado, horas_sesion, orden) values
  ('ADMIN_PRINCIPAL', 'Dueño', 'Dueño de la tienda: todo el panel, los usuarios, los roles y el registro de auditoría.', true, 8, 1),
  ('ADMIN', 'Gerente', 'Gerente: inventario, precios, pedidos y reportes. Ve los datos del cliente enmascarados.', true, 8, 2),
  ('VENTAS', 'Ventas', 'Ventas y atención: gestiona los pedidos y abre los datos de entrega de cada pedido (queda registrado).', true, 8, 3),
  ('BODEGA', 'Bodega', 'Bodega: ve el inventario, registra la mercadería que llega y sigue las reposiciones.', true, 8, 4),
  ('CLIENTE_REGISTRADO', 'Cliente', 'Compra en la tienda y administra sus propios datos.', false, 720, 5)
on conflict (codigo) do update
  set nombre = excluded.nombre, descripcion = excluded.descripcion, es_empleado = excluded.es_empleado,
      horas_sesion = excluded.horas_sesion, orden = excluded.orden;

insert into seguridad.permisos (codigo, descripcion) values
  ('INVENTARIO_VER', 'Ver el inventario, las expansiones y los movimientos de stock'),
  ('INVENTARIO_EDITAR', 'Crear, editar, ocultar y eliminar productos; cambiar precios y stock mínimo'),
  ('STOCK_INGRESAR', 'Registrar ingresos de mercadería y ver las reposiciones'),
  ('PEDIDOS_GESTIONAR', 'Ver los pedidos, avanzarlos y cancelarlos'),
  ('DATOS_CLIENTE_VER', 'Abrir los datos de entrega de un pedido (nombre, teléfono, dirección)'),
  ('REPORTES_VER', 'Ver los reportes del Data Warehouse y el estado de la base'),
  ('USUARIOS_ADMINISTRAR', 'Ver las cuentas y asignar roles'),
  ('AUDITORIA_VER', 'Ver el registro de auditoría')
on conflict (codigo) do update set descripcion = excluded.descripcion;

delete from seguridad.rol_permisos;
insert into seguridad.rol_permisos (rol, permiso)
select 'ADMIN_PRINCIPAL', codigo from seguridad.permisos
union all
select 'ADMIN', unnest(array['INVENTARIO_VER', 'INVENTARIO_EDITAR', 'STOCK_INGRESAR', 'PEDIDOS_GESTIONAR', 'REPORTES_VER'])
union all
select 'VENTAS', unnest(array['INVENTARIO_VER', 'PEDIDOS_GESTIONAR', 'DATOS_CLIENTE_VER'])
union all
select 'BODEGA', unnest(array['INVENTARIO_VER', 'STOCK_INGRESAR']);

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'clave_datos_clientes') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'base64'), 'clave_datos_clientes',
                                'Clave AES-256 de los datos personales de los clientes');
  end if;
end $$;

create or replace function seguridad._clave()
returns text language sql stable security definer set search_path = '' as $$
  select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'clave_datos_clientes';
$$;

create or replace function seguridad.cifrar(p_texto text)
returns bytea language sql volatile security definer set search_path = '' as $$
  select case when nullif(trim(coalesce(p_texto, '')), '') is null then null
              else extensions.pgp_sym_encrypt(trim(p_texto), seguridad._clave(), 'cipher-algo=aes256') end;
$$;

create or replace function seguridad.descifrar(p_dato bytea)
returns text language sql stable security definer set search_path = '' as $$
  select case when p_dato is null then null else extensions.pgp_sym_decrypt(p_dato, seguridad._clave()) end;
$$;

create or replace function seguridad.huella(p_texto text)
returns text language sql stable security definer set search_path = '' as $$
  select encode(extensions.hmac(lower(trim(coalesce(p_texto, ''))), seguridad._clave(), 'sha256'), 'hex');
$$;

create or replace function seguridad.hash_token(p_token uuid)
returns text language sql immutable set search_path = '' as $$
  select encode(extensions.digest(p_token::text, 'sha256'), 'hex');
$$;

create or replace function seguridad.enmascarar_email(p_email text)
returns text language sql immutable set search_path = '' as $$
  select case when p_email is null or position('@' in p_email) = 0 then p_email
              else left(split_part(p_email, '@', 1), 2) || '***@' || split_part(p_email, '@', 2) end;
$$;

create or replace function seguridad.enmascarar_cedula(p_cedula text)
returns text language sql immutable set search_path = '' as $$
  select case when p_cedula is null or length(p_cedula) < 5 then p_cedula
              else left(p_cedula, 2) || repeat('*', length(p_cedula) - 4) || right(p_cedula, 2) end;
$$;

create or replace function seguridad.enmascarar_nombre(p_nombre text)
returns text language sql immutable set search_path = '' as $$
  select case when p_nombre is null then null
              when split_part(trim(p_nombre), ' ', 2) = '' then split_part(trim(p_nombre), ' ', 1)
              else split_part(trim(p_nombre), ' ', 1) || ' ' || left(split_part(trim(p_nombre), ' ', 2), 1) || '.' end;
$$;

create or replace function seguridad.revisar_bloqueo(p_clave text)
returns void language plpgsql stable set search_path = '' as $$
begin
  if exists (select 1 from seguridad.intentos i where i.clave = p_clave and i.bloqueado_hasta > now()) then
    raise exception 'CUENTA_BLOQUEADA';
  end if;
end $$;

create or replace function seguridad.registrar_fallo(p_clave text, p_maximo integer default 5)
returns boolean language plpgsql set search_path = '' as $$
declare v_fallos integer;
begin
  insert into seguridad.intentos as i (clave, fallos, ultimo_fallo)
  values (p_clave, 1, now())
  on conflict (clave) do update
     set fallos = case when i.ultimo_fallo < now() - interval '15 minutes' then 1 else i.fallos + 1 end,
         ultimo_fallo = now()
  returning fallos into v_fallos;
  if v_fallos >= p_maximo then
    update seguridad.intentos set fallos = 0, bloqueado_hasta = now() + interval '15 minutes' where clave = p_clave;
    return true;
  end if;
  return false;
end $$;

create or replace function seguridad.limpiar_intentos(p_clave text)
returns void language sql set search_path = '' as $$
  delete from seguridad.intentos where clave = p_clave;
$$;

create or replace function seguridad.auditar(
  p_actor_id uuid, p_actor_rol text, p_accion text, p_objetivo text, p_detalle jsonb default '{}'::jsonb)
returns void language sql set search_path = '' as $$
  insert into seguridad.auditoria (actor_id, actor_rol, accion, objetivo, detalle)
  values (p_actor_id, p_actor_rol, p_accion, p_objetivo, coalesce(p_detalle, '{}'::jsonb));
$$;

create or replace function seguridad._auditoria_inmutable()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'AUDITORIA_INMUTABLE';
end $$;

drop trigger if exists auditoria_inmutable on seguridad.auditoria;
create trigger auditoria_inmutable before update or delete on seguridad.auditoria
  for each row execute function seguridad._auditoria_inmutable();
drop trigger if exists auditoria_sin_vaciar on seguridad.auditoria;
create trigger auditoria_sin_vaciar before truncate on seguridad.auditoria
  for each statement execute function seguridad._auditoria_inmutable();

alter table public.usuarios drop constraint if exists usuarios_rol_check;
alter table public.usuarios
  add constraint usuarios_rol_check check (rol in ('CLIENTE_REGISTRADO', 'ADMIN', 'ADMIN_PRINCIPAL', 'BODEGA', 'VENTAS'));

create or replace function public._sesion(p_token uuid)
returns public.usuarios language plpgsql stable security definer set search_path = '' as $$
declare u public.usuarios;
begin
  if p_token is null then return u; end if;
  select * into u from public.usuarios
   where token_hash = seguridad.hash_token(p_token)
     and sesion_expira_en > now()
     and eliminado_en is null;
  return u;
end $$;

create or replace function public._abrir_sesion(p_usuario uuid)
returns uuid language plpgsql set search_path = '' as $$
declare v_token uuid := gen_random_uuid();
begin
  update public.usuarios u
     set token_hash = seguridad.hash_token(v_token),
         ultimo_acceso = now(),
         sesion_expira_en = now() + make_interval(hours => coalesce(
           (select r.horas_sesion from seguridad.roles r where r.codigo = u.rol), 8))
   where u.usuario_id = p_usuario;
  return v_token;
end $$;

create or replace function public._tiene_permiso(p_rol text, p_permiso text)
returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from seguridad.rol_permisos rp where rp.rol = p_rol and rp.permiso = p_permiso);
$$;

create or replace function public._permisos_de(p_rol text)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(rp.permiso order by rp.permiso), '[]'::jsonb)
    from seguridad.rol_permisos rp where rp.rol = p_rol;
$$;

drop function if exists public._exigir_admin(uuid);
drop function if exists public._exigir_admin_principal(uuid);

create or replace function public._exigir_permiso(p_token uuid, p_permiso text, p_error text default 'SIN_PERMISO')
returns public.usuarios language plpgsql stable security definer set search_path = '' as $$
declare u public.usuarios;
begin
  u := public._sesion(p_token);
  if u.usuario_id is null
     or not exists (select 1 from seguridad.roles r where r.codigo = u.rol and r.es_empleado) then
    raise exception '%', case when p_error = 'SIN_PERMISO' then 'NO_AUTORIZADO' else p_error end;
  end if;
  if not public._tiene_permiso(u.rol, p_permiso) then raise exception '%', p_error; end if;
  return u;
end $$;

create or replace function public._datos_comprador(p_orden jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'buyerName', p_orden->'buyerName', 'buyerId', p_orden->'buyerId', 'buyerEmail', p_orden->'buyerEmail',
    'buyerPhone', p_orden->'buyerPhone', 'shippingAddress', p_orden->'shippingAddress',
    'shippingStreet', p_orden->'shippingStreet', 'usuario_cedula', p_orden->'usuario_cedula'));
$$;

create or replace function public._sin_datos_comprador(p_orden jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select p_orden - array['buyerName', 'buyerId', 'buyerEmail', 'buyerPhone', 'shippingAddress', 'shippingStreet', 'usuario_cedula'];
$$;

revoke all on all functions in schema seguridad from public, anon, authenticated;
revoke all on all tables in schema seguridad from public, anon, authenticated;
revoke all on function public._sesion(uuid) from public, anon, authenticated;
revoke all on function public._abrir_sesion(uuid) from public, anon, authenticated;
revoke all on function public._tiene_permiso(text, text) from public, anon, authenticated;
revoke all on function public._permisos_de(text) from public, anon, authenticated;
revoke all on function public._exigir_permiso(uuid, text, text) from public, anon, authenticated;
revoke all on function public._datos_comprador(jsonb) from public, anon, authenticated;
revoke all on function public._sin_datos_comprador(jsonb) from public, anon, authenticated;
