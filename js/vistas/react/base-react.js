const html = typeof React !== 'undefined' && typeof htm !== 'undefined' ? htm.bind(React.createElement) : null;

const ATRIBUTOS_SVG = {
  xmlns: 'http://www.w3.org/2000/svg',
  width: 24,
  height: 24,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': 'true'
};

const Icono = ({ nombre, clase = 'w-4 h-4' }) => {
  const icono = typeof lucide !== 'undefined' && lucide.icons ? lucide.icons[nombre] : null;
  if (!icono) return null;
  const trazos = icono[0] === 'svg' ? icono[2] : icono;
  return React.createElement('svg', { ...ATRIBUTOS_SVG, className: clase },
    trazos.map(([etiqueta, atributos], indice) => React.createElement(etiqueta, { ...atributos, key: indice })));
};

const usarVista = vista => React.useSyncExternalStore(
  avisar => vista.suscribir(avisar),
  () => vista.version,
  () => vista.version
);

const montar = (Componente, idRaiz) => {
  if (typeof document === 'undefined' || typeof ReactDOM === 'undefined') return null;
  const contenedor = document.getElementById(idRaiz);
  if (!contenedor) return null;
  const raiz = ReactDOM.createRoot(contenedor);
  raiz.render(React.createElement(Componente));
  return raiz;
};

if (typeof window !== 'undefined') {
  window.html = html;
  window.Icono = Icono;
  window.usarVista = usarVista;
  window.montar = montar;
}
