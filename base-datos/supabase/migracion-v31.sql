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

create schema if not exists respaldo_v30;
revoke all on schema respaldo_v30 from public, anon, authenticated;

do $$
declare v_tabla text;
begin
  foreach v_tabla in array array['usuarios', 'direcciones_envio', 'metodos_pago_tokenizados', 'ordenes_compra'] loop
    if to_regclass('respaldo_v30.' || v_tabla) is null then
      execute format('create table respaldo_v30.%1$I as table public.%1$I', v_tabla);
      execute format('alter table respaldo_v30.%I enable row level security', v_tabla);
    end if;
  end loop;
end $$;
revoke all on all tables in schema respaldo_v30 from public, anon, authenticated;

alter table public.usuarios
  add column if not exists usuario_id uuid not null default gen_random_uuid(),
  add column if not exists cedula_hash text,
  add column if not exists cedula_cifrada bytea,
  add column if not exists telefono_cifrado bytea,
  add column if not exists token_hash text,
  add column if not exists sesion_expira_en timestamptz,
  add column if not exists eliminado_en timestamptz;

update public.usuarios u
   set cedula_hash = seguridad.huella(u.cedula_ruc),
       cedula_cifrada = seguridad.cifrar(u.cedula_ruc),
       telefono_cifrado = seguridad.cifrar(u.telefono),
       token_hash = case when u.token_sesion is not null then seguridad.hash_token(u.token_sesion) end,
       sesion_expira_en = u.ultimo_acceso + make_interval(hours => coalesce(
         (select r.horas_sesion from seguridad.roles r where r.codigo = u.rol), 8));

alter table public.direcciones_envio
  add column if not exists usuario_id uuid,
  add column if not exists calle_cifrada bytea;
update public.direcciones_envio d
   set usuario_id = u.usuario_id, calle_cifrada = seguridad.cifrar(d.calle_principal)
  from public.usuarios u where u.cedula_ruc = d.usuario_cedula;

alter table public.metodos_pago_tokenizados
  add column if not exists usuario_id uuid,
  add column if not exists titular_cifrado bytea;
update public.metodos_pago_tokenizados t
   set usuario_id = u.usuario_id, titular_cifrado = seguridad.cifrar(t.titular)
  from public.usuarios u where u.cedula_ruc = t.usuario_cedula;

alter table public.ordenes_compra
  add column if not exists usuario_id uuid,
  add column if not exists datos_comprador_cifrados bytea;
update public.ordenes_compra o
   set usuario_id = u.usuario_id,
       datos_comprador_cifrados = seguridad.cifrar(public._datos_comprador(o.detalle)::text),
       detalle = public._sin_datos_comprador(o.detalle)
  from public.usuarios u where u.cedula_ruc = o.usuario_cedula;

alter table public.direcciones_envio drop column usuario_cedula cascade, drop column calle_principal;
alter table public.metodos_pago_tokenizados drop column usuario_cedula cascade, drop column titular;
alter table public.ordenes_compra drop column usuario_cedula cascade;

alter table public.usuarios drop constraint usuarios_pkey;
alter table public.usuarios drop column cedula_ruc, drop column telefono, drop column token_sesion;
alter table public.usuarios add primary key (usuario_id);
alter table public.usuarios alter column cedula_hash set not null;
alter table public.usuarios add constraint usuarios_cedula_hash_key unique (cedula_hash);
alter table public.usuarios add constraint usuarios_token_hash_key unique (token_hash);

alter table public.direcciones_envio
  alter column usuario_id set not null,
  alter column calle_cifrada set not null,
  add constraint direcciones_envio_usuario_id_fkey foreign key (usuario_id) references public.usuarios (usuario_id) on delete cascade;
create unique index ux_direccion_predeterminada on public.direcciones_envio (usuario_id) where es_predeterminada;

alter table public.metodos_pago_tokenizados
  alter column usuario_id set not null,
  alter column titular_cifrado set not null,
  add constraint metodos_pago_tokenizados_usuario_id_fkey foreign key (usuario_id) references public.usuarios (usuario_id) on delete cascade,
  add constraint metodos_pago_tokenizados_usuario_id_unico
    unique (usuario_id, marca_tarjeta, ultimos_4_digitos, mes_expiracion, anio_expiracion);

alter table public.ordenes_compra
  alter column usuario_id set not null,
  add constraint ordenes_compra_usuario_id_fkey foreign key (usuario_id) references public.usuarios (usuario_id);
create index idx_ordenes_usuario on public.ordenes_compra (usuario_id, fecha_creacion desc);

create or replace function public._cedula_valida(p text)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  base text;
  suma int := 0;
  v int;
begin
  if p !~ '^\d{10}(\d{3})?$' then return false; end if;
  if length(p) = 13 and right(p, 3) <> '001' then return false; end if;
  base := left(p, 10);
  if substr(base, 1, 2)::int not between 1 and 24 or substr(base, 3, 1)::int >= 6 then return false; end if;
  for i in 1..9 loop
    v := substr(base, i, 1)::int * case when i % 2 = 1 then 2 else 1 end;
    suma := suma + case when v >= 10 then v - 9 else v end;
  end loop;
  return (10 - suma % 10) % 10 = substr(base, 10, 1)::int;
end $$;

drop function if exists public._usuario_json(text);
create or replace function public._usuario_json(p_usuario uuid, p_token uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'cedula_ruc', seguridad.descifrar(u.cedula_cifrada), 'nombre', u.nombre, 'email', u.email,
    'telefono', seguridad.descifrar(u.telefono_cifrado),
    'ciudad', d.ciudad, 'direccion_principal', seguridad.descifrar(d.calle_cifrada),
    'token_sesion', p_token, 'creado_en', u.creado_en, 'rol', u.rol,
    'permisos', public._permisos_de(u.rol), 'sesion_expira_en', u.sesion_expira_en)
    from public.usuarios u
    left join public.direcciones_envio d on d.usuario_id = u.usuario_id and d.es_predeterminada
   where u.usuario_id = p_usuario;
$$;

drop function if exists public._guardar_direccion(text, text, text);
create or replace function public._guardar_direccion(p_usuario uuid, p_calle text, p_ciudad text)
returns integer language plpgsql set search_path = '' as $$
declare v_id integer;
begin
  if coalesce(trim(p_calle), '') = '' then return null; end if;
  if length(trim(p_calle)) < 8 then raise exception 'DIRECCION_INVALIDA'; end if;
  update public.direcciones_envio
     set calle_cifrada = seguridad.cifrar(p_calle), ciudad = coalesce(nullif(trim(p_ciudad), ''), ciudad)
   where usuario_id = p_usuario and es_predeterminada
  returning direccion_id into v_id;
  if v_id is null then
    insert into public.direcciones_envio (usuario_id, calle_cifrada, ciudad, es_predeterminada)
    values (p_usuario, seguridad.cifrar(p_calle), coalesce(nullif(trim(p_ciudad), ''), 'Quito'), true)
    returning direccion_id into v_id;
  end if;
  return v_id;
end $$;

create or replace function public._orden_json(o public.ordenes_compra)
returns jsonb language sql stable set search_path = '' as $$
  select o.detalle
      || coalesce(seguridad.descifrar(o.datos_comprador_cifrados)::jsonb, '{}'::jsonb)
      || jsonb_build_object('trackingStep', o.paso_tracking, 'status', o.estado, 'fecha_creacion', o.fecha_creacion);
$$;

create or replace function public._usuario_por_cedula(p_cedula text)
returns uuid language sql stable set search_path = '' as $$
  select u.usuario_id from public.usuarios u
   where u.cedula_hash = seguridad.huella(p_cedula) and u.eliminado_en is null;
$$;

