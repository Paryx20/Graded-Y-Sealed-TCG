drop user mapping if exists for current_user server nodo_principal;
create user mapping for current_user server nodo_principal
  options (user 'replicador.dlbsjkdolegcxcnwgike', password 'CONTRASEÑA_DE_REPLICADOR');

select count(*) as cambios_visibles from origen.cambios;
