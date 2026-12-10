drop publication if exists pub_tienda;
create publication pub_tienda for table
  public.categorias_producto,
  public.sets_expansiones,
  public.productos,
  public.detalles_cartas,
  public.detalles_sellados,
  public.certificaciones_psa,
  public.historial_precios,
  public.ordenes_compra (numero_orden, fecha_creacion, estado, subtotal, impuesto_iva, tarifa_envio, total,
                         metodo_pago, metodo_entrega, paso_tracking),
  public.items_orden,
  public.eventos_tracking,
  public.movimientos_stock,
  public.reposiciones;

select pubname, schemaname, tablename, attnames
  from pg_publication_tables
 where pubname = 'pub_tienda'
 order by tablename;
