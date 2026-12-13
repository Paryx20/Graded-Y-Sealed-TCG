create table if not exists roles (
  codigo       text primary key,
  nombre       text not null,
  descripcion  text not null,
  es_empleado  integer not null check (es_empleado in (0, 1)),
  horas_sesion integer not null check (horas_sesion > 0),
  orden        integer not null
);

create table if not exists permisos (
  codigo      text primary key,
  descripcion text not null
);

create table if not exists rol_permisos (
  rol     text not null references roles (codigo) on delete cascade,
  permiso text not null references permisos (codigo) on delete cascade,
  primary key (rol, permiso)
);

create table if not exists intentos (
  clave           text primary key,
  fallos          integer not null default 0,
  ultimo_fallo    text,
  bloqueado_hasta text
);

create table if not exists auditoria (
  auditoria_id integer primary key autoincrement,
  ocurrido_en  text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  actor_id     text,
  actor_rol    text,
  accion       text not null,
  objetivo     text,
  detalle      text not null default '{}'
);
create index if not exists idx_auditoria_objetivo on auditoria (objetivo);

create trigger if not exists auditoria_sin_cambios before update on auditoria
begin
  select raise(abort, 'AUDITORIA_INMUTABLE');
end;

create trigger if not exists auditoria_sin_borrar before delete on auditoria
begin
  select raise(abort, 'AUDITORIA_INMUTABLE');
end;

insert or ignore into roles (codigo, nombre, descripcion, es_empleado, horas_sesion, orden) values
  ('ADMIN_PRINCIPAL', 'Dueño', 'Todo el panel, los usuarios, los roles y la auditoría', 1, 8, 1),
  ('ADMIN', 'Gerente', 'Inventario, precios, pedidos y reportes', 1, 8, 2),
  ('VENTAS', 'Ventas', 'Pedidos y datos de entrega de cada pedido', 1, 8, 3),
  ('BODEGA', 'Bodega', 'Ingresos de mercadería y reposiciones', 1, 8, 4),
  ('CLIENTE_REGISTRADO', 'Cliente', 'Compra en la tienda', 0, 720, 5);

insert or ignore into permisos (codigo, descripcion) values
  ('INVENTARIO_VER', 'Ver productos, stock y movimientos'),
  ('INVENTARIO_EDITAR', 'Crear, editar, ocultar y eliminar productos; cambiar precios'),
  ('STOCK_INGRESAR', 'Registrar ingresos de mercadería y ver reposiciones'),
  ('PEDIDOS_GESTIONAR', 'Listar, avanzar y cancelar pedidos'),
  ('DATOS_CLIENTE_VER', 'Ver los datos de entrega de un pedido'),
  ('REPORTES_VER', 'Reportes del Data Warehouse y estado de la base'),
  ('USUARIOS_ADMINISTRAR', 'Ver usuarios y asignar roles'),
  ('AUDITORIA_VER', 'Ver el registro de auditoría');

insert or ignore into rol_permisos (rol, permiso) values
  ('ADMIN_PRINCIPAL', 'INVENTARIO_VER'), ('ADMIN_PRINCIPAL', 'INVENTARIO_EDITAR'), ('ADMIN_PRINCIPAL', 'STOCK_INGRESAR'),
  ('ADMIN_PRINCIPAL', 'PEDIDOS_GESTIONAR'), ('ADMIN_PRINCIPAL', 'DATOS_CLIENTE_VER'), ('ADMIN_PRINCIPAL', 'REPORTES_VER'),
  ('ADMIN_PRINCIPAL', 'USUARIOS_ADMINISTRAR'), ('ADMIN_PRINCIPAL', 'AUDITORIA_VER'),
  ('ADMIN', 'INVENTARIO_VER'), ('ADMIN', 'INVENTARIO_EDITAR'), ('ADMIN', 'STOCK_INGRESAR'),
  ('ADMIN', 'PEDIDOS_GESTIONAR'), ('ADMIN', 'REPORTES_VER'),
  ('VENTAS', 'INVENTARIO_VER'), ('VENTAS', 'PEDIDOS_GESTIONAR'), ('VENTAS', 'DATOS_CLIENTE_VER'),
  ('BODEGA', 'INVENTARIO_VER'), ('BODEGA', 'STOCK_INGRESAR');
