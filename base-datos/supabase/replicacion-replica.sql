create table if not exists public.categorias_producto (
  slug_categoria varchar(20) primary key,
  nombre_categoria varchar(80) not null,
  descripcion text,
  orden smallint not null
);

create table if not exists public.sets_expansiones (
  codigo_set varchar(40) primary key,
  nombre_set varchar(120) not null,
  era varchar(10) not null,
  anio_lanzamiento smallint not null
);

create table if not exists public.productos (
  sku varchar(60) primary key,
  nombre varchar(160) not null,
  tipo_discriminador varchar(20) not null,
  slug_categoria varchar(20) not null,
  codigo_set varchar(40),
  descripcion text,
  imagen_url text,
  rendimiento_anual numeric(5, 2),
  origen varchar(10) not null,
  activo boolean not null,
  creado_en timestamptz not null
);

create table if not exists public.detalles_cartas (
  producto_sku varchar(60) primary key,
  numero_carta varchar(20),
  rareza varchar(60) not null,
  tipo_energia varchar(30) not null
);

create table if not exists public.detalles_sellados (
  producto_sku varchar(60) primary key,
  gramaje_gramos numeric(7, 1),
  cantidad_sobres_interior smallint not null,
  tiene_celofan boolean not null,
  es_pesado_verificado boolean not null,
  estado_sellado varchar(120) not null
);

create table if not exists public.certificaciones_psa (
  producto_sku varchar(60) not null,
  grado varchar(10) not null,
  numero_certificacion varchar(20),
  precio numeric(10, 2) not null,
  stock_disponible integer not null,
  stock_minimo integer not null,
  cantidad_reposicion integer not null,
  primary key (producto_sku, grado)
);

create table if not exists public.historial_precios (
  producto_sku varchar(60) not null,
  grado varchar(10) not null,
  mes date not null,
  precio_usd numeric(10, 2) not null,
  primary key (producto_sku, grado, mes)
);

create table if not exists public.ordenes_compra (
  numero_orden varchar(30) primary key,
  fecha_creacion timestamptz not null,
  estado varchar(60) not null,
  subtotal numeric(10, 2) not null,
  impuesto_iva numeric(10, 2) not null,
  tarifa_envio numeric(6, 2) not null,
  total numeric(10, 2) not null,
  metodo_pago varchar(10) not null,
  metodo_entrega varchar(10) not null,
  paso_tracking smallint not null
);

create table if not exists public.items_orden (
  numero_orden varchar(30) not null,
  sku varchar(60) not null,
  grado varchar(10) not null,
  cantidad smallint not null,
  precio_unitario numeric(10, 2) not null,
  subtotal numeric(10, 2),
  primary key (numero_orden, sku, grado)
);

create table if not exists public.eventos_tracking (
  evento_id bigint primary key,
  numero_orden varchar(30) not null,
  paso smallint not null,
  descripcion varchar(200) not null,
  creado_en timestamptz not null
);

create table if not exists public.movimientos_stock (
  movimiento_id bigint primary key,
  producto_sku varchar(60) not null,
  grado varchar(10) not null,
  tipo varchar(15) not null,
  cantidad integer not null,
  stock_resultante integer not null,
  referencia varchar(40),
  nota varchar(200),
  creado_en timestamptz not null
);

create table if not exists public.reposiciones (
  reposicion_id bigint primary key,
  producto_sku varchar(60) not null,
  grado varchar(10) not null,
  cantidad integer not null,
  estado varchar(10) not null,
  fecha_pedido timestamptz not null,
  fecha_llegada timestamptz not null,
  recibida_en timestamptz
);

alter table public.categorias_producto enable row level security;
alter table public.sets_expansiones enable row level security;
alter table public.productos enable row level security;
alter table public.detalles_cartas enable row level security;
alter table public.detalles_sellados enable row level security;
alter table public.certificaciones_psa enable row level security;
alter table public.historial_precios enable row level security;
alter table public.ordenes_compra enable row level security;
alter table public.items_orden enable row level security;
alter table public.eventos_tracking enable row level security;
alter table public.movimientos_stock enable row level security;
alter table public.reposiciones enable row level security;

revoke all on all tables in schema public from anon, authenticated;
