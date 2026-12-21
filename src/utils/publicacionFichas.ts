// Reglas puras de «Bandeja de boletines» y «Publicar fichas» (sin React ni dayjs, para poder testearlas con node --test).
// Las fechas entran y salen como 'YYYY-MM-DD'; en pantalla se muestran como DD/MM/YYYY.

/** Igual que oporadar.norm_nombre: minúsculas, sin tildes y con los espacios colapsados. */
export const normNombre = (s: string | null | undefined): string =>
  (s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Id del municipio con ese nombre, solo si hay uno (como oporadar.municipio_por_nombre). */
export const buscarMunicipio = (
  nombre: string | null | undefined,
  municipios: { id: number; nombre: string }[],
): number | null => {
  const n = normNombre(nombre);
  if (!n) return null;
  const hits = municipios.filter((m) => normNombre(m.nombre) === n);
  return hits.length === 1 ? hits[0].id : null;
};

const ORGANISMO_LOCAL = /^(?:ayuntamiento|ajuntament|concello|ayto\.?|udala|concejo)\s+(?:de\s+|d')(.+)$/i;

/** Nombre de municipio que propone la ficha: el suyo o, si no trae, el del «Ayuntamiento de …». */
export const municipioSugerido = (municipio: string | null | undefined, organismo: string | null | undefined): string | null => {
  const propio = (municipio ?? '').trim();
  if (propio) return propio;
  const m = (organismo ?? '').trim().match(ORGANISMO_LOCAL);
  if (!m) return null;
  return m[1].replace(/\s*\([^)]*\)\s*$/, '').trim() || null;
};

// --- Plazo de solicitud ---------------------------------------------------------------

const RE_FECHA = /(\d{2})\/(\d{2})\/(\d{4})/;

const aTexto = (iso: string) => {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
};

/** 'DD/MM/YYYY' -> 'YYYY-MM-DD', o null si la fecha no existe (31/02…). */
const aIso = (ddmmyyyy: string): string | null => {
  const m = ddmmyyyy.match(RE_FECHA);
  if (!m) return null;
  const [, d, mo, y] = m;
  const fecha = new Date(Date.UTC(+y, +mo - 1, +d));
  if (fecha.getUTCFullYear() !== +y || fecha.getUTCMonth() !== +mo - 1 || fecha.getUTCDate() !== +d) return null;
  return `${y}-${mo}-${d}`;
};

/**
 * Texto que se guarda en hallazgos_boletines.plazo_solicitud.
 * El fin va siempre tras «– », que es lo que oporadar.mapear_ficha convierte en fecha_fin.
 */
export const componerPlazo = (inicio: string | null, fin: string | null, nota: string | null): string | null => {
  const n = (nota ?? '').trim();
  if (!inicio && !fin) return n || null;
  const fechas = `${inicio ? aTexto(inicio) : '?'} – ${fin ? aTexto(fin) : '?'}`;
  return n ? `${fechas} (${n})` : fechas;
};

const RE_COMPUESTO = /^(\d{2}\/\d{2}\/\d{4}|\?) – (\d{2}\/\d{2}\/\d{4}|\?)(?: \((.*)\))?$/;

/** Inverso de componerPlazo; cualquier otro texto queda como nota. */
export const descomponerPlazo = (texto: string | null | undefined): { inicio: string | null; fin: string | null; nota: string | null } => {
  const t = (texto ?? '').trim();
  const m = t.match(RE_COMPUESTO);
  if (!m) return { inicio: null, fin: null, nota: t || null };
  return {
    inicio: m[1] === '?' ? null : aIso(m[1]),
    fin: m[2] === '?' ? null : aIso(m[2]),
    nota: m[3]?.trim() || null,
  };
};

/**
 * Fin de plazo que se deduce del texto, con las reglas de mapear_ficha:
 * fecha tras un guion (010/016) o tras «al» / «hasta (el)» (018). Una fecha suelta no se toma como fin.
 */
export const finDePlazo = (texto: string | null | undefined): string | null => {
  const t = texto ?? '';
  const m = t.match(/[—–-]\s*(\d{2}\/\d{2}\/\d{4})/)
    ?? t.match(/(?:^|\s)(?:al|hasta(?:\s+el)?)\s+(\d{2}\/\d{2}\/\d{4})/i);
  return m ? aIso(m[1]) : null;
};

// --- Compañía y publicación en bloque -------------------------------------------------------

/** Las convocatorias de Auxiliar y Administrativo son de la marca Supera. */
export const CATEGORIAS_SUPERA = ['Auxiliar Administrativo', 'Administrativo'];

export const companiaPorDefecto = (aprobada: string | null | undefined, categoria: string | null | undefined): string | null => {
  if (aprobada) return aprobada;
  const c = normNombre(categoria);
  return CATEGORIAS_SUPERA.some((x) => normNombre(x) === c) ? 'Supera' : null;
};

/**
 * Se puede publicar en bloque con Supera: no le falta ningún dato, nadie la ha aprobado aún
 * (si la hay, reenviarla sin sus ajustes los borraría) y es de Auxiliar o Administrativo.
 * Todas necesitan su enlace; una oferta, además, su municipio.
 */
export const esPublicableEnBloque = (
  f: {
    situacion: string; aprobado_por: string | null;
    propuesta_tipo?: string | null; propuesta_url_convocatoria?: string | null; propuesta_municipio_id?: number | null;
  },
  categoria: string | null | undefined,
): boolean => f.situacion === 'lista' && !f.aprobado_por && companiaPorDefecto(null, categoria) === 'Supera'
  && !!f.propuesta_url_convocatoria
  && (f.propuesta_tipo !== 'Oferta' || !!f.propuesta_municipio_id);

/**
 * Valor a mandar como override al aprobar. La propuesta ya incluye la última aprobación,
 * así que si ese campo estaba aprobado se reenvía tal cual; si no, solo si la persona lo cambió.
 */
export const overrideAprobado = <T,>(valor: T | null | undefined, propuesta: T | null, aprobado: T | null | undefined): T | null => {
  if (valor === undefined || valor === null) return null;
  if (aprobado !== undefined && aprobado !== null) return valor;
  return valor === propuesta ? null : valor;
};

// --- Estado ----------------------------------------------------------------------------------

/**
 * Ofertada = tipo Oferta (plazas anunciadas, sin convocatoria publicada). El backend no deja
 * una oferta en Cerrada, así que se muestra Ofertada salvo que esté En curso.
 */
export const etiquetaEstado = (estado: string | null | undefined, tipo: string | null | undefined): string => {
  if (tipo === 'Oferta' && estado !== 'En curso') return 'Ofertada';
  return estado ?? '';
};

// --- Publicación directa (bandeja → catálogo) ------------------------------------------------

/**
 * Publicar con Supera sin ajustes: la base propone todo (categoría, provincia, estado…) desde
 * la ficha. Solo vale para fichas sin aprobación previa, porque los null borran los ajustes.
 */
export const payloadSupera = (origen_tabla: 'registro_unico' | 'hallazgos_boletines', origen_id: string) => ({
  origen_tabla,
  origen_id,
  compania: 'Supera',
  estado: null, num_plazas: null, provincia_id: null, municipio_id: null, categoria_id: null,
  titulo: null, sincronizar: true, sistema_acceso: null, fecha_fin: null, fecha_convocatoria: null,
  url_bases: null, url_convocatoria: null, observaciones: null,
});

/**
 * La publicación solo acepta Abierta o Cerrada (y una oferta sale como «Ofertada» = Abierta).
 * Devuelve por qué no se podría publicar con ese estado, o null si se puede.
 */
export const motivoEstadoNoPublicable = (tipo: string | null | undefined, estado: string | null | undefined): string | null => {
  const e = (estado ?? '').trim().toLowerCase();
  if (tipo === 'convocatoria' && e !== 'abierta' && e !== 'cerrada') {
    return 'Para publicarla, indica si la convocatoria está abierta o cerrada';
  }
  if (tipo === 'oferta' && e === 'en curso') {
    return 'Una oferta en curso no se publica sola: elige otro estado o publícala desde «Publicar fichas»';
  }
  return null;
};

/** Avisos de la comprobación que obligan a mirar el documento. Los mismos frenos que v_ofertas_automaticas (020). */
const MOTIVOS_QUE_FRENAN = [
  'no_es_oferta', 'tipo_registro', 'correccion_de_otra_publicacion', 'posible_seguimiento',
  'varias_unidades', 'categoria_fuera_de_ambito', 'ambito_dudoso', 'organismo',
];

/**
 * Oferta que se puede publicar con un clic desde la bandeja (con confirmación humana): la IA la
 * ve como oferta, el documento se comprobó sin avisos graves, sigue pendiente, no está en otra
 * ficha y no tiene datos personales. Los seis datos los exige aparte faltanParaOferta.
 */
export const esOfertaDirecta = (h: {
  sugerencia_ia?: { es_relevante?: boolean; tipo_registro?: unknown } | null;
  verificacion_ia?: { estado?: string; motivos?: string[] } | null;
  conocido_en?: unknown[] | null;
  datos_personales?: boolean | null;
  estado_revision?: string;
}): boolean =>
  h.sugerencia_ia?.es_relevante === true
  && h.sugerencia_ia.tipo_registro === 'oferta'
  && ['verificado', 'revisar'].includes(h.verificacion_ia?.estado ?? '')
  && !h.verificacion_ia?.motivos?.some((m) => MOTIVOS_QUE_FRENAN.includes(m))
  && h.estado_revision === 'pendiente'
  && !(h.conocido_en?.length)
  && !h.datos_personales;

/**
 * Regla de las ofertas (Estela, 15/12/2026): enlace, plazas, tipo, municipio, provincia y comunidad.
 * Con todos se publica; si falta alguno, es manual. Misma regla que v_ofertas_automaticas (020).
 */
export const faltanParaOferta = (v: {
  organismo?: string | null; enlace?: string | null; plazas_num?: number | null; cuerpo_categoria?: string | null;
  municipio?: string | null; provincia?: string | null; ccaa?: string | null;
}): string[] => {
  const vacio = (x?: string | null) => !(x ?? '').trim();
  return [
    !/^https:\/\//.test(v.enlace ?? '') ? 'enlace' : null,
    !v.plazas_num || v.plazas_num < 1 ? 'número de plazas' : null,
    // Una sola categoría: «Administrativo y Auxiliar Administrativo» son dos ofertas.
    !/^(auxiliar(es)? )?administrativ[oa]s?(\/(o|a|os|as))?$/.test(normNombre(v.cuerpo_categoria)) ? 'tipo de oposición' : null,
    vacio(v.municipio) ? 'municipio' : null,
    vacio(v.provincia) ? 'provincia' : null,
    vacio(v.ccaa) ? 'comunidad autónoma' : null,
    vacio(v.organismo) ? 'organismo' : null,
  ].filter((x): x is string => x !== null);
};

// --- Enlaces ---------------------------------------------------------------------------------

type EnlaceLike = { texto: string; url: string };
type Links = EnlaceLike[] | null | undefined;

/**
 * Todos los enlaces de la ficha, agrupados por lo que son y sin grupos vacíos. El de una oferta
 * está en «Oferta», no en «Convocatoria»; por eso va primero cuando la ficha es una oferta.
 */
export const gruposDeEnlaces = (f: {
  propuesta_tipo?: string | null;
  bases_links?: Links; convocatoria_enlace_links?: Links;
  oferta_enlace_links?: Links; portal_links?: Links; ficha_municipal_links?: Links; publicaciones_links?: Links;
}): { titulo: string; links: EnlaceLike[] }[] => {
  const oferta = { titulo: 'Oferta', links: f.oferta_enlace_links };
  const convocatoria = { titulo: 'Convocatoria', links: f.convocatoria_enlace_links };
  return [
    ...(f.propuesta_tipo === 'Oferta' ? [oferta, convocatoria] : [convocatoria, oferta]),
    { titulo: 'Bases', links: f.bases_links },
    { titulo: 'Ficha del organismo', links: f.ficha_municipal_links },
    { titulo: 'Portal', links: f.portal_links },
    { titulo: 'Publicaciones', links: f.publicaciones_links },
  ]
    .map((g) => ({ titulo: g.titulo, links: (Array.isArray(g.links) ? g.links : []).filter((l) => /^https?:\/\//.test(l?.url ?? '')) }))
    .filter((g) => g.links.length > 0);
};

/**
 * Primera web citada en el anuncio que no es la del propio boletín (mismo dominio que el
 * documento). Está sin comprobar: solo sirve para proponerla en un formulario que revisa alguien.
 */
export const enlaceDelOrganismo = (enlaces: string[] | null | undefined, urlDocumento: string): string | undefined => {
  const dominio = (u: string) => {
    try {
      return new URL(u).hostname.split('.').slice(-2).join('.');
    } catch {
      return null;
    }
  };
  const boletin = dominio(urlDocumento);
  return enlaces?.find((u) => u.startsWith('https://') && dominio(u) !== null && dominio(u) !== boletin);
};