create or replace function public.registrar_usuario(
  p_cedula text, p_nombre text, p_email text, p_password text,
  p_telefono text default null, p_ciudad text default null, p_direccion text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_cedula text := trim(coalesce(p_cedula, ''));
  v_id     uuid;
begin
  if not public._cedula_valida(v_cedula) then raise exception 'CEDULA_INVALIDA'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'PASSWORD_CORTA'; end if;
  if exists (select 1 from public.usuarios where lower(email) = lower(trim(p_email))) then
    raise exception 'EMAIL_EXISTE';
  end if;
  if exists (select 1 from public.usuarios where cedula_hash = seguridad.huella(v_cedula)) then
    raise exception 'CEDULA_EXISTE';
  end if;
  insert into public.usuarios (cedula_hash, cedula_cifrada, nombre, email, telefono_cifrado, password_hash)
  values (seguridad.huella(v_cedula), seguridad.cifrar(v_cedula), trim(p_nombre), lower(trim(p_email)),
          seguridad.cifrar(p_telefono), extensions.crypt(p_password, extensions.gen_salt('bf')))
  returning usuario_id into v_id;
  perform public._guardar_direccion(v_id, p_direccion, p_ciudad);
  return public._usuario_json(v_id, public._abrir_sesion(v_id));
end $$;

create or replace function public.iniciar_sesion(p_email text, p_password text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u       public.usuarios;
  v_clave text := 'login:' || seguridad.huella(p_email);
begin
  perform seguridad.revisar_bloqueo(v_clave);
  select * into u from public.usuarios where lower(email) = lower(trim(p_email)) and eliminado_en is null;
  if u.usuario_id is null or u.password_hash <> extensions.crypt(coalesce(p_password, ''), u.password_hash) then
    if seguridad.registrar_fallo(v_clave) then
      perform seguridad.auditar(u.usuario_id, u.rol, 'LOGIN_BLOQUEADO',
                                coalesce(u.usuario_id::text, 'cuenta inexistente'), jsonb_build_object('minutos', 15));
      return jsonb_build_object('error', 'CUENTA_BLOQUEADA');
    end if;
    return jsonb_build_object('error', 'CREDENCIALES_INVALIDAS');
  end if;
  perform seguridad.limpiar_intentos(v_clave);
  return public._usuario_json(u.usuario_id, public._abrir_sesion(u.usuario_id));
end $$;

drop function if exists public.actualizar_perfil(uuid, text, text, text, text);
create or replace function public.actualizar_perfil(
  p_token uuid, p_nombre text, p_telefono text, p_ciudad text, p_direccion text,
  p_email text default null, p_password text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u       public.usuarios := public._sesion(p_token);
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  if u.usuario_id is null then raise exception 'SESION_INVALIDA'; end if;

  if v_email <> '' and v_email <> lower(u.email) then
    if p_password is null or u.password_hash <> extensions.crypt(p_password, u.password_hash) then
      raise exception 'PASSWORD_INCORRECTA';
    end if;
    if v_email !~* '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' then raise exception 'EMAIL_INVALIDO'; end if;
    if exists (select 1 from public.usuarios where lower(email) = v_email and usuario_id <> u.usuario_id) then
      raise exception 'EMAIL_EXISTE';
    end if;
  else
    v_email := lower(u.email);
  end if;

  update public.usuarios
     set nombre = trim(p_nombre), telefono_cifrado = seguridad.cifrar(p_telefono), email = v_email, actualizado_en = now()
   where usuario_id = u.usuario_id;
  perform public._guardar_direccion(u.usuario_id, p_direccion, p_ciudad);
  return public._usuario_json(u.usuario_id, p_token);
end $$;

create or replace function public.cambiar_password(p_token uuid, p_actual text, p_nueva text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare u public.usuarios := public._sesion(p_token);
begin
  if u.usuario_id is null then raise exception 'SESION_INVALIDA'; end if;
  if p_actual is null or u.password_hash <> extensions.crypt(p_actual, u.password_hash) then
    raise exception 'PASSWORD_ACTUAL_INCORRECTA';
  end if;
  if length(coalesce(p_nueva, '')) < 8 then raise exception 'PASSWORD_CORTA'; end if;
  if u.password_hash = extensions.crypt(p_nueva, u.password_hash) then raise exception 'PASSWORD_IGUAL'; end if;
  update public.usuarios
     set password_hash = extensions.crypt(p_nueva, extensions.gen_salt('bf')), actualizado_en = now()
   where usuario_id = u.usuario_id;
  return true;
end $$;

drop function if exists public.restablecer_password(text, text, text);
create or replace function public.restablecer_password(p_email text, p_cedula text, p_nueva text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u       public.usuarios;
  v_clave text := 'recuperar:' || seguridad.huella(p_email);
begin
  perform seguridad.revisar_bloqueo(v_clave);
  select * into u from public.usuarios
   where lower(email) = lower(trim(p_email)) and cedula_hash = seguridad.huella(p_cedula) and eliminado_en is null;
  if u.usuario_id is null then
    if seguridad.registrar_fallo(v_clave) then return jsonb_build_object('error', 'CUENTA_BLOQUEADA'); end if;
    return jsonb_build_object('error', 'DATOS_NO_COINCIDEN');
  end if;
  if length(coalesce(p_nueva, '')) < 8 then raise exception 'PASSWORD_CORTA'; end if;
  update public.usuarios
     set password_hash = extensions.crypt(p_nueva, extensions.gen_salt('bf')),
         token_hash = null, sesion_expira_en = null, actualizado_en = now()
   where usuario_id = u.usuario_id;
  perform seguridad.limpiar_intentos(v_clave);
  perform seguridad.auditar(u.usuario_id, u.rol, 'PASSWORD_RESTABLECIDA', u.usuario_id::text);
  return to_jsonb(true);
end $$;

create or replace function public.reponer_stock(p_sku text, p_grado text, p_cantidad integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_stock integer;
begin
  update public.certificaciones_psa
     set stock_disponible = stock_disponible + p_cantidad
   where producto_sku = p_sku and grado = p_grado
  returning stock_disponible into v_stock;
  if v_stock is null then
    raise exception 'No existe el producto % con grado %', p_sku, p_grado;
  end if;
  return v_stock;
end $$;

create or replace function public._revisar_reposicion(p_sku text, p_grado text)
returns void language sql set search_path = '' as $$
  insert into public.reposiciones (producto_sku, grado, cantidad, fecha_llegada)
  select c.producto_sku, c.grado, c.cantidad_reposicion, now() + interval '3 minutes'
    from public.certificaciones_psa c
    join public.productos p on p.sku = c.producto_sku and p.activo
   where c.producto_sku = p_sku and c.grado = p_grado
     and c.stock_disponible <= c.stock_minimo
     and not exists (select 1 from public.reposiciones r
                      where r.producto_sku = c.producto_sku and r.grado = c.grado and r.estado = 'EN_CAMINO');
$$;

create or replace function public._mover_stock(
  p_sku text, p_grado text, p_tipo text, p_cantidad integer, p_referencia text default null, p_nota text default null)
returns integer language plpgsql set search_path = '' as $$
declare v_stock integer;
begin
  update public.certificaciones_psa
     set stock_disponible = stock_disponible + p_cantidad
   where producto_sku = p_sku and grado = p_grado
  returning stock_disponible into v_stock;
  if v_stock is null then raise exception 'GRADO_NO_DISPONIBLE:%', p_sku; end if;

  insert into public.movimientos_stock (producto_sku, grado, tipo, cantidad, stock_resultante, referencia, nota)
  values (p_sku, p_grado, p_tipo, p_cantidad, v_stock, p_referencia, p_nota);

  perform public._revisar_reposicion(p_sku, p_grado);
  return v_stock;
end $$;

create or replace function public.procesar_reposiciones()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  r       record;
  v_total integer := 0;
begin
  for r in select * from public.reposiciones
            where estado = 'EN_CAMINO' and fecha_llegada <= now()
            order by fecha_llegada
            for update skip locked loop
    update public.reposiciones set estado = 'RECIBIDA', recibida_en = now() where reposicion_id = r.reposicion_id;
    perform public._mover_stock(r.producto_sku, r.grado, 'REPOSICION', r.cantidad,
                                'REP-' || r.reposicion_id, 'Llegó el pedido de reposición del proveedor');
    v_total := v_total + 1;
  end loop;
  return v_total;
end $$;

create or replace function public.guardar_orden(p_token uuid, p_orden jsonb, p_items jsonb, p_tarjeta jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u           public.usuarios := public._sesion(p_token);
  v_entrega   text := coalesce(p_orden->>'metodo_entrega', 'courier');
  v_dir       integer;
  v_token     text;
  v_subtotal  numeric(10, 2) := 0;
  v_precio    numeric(10, 2);
  v_item      jsonb;
  v_cant      int;
  v_numero    text := p_orden->>'orderId';
begin
  if u.usuario_id is null then raise exception 'SESION_INVALIDA'; end if;
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then raise exception 'ORDEN_VACIA'; end if;
  perform public.procesar_reposiciones();

  if v_entrega <> 'pickup' then
    v_dir := public._guardar_direccion(u.usuario_id, p_orden->>'shippingStreet', p_orden->>'shippingCity');
  end if;

  if p_tarjeta is not null then
    insert into public.metodos_pago_tokenizados
      (token_tarjeta, usuario_id, marca_tarjeta, ultimos_4_digitos, titular_cifrado, mes_expiracion, anio_expiracion)
    values ('tok_' || replace(gen_random_uuid()::text, '-', ''), u.usuario_id, p_tarjeta->>'marca', p_tarjeta->>'ultimos4',
            seguridad.cifrar(upper(p_tarjeta->>'titular')), (p_tarjeta->>'mes')::smallint, (p_tarjeta->>'anio')::smallint)
    on conflict (usuario_id, marca_tarjeta, ultimos_4_digitos, mes_expiracion, anio_expiracion)
      do update set titular_cifrado = excluded.titular_cifrado
    returning token_tarjeta into v_token;
  end if;

  insert into public.ordenes_compra (numero_orden, usuario_id, estado, subtotal, impuesto_iva, tarifa_envio,
    total, metodo_pago, token_tarjeta, metodo_entrega, direccion_envio_id, guia_tracking,
    datos_comprador_cifrados, detalle)
  values (v_numero, u.usuario_id, 'En preparación', 0, (p_orden->>'tax')::numeric, (p_orden->>'shipping')::numeric,
    (p_orden->>'total')::numeric, case when p_tarjeta is null then 'EFECTIVO' else 'TARJETA' end, v_token,
    v_entrega, v_dir, p_orden->>'trackingNumber',
    seguridad.cifrar(public._datos_comprador(p_orden)::text), public._sin_datos_comprador(p_orden));

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_cant := (v_item->>'cantidad')::int;

    if not exists (select 1 from public.productos
                    where sku = v_item->>'sku' and activo and origen = 'BOVEDA') then
      raise exception 'PRODUCTO_NO_DISPONIBLE:%', v_item->>'nombre';
    end if;

    select precio into v_precio from public.certificaciones_psa
     where producto_sku = v_item->>'sku' and grado = v_item->>'grado';

    if not found then
      raise exception 'GRADO_NO_DISPONIBLE:%', v_item->>'nombre';
    end if;
    if abs(v_precio - (v_item->>'precio')::numeric) > 0.009 then
      raise exception 'PRECIO_CAMBIO:%', v_item->>'nombre';
    end if;

    perform public._mover_stock(v_item->>'sku', v_item->>'grado', 'VENTA', -v_cant, v_numero, null);

    insert into public.items_orden (numero_orden, sku, grado, cantidad, precio_unitario)
    values (v_numero, v_item->>'sku', v_item->>'grado', v_cant, v_precio);
    v_subtotal := v_subtotal + v_precio * v_cant;
  end loop;

  update public.ordenes_compra set subtotal = v_subtotal where numero_orden = v_numero;
  insert into public.eventos_tracking (numero_orden, paso, descripcion)
  values (v_numero, 1, case when p_tarjeta is null
    then 'Pedido recibido: pago pendiente en efectivo al retirar'
    else 'Pedido recibido y pago con tarjeta aprobado' end);

  return jsonb_build_object('numero_orden', v_numero, 'subtotal', v_subtotal);
exception
  when check_violation then
    if sqlerrm like '%stock_disponible%' then
      raise exception 'SIN_STOCK:%', v_item->>'nombre';
    end if;
    raise;
end $$;

create or replace function public.listar_mis_ordenes(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u public.usuarios := public._sesion(p_token);
begin
  if u.usuario_id is null then raise exception 'SESION_INVALIDA'; end if;
  return (select coalesce(jsonb_agg(public._orden_json(o) order by o.fecha_creacion desc), '[]'::jsonb)
            from public.ordenes_compra o where o.usuario_id = u.usuario_id);
end $$;

drop function if exists public.rastrear_orden(text, text);
create or replace function public.rastrear_orden(p_codigo text, p_cedula text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  o       public.ordenes_compra;
  v_clave text := 'rastreo:' || upper(trim(coalesce(p_codigo, '')));
begin
  perform seguridad.revisar_bloqueo(v_clave);
  select * into o from public.ordenes_compra
   where upper(numero_orden) in (upper(trim(p_codigo)), upper('#' || trim(p_codigo)))
      or upper(guia_tracking) = upper(trim(p_codigo))
   limit 1;
  if o.numero_orden is null then return null; end if;
  if o.usuario_id is distinct from public._usuario_por_cedula(p_cedula) then
    if seguridad.registrar_fallo(v_clave) then return jsonb_build_object('error', 'CUENTA_BLOQUEADA'); end if;
    return null;
  end if;
  perform seguridad.limpiar_intentos(v_clave);
  return public._orden_json(o);
end $$;

create or replace function public.actualizar_estado_orden(p_codigo text, p_cedula text, p_orden jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  o      public.ordenes_compra;
  v_paso smallint := coalesce((p_orden->>'trackingStep')::smallint, 1);
begin
  select * into o from public.ordenes_compra
   where numero_orden = p_codigo and usuario_id = public._usuario_por_cedula(p_cedula);
  if o.numero_orden is null then return false; end if;
  if o.paso_tracking = 0 or v_paso not in (1, 2, 3, 4) or v_paso <= o.paso_tracking then return false; end if;
  perform public._registrar_paso(o, v_paso, coalesce(p_orden->>'status', o.estado));
  return true;
end $$;

create or replace function public._registrar_paso(o public.ordenes_compra, p_paso smallint, p_estado text)
returns void language plpgsql set search_path = '' as $$
begin
  update public.ordenes_compra
     set paso_tracking = p_paso,
         estado = p_estado,
         detalle = detalle || jsonb_build_object('trackingStep', p_paso, 'status', p_estado)
   where numero_orden = o.numero_orden;

  insert into public.eventos_tracking (numero_orden, paso, descripcion)
  values (o.numero_orden, p_paso, case p_paso
    when 2 then case when o.metodo_entrega = 'pickup' then 'Listo para retiro en tienda' else 'En camino' end
    when 3 then case when o.metodo_entrega = 'pickup' then 'Listo para retiro en tienda' else 'En reparto' end
    when 4 then case when o.metodo_entrega = 'pickup' then 'Retirado en tienda' else 'Entregado' end
    else coalesce(p_estado, 'Cambio de estado') end);
end $$;

create or replace function public._devolver_stock_de_orden(o public.ordenes_compra, p_motivo text)
returns void language plpgsql set search_path = '' as $$
declare v_item record;
begin
  for v_item in select sku, grado, cantidad from public.items_orden where numero_orden = o.numero_orden loop
    perform public._mover_stock(v_item.sku, v_item.grado, 'CANCELACION', v_item.cantidad, o.numero_orden, p_motivo);
  end loop;

  update public.ordenes_compra
     set paso_tracking = 0, estado = 'Cancelado',
         detalle = detalle || jsonb_build_object('trackingStep', 0, 'status', 'Cancelado',
                    'cancelledAt', to_char(now() at time zone 'America/Guayaquil', 'DD/MM/YYYY HH24:MI'))
   where numero_orden = o.numero_orden;

  insert into public.eventos_tracking (numero_orden, paso, descripcion)
  values (o.numero_orden, 0, p_motivo || '; stock devuelto');
end $$;

create or replace function public.cancelar_orden(p_token uuid, p_codigo text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u public.usuarios := public._sesion(p_token);
  o public.ordenes_compra;
begin
  if u.usuario_id is null then raise exception 'SESION_INVALIDA'; end if;

  select * into o from public.ordenes_compra
   where numero_orden = p_codigo and usuario_id = u.usuario_id
   for update;
  if o.numero_orden is null then raise exception 'ORDEN_NO_ENCONTRADA'; end if;
  if o.paso_tracking <> 1 or now() - o.fecha_creacion > interval '2 minutes' then
    raise exception 'ORDEN_NO_CANCELABLE';
  end if;

  perform public._devolver_stock_de_orden(o, 'Pedido cancelado por el cliente');
  return jsonb_build_object('numero_orden', o.numero_orden, 'estado', 'Cancelado');
end $$;

revoke all on function public._cedula_valida(text) from public, anon, authenticated;
revoke all on function public.reponer_stock(text, text, integer) from public, anon, authenticated;
revoke all on function public._revisar_reposicion(text, text) from public, anon, authenticated;
revoke all on function public._mover_stock(text, text, text, integer, text, text) from public, anon, authenticated;
revoke all on function public._usuario_json(uuid, uuid) from public, anon, authenticated;
revoke all on function public._guardar_direccion(uuid, text, text) from public, anon, authenticated;
revoke all on function public._orden_json(public.ordenes_compra) from public, anon, authenticated;
revoke all on function public._usuario_por_cedula(text) from public, anon, authenticated;
revoke all on function public._registrar_paso(public.ordenes_compra, smallint, text) from public, anon, authenticated;
revoke all on function public._devolver_stock_de_orden(public.ordenes_compra, text) from public, anon, authenticated;

grant execute on function public.registrar_usuario(text, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.iniciar_sesion(text, text) to anon, authenticated;
grant execute on function public.actualizar_perfil(uuid, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.guardar_orden(uuid, jsonb, jsonb, jsonb) to anon, authenticated;
grant execute on function public.procesar_reposiciones() to anon, authenticated;
grant execute on function public.listar_mis_ordenes(uuid) to anon, authenticated;
grant execute on function public.rastrear_orden(text, text) to anon, authenticated;
grant execute on function public.actualizar_estado_orden(text, text, jsonb) to anon, authenticated;
grant execute on function public.cancelar_orden(uuid, text) to anon, authenticated;
grant execute on function public.cambiar_password(uuid, text, text) to anon, authenticated;
grant execute on function public.restablecer_password(text, text, text) to anon, authenticated;

create or replace function public.verificar_bolsa(p_items jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' then raise exception 'BOLSA_NO_VALIDA'; end if;
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) > 50 then raise exception 'BOLSA_MUY_GRANDE'; end if;
  perform public.procesar_reposiciones();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'sku', i.sku,
             'grado', i.grado,
             'disponible', p.sku is not null and c.producto_sku is not null,
             'stock', case when p.sku is null then 0 else coalesce(c.stock_disponible, 0) end,
             'precio', c.precio,
             'en_camino', coalesce((public._en_camino_por_grado(i.sku) ->> i.grado)::integer, 0))
           order by e.n)
      from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) with ordinality as e(item, n)
      cross join lateral (select e.item ->> 'sku' as sku, e.item ->> 'grado' as grado) i
      left join public.productos p on p.sku = i.sku and p.activo and p.origen = 'BOVEDA'
      left join public.certificaciones_psa c on c.producto_sku = i.sku and c.grado = i.grado
  ), '[]'::jsonb);
end $$;
revoke all on function public.verificar_bolsa(jsonb) from public;
grant execute on function public.verificar_bolsa(jsonb) to anon, authenticated;

create or replace function public._slug(p_texto text)
returns text language sql immutable set search_path = '' as $$
  select left(trim(both '-' from regexp_replace(
           translate(lower(coalesce(p_texto, '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]+', '-', 'g')), 50);
$$;

create or replace function public._precio_psa_desde_raw(p_grado text, p_raw numeric)
returns numeric language sql immutable set search_path = '' as $$
  select round(p_raw * case p_grado when 'psa8' then 1.6 when 'psa9' then 2.4 when 'psa10' then 4.5 end, 2);
$$;

create or replace function public._grados_json(p_sku text)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'grado', c.grado,
           'precio', c.precio,
           'stock', c.stock_disponible,
           'stock_minimo', c.stock_minimo,
           'cantidad_reposicion', c.cantidad_reposicion,
           'en_camino', (select coalesce(sum(r.cantidad), 0) from public.reposiciones r
                          where r.producto_sku = c.producto_sku and r.grado = c.grado and r.estado = 'EN_CAMINO'))
         order by array_position(array['raw','psa8','psa9','psa10','sealed']::text[], c.grado::text)), '[]'::jsonb)
    from public.certificaciones_psa c where c.producto_sku = p_sku;
$$;

create or replace function public.admin_listar_productos(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_permiso(p_token, 'INVENTARIO_VER');
  perform public.procesar_reposiciones();
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
             'sku', p.sku,
             'nombre', p.nombre,
             'categoria', p.slug_categoria,
             'tipo', p.tipo_discriminador,
             'set', s.nombre_set,
             'codigo_set', p.codigo_set,
             'imagen', p.imagen_url,
             'descripcion', p.descripcion,
             'numero', dc.numero_carta,
             'rareza', dc.rareza,
             'energia', dc.tipo_energia,
             'activo', p.activo,
             'vendidos', (select coalesce(sum(i.cantidad), 0) from public.items_orden i where i.sku = p.sku),
             'grados', public._grados_json(p.sku)
           ) order by p.nombre), '[]'::jsonb)
      from public.productos p
      left join public.sets_expansiones s on s.codigo_set = p.codigo_set
      left join public.detalles_cartas dc on dc.producto_sku = p.sku
     where p.origen = 'BOVEDA');
end $$;

create or replace function public.admin_listar_sets(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_permiso(p_token, 'INVENTARIO_VER');
  return (select coalesce(jsonb_agg(jsonb_build_object(
                   'codigo', s.codigo_set, 'nombre', s.nombre_set, 'era', s.era, 'anio', s.anio_lanzamiento)
                 order by s.anio_lanzamiento desc, s.nombre_set), '[]'::jsonb)
            from public.sets_expansiones s);
end $$;

create or replace function public._set_para_producto(p_producto jsonb)
returns text language plpgsql set search_path = '' as $$
declare
  v_codigo text := nullif(trim(coalesce(p_producto->>'codigo_set', '')), '');
  v_nuevo  text := nullif(trim(coalesce(p_producto->>'set_nuevo', '')), '');
  v_anio   integer := coalesce(nullif(p_producto->>'anio', '')::integer, extract(year from now())::integer);
begin
  if v_codigo is not null then
    if not exists (select 1 from public.sets_expansiones where codigo_set = v_codigo) then
      raise exception 'SET_INVALIDO';
    end if;
    return v_codigo;
  end if;
  if v_nuevo is null then return null; end if;
  if v_anio not between 1996 and 2100 then raise exception 'SET_INVALIDO'; end if;
  insert into public.sets_expansiones (codigo_set, nombre_set, era, anio_lanzamiento)
  values (public._slug(v_nuevo), v_nuevo, case when v_anio < 2010 then 'vintage' else 'modern' end, v_anio)
  on conflict do nothing;
  select codigo_set into v_codigo from public.sets_expansiones
   where codigo_set = public._slug(v_nuevo) or lower(nombre_set) = lower(v_nuevo)
   limit 1;
  return v_codigo;
end $$;

create or replace function public._sku_libre(p_nombre text)
returns text language plpgsql stable set search_path = '' as $$
declare
  v_base text := public._slug(p_nombre);
  v_sku  text := v_base;
  v_n    integer := 1;
begin
  while exists (select 1 from public.productos where sku = v_sku) loop
    v_n := v_n + 1;
    v_sku := left(v_base, 45) || '-' || v_n;
  end loop;
  return v_sku;
end $$;

create or replace function public._crear_grado(p_sku text, p_grado jsonb, p_es_sellado boolean, p_precio_raw numeric)
returns void language plpgsql set search_path = '' as $$
declare
  v_grado  text := p_grado->>'grado';
  v_precio numeric := nullif(p_grado->>'precio', '')::numeric;
  v_stock  integer := coalesce(nullif(p_grado->>'stock', '')::integer, 0);
  v_minimo integer := coalesce(nullif(p_grado->>'stock_minimo', '')::integer,
                               case when p_grado->>'grado' like 'psa%' then 0 when p_grado->>'grado' = 'sealed' then 1 else 2 end);
begin
  if (p_es_sellado and v_grado <> 'sealed') or (not p_es_sellado and v_grado not in ('raw', 'psa8', 'psa9', 'psa10')) then
    raise exception 'GRADO_INVALIDO';
  end if;
  if v_precio is null and v_grado like 'psa%' and p_precio_raw > 0 then
    v_precio := public._precio_psa_desde_raw(v_grado, p_precio_raw);
  end if;
  if v_precio is null or v_precio <= 0 then raise exception 'PRECIO_INVALIDO'; end if;
  if v_stock < 0 then raise exception 'STOCK_INVALIDO'; end if;
  if v_minimo < 0 then raise exception 'STOCK_MINIMO_INVALIDO'; end if;

  insert into public.certificaciones_psa (producto_sku, grado, numero_certificacion, precio, stock_disponible, stock_minimo)
  values (p_sku, v_grado,
          case when v_grado like 'psa%' then 'GS' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 10)) end,
          round(v_precio, 2), 0, v_minimo);
  insert into public.historial_precios (producto_sku, grado, mes, precio_usd)
  values (p_sku, v_grado, date_trunc('month', now())::date, round(v_precio, 2));
  if v_stock > 0 then
    perform public._mover_stock(p_sku, v_grado, 'INGRESO', v_stock, null, 'Ingreso inicial del producto');
  end if;
end $$;

create or replace function public.admin_crear_producto(p_token uuid, p_producto jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_nombre  text := trim(coalesce(p_producto->>'nombre', ''));
  v_sellado boolean := p_producto->>'tipo' = 'PRODUCTO_SELLADO';
  v_grados  jsonb := coalesce(p_producto->'grados', '[]'::jsonb);
  v_sku     text;
  v_set     text;
  v_raw     numeric;
  v_grado   jsonb;
  v_actor   public.usuarios;
begin
  v_actor := public._exigir_permiso(p_token, 'INVENTARIO_EDITAR');
  if length(v_nombre) < 3 then raise exception 'NOMBRE_INVALIDO'; end if;
  if jsonb_typeof(v_grados) <> 'array' or jsonb_array_length(v_grados) = 0 then raise exception 'SIN_GRADOS'; end if;

  v_set := public._set_para_producto(p_producto);
  v_sku := public._sku_libre(v_nombre);
  insert into public.productos (sku, nombre, tipo_discriminador, slug_categoria, codigo_set, descripcion, imagen_url)
  values (v_sku, v_nombre,
          case when v_sellado then 'PRODUCTO_SELLADO' else 'CARTA_INDIVIDUAL' end,
          case when v_sellado then 'sealed' when p_producto->>'categoria' = 'psa' then 'psa' else 'raw' end,
          v_set, nullif(trim(coalesce(p_producto->>'descripcion', '')), ''), nullif(trim(coalesce(p_producto->>'imagen', '')), ''));

  if v_sellado then
    insert into public.detalles_sellados (producto_sku, cantidad_sobres_interior)
    values (v_sku, greatest(coalesce(nullif(p_producto->>'sobres', '')::integer, 1), 1));
  else
    insert into public.detalles_cartas (producto_sku, numero_carta, rareza, tipo_energia)
    values (v_sku, nullif(trim(coalesce(p_producto->>'numero', '')), ''),
            coalesce(nullif(trim(coalesce(p_producto->>'rareza', '')), ''), 'Común'),
            coalesce(nullif(trim(coalesce(p_producto->>'energia', '')), ''), 'Incoloro'));
  end if;

  select nullif(g->>'precio', '')::numeric into v_raw
    from jsonb_array_elements(v_grados) g where g->>'grado' = 'raw' limit 1;
  for v_grado in select * from jsonb_array_elements(v_grados) loop
    perform public._crear_grado(v_sku, v_grado, v_sellado, v_raw);
  end loop;
  perform seguridad.auditar(v_actor.usuario_id, v_actor.rol, 'PRODUCTO_CREADO', v_sku, jsonb_build_object('nombre', v_nombre));

  return jsonb_build_object('sku', v_sku, 'nombre', v_nombre);
end $$;

create or replace function public.admin_editar_producto(p_token uuid, p_sku text, p_datos jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_nombre text := nullif(trim(coalesce(p_datos->>'nombre', '')), '');
  v_set    text;
  v_actor  public.usuarios;
begin
  v_actor := public._exigir_permiso(p_token, 'INVENTARIO_EDITAR');
  if v_nombre is not null and length(v_nombre) < 3 then raise exception 'NOMBRE_INVALIDO'; end if;
  v_set := public._set_para_producto(p_datos);

  update public.productos
     set nombre = coalesce(v_nombre, nombre),
         descripcion = case when p_datos ? 'descripcion' then nullif(trim(p_datos->>'descripcion'), '') else descripcion end,
         imagen_url = coalesce(nullif(trim(coalesce(p_datos->>'imagen', '')), ''), imagen_url),
         codigo_set = coalesce(v_set, codigo_set)
   where sku = p_sku and origen = 'BOVEDA';
  if not found then raise exception 'PRODUCTO_NO_DISPONIBLE:%', p_sku; end if;

  update public.detalles_cartas
     set numero_carta = case when p_datos ? 'numero' then nullif(trim(p_datos->>'numero'), '') else numero_carta end,
         rareza = coalesce(nullif(trim(coalesce(p_datos->>'rareza', '')), ''), rareza),
         tipo_energia = coalesce(nullif(trim(coalesce(p_datos->>'energia', '')), ''), tipo_energia)
   where producto_sku = p_sku;

  perform seguridad.auditar(v_actor.usuario_id, v_actor.rol, 'PRODUCTO_EDITADO', p_sku, p_datos - 'descripcion');
  return jsonb_build_object('sku', p_sku);
end $$;

create or replace function public.admin_actualizar_precio(
  p_token uuid, p_sku text, p_grado text, p_precio numeric, p_stock_minimo integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_mes      date := date_trunc('month', now())::date;
  v_actor    public.usuarios;
  v_anterior numeric;
begin
  v_actor := public._exigir_permiso(p_token, 'INVENTARIO_EDITAR');
  if p_precio is null or p_precio <= 0 then raise exception 'PRECIO_INVALIDO'; end if;
  if p_stock_minimo is null or p_stock_minimo < 0 then raise exception 'STOCK_MINIMO_INVALIDO'; end if;

  select precio into v_anterior from public.certificaciones_psa where producto_sku = p_sku and grado = p_grado;
  update public.certificaciones_psa
     set precio = round(p_precio, 2), stock_minimo = p_stock_minimo
   where producto_sku = p_sku and grado = p_grado;
  if not found then raise exception 'GRADO_NO_DISPONIBLE:%', p_sku; end if;
  perform seguridad.auditar(v_actor.usuario_id, v_actor.rol, 'PRECIO_CAMBIADO', p_sku || ' ' || p_grado,
                            jsonb_build_object('antes', v_anterior, 'despues', round(p_precio, 2), 'stock_minimo', p_stock_minimo));

  insert into public.historial_precios (producto_sku, grado, mes, precio_usd)
  values (p_sku, p_grado, v_mes, round(p_precio, 2))
  on conflict (producto_sku, grado, mes) do update set precio_usd = excluded.precio_usd;

  perform public._revisar_reposicion(p_sku, p_grado);
  return jsonb_build_object('sku', p_sku, 'grado', p_grado, 'precio', round(p_precio, 2), 'stock_minimo', p_stock_minimo);
end $$;

create or replace function public.admin_registrar_ingreso(
  p_token uuid, p_sku text, p_grado text, p_cantidad integer, p_nota text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_stock integer;
  v_actor public.usuarios;
begin
  v_actor := public._exigir_permiso(p_token, 'STOCK_INGRESAR');
  if p_cantidad is null or p_cantidad <= 0 then raise exception 'CANTIDAD_INVALIDA'; end if;
  v_stock := public._mover_stock(p_sku, p_grado, 'INGRESO', p_cantidad, null,
                                 coalesce(nullif(trim(coalesce(p_nota, '')), ''), 'Ingreso de mercadería'));
  perform seguridad.auditar(v_actor.usuario_id, v_actor.rol, 'INGRESO_STOCK', p_sku || ' ' || p_grado,
                            jsonb_build_object('cantidad', p_cantidad, 'stock', v_stock));
  return jsonb_build_object('sku', p_sku, 'grado', p_grado, 'stock', v_stock);
end $$;

create or replace function public.admin_eliminar_producto(p_token uuid, p_sku text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_actor public.usuarios;
begin
  v_actor := public._exigir_permiso(p_token, 'INVENTARIO_EDITAR');
  if exists (select 1 from public.items_orden where sku = p_sku) then raise exception 'PRODUCTO_CON_VENTAS'; end if;
  delete from public.productos where sku = p_sku and origen = 'BOVEDA';
  if not found then raise exception 'PRODUCTO_NO_DISPONIBLE:%', p_sku; end if;
  perform seguridad.auditar(v_actor.usuario_id, v_actor.rol, 'PRODUCTO_ELIMINADO', p_sku);
  return true;
end $$;

create or replace function public.admin_cambiar_activo(p_token uuid, p_sku text, p_activo boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_actor public.usuarios;
begin
  v_actor := public._exigir_permiso(p_token, 'INVENTARIO_EDITAR');
  update public.productos set activo = coalesce(p_activo, activo) where sku = p_sku and origen = 'BOVEDA';
  if not found then raise exception 'PRODUCTO_NO_DISPONIBLE:%', p_sku; end if;
  perform seguridad.auditar(v_actor.usuario_id, v_actor.rol, case when p_activo then 'PRODUCTO_VISIBLE' else 'PRODUCTO_OCULTO' end, p_sku);
  return p_activo;
end $$;

create or replace function public.admin_listar_movimientos(p_token uuid, p_sku text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_permiso(p_token, 'INVENTARIO_VER');
  return (select coalesce(jsonb_agg(fila order by (fila->>'fecha') desc), '[]'::jsonb) from (
            select jsonb_build_object(
                     'id', m.movimiento_id, 'sku', m.producto_sku, 'nombre', p.nombre, 'grado', m.grado,
                     'tipo', m.tipo, 'cantidad', m.cantidad, 'stock', m.stock_resultante,
                     'referencia', m.referencia, 'nota', m.nota, 'fecha', m.creado_en) as fila
              from public.movimientos_stock m
              join public.productos p on p.sku = m.producto_sku
             where p_sku is null or m.producto_sku = p_sku
             order by m.creado_en desc
             limit 150) t);
end $$;

create or replace function public.admin_listar_reposiciones(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_permiso(p_token, 'STOCK_INGRESAR');
  perform public.procesar_reposiciones();
  return (select coalesce(jsonb_agg(fila order by (fila->>'estado') desc, (fila->>'fecha_pedido') desc), '[]'::jsonb) from (
            select jsonb_build_object(
                     'id', r.reposicion_id, 'sku', r.producto_sku, 'nombre', p.nombre, 'grado', r.grado,
                     'cantidad', r.cantidad, 'estado', r.estado, 'fecha_pedido', r.fecha_pedido,
                     'fecha_llegada', r.fecha_llegada, 'recibida_en', r.recibida_en,
                     'segundos_restantes', greatest(0, extract(epoch from r.fecha_llegada - now())::integer)) as fila
              from public.reposiciones r
              join public.productos p on p.sku = r.producto_sku
             where r.estado = 'EN_CAMINO' or r.recibida_en > now() - interval '7 days'
             order by r.fecha_pedido desc
             limit 60) t);
end $$;

create or replace function public.admin_listar_usuarios(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_yo public.usuarios;
begin
  v_yo := public._exigir_permiso(p_token, 'USUARIOS_ADMINISTRAR', 'SOLO_ADMIN_PRINCIPAL');
  return (select coalesce(jsonb_agg(jsonb_build_object(
                   'nombre', u.nombre,
                   'email', u.email,
                   'cedula', seguridad.enmascarar_cedula(seguridad.descifrar(u.cedula_cifrada)),
                   'rol', u.rol,
                   'rol_nombre', r.nombre,
                   'creado_en', u.creado_en,
                   'ultimo_acceso', u.ultimo_acceso,
                   'pedidos', (select count(*) from public.ordenes_compra o where o.usuario_id = u.usuario_id),
                   'es_yo', u.usuario_id = v_yo.usuario_id)
                 order by r.orden, u.nombre), '[]'::jsonb)
            from public.usuarios u
            join seguridad.roles r on r.codigo = u.rol
           where u.eliminado_en is null);
end $$;

create or replace function public.admin_cambiar_rol(p_token uuid, p_email text, p_rol text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_yo      public.usuarios;
  v_usuario public.usuarios;
begin
  v_yo := public._exigir_permiso(p_token, 'USUARIOS_ADMINISTRAR', 'SOLO_ADMIN_PRINCIPAL');
  if p_rol not in ('CLIENTE_REGISTRADO', 'ADMIN', 'BODEGA', 'VENTAS') then raise exception 'ROL_NO_VALIDO'; end if;
  select * into v_usuario from public.usuarios where lower(email) = lower(trim(p_email)) and eliminado_en is null;
  if v_usuario.usuario_id is null then raise exception 'USUARIO_NO_EXISTE'; end if;
  if v_usuario.usuario_id = v_yo.usuario_id then raise exception 'NO_PUEDES_CAMBIAR_TU_ROL'; end if;
  if v_usuario.rol = 'ADMIN_PRINCIPAL' then raise exception 'USUARIO_PROTEGIDO'; end if;
  update public.usuarios
     set rol = p_rol,
         token_hash = case when rol = p_rol then token_hash end,
         sesion_expira_en = case when rol = p_rol then sesion_expira_en end,
         actualizado_en = now()
   where usuario_id = v_usuario.usuario_id;
  perform seguridad.auditar(v_yo.usuario_id, v_yo.rol, 'ROL_CAMBIADO', v_usuario.usuario_id::text,
                            jsonb_build_object('cuenta', seguridad.enmascarar_email(v_usuario.email),
                                               'antes', v_usuario.rol, 'despues', p_rol));
  return jsonb_build_object('nombre', v_usuario.nombre, 'email', v_usuario.email, 'rol', p_rol, 'rol_anterior', v_usuario.rol);
end $$;

create or replace function public.admin_listar_pedidos(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor public.usuarios;
begin
  v_actor := public._exigir_permiso(p_token, 'PEDIDOS_GESTIONAR');
  return (select coalesce(jsonb_agg(fila order by (fila->>'fecha') desc), '[]'::jsonb) from (
            select jsonb_build_object(
                     'numero', o.numero_orden,
                     'fecha', o.fecha_creacion,
                     'estado', o.estado,
                     'paso', o.paso_tracking,
                     'total', o.total,
                     'metodo_pago', o.metodo_pago,
                     'metodo_entrega', o.metodo_entrega,
                     'ciudad', case when o.metodo_entrega = 'pickup' then 'Retiro en tienda'
                                    else coalesce(nullif(o.detalle->>'shippingCity', ''), 'Sin ciudad') end,
                     'cliente', case when u.eliminado_en is null then seguridad.enmascarar_nombre(u.nombre) else 'Cliente eliminado' end,
                     'unidades', (select coalesce(sum(i.cantidad), 0) from public.items_orden i where i.numero_orden = o.numero_orden),
                     'productos', (select coalesce(jsonb_agg(jsonb_build_object('sku', i.sku, 'nombre', p.nombre, 'grado', i.grado, 'cantidad', i.cantidad)), '[]'::jsonb)
                                     from public.items_orden i join public.productos p on p.sku = i.sku
                                    where i.numero_orden = o.numero_orden),
                     'puede_ver_datos', public._tiene_permiso(v_actor.rol, 'DATOS_CLIENTE_VER') and o.datos_comprador_cifrados is not null) as fila
              from public.ordenes_compra o
              join public.usuarios u on u.usuario_id = o.usuario_id
             order by o.fecha_creacion desc
             limit 100) t);
end $$;

create or replace function public.admin_avanzar_pedido(p_token uuid, p_numero text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.usuarios;
  o       public.ordenes_compra;
  v_paso  smallint;
  v_estado text;
begin
  v_actor := public._exigir_permiso(p_token, 'PEDIDOS_GESTIONAR');
  select * into o from public.ordenes_compra where numero_orden = p_numero for update;
  if o.numero_orden is null then raise exception 'ORDEN_NO_ENCONTRADA'; end if;
  if o.paso_tracking not in (1, 2, 3) then raise exception 'PEDIDO_NO_AVANZA'; end if;
  v_paso := o.paso_tracking + 1;
  v_estado := case v_paso
    when 2 then case when o.metodo_entrega = 'pickup' then 'Listo para retiro' else 'En camino' end
    when 3 then case when o.metodo_entrega = 'pickup' then 'Listo para retiro' else 'En reparto' end
    else case when o.metodo_entrega = 'pickup' then 'Retirado en tienda' else 'Entregado' end end;
  perform public._registrar_paso(o, v_paso, v_estado);
  perform seguridad.auditar(v_actor.usuario_id, v_actor.rol, 'PEDIDO_AVANZADO', o.numero_orden,
                            jsonb_build_object('paso', v_paso, 'estado', v_estado));
  return jsonb_build_object('numero', o.numero_orden, 'paso', v_paso, 'estado', v_estado);
end $$;

create or replace function public.admin_cancelar_pedido(p_token uuid, p_numero text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.usuarios;
  o       public.ordenes_compra;
begin
  v_actor := public._exigir_permiso(p_token, 'PEDIDOS_GESTIONAR');
  select * into o from public.ordenes_compra where numero_orden = p_numero for update;
  if o.numero_orden is null then raise exception 'ORDEN_NO_ENCONTRADA'; end if;
  if o.paso_tracking not in (1, 2) then raise exception 'ORDEN_NO_CANCELABLE'; end if;
  perform public._devolver_stock_de_orden(o, 'Pedido cancelado por la tienda');
  perform seguridad.auditar(v_actor.usuario_id, v_actor.rol, 'PEDIDO_CANCELADO', o.numero_orden);
  return jsonb_build_object('numero', o.numero_orden, 'estado', 'Cancelado');
end $$;

create or replace function public.admin_listar_auditoria(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_permiso(p_token, 'AUDITORIA_VER', 'SOLO_ADMIN_PRINCIPAL');
  return (select coalesce(jsonb_agg(fila order by (fila->>'id')::bigint desc), '[]'::jsonb) from (
            select jsonb_build_object(
                     'id', a.auditoria_id,
                     'fecha', a.ocurrido_en,
                     'accion', a.accion,
                     'actor', coalesce(u.nombre, 'Sistema'),
                     'rol', coalesce(r.nombre, a.actor_rol),
                     'objetivo', case when a.objetivo ~ '^[0-9a-f-]{36}$'
                                      then coalesce((select seguridad.enmascarar_nombre(x.nombre) from public.usuarios x
                                                      where x.usuario_id::text = a.objetivo), 'Cuenta')
                                      else a.objetivo end,
                     'detalle', a.detalle) as fila
              from seguridad.auditoria a
              left join public.usuarios u on u.usuario_id = a.actor_id
              left join seguridad.roles r on r.codigo = a.actor_rol
             order by a.auditoria_id desc
             limit 200) t);
end $$;

create or replace function public.admin_reporte_dw(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_permiso(p_token, 'REPORTES_VER');
  return dw.reporte_dw();
end $$;

create or replace function public.admin_actualizar_dw(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor public.usuarios;
begin
  v_actor := public._exigir_permiso(p_token, 'REPORTES_VER');
  perform seguridad.auditar(v_actor.usuario_id, v_actor.rol, 'ETL_EJECUTADO', 'dw.cargar_datos_dw');
  return dw.cargar_datos_dw();
end $$;

create or replace function public.admin_medir_paralelismo(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_permiso(p_token, 'REPORTES_VER');
  return dw.medir_paralelismo();
end $$;

create or replace function public._filas_por_fragmento()
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_tabla   text;
  v_filas   bigint;
  v_conteos jsonb := '{}'::jsonb;
begin
  perform set_config('statement_timeout', '20s', true);
  for v_tabla in
    select c.oid::regclass::text from pg_catalog.pg_partition_tree('dw.fact_ventas') t
      join pg_catalog.pg_class c on c.oid = t.relid where c.relkind = 'f'
  loop
    begin
      execute format('select count(*) from %s', v_tabla) into v_filas;
    exception when others then
      v_filas := -1;
    end;
    v_conteos := v_conteos || jsonb_build_object(v_tabla, v_filas);
  end loop;
  return v_conteos;
end $$;

create or replace function public._filas_remotas()
returns bigint language sql set search_path = '' as $$
  select case when bool_or(v::bigint < 0) then -1 else sum(v::bigint) end
    from jsonb_each_text(public._filas_por_fragmento()) as f(k, v);
$$;

create or replace function public._sincronizaciones_remotas()
returns jsonb language plpgsql set search_path = '' as $$
declare v_resultado jsonb;
begin
  if to_regclass('dw.sincronizaciones_replica') is null then return null; end if;
  perform set_config('statement_timeout', '8s', true);
  execute $q$
    select jsonb_build_object(
      'conectada', true,
      'cada', '1 minuto',
      'total', (select count(*) from dw.sincronizaciones_replica),
      'ultimas', coalesce(jsonb_agg(jsonb_build_object(
                   'id', s.sincronizacion_id, 'modo', s.modo, 'terminada_en', s.terminada_en, 'estado', s.estado,
                   'filas', s.filas_cambiadas, 'seq_hasta', s.seq_hasta, 'retraso_segundos', s.retraso_segundos, 'detalle', s.detalle,
                   'milisegundos', round(extract(epoch from (s.terminada_en - s.iniciada_en)) * 1000))
                 order by s.sincronizacion_id desc), '[]'::jsonb),
      'verificaciones', (select coalesce(jsonb_agg(jsonb_build_object(
                                  'id', v.verificacion_id, 'en', v.en, 'tablas', v.tablas_revisadas, 'diferencias', v.diferencias,
                                  'reparadas', v.reparadas, 'milisegundos', v.milisegundos, 'detalle', v.detalle)
                                order by v.verificacion_id desc), '[]'::jsonb)
                           from (select * from dw.verificaciones_replica order by verificacion_id desc limit 3) v))
      from (select * from dw.sincronizaciones_replica order by sincronizacion_id desc limit 5) s
  $q$ into v_resultado;
  return v_resultado;
exception when others then
  return jsonb_build_object('conectada', false);
end $$;

create or replace function public._estado_cdc()
returns jsonb language plpgsql stable set search_path = '' as $$
declare v_estado jsonb;
begin
  if to_regprocedure('replicacion.estado()') is null then return null; end if;
  execute 'select replicacion.estado()' into v_estado;
  return v_estado;
end $$;

create or replace function public._sincronizaciones_guardadas()
returns jsonb language plpgsql stable set search_path = '' as $$
declare v_resultado jsonb;
begin
  if to_regclass('dw.estado_remoto') is null then return null; end if;
  execute $q$
    select e.sincronizaciones
           || jsonb_build_object(
                'leido_hace_segundos', round(extract(epoch from (now() - e.actualizado_en))),
                'ultimas', coalesce((select jsonb_agg(u.fila || jsonb_build_object(
                                            'hace_segundos', round(extract(epoch from (now() - (u.fila ->> 'terminada_en')::timestamptz))))
                                            order by u.orden)
                                       from jsonb_array_elements(e.sincronizaciones -> 'ultimas') with ordinality u(fila, orden)), '[]'::jsonb),
                'verificaciones', coalesce((select jsonb_agg(v.fila || jsonb_build_object(
                                                   'hace_segundos', round(extract(epoch from (now() - (v.fila ->> 'en')::timestamptz))))
                                                   order by v.orden)
                                              from jsonb_array_elements(e.sincronizaciones -> 'verificaciones') with ordinality v(fila, orden)), '[]'::jsonb))
      from dw.estado_remoto e
  $q$ into v_resultado;
  return v_resultado;
end $$;

create or replace function public.admin_estado_bd(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_permiso(p_token, 'REPORTES_VER');
  return jsonb_build_object(
    'motor', current_setting('server_version'),
    'ultima_carga', (select to_jsonb(c) from dw.cargas c order by c.carga_id desc limit 1),
    'cargas_programadas', (select coalesce(jsonb_agg(jsonb_build_object('nombre', j.jobname, 'horario', j.schedule, 'activa', j.active)), '[]'::jsonb) from cron.job j),
    'fragmentos', (select coalesce(jsonb_agg(jsonb_build_object(
                            'tabla', t.relid::text,
                            'nivel', t.level,
                            'tipo', case c.relkind when 'f' then 'REMOTO (réplica)' when 'p' then 'PARTICIONADA' else 'LOCAL' end,
                            'rango', pg_catalog.pg_get_expr(c.relpartbound, c.oid),
                            'filas', case c.relkind
                                       when 'f' then (select (e.filas_por_fragmento ->> t.relid::text)::bigint from dw.estado_remoto e)
                                       when 'p' then null
                                       else greatest(c.reltuples, 0)::bigint end)
                          order by t.level, t.relid::text), '[]'::jsonb)
                     from pg_catalog.pg_partition_tree('dw.fact_ventas') t
                     join pg_catalog.pg_class c on c.oid = t.relid
                    where t.level > 0),
    'distribucion', (select coalesce(jsonb_agg(jsonb_build_object(
                              'datos', m.datos, 'nodo', m.nodo, 'tipo', m.tipo, 'criterio', m.criterio, 'motivo', m.motivo)
                            order by m.orden), '[]'::jsonb)
                       from dw.mapa_distribucion m),
    'replicacion', jsonb_build_object(
      'cambios', public._estado_cdc(),
      'extraccion', public._sincronizaciones_guardadas(),
      'publicacion', (select jsonb_build_object('nombre', p.pubname,
                                                'tablas', (select count(*) from pg_catalog.pg_publication_tables pt where pt.pubname = p.pubname))
                        from pg_catalog.pg_publication p where p.pubname = 'pub_tienda'),
      'suscriptores', (select coalesce(jsonb_agg(jsonb_build_object(
                                'nombre', r.application_name, 'estado', r.state,
                                'retraso_escritura', r.write_lag, 'retraso_aplicacion', r.replay_lag,
                                'ultima_respuesta', r.reply_time)), '[]'::jsonb)
                         from pg_catalog.pg_stat_replication r),
      'slots', (select coalesce(jsonb_agg(jsonb_build_object(
                         'nombre', s.slot_name, 'activo', s.active,
                         'wal_retenido', pg_catalog.pg_size_pretty(pg_catalog.pg_wal_lsn_diff(pg_catalog.pg_current_wal_lsn(), s.restart_lsn)))), '[]'::jsonb)
                  from pg_catalog.pg_replication_slots s where s.slot_type = 'logical')),
    'paralelismo', jsonb_build_object(
      'workers_maximos', current_setting('max_parallel_workers')::integer,
      'pruebas', (select coalesce(jsonb_agg(jsonb_build_object(
                           'consulta', x.consulta, 'workers_pedidos', x.workers_pedidos,
                           'workers_usados', x.workers_usados, 'milisegundos', x.milisegundos,
                           'nodo_raiz', x.nodo_raiz, 'ejecutada_en', x.ejecutada_en)
                         order by x.consulta, x.workers_pedidos), '[]'::jsonb)
                    from (select distinct on (consulta, workers_pedidos) *
                            from dw.pruebas_paralelismo
                           order by consulta, workers_pedidos, prueba_id desc) x))
  );
end $$;

drop function if exists public.admin_actualizar_grado(uuid, text, text, numeric, integer);

revoke all on function public._slug(text) from public, anon, authenticated;
revoke all on function public._precio_psa_desde_raw(text, numeric) from public, anon, authenticated;
revoke all on function public._grados_json(text) from public, anon, authenticated;
revoke all on function public._set_para_producto(jsonb) from public, anon, authenticated;
revoke all on function public._sku_libre(text) from public, anon, authenticated;
revoke all on function public._crear_grado(text, jsonb, boolean, numeric) from public, anon, authenticated;
grant execute on function public.admin_listar_productos(uuid) to anon, authenticated;
grant execute on function public.admin_listar_sets(uuid) to anon, authenticated;
grant execute on function public.admin_crear_producto(uuid, jsonb) to anon, authenticated;
grant execute on function public.admin_editar_producto(uuid, text, jsonb) to anon, authenticated;
grant execute on function public.admin_actualizar_precio(uuid, text, text, numeric, integer) to anon, authenticated;
grant execute on function public.admin_registrar_ingreso(uuid, text, text, integer, text) to anon, authenticated;
grant execute on function public.admin_eliminar_producto(uuid, text) to anon, authenticated;
grant execute on function public.admin_cambiar_activo(uuid, text, boolean) to anon, authenticated;
grant execute on function public.admin_listar_movimientos(uuid, text) to anon, authenticated;
grant execute on function public.admin_listar_reposiciones(uuid) to anon, authenticated;
revoke all on function public._filas_remotas() from public, anon, authenticated;
revoke all on function public._filas_por_fragmento() from public, anon, authenticated;
revoke all on function public._estado_cdc() from public, anon, authenticated;
revoke all on function public._sincronizaciones_remotas() from public, anon, authenticated;
revoke all on function public._sincronizaciones_guardadas() from public, anon, authenticated;
grant execute on function public.admin_listar_usuarios(uuid) to anon, authenticated;
grant execute on function public.admin_cambiar_rol(uuid, text, text) to anon, authenticated;
grant execute on function public.admin_reporte_dw(uuid) to anon, authenticated;
grant execute on function public.admin_actualizar_dw(uuid) to anon, authenticated;
grant execute on function public.admin_medir_paralelismo(uuid) to anon, authenticated;
grant execute on function public.admin_estado_bd(uuid) to anon, authenticated;
grant execute on function public.admin_listar_pedidos(uuid) to anon, authenticated;
grant execute on function public.admin_avanzar_pedido(uuid, text) to anon, authenticated;
grant execute on function public.admin_cancelar_pedido(uuid, text) to anon, authenticated;
grant execute on function public.admin_listar_auditoria(uuid) to anon, authenticated;

create or replace function public.admin_ver_entrega(p_token uuid, p_numero text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.usuarios;
  o       public.ordenes_compra;
  v_datos jsonb;
begin
  v_actor := public._exigir_permiso(p_token, 'DATOS_CLIENTE_VER');
  select * into o from public.ordenes_compra where numero_orden = p_numero;
  if o.numero_orden is null then raise exception 'ORDEN_NO_ENCONTRADA'; end if;
  v_datos := coalesce(seguridad.descifrar(o.datos_comprador_cifrados)::jsonb, '{}'::jsonb);
  perform seguridad.auditar(v_actor.usuario_id, v_actor.rol, 'DATOS_CLIENTE_VISTOS', o.numero_orden,
                            jsonb_build_object('cliente', o.usuario_id, 'motivo', 'Preparar la entrega del pedido'));
  return jsonb_build_object(
    'numero', o.numero_orden,
    'metodo_entrega', o.metodo_entrega,
    'nombre', v_datos->>'buyerName',
    'telefono', v_datos->>'buyerPhone',
    'email', v_datos->>'buyerEmail',
    'direccion', case when o.metodo_entrega = 'pickup' then 'Retiro en tienda' else v_datos->>'shippingAddress' end,
    'cedula', seguridad.enmascarar_cedula(v_datos->>'buyerId'));
end $$;

create or replace function public.exportar_mis_datos(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u public.usuarios := public._sesion(p_token);
begin
  if u.usuario_id is null then raise exception 'SESION_INVALIDA'; end if;
  perform seguridad.auditar(u.usuario_id, u.rol, 'DATOS_EXPORTADOS', u.usuario_id::text);
  return jsonb_build_object(
    'generado_en', now(),
    'responsable', 'Graded & Sealed TCG (proyecto académico de la PUCE)',
    'ley', 'Ley Orgánica de Protección de Datos Personales del Ecuador (derecho de acceso y portabilidad)',
    'perfil', public._usuario_json(u.usuario_id, null) - 'token_sesion' - 'permisos' - 'sesion_expira_en',
    'direcciones', (select coalesce(jsonb_agg(jsonb_build_object(
                             'direccion', seguridad.descifrar(d.calle_cifrada), 'ciudad', d.ciudad,
                             'predeterminada', d.es_predeterminada, 'creada_en', d.creado_en) order by d.creado_en), '[]'::jsonb)
                      from public.direcciones_envio d where d.usuario_id = u.usuario_id),
    'tarjetas', (select coalesce(jsonb_agg(jsonb_build_object(
                          'marca', t.marca_tarjeta, 'terminacion', t.ultimos_4_digitos,
                          'titular', seguridad.descifrar(t.titular_cifrado),
                          'vence', lpad(t.mes_expiracion::text, 2, '0') || '/' || t.anio_expiracion) order by t.creado_en), '[]'::jsonb)
                   from public.metodos_pago_tokenizados t where t.usuario_id = u.usuario_id),
    'pedidos', (select coalesce(jsonb_agg(jsonb_build_object(
                         'numero', o.numero_orden, 'fecha', o.fecha_creacion, 'estado', o.estado, 'total', o.total,
                         'entrega', o.metodo_entrega,
                         'productos', (select coalesce(jsonb_agg(jsonb_build_object('sku', i.sku, 'grado', i.grado,
                                                                                     'cantidad', i.cantidad, 'precio', i.precio_unitario)), '[]'::jsonb)
                                         from public.items_orden i where i.numero_orden = o.numero_orden))
                       order by o.fecha_creacion desc), '[]'::jsonb)
                  from public.ordenes_compra o where o.usuario_id = u.usuario_id),
    'accesos_a_tus_datos', (select coalesce(jsonb_agg(jsonb_build_object(
                                     'fecha', a.ocurrido_en, 'accion', a.accion, 'por', coalesce(r.nombre, 'Tú')) order by a.ocurrido_en desc), '[]'::jsonb)
                              from seguridad.auditoria a
                              left join seguridad.roles r on r.codigo = a.actor_rol and a.actor_id is distinct from u.usuario_id
                             where a.objetivo = u.usuario_id::text
                                or a.detalle->>'cliente' = u.usuario_id::text));
end $$;

create or replace function public.eliminar_mi_cuenta(p_token uuid, p_password text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u public.usuarios := public._sesion(p_token);
begin
  if u.usuario_id is null then raise exception 'SESION_INVALIDA'; end if;
  if p_password is null or u.password_hash <> extensions.crypt(p_password, u.password_hash) then
    raise exception 'PASSWORD_ACTUAL_INCORRECTA';
  end if;
  if u.rol <> 'CLIENTE_REGISTRADO' then raise exception 'CUENTA_DE_EMPLEADO'; end if;
  if exists (select 1 from public.ordenes_compra where usuario_id = u.usuario_id and paso_tracking in (1, 2, 3)) then
    raise exception 'PEDIDOS_EN_CURSO';
  end if;

  update public.ordenes_compra
     set datos_comprador_cifrados = null, token_tarjeta = null
   where usuario_id = u.usuario_id;
  delete from public.metodos_pago_tokenizados where usuario_id = u.usuario_id;
  update public.direcciones_envio
     set calle_cifrada = seguridad.cifrar('Dirección eliminada por el cliente'), es_predeterminada = false
   where usuario_id = u.usuario_id;
  update public.usuarios
     set nombre = 'Cliente eliminado',
         email = 'eliminado-' || usuario_id::text || '@anonimo.invalid',
         cedula_hash = seguridad.huella('eliminado:' || usuario_id::text),
         cedula_cifrada = null,
         telefono_cifrado = null,
         password_hash = extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf')),
         token_hash = null,
         sesion_expira_en = null,
         eliminado_en = now(),
         actualizado_en = now()
   where usuario_id = u.usuario_id;
  perform seguridad.auditar(u.usuario_id, u.rol, 'CUENTA_ELIMINADA', u.usuario_id::text,
                            jsonb_build_object('pedidos_conservados', (select count(*) from public.ordenes_compra where usuario_id = u.usuario_id)));
  return jsonb_build_object('eliminada', true);
end $$;

revoke all on function public.admin_ver_entrega(uuid, text) from public;
revoke all on function public.exportar_mis_datos(uuid) from public;
revoke all on function public.eliminar_mi_cuenta(uuid, text) from public;
grant execute on function public.admin_ver_entrega(uuid, text) to anon, authenticated;
grant execute on function public.exportar_mis_datos(uuid) to anon, authenticated;
grant execute on function public.eliminar_mi_cuenta(uuid, text) to anon, authenticated;

alter table dw.estado_remoto add column if not exists filas_por_fragmento jsonb;

create table if not exists dw.mapa_distribucion (
  orden    smallint primary key,
  datos    text not null,
  nodo     text not null,
  tipo     varchar(25) not null check (tipo in ('SOLO_PRINCIPAL', 'REPLICADA', 'FRAGMENTO_VERTICAL', 'FRAGMENTO_HORIZONTAL')),
  criterio text not null,
  motivo   text not null
);
alter table dw.mapa_distribucion enable row level security;
revoke all on dw.mapa_distribucion from public, anon, authenticated;

insert into dw.mapa_distribucion (orden, datos, nodo, tipo, criterio, motivo) values
  (1, 'usuarios, direcciones_envio, metodos_pago_tokenizados', 'Principal (Oregón)', 'SOLO_PRINCIPAL',
   'Datos personales cifrados', 'La cédula, el teléfono, la dirección y el titular están cifrados con la clave del Vault y nunca salen del nodo principal (LOPDP).'),
  (2, 'seguridad.auditoria, seguridad.intentos, seguridad.roles', 'Principal (Oregón)', 'SOLO_PRINCIPAL',
   'Seguridad', 'La auditoría y los bloqueos viven junto a los datos que protegen.'),
  (3, 'productos, certificaciones_psa, sets_expansiones, categorias_producto, detalles_cartas, detalles_sellados, historial_precios',
   'Principal + réplica (São Paulo)', 'REPLICADA', 'Copia completa',
   'El catálogo lo lee todo el mundo y cambia poco: la réplica puede responder consultas sin cargar la tienda.'),
  (4, 'movimientos_stock, reposiciones', 'Principal + réplica (São Paulo)', 'REPLICADA', 'Copia completa',
   'El historial de bodega queda respaldado fuera del principal.'),
  (5, 'ordenes_compra, items_orden, eventos_tracking', 'Principal completa + réplica sin datos personales', 'FRAGMENTO_VERTICAL',
   'Solo importes, estado, entrega y cliente_ref',
   'La réplica sirve para reportes de ventas: el comprador viaja como seudónimo HMAC (cliente_ref), nunca su nombre ni su cédula.'),
  (6, 'dw.fact_ventas_2026 (Sierra, Costa, Oriente-Insular)', 'Principal (Oregón)', 'FRAGMENTO_HORIZONTAL',
   'Año en curso, LIST por región', 'Datos calientes: el ETL escribe cada hora y los reportes los leen al instante.'),
  (7, 'dw.fact_ventas_2027', 'Principal (Oregón)', 'FRAGMENTO_HORIZONTAL',
   'Año siguiente, vacío', 'Lista para que el ETL no falle el 1 de enero.'),
  (8, 'dw.fact_ventas_2024, dw.fact_ventas_2025', 'Réplica (São Paulo)', 'FRAGMENTO_HORIZONTAL',
   'Años cerrados, RANGE por fecha (un fragmento por año)',
   'Datos fríos de solo lectura: liberan espacio del plan gratis del principal. dw.archivar_anio() mueve cada año cuando se cierra.')
on conflict (orden) do update
  set datos = excluded.datos, nodo = excluded.nodo, tipo = excluded.tipo, criterio = excluded.criterio, motivo = excluded.motivo;

create or replace function dw.refrescar_estado_remoto()
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_fragmentos jsonb := public._filas_por_fragmento();
  v_filas bigint;
  v_sincronizaciones jsonb := public._sincronizaciones_remotas();
begin
  select case when bool_or(v::bigint < 0) then -1 else sum(v::bigint) end into v_filas
    from jsonb_each_text(v_fragmentos) as f(k, v);
  insert into dw.estado_remoto (id, filas_historico, filas_por_fragmento, sincronizaciones, actualizado_en)
  values (true, v_filas, v_fragmentos, v_sincronizaciones, now())
  on conflict (id) do update
     set filas_historico = excluded.filas_historico,
         filas_por_fragmento = excluded.filas_por_fragmento,
         sincronizaciones = excluded.sincronizaciones,
         actualizado_en = excluded.actualizado_en;
  return jsonb_build_object('filas_remotas', v_filas, 'conectada', v_sincronizaciones -> 'conectada');
end $$;

create extension if not exists postgres_fdw with schema extensions;
create extension if not exists dblink with schema extensions;

create server if not exists nodo_replica foreign data wrapper postgres_fdw
  options (host 'aws-0-sa-east-1.pooler.supabase.com', port '5432', dbname 'postgres',
           fetch_size '5000', batch_size '1000', use_remote_estimate 'true');

create user mapping if not exists for postgres server nodo_replica
  options (user 'distribuidor.ihniatltljigvbmjccjr', password 'CONTRASEÑA_DEL_DISTRIBUIDOR');

create or replace function dw._crear_fragmento_remoto(p_anio integer)
returns text language plpgsql set search_path = '' as $$
declare v_tabla text := format('fact_ventas_%s', p_anio);
begin
  perform t.tabla from extensions.dblink('nodo_replica', format('select dw.crear_archivo(%s)', p_anio)) as t(tabla text);
  execute format($t$
    create foreign table if not exists dw.%1$I (
      venta_id bigint not null,
      numero_orden varchar(40) not null,
      fecha date not null,
      tiempo_id integer not null,
      producto_sku varchar(80) not null,
      grado varchar(10) not null,
      ciudad varchar(60) not null,
      region varchar(20) not null,
      metodo_entrega varchar(20) not null,
      metodo_pago varchar(20) not null,
      cantidad smallint not null,
      precio_unitario numeric(12, 2) not null,
      subtotal numeric(12, 2) not null,
      cancelada boolean not null,
      origen varchar(10) not null
    ) server nodo_replica options (schema_name 'dw', table_name %1$L)$t$, v_tabla);
  if not exists (select 1 from pg_catalog.pg_constraint where conrelid = ('dw.' || v_tabla)::regclass and conname = 'fact_ventas_cantidad_check') then
    execute format('alter foreign table dw.%I add constraint fact_ventas_cantidad_check check (cantidad > 0)', v_tabla);
    execute format($c$alter foreign table dw.%I add constraint fact_ventas_origen_check check (origen in ('REAL', 'SINTETICO'))$c$, v_tabla);
  end if;
  execute format('revoke all on dw.%I from public, anon, authenticated', v_tabla);
  return 'dw.' || v_tabla;
end $$;

create or replace function dw.archivar_anio(p_anio integer)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_tabla    text := format('fact_ventas_%s', p_anio);
  v_temporal text := format('fact_ventas_%s_por_archivar', p_anio);
  v_tipo     "char";
  v_filas    bigint;
  v_remotas  bigint;
  v_inicio   timestamptz := clock_timestamp();
begin
  if p_anio >= extract(year from now())::integer then raise exception 'ANIO_NO_CERRADO'; end if;
  select c.relkind into v_tipo from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'dw' and c.relname = v_tabla;
  if v_tipo is null then raise exception 'ANIO_SIN_DATOS'; end if;
  if v_tipo = 'f' then raise exception 'ANIO_YA_ARCHIVADO'; end if;

  execute format('alter table dw.fact_ventas detach partition dw.%I', v_tabla);
  execute format('alter table dw.%I rename to %I', v_tabla, v_temporal);
  perform dw._crear_fragmento_remoto(p_anio);
  execute format('select count(*) from dw.%I', v_temporal) into v_filas;
  execute format('insert into dw.%I select * from dw.%I', v_tabla, v_temporal);
  execute format('select count(*) from dw.%I', v_tabla) into v_remotas;
  if v_remotas <> v_filas then raise exception 'ARCHIVO_INCOMPLETO: % de % filas', v_remotas, v_filas; end if;
  execute format('alter table dw.fact_ventas attach partition dw.%I for values from (%L) to (%L)',
                 v_tabla, make_date(p_anio, 1, 1), make_date(p_anio + 1, 1, 1));
  execute format('drop table dw.%I cascade', v_temporal);
  return jsonb_build_object('anio', p_anio, 'filas_movidas', v_filas, 'nodo', 'réplica (São Paulo)',
                            'milisegundos', round(extract(epoch from clock_timestamp() - v_inicio) * 1000));
end $$;

do $$
begin
  if to_regclass('dw.fact_ventas_historico') is not null then
    execute 'alter table dw.fact_ventas detach partition dw.fact_ventas_historico';
    execute 'drop foreign table dw.fact_ventas_historico';
  end if;
end $$;

select dw._crear_fragmento_remoto(2024);
select dw._crear_fragmento_remoto(2025);

do $$
declare v_anio integer;
begin
  foreach v_anio in array array[2024, 2025] loop
    if not exists (select 1 from pg_catalog.pg_inherits where inhrelid = format('dw.fact_ventas_%s', v_anio)::regclass) then
      execute format('alter table dw.fact_ventas attach partition dw.%I for values from (%L) to (%L)',
                     format('fact_ventas_%s', v_anio), make_date(v_anio, 1, 1), make_date(v_anio + 1, 1, 1));
    end if;
  end loop;
end $$;

create foreign table if not exists dw.sincronizaciones_replica (
  sincronizacion_id bigint not null,
  iniciada_en timestamptz not null,
  terminada_en timestamptz,
  filas_cambiadas integer not null,
  estado varchar(10) not null,
  detalle jsonb not null
) server nodo_replica options (schema_name 'replica', table_name 'sincronizaciones');
alter foreign table dw.sincronizaciones_replica add column if not exists modo varchar(12);
alter foreign table dw.sincronizaciones_replica add column if not exists seq_hasta bigint;
alter foreign table dw.sincronizaciones_replica add column if not exists retraso_segundos numeric(10, 1);

create foreign table if not exists dw.verificaciones_replica (
  verificacion_id  bigint not null,
  en               timestamptz not null,
  tablas_revisadas smallint not null,
  diferencias      smallint not null,
  reparadas        text[] not null,
  detalle          jsonb not null,
  milisegundos     integer
) server nodo_replica options (schema_name 'replica', table_name 'verificaciones');

revoke all on dw.sincronizaciones_replica, dw.verificaciones_replica from public, anon, authenticated;
revoke all on function dw._crear_fragmento_remoto(integer) from public, anon, authenticated;
revoke all on function dw.archivar_anio(integer) from public, anon, authenticated;

create schema if not exists replicacion;
revoke all on schema replicacion from public, anon, authenticated;

create table if not exists replicacion.tablas (
  tabla    text primary key,
  clave    text[] not null,
  columnas text[] not null,
  orden    smallint not null unique
);

insert into replicacion.tablas (tabla, clave, columnas, orden) values
  ('categorias_producto', '{slug_categoria}', '{slug_categoria,nombre_categoria,descripcion,orden}', 1),
  ('sets_expansiones', '{codigo_set}', '{codigo_set,nombre_set,era,anio_lanzamiento}', 2),
  ('productos', '{sku}', '{sku,nombre,tipo_discriminador,slug_categoria,codigo_set,descripcion,imagen_url,rendimiento_anual,origen,activo,creado_en}', 3),
  ('detalles_cartas', '{producto_sku}', '{producto_sku,numero_carta,rareza,tipo_energia}', 4),
  ('detalles_sellados', '{producto_sku}', '{producto_sku,gramaje_gramos,cantidad_sobres_interior,tiene_celofan,es_pesado_verificado,estado_sellado}', 5),
  ('certificaciones_psa', '{producto_sku,grado}', '{producto_sku,grado,numero_certificacion,precio,stock_disponible,stock_minimo,cantidad_reposicion}', 6),
  ('historial_precios', '{producto_sku,grado,mes}', '{producto_sku,grado,mes,precio_usd}', 7),
  ('ordenes_compra', '{numero_orden}', '{numero_orden,fecha_creacion,estado,subtotal,impuesto_iva,tarifa_envio,total,metodo_pago,metodo_entrega,paso_tracking}', 8),
  ('items_orden', '{numero_orden,sku,grado}', '{numero_orden,sku,grado,cantidad,precio_unitario,subtotal}', 9),
  ('eventos_tracking', '{evento_id}', '{evento_id,numero_orden,paso,descripcion,creado_en}', 10),
  ('movimientos_stock', '{movimiento_id}', '{movimiento_id,producto_sku,grado,tipo,cantidad,stock_resultante,referencia,nota,creado_en}', 11),
  ('reposiciones', '{reposicion_id}', '{reposicion_id,producto_sku,grado,cantidad,estado,fecha_pedido,fecha_llegada,recibida_en}', 12)
on conflict (tabla) do update set clave = excluded.clave, columnas = excluded.columnas, orden = excluded.orden;

create table if not exists replicacion.cambios (
  seq   bigserial primary key,
  tabla text not null references replicacion.tablas (tabla),
  op    char(1) not null check (op in ('I', 'U', 'D')),
  clave jsonb not null,
  fila  jsonb,
  en    timestamptz not null default clock_timestamp()
);
create index if not exists cambios_en_idx on replicacion.cambios (en);

create table if not exists replicacion.confirmaciones (
  nodo          text primary key,
  seq           bigint not null default 0,
  confirmado_en timestamptz,
  verificado_en timestamptz
);
insert into replicacion.confirmaciones (nodo) values ('replica_sao_paulo') on conflict (nodo) do nothing;

alter table replicacion.tablas enable row level security;
alter table replicacion.cambios enable row level security;
alter table replicacion.confirmaciones enable row level security;

create or replace function replicacion._clave_de(p_tabla text, p_registro jsonb)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_object_agg(k, p_registro -> k)
    from replicacion.tablas t, unnest(t.clave) k
   where t.tabla = p_tabla;
$$;

create or replace function replicacion.cliente_ref(p_usuario_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select left(seguridad.huella('cliente:' || p_usuario_id::text), 32);
$$;

create or replace function replicacion._fila(p_tabla text, p_registro jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_object_agg(k, p_registro -> k)
         || case when p_tabla = 'ordenes_compra'
                 then jsonb_build_object('cliente_ref', replicacion.cliente_ref((p_registro ->> 'usuario_id')::uuid))
                 else '{}'::jsonb end
    from replicacion.tablas t, unnest(t.columnas) k
   where t.tabla = p_tabla;
$$;

create or replace function replicacion._capturar()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_nuevo jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_viejo jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_fila  jsonb;
begin
  if tg_op = 'DELETE' then
    insert into replicacion.cambios (tabla, op, clave) values (tg_table_name, 'D', replicacion._clave_de(tg_table_name, v_viejo));
    return null;
  end if;
  v_fila := replicacion._fila(tg_table_name, v_nuevo);
  if tg_op = 'UPDATE' then
    if v_fila = replicacion._fila(tg_table_name, v_viejo) then return null; end if;
    if replicacion._clave_de(tg_table_name, v_viejo) <> replicacion._clave_de(tg_table_name, v_nuevo) then
      insert into replicacion.cambios (tabla, op, clave) values (tg_table_name, 'D', replicacion._clave_de(tg_table_name, v_viejo));
    end if;
  end if;
  insert into replicacion.cambios (tabla, op, clave, fila)
  values (tg_table_name, left(tg_op, 1), replicacion._clave_de(tg_table_name, v_nuevo), v_fila);
  return null;
end $$;

do $$
declare v_tabla text;
begin
  for v_tabla in select tabla from replicacion.tablas order by orden loop
    execute format('drop trigger if exists capturar_cambios on public.%I', v_tabla);
    execute format('create trigger capturar_cambios after insert or update or delete on public.%I
                      for each row execute function replicacion._capturar()', v_tabla);
    execute format('create or replace view replicacion.%I as select %s%s from public.%I',
                   'v_' || v_tabla,
                   (select string_agg(quote_ident(c), ', ') from replicacion.tablas t, unnest(t.columnas) c where t.tabla = v_tabla),
                   case when v_tabla = 'ordenes_compra'
                        then ', replicacion.cliente_ref(usuario_id) as cliente_ref' else '' end,
                   v_tabla);
  end loop;
end $$;

create or replace function replicacion.huella_de(p_tabla text)
returns table (filas bigint, huella text)
language plpgsql stable security definer set search_path = '' set timezone = 'UTC' as $$
begin
  return query execute format(
    'select count(*), md5(coalesce(string_agg(x.f::text, ''|'' order by x.c::text), ''''))
       from (select replicacion._fila(%1$L, to_jsonb(t)) as f, replicacion._clave_de(%1$L, to_jsonb(t)) as c from public.%1$I t) x',
    p_tabla);
end $$;

create or replace view replicacion.huellas as
select t.tabla, h.filas, h.huella
  from replicacion.tablas t
  cross join lateral replicacion.huella_de(t.tabla) h;

create or replace function replicacion.estado()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'modo', 'CDC por triggers (cambios incrementales)',
    'tablas', (select count(*) from replicacion.tablas),
    'ultimo_cambio', (select max(seq) from replicacion.cambios),
    'confirmado', c.seq,
    'pendientes', (select count(*) from replicacion.cambios x where x.seq > c.seq),
    'mas_antiguo_pendiente_segundos', (select round(extract(epoch from now() - min(x.en))) from replicacion.cambios x where x.seq > c.seq),
    'confirmado_hace_segundos', round(extract(epoch from now() - c.confirmado_en)),
    'verificado_hace_segundos', round(extract(epoch from now() - c.verificado_en)),
    'cambios_24h', (select count(*) from replicacion.cambios x where x.en > now() - interval '24 hours'))
    from replicacion.confirmaciones c
   where c.nodo = 'replica_sao_paulo';
$$;

create or replace function replicacion.purgar()
returns integer language plpgsql set search_path = '' as $$
declare v_borrados integer;
begin
  delete from replicacion.cambios
   where seq <= (select min(seq) from replicacion.confirmaciones)
     and en < now() - interval '1 day';
  get diagnostics v_borrados = row_count;
  return v_borrados;
end $$;

do $$
begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'replicador') then
    create role replicador nologin;
  end if;
end $$;

drop policy if exists replicador_lee_cambios on replicacion.cambios;
create policy replicador_lee_cambios on replicacion.cambios for select to replicador using (true);
drop policy if exists replicador_confirma on replicacion.confirmaciones;
create policy replicador_confirma on replicacion.confirmaciones for all to replicador
  using (nodo = 'replica_sao_paulo') with check (nodo = 'replica_sao_paulo');

revoke all on all tables in schema replicacion from public, anon, authenticated;
revoke all on all functions in schema replicacion from public, anon, authenticated;
grant usage on schema replicacion to replicador;
grant select on replicacion.cambios, replicacion.huellas to replicador;
grant execute on function replicacion.cliente_ref(uuid), replicacion.huella_de(text) to replicador;
grant select, update (seq, confirmado_en, verificado_en) on replicacion.confirmaciones to replicador;
grant select on replicacion.v_categorias_producto, replicacion.v_sets_expansiones, replicacion.v_productos,
  replicacion.v_detalles_cartas, replicacion.v_detalles_sellados, replicacion.v_certificaciones_psa,
  replicacion.v_historial_precios, replicacion.v_ordenes_compra, replicacion.v_items_orden,
  replicacion.v_eventos_tracking, replicacion.v_movimientos_stock, replicacion.v_reposiciones to replicador;

select cron.unschedule(jobid) from cron.job where jobname = 'purgar_cambios_replicados';
select cron.schedule('purgar_cambios_replicados', '17 * * * *', 'select replicacion.purgar()');

select dw.refrescar_estado_remoto();
