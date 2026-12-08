create table if not exists movimientos_stock (
  movimiento_id    integer primary key autoincrement,
  producto_sku     text not null,
  grado            text not null,
  tipo             text not null check (tipo in ('VENTA', 'CANCELACION', 'INGRESO', 'REPOSICION')),
  cantidad         integer not null check (cantidad <> 0),
  stock_resultante integer not null check (stock_resultante >= 0),
  referencia       text,
  nota             text,
  creado_en        text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  foreign key (producto_sku, grado) references certificaciones_psa (producto_sku, grado) on delete cascade
);
create index if not exists idx_movimientos_producto on movimientos_stock (producto_sku, creado_en desc);

create table if not exists reposiciones (
  reposicion_id integer primary key autoincrement,
  producto_sku  text not null,
  grado         text not null,
  cantidad      integer not null check (cantidad > 0),
  estado        text not null default 'EN_CAMINO' check (estado in ('EN_CAMINO', 'RECIBIDA')),
  fecha_pedido  text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  fecha_llegada text not null,
  recibida_en   text,
  foreign key (producto_sku, grado) references certificaciones_psa (producto_sku, grado) on delete cascade
);
create unique index if not exists ux_reposicion_en_camino on reposiciones (producto_sku, grado) where estado = 'EN_CAMINO';

drop view if exists v_catalogo;
create view v_catalogo as
select p.sku,
       p.nombre,
       p.slug_categoria,
       p.tipo_discriminador,
       s.nombre_set,
       s.era,
       p.imagen_url,
       p.rendimiento_anual,
       (select json_group_object(c.grado, c.precio) from certificaciones_psa c where c.producto_sku = p.sku) as precios,
       (select json_group_object(c.grado, c.stock_disponible) from certificaciones_psa c where c.producto_sku = p.sku) as stock,
       (select json_group_array(h.precio_usd) from (
          select precio_usd from historial_precios
           where producto_sku = p.sku
             and grado = case when p.tipo_discriminador = 'PRODUCTO_SELLADO' then 'sealed' else 'psa10' end
           order by mes) h) as historial,
       p.descripcion,
       p.codigo_set,
       s.anio_lanzamiento,
       dc.numero_carta,
       dc.rareza,
       dc.tipo_energia,
       ds.cantidad_sobres_interior
  from productos p
  left join sets_expansiones s on s.codigo_set = p.codigo_set
  left join detalles_cartas dc on dc.producto_sku = p.sku
  left join detalles_sellados ds on ds.producto_sku = p.sku
 where p.activo = 1 and p.origen = 'BOVEDA';
