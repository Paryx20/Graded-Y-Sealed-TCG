-- ==============================================================================
-- Graded & Sealed TCG - Esquema de la base local (SQLite)
-- Archivo: base-datos/sqlite/schema.sql
--
-- Es la traducción a SQLite de base-datos/supabase/schema.sql (mismas 13 tablas,
-- mismos nombres de columnas y la misma vista v_catalogo). La usa el servidor
-- Express (npm start); se crea sola la primera vez en base-datos/sqlite/tienda.sqlite.
--
-- Diferencias con PostgreSQL:
--   * Los booleanos son 0/1, las fechas texto ISO-8601 y los JSON texto.
--   * SQLite no tiene expresiones regulares: el formato de cédula, correo y
--     teléfono lo validan los modelos de servidor/modelos/.
--   * No hay RLS: el navegador nunca toca la base, solo la API de Express.
-- ==============================================================================

pragma foreign_keys = on;

-- ---------------------------------------------------------------- Catálogo

create table categorias_producto (
  slug_categoria   text primary key,
  nombre_categoria text not null,
  descripcion      text,
  orden            integer not null default 0
);

create table sets_expansiones (
  codigo_set       text primary key,
  nombre_set       text not null unique,
  era              text not null check (era in ('vintage', 'modern')),
  anio_lanzamiento integer not null check (anio_lanzamiento between 1996 and 2100)
);

