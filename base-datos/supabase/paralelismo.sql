create or replace function dw._consultas_paralelismo()
returns table (nombre text, consulta text) language sql immutable set search_path = '' as $$
  values
    ('Ingresos por categoría y región',
     'select p.categoria, f.region, sum(f.subtotal), count(*) from dw.fact_ventas_2026 f join dw.dim_producto p on p.producto_sku = f.producto_sku and p.grado = f.grado group by p.categoria, f.region'),
    ('Ventas grandes del año',
     'select count(*), avg(f.subtotal) from dw.fact_ventas_2026 f where f.subtotal > 100 and not f.cancelada');
$$;

create or replace function dw._ejecutar_plan(p_consulta text, p_workers integer)
returns jsonb language plpgsql set search_path = '' as $$
declare v_plan jsonb;
begin
  perform set_config('max_parallel_workers_per_gather', p_workers::text, true);
  perform set_config('parallel_setup_cost', '0', true);
  perform set_config('parallel_tuple_cost', '0', true);
  perform set_config('min_parallel_table_scan_size', '0', true);
  perform set_config('enable_partitionwise_aggregate', 'on', true);
  execute 'explain (analyze, format json) ' || p_consulta into v_plan;
  return v_plan;
end $$;

create or replace function dw.medir_paralelismo()
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_consulta record;
  v_workers integer;
  v_plan jsonb;
  v_usados integer;
  v_resultados jsonb := '[]'::jsonb;
begin
  for v_consulta in select * from dw._consultas_paralelismo() loop
    foreach v_workers in array array[0, 2] loop
      v_plan := dw._ejecutar_plan(v_consulta.consulta, v_workers);
      select coalesce(sum(valor::integer), 0) into v_usados
        from jsonb_path_query(v_plan, 'strict $.**."Workers Launched"') valor;
      insert into dw.pruebas_paralelismo (consulta, workers_pedidos, workers_usados, milisegundos, nodo_raiz, plan)
      values (v_consulta.nombre, v_workers, v_usados, (v_plan->0->>'Execution Time')::numeric,
              v_plan->0->'Plan'->>'Node Type', v_plan);
      v_resultados := v_resultados || jsonb_build_object(
        'consulta', v_consulta.nombre, 'workers_pedidos', v_workers, 'workers_usados', v_usados,
        'milisegundos', round((v_plan->0->>'Execution Time')::numeric, 2),
        'nodo_raiz', v_plan->0->'Plan'->>'Node Type');
    end loop;
  end loop;
  perform set_config('max_parallel_workers_per_gather', '1', true);
  return v_resultados;
end $$;

revoke all on all functions in schema dw from public, anon, authenticated;
