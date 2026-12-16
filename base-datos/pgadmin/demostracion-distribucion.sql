select dw.cargar_2023();

select * from dw.mapa_fragmentos;

select tableoid::regclass as fragmento, count(*) as filas, min(fecha) as desde, max(fecha) as hasta
  from dw.fact_ventas
 group by tableoid
 order by desde;

select (select count(*) from dw.fact_ventas) as filas_tabla_global,
       (select count(*) from dw.fact_ventas_2023) + (select count(*) from dw.fact_ventas_2024)
     + (select count(*) from dw.fact_ventas_2025) + (select count(*) from dw.fact_ventas_2026)
     + (select count(*) from dw.fact_ventas_2027) as suma_de_fragmentos;

select 'filas de 2023 fuera de su rango' as prueba, count(*) as filas
  from dw.fact_ventas_2023 where fecha < '2023-01-01' or fecha >= '2024-01-01'
union all
select 'ventas repetidas entre fragmentos', count(*) - count(distinct venta_id) from dw.fact_ventas;

explain (verbose, costs off)
select region, sum(subtotal) from dw.fact_ventas
 where fecha between '2023-06-01' and '2024-06-30'
 group by region;

explain (verbose, costs off)
select count(*) from dw.fact_ventas where fecha >= '2026-01-01';

select coalesce(extract(year from fecha)::text, 'TOTAL') as anio,
       coalesce(region, 'Todas') as region,
       count(*) as ventas,
       sum(subtotal) as total
  from dw.fact_ventas
 group by rollup (extract(year from fecha), region)
 order by anio, region;

insert into dw.fact_ventas (venta_id, numero_orden, fecha, tiempo_id, producto_sku, grado, ciudad, region,
                            metodo_entrega, metodo_pago, cantidad, precio_unitario, subtotal, origen)
values (1, 'PRUEBA', '2026-12-01', 20261201, 'x', 'raw', 'Quito', 'Sierra', 'pickup', 'efectivo', 1, 1, 1, 'REAL');
