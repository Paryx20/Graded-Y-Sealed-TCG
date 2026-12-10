const PDPView = {
  getGradeLabel(condition) {
    const map = {
      raw: 'RAW NEAR MINT',
      psa8: 'NM-MT 8',
      psa9: 'MINT 9',
      psa10: 'GEM MT 10'
    };
    return map[condition] || 'GEM MT 10';
  },

  getConditionFullTitle(condition) {
    const map = {
      raw: 'Sin Gradear (Raw NM)',
      psa8: 'PSA 8 NM-MT',
      psa9: 'PSA 9 MINT',
      psa10: 'PSA 10 GEM MT'
    };
    return map[condition] || 'PSA 10 GEM MT';
  },

  getCertBadgeText(product, condition) {
    if (condition === 'raw') return `${this.getConditionFullTitle('raw')} • Near Mint`;
    return `${this.getConditionFullTitle(condition)} • #${product.certNumber || '48291034'}`;
  },

  hiresImage(url) {
    return /^https:\/\/images\.pokemontcg\.io\/.+(?<!_hires)\.png$/.test(url || '')
      ? url.replace(/\.png$/, '_hires.png')
      : url;
  },

  renderInspectorStage(product, condition, mode) {
    const certCode = product.certNumber || '48291034';
    const gradeLabel = this.getGradeLabel(condition);
    const mainImage = this.hiresImage(product.imagenLocal);

    if (mode === 'slab') {
      const cardNumMatch = (product.nombre || '').match(/#(\d+)(?:\/\d+)?/);
      const cardNum = product.numeroCarta || (cardNumMatch ? '#' + cardNumMatch[1] : '#114');

      return `
        <div class="w-full max-w-[340px] mx-auto psa-acrylic-slab transition-all duration-300 relative select-none">
          <div class="psa-flip-label psa-official-label mb-3 relative">
            <div class="flex items-center justify-between text-xs sm:text-[8.5px] font-bold text-[#D8232A] tracking-wider uppercase border-b border-rose-100 pb-1 mb-1.5 select-none">
              <span class="tracking-widest">PROFESSIONAL SPORTS AUTHENTICATOR</span>
              <span>PSA</span>
            </div>

            <div class="grid grid-cols-12 gap-1 items-start text-[#0F172A] font-mono leading-tight">
              <div class="col-span-8 text-left space-y-0.5">
                <div class="text-xs font-bold tracking-tight line-clamp-1 uppercase text-slate-900">${String(product.set || 'EXP').toUpperCase()}</div>
                <div class="text-xs font-bold tracking-tight line-clamp-1 text-slate-950">${product.nombre}</div>
                <div class="text-[9.5px] font-bold text-slate-600 line-clamp-1 uppercase">${product.rareza || 'SPECIAL ART RARE'}</div>
              </div>
              <div class="col-span-4 text-right flex flex-col items-end justify-start">
                <span class="text-[10.5px] font-bold text-slate-800 tracking-tighter">${cardNum}</span>
                <div class="mt-0.5 text-right">
                  <span class="text-xs font-semibold text-slate-500 uppercase tracking-wider block leading-none">GRADO</span>
                  <span class="text-xs font-bold text-slate-950 leading-tight block">${gradeLabel}</span>
                </div>
              </div>
            </div>

            <div class="mt-2 pt-1 border-t border-slate-200 flex items-center justify-between gap-1">
              <div class="psa-barcode flex-shrink-0" role="img" aria-label="Código de barras oficial"></div>
              <div class="psa-hologram-emblem flex-shrink-0 flex items-center justify-center px-1.5 py-0.5 rounded bg-gradient-to-r from-slate-200 via-amber-100 to-slate-200 border border-slate-300 text-xs font-bold shadow-xs" title="PSA Authentic Security Hologram">
                <span class="text-[#0284C7] font-bold">P</span><span class="text-[#D8232A] font-bold">S</span><span class="text-[#0F172A] font-bold">A</span>
              </div>
              <span class="font-mono text-xs font-bold text-slate-700 tracking-wider">#${certCode}</span>
            </div>
          </div>

          <div class="psa-inner-well aspect-[3/4] flex items-center justify-center relative overflow-hidden">
            <div class="psa-notch psa-notch-tl" aria-hidden="true"></div>
            <div class="psa-notch psa-notch-tr" aria-hidden="true"></div>
            <div class="psa-notch psa-notch-bl" aria-hidden="true"></div>
            <div class="psa-notch psa-notch-br" aria-hidden="true"></div>

            <img 
              src="${mainImage}"
              alt="${product.nombre} encapsulada en Slab PSA"
              width="245"
              height="342"
              fetchpriority="high"
              decoding="async"
              class="max-h-full max-w-full object-contain filter drop-shadow-2xl rounded-xs select-none"
              onerror="this.onerror=null; this.src='${product.imagenFallbackUrl}'"
            />
          </div>

          <div class="psa-molded-logo" aria-hidden="true">PSA</div>
        </div>
      `;
    }

    const isFlipped = mode === 'back';
    return `
      <div 
        id="pdp-3d-scene"
        tabindex="0"
        role="group"
        aria-roledescription="visor 3D"
        aria-label="Carta en 3D. Usa las flechas para girarla e Inicio para restablecerla"
        onmousemove="PDPView.handleHoloMove(event)"
        ontouchstart="PDPView.handleHoloMove(event)"
        ontouchmove="PDPView.handleHoloMove(event)"
        ontouchend="PDPView.handleHoloMove(event)"
        class="w-full h-full min-h-[370px] card-3d-scene flex items-center justify-center relative p-4 select-none touch-none cursor-grab"
      >
        <div id="pdp-3d-object" class="card-3d-object min-h-[350px] ${isFlipped ? 'is-flipped-y' : ''}">
          <div class="card-3d-face card-3d-front p-2">
            <div class="relative inline-flex items-center justify-center max-h-[350px]">
              <img 
                id="pdp-main-image"
                src="${mainImage}"
                alt="${product.nombre}, ${gradeLabel}, vista frontal"
                width="245"
                height="342"
                fetchpriority="high"
                decoding="async"
                class="max-h-[340px] w-auto h-auto max-w-full object-contain filter drop-shadow-2xl rounded-xl pointer-events-none select-none"
                draggable="false"
                onerror="this.onerror=null; this.src='${product.imagenFallbackUrl}'"
              />
              <div id="pdp-holo-layer" class="holo-sheen-layer"></div>
            </div>
          </div>

          <div class="card-3d-face card-3d-back p-2">
            <div class="relative inline-flex items-center justify-center max-h-[350px]">
              <img 
                src="assets/img/cards/card-back.png" 
                class="w-full h-full object-cover rounded-md max-h-[340px] max-w-[245px] shadow-lg pointer-events-none select-none" 
                draggable="false"
                alt="Reverso de carta Pokémon" 
                onerror="this.onerror=null; this.src='${product.imagenFallbackUrl}'"
              />
            </div>
          </div>
        </div>

        <div class="absolute top-3 left-3 bg-[#0F172A] text-white border border-slate-700 px-3 py-1 rounded-lg text-xs font-bold shadow-md flex items-center gap-1.5 z-10 pointer-events-none">
          <span id="pdp-cert-badge-icon" class="inline-flex">${this.renderGradeIcon(condition === 'raw' ? 'layers' : 'shield-check', 'w-4 h-4 text-[#047857]')}</span>
          <span id="pdp-cert-badge">${this.getCertBadgeText(product, condition)}</span>
        </div>
      </div>
    `;
  },

  SEALED_ANGLES: [
    { key: 'perspectiva', title: 'Foto principal', sub: 'Vista completa de la caja', icon: 'camera' },
    { key: 'contenido', title: 'Contenido', sub: 'Lo que trae la caja', icon: 'package-open' },
    { key: 'frontal', title: 'Frontal', sub: 'Sello y arte principal', icon: 'square' },
    { key: 'lateral', title: 'Lateral', sub: 'Costado y código de barras', icon: 'align-justify' },
    { key: 'superior', title: 'Superior', sub: 'Tapa de la caja', icon: 'layers' }
  ],

  getSealedGallery(product) {
    return product.galeria_sellada || {
      frontal: product.imagenLocal,
      perspectiva: product.imagenFallbackUrl || product.imagenLocal,
      lateral: product.imagenLocal
    };
  },

  resolveSealedAngle(product, angle) {
    const gallery = this.getSealedGallery(product);
    if (gallery[angle]) return angle;
    const first = this.SEALED_ANGLES.find(a => gallery[a.key]);
    return first ? first.key : 'frontal';
  },

  renderSealedGalleryStage(product, activeAngle) {
    const gallery = this.getSealedGallery(product);
    activeAngle = this.resolveSealedAngle(product, activeAngle);
    const currentImage = gallery[activeAngle] || product.imagenLocal;
    const currentLabel = (this.SEALED_ANGLES.find(a => a.key === activeAngle) || { title: 'Frontal' }).title;
    const sealLabel = product.era === 'vintage' ? 'SELLADO ORIGINAL WOTC' : 'SELLADO DE FÁBRICA';

    return `
      <div id="pdp-sealed-stage" class="w-full h-full min-h-[370px] flex items-center justify-center relative p-4 select-none">
        <div class="relative inline-flex items-center justify-center max-h-[360px] w-full">
          <img 
            id="pdp-sealed-main-img"
            src="${currentImage}" 
            alt="${product.nombre}, vista ${currentLabel.toLowerCase()}" 
            class="max-h-[340px] max-w-full object-contain filter drop-shadow-2xl rounded-md sealed-stage-img"
            onerror="this.onerror=null; this.src='${product.imagenFallbackUrl}'"
          />
        </div>
        <div class="absolute top-3 left-3 bg-[#0F172A] text-white border border-slate-700 px-3 py-1 rounded-lg text-xs font-bold shadow-md flex items-center gap-1.5 z-10">
          <i data-lucide="package-check" class="w-4 h-4 text-[#B45309]"></i>
          <span>${sealLabel}</span>
        </div>
        <div class="absolute bottom-3 right-3 bg-white border border-slate-300 px-2.5 py-1 rounded-lg text-xs font-bold text-slate-700 shadow-sm flex items-center gap-1">
          <i data-lucide="eye" class="w-3.5 h-3.5 text-[#0F172A]"></i>
          <span>Ángulo: <strong class="text-[#0F172A] uppercase">${currentLabel}</strong></span>
        </div>
      </div>
    `;
  },

  renderSealedGalleryControls(product, activeAngle) {
    const gallery = this.getSealedGallery(product);
    activeAngle = this.resolveSealedAngle(product, activeAngle);
    const angles = this.SEALED_ANGLES.filter(a => gallery[a.key]);

    return `
      <div class="grid grid-cols-2 ${['sm:grid-cols-3', 'sm:grid-cols-3', 'sm:grid-cols-3', 'sm:grid-cols-3', 'sm:grid-cols-4', 'sm:grid-cols-5'][angles.length] || 'sm:grid-cols-5'} gap-3 mt-4" role="group" aria-label="Ángulos del empaque sellado">
        ${angles.map(ang => {
          const isActive = activeAngle === ang.key;
          const thumbImg = gallery[ang.key] || product.imagenLocal;
          return `
            <button 
              type="button" 
              onclick="PDPView.setSealedAngle('${ang.key}')" 
              class="p-3 rounded-md border-2 text-left transition flex flex-col justify-between ${isActive ? 'border-[#D97706] bg-amber-50/50 shadow-sm' : 'border-slate-200 bg-[#F8FAFC] hover:border-slate-400'}"
              aria-pressed="${isActive}"
            >
              <div class="flex items-center justify-between mb-1.5">
                <span class="text-xs font-bold text-[#0F172A]">${ang.title}</span>
                <i data-lucide="${ang.icon}" class="w-4 h-4 ${isActive ? 'text-[#B45309]' : 'text-slate-500'}"></i>
              </div>
              <div class="w-full h-16 rounded-lg bg-white border border-slate-200 flex items-center justify-center overflow-hidden mb-1.5">
                <img src="${thumbImg}" alt="" loading="lazy" decoding="async" class="max-h-full max-w-full object-contain p-1" />
              </div>
              <span class="text-xs text-slate-500 line-clamp-1">${ang.sub}</span>
            </button>
          `;
        }).join('')}
      </div>
    `;
  },

  SIGNIFICADO_GRADOS: {
    raw: { titulo: 'Raw · Near Mint', texto: 'Carta suelta sin calificar, en muy buen estado. Es la opción más económica para jugar o empezar la colección.' },
    psa8: { titulo: 'PSA 8 · NM-MT', texto: 'Casi perfecta: puede tener un detalle leve en una esquina o en el centrado.' },
    psa9: { titulo: 'PSA 9 · Mint', texto: 'Excelente: solo un defecto muy pequeño que cuesta ver a simple vista.' },
    psa10: { titulo: 'PSA 10 · Gem Mint', texto: 'Perfecta: centrado, esquinas, bordes y superficie sin fallos. Es la nota más buscada.' }
  },

  formatoDolares(valor) {
    return `$${Number(valor || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  },

  comparacionDeGrados(product) {
    const precios = this.getConditionPrices(product);
    const raw = Number(precios.raw) || 0;
    return ['raw', 'psa8', 'psa9', 'psa10']
      .filter(grado => Number(precios[grado]) > 0)
      .map(grado => {
        const precio = Number(precios[grado]);
        const stock = Store.getStock(product.id, grado);
        return {
          grado,
          ...this.SIGNIFICADO_GRADOS[grado],
          precio,
          veces: grado === 'raw' || !raw ? null : Math.round((precio / raw) * 10) / 10,
          diferencia: grado === 'raw' || !raw ? null : Math.round((precio - raw) * 100) / 100,
          stock,
          enCamino: Store.getEnCamino(product.id, grado),
          agotado: stock === 0
        };
      });
  },

  textoDisponibilidad(fila) {
    if (fila.agotado) return fila.enCamino ? `Agotado · llegan ${fila.enCamino} pronto` : 'Agotado';
    if (fila.stock === null) return 'Disponible';
    if (typeof CatalogView !== 'undefined' && fila.stock <= CatalogView.POCAS_UNIDADES) return CatalogView.textoPocasUnidades(fila.stock);
    return `${fila.stock} disponibles`;
  },

  renderComparadorGrados(product, condition) {
    const filas = this.comparacionDeGrados(product);
    if (filas.length < 2) return '';
    return `
      <section id="pdp-comparador-grados" aria-labelledby="pdp-comparador-titulo" class="mt-8 bg-white border border-slate-200 rounded-lg p-4 sm:p-6 shadow-sm">
        <h2 id="pdp-comparador-titulo" tabindex="-1" class="text-xl font-bold text-[#0F172A] tracking-tight">Compara los grados</h2>
        <p class="text-sm text-slate-600 mt-1">Es la misma carta en distinto estado. Una nota PSA alta cuesta más porque pocas copias la consiguen.</p>
        <div class="overflow-x-auto mt-4">
          <table class="w-full text-sm">
            <caption class="sr-only">Precio, diferencia frente a Raw y disponibilidad de cada grado de ${product.nombre}</caption>
            <thead class="text-left text-slate-700 border-b border-slate-200">
              <tr>
                <th scope="col" class="py-2 pr-3">Grado</th>
                <th scope="col" class="py-2 px-3 text-right">Precio</th>
                <th scope="col" class="py-2 px-3 text-right whitespace-nowrap">Frente a Raw</th>
                <th scope="col" class="py-2 px-3">Disponibilidad</th>
                <th scope="col" class="py-2 pl-3"><span class="sr-only">Acción</span></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${filas.map(fila => {
                const elegido = fila.grado === condition;
                return `
                <tr class="${elegido ? 'bg-slate-50' : ''}" data-grado="${fila.grado}">
                  <th scope="row" class="py-3 pr-3 text-left align-top">
                    <span class="font-semibold text-[#0F172A]">${fila.titulo}</span>
                    <span class="block text-xs font-normal text-slate-600 mt-0.5 max-w-sm">${fila.texto}</span>
                  </th>
                  <td class="py-3 px-3 text-right align-top font-semibold tabular-nums">${this.formatoDolares(fila.precio)}</td>
                  <td class="py-3 px-3 text-right align-top tabular-nums text-slate-700 whitespace-nowrap">${fila.veces === null ? '—' : `×${fila.veces} · +${this.formatoDolares(fila.diferencia)}`}</td>
                  <td class="py-3 px-3 align-top text-xs font-semibold ${fila.agotado ? 'text-[#BE123C]' : (fila.stock !== null && fila.stock <= 3) ? 'text-[#B45309]' : 'text-[#047857]'}">${this.textoDisponibilidad(fila)}</td>
                  <td class="py-3 pl-3 align-top text-right">
                    ${elegido
                      ? '<span class="inline-flex items-center gap-1 text-xs font-semibold text-[#0F172A]"><i data-lucide="check" class="w-3.5 h-3.5" aria-hidden="true"></i>Elegido</span>'
                      : fila.agotado
                        ? ''
                        : `<button type="button" onclick="ProductoControlador.selectCondition('${fila.grado}')" class="px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0F172A] touch-target" aria-label="Elegir ${fila.titulo}">Elegir</button>`}
                  </td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
  },

  esPrimeraEdicion(product) {
    return /1st edition/i.test(product.nombre || '');
  },

  sobreSueltoDe(product) {
    if (typeof PRODUCTS === 'undefined' || !product.expansion) return null;
    return PRODUCTS.find(p => p.esSobre && p.id !== product.id && p.expansion === product.expansion
      && this.esPrimeraEdicion(p) === this.esPrimeraEdicion(product)) || null;
  },

  analisisDeSellado(product) {
    const detalles = product.detalles_sellados || DETALLES_CAJA_WOTC;
    const sobres = Number(detalles.cantidad_sobres_interior) || 0;
    if (product.esSobre || sobres < 2) return null;
    const precio = Number(product.precioUnitario || (product.precios && product.precios.sealed) || 0);
    if (!(precio > 0)) return null;
    const analisis = { sobres, precio, porSobre: Math.round((precio / sobres) * 100) / 100, sobre: null, conExtras: /\+/.test(detalles.packs || '') };
    const sobre = this.sobreSueltoDe(product);
    const precioSobre = sobre ? Number(sobre.precioUnitario || (sobre.precios && sobre.precios.sealed) || 0) : 0;
    if (precioSobre > 0) {
      const totalSueltos = Math.round(precioSobre * sobres * 100) / 100;
      analisis.sobre = { id: sobre.id, nombre: sobre.nombre, precio: precioSobre };
      analisis.totalSueltos = totalSueltos;
      analisis.diferenciaPct = Math.round(((totalSueltos - precio) / totalSueltos) * 100);
    }
    return analisis;
  },

  renderPrecioPorSobre(product) {
    const analisis = this.analisisDeSellado(product);
    if (!analisis) return '';
    let comparacion = '';
    if (analisis.sobre) {
      const enlace = `<a href="pages/producto.html?id=${encodeURIComponent(analisis.sobre.id)}" class="font-semibold text-[#1D4ED8] hover:underline underline-offset-2">${analisis.sobre.nombre}</a>`;
      comparacion = analisis.diferenciaPct > 0
        ? `<p class="text-xs text-[#047857] font-semibold mt-1">Ahorras ${analisis.diferenciaPct}% frente a comprar ${analisis.sobres} sobres sueltos (${this.formatoDolares(analisis.sobre.precio)} c/u, ${this.formatoDolares(analisis.totalSueltos)} en total) de ${enlace}.</p>`
        : `<p class="text-xs text-slate-600 mt-1">La caja cuesta más que sus ${analisis.sobres} sobres sueltos (${this.formatoDolares(analisis.totalSueltos)} en ${enlace}): ${analisis.conExtras ? 'incluye cartas promo y accesorios además de los sobres' : 'se paga el valor de tenerla completa y sellada de fábrica'}.</p>`;
    }
    return `
          <div id="pdp-precio-por-sobre" class="p-2.5 rounded-lg bg-white border border-slate-200 sm:col-span-2">
            <div class="text-xs font-bold text-slate-500">Precio por sobre</div>
            <div class="font-semibold text-[#0F172A] mt-0.5 flex items-center gap-1">
              <i data-lucide="calculator" class="w-3.5 h-3.5 text-[#B45309]" aria-hidden="true"></i>
              <span>${this.formatoDolares(analisis.porSobre)} por sobre · ${analisis.sobres} sobres en la caja</span>
            </div>
            ${comparacion}
          </div>`;
  },

  renderFactorySpecs(product) {
    const specs = product.detalles_sellados || DETALLES_CAJA_WOTC;

    return `
      <div id="sealed-factory-specs" class="bg-[#F8FAFC] border border-slate-200 rounded-md p-4 sm:p-5 space-y-3.5">
        <div class="flex items-center justify-between pb-2 border-b border-slate-200">
          <span class="text-xs font-bold text-[#0F172A] flex items-center gap-1.5">
            <i data-lucide="file-check-2" class="w-4 h-4 text-[#B45309]"></i>
            <span>Especificaciones de Fábrica Sellada${product.era === 'vintage' ? ' WotC' : ''}</span>
          </span>
          <span class="text-xs font-semibold bg-[#D1FAE5] text-[#047857] px-2 py-0.5 rounded-full border border-[#059669]/20">
            VERIFICADO
          </span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div class="p-2.5 rounded-lg bg-white border border-slate-200">
            <div class="text-xs font-bold text-slate-500">Gramaje Verificado</div>
            <div class="font-semibold text-[#0F172A] mt-0.5 flex items-center gap-1">
              <i data-lucide="scale" class="w-3.5 h-3.5 text-[#B45309]"></i>
              <span>${specs.gramaje}</span>
            </div>
            <div class="text-xs text-slate-500 mt-0.5">${specs.es_pesado_verificado ? 'Balanza de precisión calibrada' : 'Estándar'}</div>
          </div>

          <div class="p-2.5 rounded-lg bg-white border border-slate-200">
            <div class="text-xs font-bold text-slate-500">Contenido Interior</div>
            <div class="font-semibold text-[#0F172A] mt-0.5 flex items-center gap-1">
              <i data-lucide="boxes" class="w-3.5 h-3.5 text-[#B45309]"></i>
              <span>${specs.packs}</span>
            </div>
            <div class="text-xs text-slate-500 mt-0.5">${specs.cantidad_sobres_interior} Sobres sellados</div>
          </div>

          ${this.renderPrecioPorSobre(product)}

          <div class="p-2.5 rounded-lg bg-white border border-slate-200 sm:col-span-2">
            <div class="text-xs font-bold text-slate-500">Sello de Fábrica y Celofán</div>
            <div class="font-bold text-[#0F172A] mt-0.5 flex items-start gap-1">
              <i data-lucide="shield-alert" class="w-3.5 h-3.5 text-[#047857] mt-0.5 flex-shrink-0"></i>
              <span>${specs.sellos} (${specs.sello_fabrica})</span>
            </div>
          </div>

          <div class="p-2.5 rounded-lg bg-white border border-slate-200">
            <div class="text-xs font-bold text-slate-500">Estado de Lote</div>
            <div class="font-bold text-[#0F172A] mt-0.5 flex items-center gap-1">
              <i data-lucide="sparkles" class="w-3.5 h-3.5 text-amber-500"></i>
              <span>${specs.estado}</span>
            </div>
          </div>

          <div class="p-2.5 rounded-lg bg-white border border-slate-200">
            <div class="text-xs font-bold text-slate-500">Conservación</div>
            <div class="font-bold text-[#0F172A] mt-0.5 flex items-center gap-1">
              <i data-lucide="thermometer" class="w-3.5 h-3.5 text-sky-500"></i>
              <span>${specs.conservacion}</span>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  render() {
    const product = Store.data.currentPdpProduct || PRODUCTS[0];
    const isSealed = product.tipo_discriminador === 'PRODUCTO_SELLADO' || product.categoria === 'sealed' || product.tipo_item === 'PRODUCTO_SELLADO';
    const condition = Store.data.pdpSelectedCondition || 'psa10';
    const isRaw = !isSealed && condition === 'raw';
    if (isRaw && Store.data.pdpInspectorMode === 'slab') Store.data.pdpInspectorMode = 'front';
    const mode = Store.data.pdpInspectorMode || 'front';
    const activeAngle = Store.data.pdpSealedAngle || 'perspectiva';
    const qty = Store.data.pdpQuantity || 1;
    if (typeof document !== 'undefined') document.title = `${product.nombre} | Graded & Sealed TCG`;

    let currentPrice;
    if (isSealed) {
      currentPrice = product.precioUnitario || (product.precios && product.precios.sealed) || (product.precios && product.precios.raw) || 3500;
    } else {
      const prices = this.getConditionPrices(product);
      currentPrice = prices[condition] || prices.psa10 || 1000;
    }

    return `
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2 mb-6">
        <button
          type="button"
          id="pdp-back-btn"
          onclick="ProductoControlador.goBack()"
          aria-label="Volver a la página anterior"
          class="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0F172A] transition touch-target"
        >
          <i data-lucide="arrow-left" class="w-4 h-4" aria-hidden="true"></i>
          <span>Volver</span>
        </button>
        <nav aria-label="Ruta de navegación" class="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <a href="index.html" class="hover:text-[#0F172A] font-semibold">Inicio</a>
          <i data-lucide="chevron-right" class="w-3.5 h-3.5" aria-hidden="true"></i>
          <a href="pages/catalogo.html" class="hover:text-[#0F172A] font-semibold">Catálogo</a>
          <i data-lucide="chevron-right" class="w-3.5 h-3.5" aria-hidden="true"></i>
          ${product.expansion ? `<a href="pages/catalogo.html?set=${encodeURIComponent(product.expansion)}" class="hover:text-[#0F172A] font-semibold text-slate-600">${product.set}</a>` : `<span class="text-slate-600 font-semibold">${product.set || 'Colección TCG'}</span>`}
          <i data-lucide="chevron-right" class="w-3.5 h-3.5" aria-hidden="true"></i>
          <span class="text-[#0F172A] font-semibold" aria-current="page">${product.nombre}</span>
        </nav>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          <div class="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-4 sm:p-6 shadow-sm">
            <div 
              id="pdp-inspector-viewport" 
              class="w-full min-h-[410px] bg-[#F8FAFC] rounded-md border border-slate-200 flex items-center justify-center relative p-4 overflow-hidden"
            >
              ${isSealed 
                ? this.renderSealedGalleryStage(product, activeAngle) 
                : this.renderInspectorStage(product, condition, mode)}
            </div>

            ${isSealed 
              ? this.renderSealedGalleryControls(product, activeAngle) 
              : `
                ${mode !== 'slab' ? `
                  <div class="flex flex-wrap items-center justify-center gap-2 mt-4" role="group" aria-label="Girar la carta sin arrastrar">
                    <button type="button" onclick="PDPView.rotateCard3D(0, -30)" class="icon-btn" aria-label="Girar a la izquierda">
                      <i data-lucide="rotate-ccw" class="w-4 h-4"></i>
                    </button>
                    <button type="button" onclick="PDPView.rotateCard3D(0, 30)" class="icon-btn" aria-label="Girar a la derecha">
                      <i data-lucide="rotate-cw" class="w-4 h-4"></i>
                    </button>
                    <button type="button" onclick="PDPView.rotateCard3D(-15, 0)" class="icon-btn" aria-label="Inclinar hacia arriba">
                      <i data-lucide="arrow-up" class="w-4 h-4"></i>
                    </button>
                    <button type="button" onclick="PDPView.rotateCard3D(15, 0)" class="icon-btn" aria-label="Inclinar hacia abajo">
                      <i data-lucide="arrow-down" class="w-4 h-4"></i>
                    </button>
                    <button type="button" onclick="PDPView.resetCard3D()" class="icon-btn" aria-label="Restablecer posición de la carta">
                      <i data-lucide="locate-fixed" class="w-4 h-4"></i>
                    </button>
                  </div>
                ` : ''}
                <div id="pdp-inspector-modes" class="grid grid-cols-1 ${isRaw ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-3 mt-4" role="group" aria-label="Modos del inspector de carta">
                  <button 
                    type="button" 
                    onclick="PDPView.setInspectorMode('front')" 
                    class="p-3 rounded-md border-2 text-left transition flex flex-col justify-between ${mode === 'front' ? 'border-[#0F172A] bg-slate-50' : 'border-slate-200 bg-[#F8FAFC] hover:border-slate-400'}"
                    aria-pressed="${mode === 'front'}"
                  >
                    <div class="flex items-center justify-between">
                      <span class="text-xs font-bold text-[#0F172A]">Frontal Completo</span>
                      <i data-lucide="sparkles" class="w-4 h-4 ${mode === 'front' ? 'text-[#0F172A]' : 'text-slate-500'}"></i>
                    </div>
                    <span class="text-xs text-slate-500 mt-0.5">Holograma intacto</span>
                  </button>

                  <button 
                    type="button" 
                    onclick="PDPView.setInspectorMode('back')" 
                    class="p-3 rounded-md border-2 text-left transition flex flex-col justify-between ${mode === 'back' ? 'border-[#0F172A] bg-slate-50' : 'border-slate-200 bg-[#F8FAFC] hover:border-slate-400'}"
                    aria-pressed="${mode === 'back'}"
                  >
                    <div class="flex items-center justify-between">
                      <span class="text-xs font-bold text-[#0F172A]">Reverso y Bordes</span>
                      <i data-lucide="flip-horizontal" class="w-4 h-4 ${mode === 'back' ? 'text-[#0F172A]' : 'text-slate-500'}"></i>
                    </div>
                    <span class="text-xs text-slate-500 mt-0.5">Reverso oficial (Giro 3D Y)</span>
                  </button>
                  <button
                    type="button"
                    id="pdp-mode-slab"
                    onclick="PDPView.setInspectorMode('slab')"
                    class="${isRaw ? 'hidden ' : ''}p-3 rounded-md border-2 text-left transition flex flex-col justify-between ${mode === 'slab' ? 'border-[#0F172A] bg-slate-50' : 'border-slate-200 bg-[#F8FAFC] hover:border-slate-400'}"
                    aria-pressed="${mode === 'slab'}"
                  >
                    <div class="flex items-center justify-between">
                      <span class="text-xs font-bold text-[#0F172A]">Slab &amp; Empaque</span>
                      <i data-lucide="shield-check" class="w-4 h-4 ${mode === 'slab' ? 'text-[#0F172A]' : 'text-slate-500'}"></i>
                    </div>
                    <span class="text-xs text-slate-500 mt-0.5">Sello de autenticidad PSA</span>
                  </button>
                </div>
              `}
          </div>

          <div class="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-4 sm:p-6 shadow-sm flex flex-col gap-5">
            <div>
              <div id="pdp-grade-chip" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-[#FEF3C7] text-[#B45309] border border-[#D97706]/30">
                ${isSealed
                  ? `${this.renderGradeIcon('package-check', 'w-3.5 h-3.5')}
                <span>${product.era === 'vintage' ? 'PRODUCTO SELLADO DE COLECCIÓN • WOTC' : 'PRODUCTO SELLADO DE COLECCIÓN'}</span>`
                  : this.renderGradeChip(product, condition)}
              </div>
              <h1 class="text-2xl sm:text-3xl font-bold text-[#0F172A] mt-2 tracking-tight">${product.nombre}</h1>
              <p class="text-xs sm:text-sm text-slate-500 mt-1">${product.rareza || 'Coleccionable'} • ${product.set || 'EXP'} • ${isSealed ? `Era ${(product.era || 'vintage').toUpperCase()} • Display Sellado` : `${product.tipo || 'Carta'} • <span id="pdp-cert-line">${isRaw ? 'Condición Near Mint' : `Cert #${product.certNumber || '00000000'}`}</span>`}</p>
            </div>

            ${isSealed ? this.renderFactorySpecs(product) : `
              <div>
                <div class="flex items-center justify-between gap-2 mb-2">
                  <label class="block text-xs font-semibold text-[#0F172A]">
                    Seleccionar Condición / Grado PSA:
                  </label>
                  <button 
                    type="button" 
                    onclick="app.openPSAGuideModal()" 
                    class="inline-flex items-center gap-1 text-xs font-bold text-[#1D4ED8] hover:text-[#1E3A8A] underline underline-offset-2 transition"
                  >
                    <i data-lucide="help-circle" class="w-3.5 h-3.5"></i>
                    <span>¿Qué es un grado PSA?</span>
                  </button>
                </div>

                <div class="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Condición de la carta">
                  ${(() => {
                    const condPrices = this.getConditionPrices(product);
                    return [
                      { key: 'raw', title: 'Raw / NM', price: condPrices.raw },
                      { key: 'psa8', title: 'PSA 8 NM-MT', price: condPrices.psa8 },
                      { key: 'psa9', title: 'PSA 9 MINT', price: condPrices.psa9 },
                      { key: 'psa10', title: 'PSA 10 GEM MT', price: condPrices.psa10 }
                    ].map(item => {
                      const isActive = condition === item.key;
                      const soldOut = Store.getStock(product.id, item.key) === 0;
                      return `
                        <button
                          type="button"
                          onclick="ProductoControlador.selectCondition('${item.key}')"
                          role="radio"
                          aria-checked="${isActive}"
                          ${soldOut && !isActive ? 'aria-disabled="true"' : ''}
                          class="p-3 rounded-md text-left transition ${isActive ? 'bg-[#0F172A] text-white shadow-sm border-2 border-[#0F172A]' : soldOut ? 'bg-slate-50 border border-dashed border-slate-300 text-slate-500 cursor-not-allowed' : 'bg-white border border-slate-200 hover:border-slate-400 text-[#0F172A]'}"
                        >
                          <div class="text-xs font-bold flex items-center justify-between ${isActive ? 'text-white' : 'text-[#0F172A]'}">
                            <span>${item.title}</span>
                            ${isActive ? '<i data-lucide="check" class="w-3.5 h-3.5 text-[#047857]"></i>' : ''}
                          </div>
                          <div class="grado-precio text-sm font-bold mt-0.5 ${isActive ? 'text-[#FEF3C7]' : 'text-slate-600'}">
                            $${Number(item.price || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </div>
                          ${soldOut ? `<div class="text-xs font-semibold mt-0.5 ${isActive ? 'text-rose-300' : 'text-[#BE123C]'}">${Store.getEnCamino(product.id, item.key) ? `Agotado · llegan ${Store.getEnCamino(product.id, item.key)}` : 'Agotado'}</div>` : ''}
                          ${!soldOut && typeof CatalogView !== 'undefined' && CatalogView.pocasUnidades(product, item.key) ? `<div class="grado-aviso text-xs font-semibold mt-0.5 ${isActive ? 'text-[#FEF3C7]' : 'text-[#B45309]'}">${CatalogView.textoPocasUnidades(CatalogView.pocasUnidades(product, item.key))}</div>` : ''}
                        </button>
                      `;
                    }).join('');
                  })()}
                </div>
                ${this.renderPriceSourceNote(product)}
              </div>
            `}

            <div class="pt-3 border-t border-slate-200">
              <div class="flex items-baseline justify-between">
                <span id="pdp-price" class="text-3xl font-bold text-[#0F172A]">$${Number(currentPrice || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} USD</span>
                ${this.renderStockBadge(product, isSealed ? 'sealed' : condition)}
              </div>
              <p class="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
                <i data-lucide="shield-check" class="w-3.5 h-3.5 text-[#047857]"></i>
                <span>Envío a todo Ecuador por $5.00 o retiro gratis en Quito</span>
              </p>

              <div class="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <div class="flex items-center justify-between border-2 border-slate-300 rounded-md bg-[#F8FAFC] px-2 py-1.5 sm:w-36" role="group" aria-label="Selector de cantidad de unidades">
                  <button 
                    type="button" 
                    onclick="ProductoControlador.updateQuantity(-1)" 
                    class="w-9 h-9 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[#0F172A] font-bold text-base flex items-center justify-center transition"
                    aria-label="Disminuir cantidad"
                  >
                    −
                  </button>
                  <span id="pdp-quantity-value" class="px-3 text-sm font-bold text-[#0F172A] select-none" aria-live="polite">${qty}</span>
                  <button 
                    type="button" 
                    onclick="ProductoControlador.updateQuantity(1)" 
                    class="w-9 h-9 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[#0F172A] font-bold text-base flex items-center justify-center transition"
                    aria-label="Aumentar cantidad"
                  >
                    +
                  </button>
                </div>

                ${(() => {
                  const soldOut = Store.getStock(product.id, isSealed ? 'sealed' : condition) === 0;
                  return `
                <button
                  type="button"
                  id="pdp-add-to-cart"
                  onclick="ProductoControlador.addToCart()"
                  ${soldOut ? 'disabled' : ''}
                  class="flex-1 py-3.5 px-6 bg-[#047857] hover:bg-[#065F46] text-white text-base font-semibold rounded-md transition shadow-sm flex items-center justify-center gap-2 touch-target disabled:bg-slate-400 disabled:cursor-not-allowed"
                >
                  <i data-lucide="${soldOut ? 'ban' : 'shopping-bag'}" class="w-5 h-5"></i>
                  <span>${soldOut ? 'Agotado' : 'Añadir a la bolsa'}</span>
                </button>`;
                })()}

                <button
                  type="button"
                  class="icon-btn self-center"
                  style="width: 3rem; height: 3rem;"
                  data-favorite-id="${product.id}"
                  aria-pressed="${Store.isFavorite(product.id) ? 'true' : 'false'}"
                  aria-label="${Store.isFavorite(product.id) ? 'Quitar de favoritos' : 'Añadir a favoritos'}: ${product.nombre}"
                  onclick="app.toggleFavorite('${product.id}')"
                >
                  <i data-lucide="heart" class="w-5 h-5"></i>
                </button>
              </div>
            </div>
          </div>
        </div>
        ${isSealed ? '' : this.renderComparadorGrados(product, condition)}
        ${this.renderRelated(product, isSealed)}
      </div>
    `;
  },

  renderRelated(product, isSealed) {
    if (!product.expansion || typeof PRODUCTS === 'undefined') return '';
    const available = p => typeof CatalogView === 'undefined' || !CatalogView.matchesCategory || CatalogView.matchesCategory(p, 'all');
    const sameSet = PRODUCTS.filter(p => p.id !== product.id && p.expansion === product.expansion && available(p));
    const related = isSealed
      ? sameSet.filter(p => p.categoria !== 'sealed').slice(0, 4)
      : sameSet.filter(p => p.categoria === 'sealed').slice(0, 4);
    if (!related.length) return '';
    const exp = typeof EXPANSIONES !== 'undefined' ? EXPANSIONES.find(e => e.slug === product.expansion) : null;
    const expName = exp ? exp.nombre : product.set;
    const title = isSealed ? `Cartas de ${expName} en la tienda` : `Sobres y cajas de ${expName}`;
    const intro = isSealed
      ? 'Estas cartas pertenecen a la misma expansión: son de las que pueden salir en este producto.'
      : 'Esta carta sale en los sobres de esta expansión. Si prefieres probar suerte, puedes abrir uno.';
    return `
      <section aria-labelledby="pdp-related-title" class="mt-10">
        <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-slate-200 pb-3 mb-4">
          <div>
            <h2 id="pdp-related-title" class="text-xl font-bold text-[#0F172A] tracking-tight">${title}</h2>
            <p class="text-sm text-slate-600 mt-0.5">${intro}</p>
          </div>
          <a href="pages/catalogo.html?set=${encodeURIComponent(product.expansion)}" class="text-sm font-semibold text-[#1D4ED8] hover:underline underline-offset-2 inline-flex items-center gap-1 self-start sm:self-auto">
            <span>Ver toda la expansión</span>
            <i data-lucide="arrow-right" class="w-4 h-4" aria-hidden="true"></i>
          </a>
        </div>
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
          ${related.map(p => `
            <a href="pages/producto.html?id=${encodeURIComponent(p.id)}" class="group bg-white border border-slate-200 hover:border-slate-400 hover:shadow-md rounded-lg p-3 transition flex flex-col">
              <div class="aspect-[3/4] bg-[#F8FAFC] rounded-md flex items-center justify-center p-2 overflow-hidden">
                <img src="${p.imagenLocal}" alt="${p.nombre}" width="160" height="224" loading="lazy" decoding="async" class="max-h-full max-w-full object-contain"
                  onerror="this.onerror=null; this.src='${p.imagenFallbackUrl || 'assets/img/cards/card-back.png'}'" />
              </div>
              <span class="mt-2 text-sm font-semibold text-[#0F172A] group-hover:text-[#1D4ED8] line-clamp-2">${p.nombre}</span>
            </a>`).join('')}
        </div>
      </section>
    `;
  },

  renderStockBadge(product, grade) {
    const stock = Store.getStock(product.id, grade);
    const llegan = Store.getEnCamino(product.id, grade);
    let text = 'Disponible bajo pedido';
    let tone = 'text-slate-600 bg-slate-100';
    if (stock === 0) {
      text = llegan ? `Agotado · llegan ${llegan} ${llegan === 1 ? 'unidad' : 'unidades'} pronto` : 'Agotado en este grado';
      tone = 'text-[#BE123C] bg-rose-100';
    } else if (stock !== null) {
      const pocas = stock <= (typeof CatalogView !== 'undefined' ? CatalogView.POCAS_UNIDADES : 3);
      text = stock === 1 ? 'Última unidad: queda 1' : pocas ? `Quedan ${stock} unidades` : `${stock} unidades disponibles`;
      tone = pocas ? 'text-[#92400E] bg-[#FEF3C7]' : 'text-[#047857] bg-[#D1FAE5]';
    }
    return `<span id="pdp-stock-badge" aria-live="polite" class="text-xs font-bold px-2.5 py-1 rounded-md ${tone}">${text}</span>`;
  },

  afterRender() {
    if (document.getElementById('pdp-interactive-chart')) {
      this.drawChart();
      this.bindChartEvents();
    }
    this.bindCard3DController();
  },

  renderPriceSourceNote(product) {
    if (!product || typeof PRECIOS_FECHA === 'undefined' || typeof PRODUCTS === 'undefined') return '';
    if (!PRODUCTS.some(p => p.id === product.id && p.tipo_discriminador === 'CARTA_INDIVIDUAL')) return '';
    const [y, m, d] = PRECIOS_FECHA.split('-').map(Number);
    const fecha = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('es-EC', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    return `
      <p id="pdp-price-source" class="text-xs text-slate-500 mt-2.5 flex items-start gap-1.5">
        <i data-lucide="info" class="w-3.5 h-3.5 mt-0.5 flex-shrink-0"></i>
        <span>Raw: precio de mercado ${PRECIOS_FUENTE} actualizado el ${fecha}. PSA 8, 9 y 10: precios estimados a partir del Raw.</span>
      </p>
    `;
  },

  getConditionPrices(product) {
    if (!product) {
      return { raw: 50, psa8: 68, psa9: 105, psa10: 260 };
    }

    if (product.precios && 
        typeof product.precios.raw === 'number' && 
        typeof product.precios.psa8 === 'number' && 
        typeof product.precios.psa9 === 'number' && 
        typeof product.precios.psa10 === 'number') {
      return product.precios;
    }

    let basePrice = 50;
    if (product.precios && typeof product.precios.raw === 'number') {
      basePrice = product.precios.raw;
    } else if (product.precios && typeof product.precios.psa10 === 'number') {
      basePrice = Math.round(product.precios.psa10 / 5.20);
    } else if (typeof product.precioEstimado === 'number' && product.precioEstimado > 0) {
      basePrice = product.precioEstimado;
    } else if (typeof product.precioUnitario === 'number' && product.precioUnitario > 0) {
      basePrice = product.precioUnitario;
    }

    return {
      raw: (product.precios && typeof product.precios.raw === 'number') 
        ? product.precios.raw 
        : Math.round(basePrice),
      psa8: (product.precios && typeof product.precios.psa8 === 'number') 
        ? product.precios.psa8 
        : Math.round(basePrice * 1.35),
      psa9: (product.precios && typeof product.precios.psa9 === 'number') 
        ? product.precios.psa9 
        : Math.round(basePrice * 2.10),
      psa10: (product.precios && typeof product.precios.psa10 === 'number') 
        ? product.precios.psa10 
        : Math.round(basePrice * 5.20)
    };
  },

  bindCard3DController() {
    const scene = document.getElementById('pdp-3d-scene');
    const card = document.getElementById('pdp-3d-object');
    if (!scene || !card) return;

    if (typeof scene.addEventListener !== 'function') return;

    if (this._card3DAbort) {
      try { this._card3DAbort.abort(); } catch (_) {}
    }
    this._card3DAbort = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const signal = this._card3DAbort ? this._card3DAbort.signal : undefined;

    const mode = (typeof Store !== 'undefined' && Store.data && Store.data.pdpInspectorMode) || 'front';

    if (!this._card3D || this._card3D.mode !== mode) {
      this._card3D = {
        mode,
        rotX: 0,
        rotY: mode === 'back' ? 180 : 0,
        isDragging: false,
        startX: 0,
        startY: 0,
        startRotX: 0,
        startRotY: 0,
        lastX: 0,
        lastTime: 0,
        velocityX: 0
      };
    }

    this.applyCard3DTransform();

    const onPointerDown = (e) => {
      if (e.button !== undefined && e.button !== 0) return;

      this._card3D.isDragging = true;
      const pointer = (e.touches && e.touches.length > 0) ? e.touches[0] : e;
      this._card3D.startX = pointer.clientX;
      this._card3D.startY = pointer.clientY;
      this._card3D.startRotX = this._card3D.rotX;
      this._card3D.startRotY = this._card3D.rotY;
      this._card3D.lastX = pointer.clientX;
      this._card3D.lastTime = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      this._card3D.velocityX = 0;

      card.style.transition = 'none';
      scene.classList.add('is-dragging');

      if (scene.setPointerCapture && e.pointerId !== undefined) {
        try { scene.setPointerCapture(e.pointerId); } catch (_) {}
      }
      if (e.cancelable && e.type !== 'touchstart') {
        e.preventDefault();
      }
    };

    const onPointerMove = (e) => {
      this.handleHoloMove(e);

      if (!this._card3D || !this._card3D.isDragging) return;

      const pointer = (e.touches && e.touches.length > 0) ? e.touches[0] : ((e.changedTouches && e.changedTouches.length > 0) ? e.changedTouches[0] : e);
      if (typeof pointer.clientX !== 'number' || isNaN(pointer.clientX)) return;

      const deltaX = pointer.clientX - this._card3D.startX;
      const deltaY = pointer.clientY - this._card3D.startY;

      this._card3D.rotY = this._card3D.startRotY + deltaX * 0.55;

      this._card3D.rotX = Math.max(-40, Math.min(40, this._card3D.startRotX - deltaY * 0.35));

      const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      const dt = now - this._card3D.lastTime;
      if (dt > 10) {
        this._card3D.velocityX = (pointer.clientX - this._card3D.lastX) / dt;
        this._card3D.lastX = pointer.clientX;
        this._card3D.lastTime = now;
      }

      this.applyCard3DTransform();
      if (e.cancelable && e.type !== 'touchmove') {
        e.preventDefault();
      }
    };

    const onPointerUp = (e) => {
      if (!this._card3D || !this._card3D.isDragging) return;
      this._card3D.isDragging = false;
      scene.classList.remove('is-dragging');

      if (scene.releasePointerCapture && e && e.pointerId !== undefined) {
        try { scene.releasePointerCapture(e.pointerId); } catch (_) {}
      }

      const vx = this._card3D.velocityX || 0;
      if (Math.abs(vx) > 0.15 && !this.prefersReducedMotion()) {
        const momentumY = Math.max(-60, Math.min(60, vx * 80));
        this._card3D.rotY += momentumY;
      }

      card.style.transition = 'transform 0.5s cubic-bezier(0.2, 0.9, 0.3, 1)';
      this.applyCard3DTransform();
    };

    const listenerOpts = signal ? { signal } : false;
    scene.addEventListener('pointerdown', onPointerDown, listenerOpts);
    scene.addEventListener('pointermove', onPointerMove, listenerOpts);
    scene.addEventListener('pointerup', onPointerUp, listenerOpts);
    scene.addEventListener('pointercancel', onPointerUp, listenerOpts);

    scene.addEventListener('mousedown', onPointerDown, listenerOpts);
    scene.addEventListener('mousemove', onPointerMove, listenerOpts);
    scene.addEventListener('mouseup', onPointerUp, listenerOpts);
    scene.addEventListener('mouseleave', onPointerUp, listenerOpts);

    const touchOpts = signal ? { signal, passive: false } : { passive: false };
    scene.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches.length > 0) onPointerDown(e);
    }, touchOpts);
    scene.addEventListener('touchmove', (e) => {
      if (e.cancelable) e.preventDefault();
      onPointerMove(e);
    }, touchOpts);
    scene.addEventListener('touchend', (e) => {
      onPointerUp(e);
    }, touchOpts);

    scene.addEventListener('keydown', (e) => this.handleCard3DKey(e), listenerOpts);
  },

  handleCard3DKey(e) {
    const moves = {
      ArrowLeft: [0, -15],
      ArrowRight: [0, 15],
      ArrowUp: [-10, 0],
      ArrowDown: [10, 0]
    };
    if (moves[e.key]) {
      this.rotateCard3D(moves[e.key][0], moves[e.key][1]);
    } else if (e.key === 'Home' || e.key === '0') {
      this.resetCard3D();
    } else {
      return;
    }
    if (typeof e.preventDefault === 'function') e.preventDefault();
  },

  prefersReducedMotion() {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  },

  rotateCard3D(deltaX, deltaY) {
    if (!this._card3D) return;
    this._card3D.rotX = Math.max(-40, Math.min(40, this._card3D.rotX + deltaX));
    this._card3D.rotY += deltaY;
    const card = document.getElementById('pdp-3d-object');
    if (card) card.style.transition = this.prefersReducedMotion() ? 'none' : 'transform 0.4s ease';
    this.applyCard3DTransform();
  },

  resetCard3D() {
    if (!this._card3D) return;
    this._card3D.rotX = 0;
    this._card3D.rotY = this._card3D.mode === 'back' ? 180 : 0;
    this.rotateCard3D(0, 0);
  },

  applyCard3DTransform() {
    const card = document.getElementById('pdp-3d-object');
    if (!card || !this._card3D) return;
    const { rotX, rotY } = this._card3D;
    card.style.transform = `perspective(1000px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`;
  },

  handleHoloMove(e) {
    if (!e) return;
    const scene = document.getElementById('pdp-3d-scene');
    if (!scene) return;
    const rect = scene.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;

    const pointer = (e.touches && e.touches.length > 0) ? e.touches[0] : ((e.changedTouches && e.changedTouches.length > 0) ? e.changedTouches[0] : e);
    const clientX = pointer.clientX;
    const clientY = pointer.clientY;

    if (typeof clientX !== 'number' || typeof clientY !== 'number' || isNaN(clientX) || isNaN(clientY)) {
      return;
    }

    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const xPct = Math.max(0, Math.min(100, (x / rect.width) * 100));
    const yPct = Math.max(0, Math.min(100, (y / rect.height) * 100));

    scene.style.setProperty('--holo-x', `${xPct.toFixed(1)}%`);
    scene.style.setProperty('--holo-y', `${yPct.toFixed(1)}%`);
  },

  setInspectorMode(mode) {
    Store.data.pdpInspectorMode = mode;
    if (this._card3D) {
      this._card3D.mode = mode;
      this._card3D.rotX = 0;
      this._card3D.rotY = mode === 'back' ? 180 : 0;
    }
    app.renderCurrentView();
  },

  applyGradedState(product, condKey) {
    const isRaw = condKey === 'raw';
    if (isRaw && Store.data.pdpInspectorMode === 'slab') {
      this.setInspectorMode('front');
      return;
    }
    const setHtml = (id, html) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = html;
    };
    setHtml('pdp-cert-badge-icon', this.renderGradeIcon(isRaw ? 'layers' : 'shield-check', 'w-4 h-4 text-[#047857]'));
    setHtml('pdp-grade-chip', this.renderGradeChip(product, condKey));
    const certLine = document.getElementById('pdp-cert-line');
    if (certLine) certLine.textContent = isRaw ? 'Condición Near Mint' : `Cert #${product.certNumber || '00000000'}`;
    const slabBtn = document.getElementById('pdp-mode-slab');
    if (slabBtn) slabBtn.classList.toggle('hidden', isRaw);
    const modes = document.getElementById('pdp-inspector-modes');
    if (modes) {
      modes.classList.toggle('sm:grid-cols-2', isRaw);
      modes.classList.toggle('sm:grid-cols-3', !isRaw);
    }
    if (typeof app !== 'undefined' && typeof app.refreshIcons === 'function') app.refreshIcons();
  },

  renderGradeIcon(name, cls) {
    return `<i data-lucide="${name}" class="${cls}"></i>`;
  },

  renderGradeChip(product, condition) {
    const isRaw = condition === 'raw';
    return `${this.renderGradeIcon(isRaw ? 'layers' : 'award', 'w-3.5 h-3.5')}
                <span>${isRaw ? 'CARTA SIN GRADEAR • NEAR MINT' : 'SLAB CERTIFICADO PSA'}</span>`;
  },

  setSealedAngle(angle) {
    Store.data.pdpSealedAngle = angle;
    app.renderCurrentView();
  },

  drawChart() {
    const product = Store.data.currentPdpProduct || PRODUCTS[0];
    const condition = Store.data.pdpSelectedCondition || 'psa10';
    const condPrices = this.getConditionPrices(product);
    const basePrice = condPrices[condition] || condPrices.psa10 || 1000;

    let trendBadge = product.tendencia12m || '+21.7%';
    let isPositive = true;
    let multipliers = product.historialBase || [0.84, 0.86, 0.88, 0.90, 0.91, 0.93, 0.94, 0.96, 0.97, 0.98, 0.99, 1.00];

    if (condition === 'raw') {
      trendBadge = '-8.4%';
      isPositive = false;
      multipliers = [1.09, 1.08, 1.07, 1.06, 1.05, 1.04, 1.03, 1.02, 1.02, 1.01, 1.00, 1.00];
    } else if (condition === 'psa8') {
      trendBadge = '-3.2%';
      isPositive = false;
      multipliers = [1.04, 1.04, 1.03, 1.03, 1.02, 1.02, 1.01, 1.01, 1.01, 1.00, 1.00, 1.00];
    } else if (condition === 'psa9') {
      trendBadge = '+9.5%';
      isPositive = true;
      multipliers = [0.91, 0.92, 0.93, 0.94, 0.95, 0.96, 0.96, 0.97, 0.98, 0.99, 0.99, 1.00];
    }

    const trendPill = document.getElementById('market-trend-pill');
    if (trendPill) {
      trendPill.innerText = trendBadge;
      trendPill.className = isPositive
        ? 'text-xs font-bold text-[#047857] bg-[#D1FAE5] px-2 py-0.5 rounded'
        : 'text-xs font-bold text-[#BE123C] bg-rose-100 px-2 py-0.5 rounded';
    }

    const svg = document.getElementById('pdp-interactive-chart');
    if (!svg) return;

    const months = ['Oct 2025', 'Nov 2025', 'Dic 2025', 'Ene 2026', 'Feb 2026', 'Mar 2026', 'Abr 2026', 'May 2026', 'Jun 2026', 'Jul 2026', 'Ago 2026', 'Sep 2026 (Hoy)'];

    const points = months.map((m, idx) => {
      const p = Math.round(basePrice * multipliers[idx]);
      const diff = ((multipliers[idx] - multipliers[0]) / multipliers[0]) * 100;
      const sign = diff >= 0 ? '+' : '';
      return {
        month: m,
        price: p,
        trend: idx === 0 ? '+0.0%' : `${sign}${diff.toFixed(1)}%`
      };
    });

    const width = 400;
    const height = 130;
    const paddingX = 30;
    const paddingY = 25;
    const plotW = width - paddingX * 2;
    const plotH = height - paddingY * 2;

    const prices = points.map(p => p.price);
    const minP = Math.min(...prices) * 0.96;
    const maxP = Math.max(...prices) * 1.04;

    const coords = points.map((pt, idx) => {
      const x = paddingX + (idx / (points.length - 1)) * plotW;
      const normalizedY = (pt.price - minP) / (maxP - minP || 1);
      const y = height - paddingY - normalizedY * plotH;
      return { x, y, pt };
    });

    const pointsStr = coords.map(c => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const polylineEl = document.getElementById('chart-polyline');
    if (polylineEl) {
      polylineEl.setAttribute('points', pointsStr);
      polylineEl.setAttribute('stroke', isPositive ? '#059669' : '#E11D48');
    }

    const lastCoord = coords[coords.length - 1];
    const activeDot = document.getElementById('chart-active-dot');
    if (activeDot && lastCoord) {
      activeDot.setAttribute('cx', lastCoord.x);
      activeDot.setAttribute('cy', lastCoord.y);
      activeDot.setAttribute('fill', isPositive ? '#059669' : '#E11D48');
    }

    svg._chartCoords = coords;
  },

  bindChartEvents() {
    const container = document.getElementById('pdp-chart-container');
    const svg = document.getElementById('pdp-interactive-chart');
    const tooltip = document.getElementById('chart-hover-tooltip');
    const guideLine = document.getElementById('chart-guide-line');
    const hoverDot = document.getElementById('chart-hover-dot');

    if (!container || !svg || !tooltip) return;

    const hideTooltip = () => {
      tooltip.style.opacity = '0';
      if (guideLine) guideLine.style.display = 'none';
      if (hoverDot) hoverDot.style.display = 'none';
    };

    const handlePointerMove = (e) => {
      if (!svg._chartCoords || svg._chartCoords.length === 0) return;
      const rect = svg.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      if (clientX < rect.left || clientX > rect.right) {
        hideTooltip();
        return;
      }

      const svgX = ((clientX - rect.left) / rect.width) * 400;
      let nearest = svg._chartCoords[0];
      let minDiff = Infinity;
      for (const c of svg._chartCoords) {
        const diff = Math.abs(c.x - svgX);
        if (diff < minDiff) {
          minDiff = diff;
          nearest = c;
        }
      }

      if (guideLine) {
        guideLine.setAttribute('x1', nearest.x);
        guideLine.setAttribute('x2', nearest.x);
        guideLine.style.display = 'block';
      }

      if (hoverDot) {
        hoverDot.setAttribute('cx', nearest.x);
        hoverDot.setAttribute('cy', nearest.y);
        hoverDot.style.display = 'block';
      }

      const pixelX = (nearest.x / 400) * rect.width;
      const pixelY = (nearest.y / 130) * rect.height;
      tooltip.style.left = `${pixelX}px`;
      tooltip.style.top = `${pixelY - 12}px`;
      tooltip.style.opacity = '1';

      const isUp = !nearest.pt.trend.startsWith('-');
      tooltip.innerHTML = `
        <div class="px-2.5 py-1.5 bg-[#0F172A] text-white rounded-lg shadow-md text-xs border border-slate-700 whitespace-nowrap">
          <div class="text-xs text-slate-300 font-bold">${nearest.pt.month}</div>
          <div class="font-bold text-xs text-white mt-0.5">$${nearest.pt.price.toLocaleString('en-US')} USD</div>
          <div class="text-xs font-bold ${isUp ? 'text-[#34D399]' : 'text-[#FB7185]'} flex items-center gap-1 mt-0.5">
            <span>${nearest.pt.trend}</span>
            <span>${isUp ? '▲' : '▼'}</span>
          </div>
        </div>
      `;
    };

    container.addEventListener('mousemove', handlePointerMove);
    container.addEventListener('mouseleave', hideTooltip);
    container.addEventListener('touchmove', handlePointerMove, { passive: true });
    container.addEventListener('touchend', hideTooltip);
  }
};

if (typeof window !== 'undefined') window.PDPView = PDPView;
if (typeof globalThis !== 'undefined') globalThis.PDPView = PDPView;
