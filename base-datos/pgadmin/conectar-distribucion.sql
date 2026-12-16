drop user mapping if exists for current_user server nodo_principal;
create user mapping for current_user server nodo_principal
  options (user 'replicador.dlbsjkdolegcxcnwgike', password 'CONTRASEÑA_DE_REPLICADOR');

drop user mapping if exists for current_user server nodo_archivo;
create user mapping for current_user server nodo_archivo
  options (user 'distribuidor.ihniatltljigvbmjccjr', password 'CONTRASEÑA_DE_DISTRIBUIDOR');

select (select count(*) from dw.fact_ventas_2024) as filas_sao_paulo,
       (select count(*) from dw.fact_ventas_2026) as filas_oregon;
