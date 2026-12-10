create table if not exists dw.solicitudes_olap (
  solicitud_id bigserial primary key,
  carga_id bigint not null references dw.cargas (carga_id) on delete cascade,
  solicitada_en timestamptz not null default now(),
  atendida_en timestamptz
);

create table if not exists dw.estado_remoto (
  id boolean primary key default true check (id),
  filas_historico bigint,
  sincronizaciones jsonb,
  actualizado_en timestamptz not null default now()
);

alter table dw.solicitudes_olap enable row level security;
alter table dw.estado_remoto enable row level security;

create or replace function dw.cargar_datos_dw()
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_carga bigint;
  v_productos integer;
  v_ventas integer;
  v_movimientos integer;
begin
  insert into dw.cargas default values returning carga_id into v_carga;
  v_productos := dw.cargar_dimensiones();
  v_ventas := dw.cargar_ventas_reales();
  v_movimientos := dw.cargar_movimientos();
  update dw.cargas
     set terminada_en = clock_timestamp(), ventas_reales = v_ventas, movimientos = v_movimientos,
         estado = 'OLAP_EN_COLA', detalle = 'Datos cargados; las vistas OLAP se recalculan en segundo plano.'
   where carga_id = v_carga;
  insert into dw.solicitudes_olap (carga_id) values (v_carga);
  return jsonb_build_object('carga', v_carga, 'productos', v_productos, 'ventas_reales', v_ventas,
                            'movimientos', v_movimientos, 'olap', 'EN_COLA');
end $$;

create or replace function dw.atender_solicitudes_olap()
returns integer language plpgsql set search_path = '' as $$
declare
  v_cargas bigint[];
  v_olap text;
begin
  select array_agg(carga_id) into v_cargas from dw.solicitudes_olap where atendida_en is null;
  if v_cargas is null then return 0; end if;
  v_olap := dw.refrescar_olap();
  update dw.solicitudes_olap set atendida_en = clock_timestamp() where carga_id = any (v_cargas);
  update dw.cargas
     set terminada_en = clock_timestamp(),
         estado = case when v_olap = 'OK' then 'OK' else 'PARCIAL' end, detalle = v_olap
   where carga_id = any (v_cargas);
  return array_length(v_cargas, 1);
end $$;

create or replace function dw.refrescar_estado_remoto()
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_filas bigint := public._filas_remotas();
  v_sincronizaciones jsonb := public._sincronizaciones_remotas();
begin
  insert into dw.estado_remoto (id, filas_historico, sincronizaciones, actualizado_en)
  values (true, v_filas, v_sincronizaciones, now())
  on conflict (id) do update
     set filas_historico = excluded.filas_historico,
         sincronizaciones = excluded.sincronizaciones,
         actualizado_en = excluded.actualizado_en;
  return jsonb_build_object('filas_historico', v_filas, 'conectada', v_sincronizaciones -> 'conectada');
end $$;

create unique index if not exists mv_top_productos_idx on dw.mv_top_productos (producto_sku, nombre, categoria, expansion) nulls not distinct;
create unique index if not exists mv_ventas_region_idx on dw.mv_ventas_region (anio, region, provincia, metodo_entrega) nulls not distinct;

create or replace function dw.refrescar_vista(p_vista regclass)
returns void language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from pg_catalog.pg_matviews m
              where format('%I.%I', m.schemaname, m.matviewname)::regclass = p_vista and m.ispopulated) then
    execute format('refresh materialized view concurrently %s', p_vista);
  else
    execute format('refresh materialized view %s', p_vista);
  end if;
end $$;

create or replace function dw.refrescar_olap()
returns text language plpgsql set search_path = '' as $$
begin
  perform dw.refrescar_vista('dw.mv_ventas_mes_categoria');
  perform dw.refrescar_vista('dw.mv_top_productos');
  perform dw.refrescar_vista('dw.mv_ventas_region');
  return 'OK';
exception when others then
  return 'Vistas OLAP sin refrescar: ' || sqlerrm;
end $$;

revoke all on all functions in schema dw from public, anon, authenticated;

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
                                       from jsonb_array_elements(e.sincronizaciones -> 'ultimas') with ordinality u(fila, orden)), '[]'::jsonb))
      from dw.estado_remoto e
  $q$ into v_resultado;
  return v_resultado;
end $$;

create or replace function public.admin_actualizar_dw(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_admin(p_token);
  return dw.cargar_datos_dw();
end $$;

create or replace function public.admin_estado_bd(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_admin(p_token);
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
                                       when 'f' then (select e.filas_historico from dw.estado_remoto e)
                                       when 'p' then null
                                       else greatest(c.reltuples, 0)::bigint end)
                          order by t.level, t.relid::text), '[]'::jsonb)
                     from pg_catalog.pg_partition_tree('dw.fact_ventas') t
                     join pg_catalog.pg_class c on c.oid = t.relid
                    where t.level > 0),
    'replicacion', jsonb_build_object(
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

revoke all on function public._sincronizaciones_guardadas() from public, anon, authenticated;
grant execute on function public.admin_actualizar_dw(uuid) to anon, authenticated;
grant execute on function public.admin_estado_bd(uuid) to anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname in ('atender_olap_cada_minuto', 'estado_remoto_cada_minuto');
select cron.schedule('atender_olap_cada_minuto', '* * * * *', 'select dw.atender_solicitudes_olap()');
select cron.schedule('estado_remoto_cada_minuto', '* * * * *', 'select dw.refrescar_estado_remoto()');

select dw.refrescar_estado_remoto();