create table productos (
  sku                text primary key,
  nombre             text not null,
  tipo_discriminador text not null check (tipo_discriminador in ('CARTA_INDIVIDUAL', 'PRODUCTO_SELLADO')),
  slug_categoria     text not null references categorias_producto (slug_categoria),
  codigo_set         text references sets_expansiones (codigo_set),
  descripcion        text,
  imagen_url         text,
  rendimiento_anual  real,
  origen             text not null default 'BOVEDA' check (origen in ('BOVEDA', 'API_TCG')),
  activo             integer not null default 1 check (activo in (0, 1)),
  creado_en          text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index idx_productos_categoria on productos (slug_categoria);
create index idx_productos_set on productos (codigo_set);

create table detalles_cartas (
  producto_sku text primary key references productos (sku) on delete cascade,
  numero_carta text,
  rareza       text not null,
  tipo_energia text not null
);

create table detalles_sellados (
  producto_sku             text primary key references productos (sku) on delete cascade,
  gramaje_gramos           real check (gramaje_gramos > 0),
  cantidad_sobres_interior integer not null default 1 check (cantidad_sobres_interior > 0),
  tiene_celofan            integer not null default 1,
  es_pesado_verificado     integer not null default 0,
  estado_sellado           text not null default 'Sellado de fábrica'
);

-- Una fila por producto y grado disponible: precio y stock reales de la bóveda
create table certificaciones_psa (
  producto_sku         text not null references productos (sku) on delete cascade,
  grado                text not null check (grado in ('raw', 'psa8', 'psa9', 'psa10', 'sealed')),
  numero_certificacion text unique,
  precio               real not null check (precio > 0),
  stock_disponible     integer not null default 0 check (stock_disponible >= 0),
  primary key (producto_sku, grado),
  check ((grado like 'psa%') = (numero_certificacion is not null))
);

create table historial_precios (
  producto_sku text not null references productos (sku) on delete cascade,
  grado        text not null,
  mes          text not null check (substr(mes, 9, 2) = '01'),
  precio_usd   real not null check (precio_usd > 0),
  primary key (producto_sku, grado, mes),
  foreign key (producto_sku, grado) references certificaciones_psa (producto_sku, grado) on delete cascade
);

-- ---------------------------------------------------------------- Clientes

create table usuarios (
  cedula_ruc     text primary key,
  nombre         text not null check (length(trim(nombre)) >= 5),
  email          text not null unique,
  telefono       text,
  rol            text not null default 'CLIENTE_REGISTRADO' check (rol in ('CLIENTE_REGISTRADO', 'ADMIN')),
  password_hash  text not null,
  token_sesion   text unique,
  ultimo_acceso  text,
  creado_en      text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  actualizado_en text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create table direcciones_envio (
  direccion_id      integer primary key autoincrement,
  usuario_cedula    text not null references usuarios (cedula_ruc) on delete cascade,
  calle_principal   text not null check (length(trim(calle_principal)) >= 8),
  ciudad            text not null,
  es_predeterminada integer not null default 0,
  creado_en         text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create unique index ux_direccion_predeterminada on direcciones_envio (usuario_cedula) where es_predeterminada = 1;

create table metodos_pago_tokenizados (
  token_tarjeta     text primary key,
  usuario_cedula    text not null references usuarios (cedula_ruc) on delete cascade,
  marca_tarjeta     text not null check (marca_tarjeta in ('Visa', 'Mastercard')),
  ultimos_4_digitos text not null check (length(ultimos_4_digitos) = 4),
  titular           text not null,
  mes_expiracion    integer not null check (mes_expiracion between 1 and 12),
  anio_expiracion   integer not null check (anio_expiracion >= 2024),
  creado_en         text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (usuario_cedula, marca_tarjeta, ultimos_4_digitos, mes_expiracion, anio_expiracion)
);

-- ---------------------------------------------------------------- Ventas

create table ordenes_compra (
  numero_orden          text primary key,
  usuario_cedula        text not null references usuarios (cedula_ruc),
  fecha_creacion        text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  estado                text not null default 'En preparación',
  subtotal              real not null check (subtotal >= 0),
  impuesto_iva          real not null check (impuesto_iva >= 0),
  tarifa_envio          real not null check (tarifa_envio >= 0),
  total                 real not null check (total >= 0),
  metodo_pago           text not null check (metodo_pago in ('TARJETA', 'EFECTIVO')),
  token_tarjeta         text references metodos_pago_tokenizados (token_tarjeta),
  metodo_entrega        text not null check (metodo_entrega in ('courier', 'quito', 'pickup')),
  direccion_envio_id    integer references direcciones_envio (direccion_id),
  guia_tracking         text unique,
  -- 0 cancelado · 1 preparación · 2 en camino / listo para retiro · 3 en reparto · 4 entregado / retirado
  paso_tracking         integer not null default 1 check (paso_tracking in (-1, 0, 1, 2, 3, 4)),
  intentos_verificacion integer not null default 0 check (intentos_verificacion between 0 and 3),
  detalle               text not null,
  check (metodo_pago = 'TARJETA' or token_tarjeta is null),
  check (metodo_pago <> 'EFECTIVO' or metodo_entrega = 'pickup'),
  check (metodo_entrega = 'pickup' or direccion_envio_id is not null)
);
create index idx_ordenes_usuario on ordenes_compra (usuario_cedula, fecha_creacion desc);

create table items_orden (
  numero_orden    text not null references ordenes_compra (numero_orden) on delete cascade,
  sku             text not null references productos (sku),
  grado           text not null check (grado in ('raw', 'psa8', 'psa9', 'psa10', 'sealed')),
  cantidad        integer not null check (cantidad > 0),
  precio_unitario real not null check (precio_unitario > 0),
  subtotal        real generated always as (cantidad * precio_unitario) stored,
  primary key (numero_orden, sku, grado)
);

create table eventos_tracking (
  evento_id    integer primary key autoincrement,
  numero_orden text not null references ordenes_compra (numero_orden) on delete cascade,
  paso         integer not null,
  descripcion  text not null,
  creado_en    text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index idx_eventos_orden on eventos_tracking (numero_orden, creado_en);

-- ---------------------------------------------------------------- Vista pública del catálogo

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
           order by mes) h) as historial
  from productos p
  left join sets_expansiones s on s.codigo_set = p.codigo_set
 where p.activo = 1 and p.origen = 'BOVEDA';
