create schema if not exists dw;
revoke all on schema dw from public, anon, authenticated;

create table if not exists dw.dim_tiempo (
  tiempo_id integer primary key,
  fecha date not null unique,
  anio smallint not null,
  trimestre smallint not null,
  mes smallint not null,
  nombre_mes varchar(12) not null,
  semana smallint not null,
  dia_semana smallint not null,
  nombre_dia varchar(12) not null,
  es_fin_de_semana boolean not null
);

create table if not exists dw.dim_ubicacion (
  ciudad varchar(60) primary key,
  provincia varchar(60) not null,
  region varchar(20) not null check (region in ('Sierra', 'Costa', 'Amazonía', 'Insular')),
  peso_ventas smallint not null default 1
);

create table if not exists dw.dim_producto (
  producto_sku varchar(80) not null,
  grado varchar(10) not null,
  nombre varchar(200) not null,
  tipo varchar(30) not null,
  categoria varchar(20) not null,
  expansion varchar(120),
  era varchar(20),
  anio_lanzamiento smallint,
  precio_actual numeric(12, 2),
  primary key (producto_sku, grado)
);

create table if not exists dw.dim_entrega (
  metodo_entrega varchar(20) primary key,
  descripcion varchar(60) not null
);

create table if not exists dw.dim_pago (
  metodo_pago varchar(20) primary key,
  descripcion varchar(60) not null
);

create table if not exists dw.fact_ventas (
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
  cantidad smallint not null check (cantidad > 0),
  precio_unitario numeric(12, 2) not null,
  subtotal numeric(12, 2) not null,
  cancelada boolean not null default false,
  origen varchar(10) not null check (origen in ('REAL', 'SINTETICO'))
) partition by range (fecha);

create table if not exists dw.fact_ventas_2026 partition of dw.fact_ventas
  for values from ('2026-01-01') to ('2027-01-01') partition by list (region);
create table if not exists dw.fact_ventas_2026_sierra partition of dw.fact_ventas_2026 for values in ('Sierra');
create table if not exists dw.fact_ventas_2026_costa partition of dw.fact_ventas_2026 for values in ('Costa');
create table if not exists dw.fact_ventas_2026_oriente_insular partition of dw.fact_ventas_2026 for values in ('Amazonía', 'Insular');
create table if not exists dw.fact_ventas_2027 partition of dw.fact_ventas
  for values from ('2027-01-01') to ('2028-01-01');

create index if not exists fact_ventas_fecha_idx on dw.fact_ventas (fecha);
create index if not exists fact_ventas_sku_idx on dw.fact_ventas (producto_sku, grado);
create index if not exists fact_ventas_orden_idx on dw.fact_ventas (numero_orden);

create sequence if not exists dw.venta_id_seq;

create table if not exists dw.fact_movimientos_stock (
  movimiento_id bigint primary key,
  fecha date not null,
  tiempo_id integer not null,
  producto_sku varchar(80) not null,
  grado varchar(10) not null,
  tipo varchar(20) not null,
  cantidad integer not null,
  stock_resultante integer not null
);

create table if not exists dw.cargas (
  carga_id bigserial primary key,
  iniciada_en timestamptz not null default now(),
  terminada_en timestamptz,
  ventas_reales integer not null default 0,
  movimientos integer not null default 0,
  estado varchar(20) not null default 'EN_CURSO',
  detalle text
);

create table if not exists dw.solicitudes_olap (
  solicitud_id bigserial primary key,
  carga_id bigint not null references dw.cargas (carga_id) on delete cascade,
  solicitada_en timestamptz not null default now(),
  atendida_en timestamptz
);

