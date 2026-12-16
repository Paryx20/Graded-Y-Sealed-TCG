grant usage on schema dw to replicador;
grant select on dw.fact_ventas_2026, dw.fact_ventas_2027 to replicador;

insert into dw.mapa_distribucion (orden, datos, nodo, tipo, criterio, motivo)
values (9, 'dw.fact_ventas_2023', 'Computadora local (pgAdmin 4)', 'FRAGMENTO_HORIZONTAL', 'Año 2023, RANGE por fecha',
        'Tercer nodo: guarda su propio año y desde allí una sola consulta a dw.fact_ventas une la computadora, São Paulo y Oregón. '
        || 'Oregón no puede conectarse a una computadora, por eso solo se consulta desde ella.')
on conflict (orden) do update set datos = excluded.datos, nodo = excluded.nodo, tipo = excluded.tipo,
                                 criterio = excluded.criterio, motivo = excluded.motivo;