create table if not exists dw.estado_remoto (
  id boolean primary key default true check (id),
  filas_historico bigint,
  filas_por_fragmento jsonb,
  sincronizaciones jsonb,
  actualizado_en timestamptz not null default now()
);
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
   'Datos fríos de solo lectura: liberan espacio del plan gratis del principal. dw.archivar_anio() mueve cada año cuando se cierra.'),
  (9, 'dw.fact_ventas_2023', 'Computadora local (pgAdmin 4)', 'FRAGMENTO_HORIZONTAL', 'Año 2023, RANGE por fecha',
   'Tercer nodo: guarda su propio año y desde allí una sola consulta a dw.fact_ventas une la computadora, São Paulo y Oregón. '
   || 'Oregón no puede conectarse a una computadora, por eso solo se consulta desde ella.')
on conflict (orden) do update
  set datos = excluded.datos, nodo = excluded.nodo, tipo = excluded.tipo, criterio = excluded.criterio, motivo = excluded.motivo;

create table if not exists dw.pruebas_paralelismo (
  prueba_id bigserial primary key,
  ejecutada_en timestamptz not null default now(),
  consulta varchar(60) not null,
  workers_pedidos smallint not null,
  workers_usados smallint not null,
  milisegundos numeric(12, 2) not null,
  nodo_raiz varchar(60) not null,
  plan jsonb not null
);

insert into dw.dim_ubicacion (ciudad, provincia, region, peso_ventas) values
  ('Quito', 'Pichincha', 'Sierra', 30),
  ('Guayaquil', 'Guayas', 'Costa', 25),
  ('Cuenca', 'Azuay', 'Sierra', 9),
  ('Ambato', 'Tungurahua', 'Sierra', 4),
  ('Loja', 'Loja', 'Sierra', 3),
  ('Ibarra', 'Imbabura', 'Sierra', 3),
  ('Riobamba', 'Chimborazo', 'Sierra', 3),
  ('Latacunga', 'Cotopaxi', 'Sierra', 2),
  ('Manta', 'Manabí', 'Costa', 5),
  ('Portoviejo', 'Manabí', 'Costa', 3),
  ('Machala', 'El Oro', 'Costa', 4),
  ('Santo Domingo', 'Santo Domingo de los Tsáchilas', 'Costa', 3),
  ('Esmeraldas', 'Esmeraldas', 'Costa', 2),
  ('Tena', 'Napo', 'Amazonía', 1),
  ('Puyo', 'Pastaza', 'Amazonía', 1),
  ('Nueva Loja', 'Sucumbíos', 'Amazonía', 1),
  ('Puerto Ayora', 'Galápagos', 'Insular', 1)
on conflict (ciudad) do nothing;

insert into dw.dim_entrega (metodo_entrega, descripcion) values
  ('pickup', 'Retiro en tienda'),
  ('quito', 'Envío dentro de Quito'),
  ('courier', 'Courier a todo el país')
on conflict (metodo_entrega) do nothing;

insert into dw.dim_pago (metodo_pago, descripcion) values
  ('TARJETA', 'Tarjeta de crédito o débito'),
  ('EFECTIVO', 'Efectivo al retirar')
on conflict (metodo_pago) do nothing;

insert into dw.dim_tiempo
select to_char(d, 'YYYYMMDD')::integer, d::date,
       extract(year from d), extract(quarter from d), extract(month from d),
       (array['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'])[extract(month from d)],
       extract(week from d), extract(isodow from d),
       (array['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'])[extract(isodow from d)],
       extract(isodow from d) in (6, 7)
  from generate_series('2024-01-01'::date, '2027-12-31'::date, interval '1 day') d
on conflict (tiempo_id) do nothing;

alter table dw.dim_tiempo enable row level security;
alter table dw.dim_ubicacion enable row level security;
alter table dw.dim_producto enable row level security;
alter table dw.dim_entrega enable row level security;
alter table dw.dim_pago enable row level security;
alter table dw.fact_ventas enable row level security;
alter table dw.fact_movimientos_stock enable row level security;
alter table dw.cargas enable row level security;
alter table dw.solicitudes_olap enable row level security;
alter table dw.estado_remoto enable row level security;
alter table dw.pruebas_paralelismo enable row level security;
