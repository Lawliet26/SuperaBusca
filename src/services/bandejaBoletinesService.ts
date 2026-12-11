import api from '../config/api';
import type { OrigenTabla } from './fichasPublicacionService';

// Bandeja de boletines: lo que el scraper diario deja en oporadar.scraper_hallazgos_crudos.
// Los endpoints leen de oporadar.v_bandeja_boletines y escriben con bandeja_promover() /
// bandeja_vincular() / bandeja_descartar() / bandeja_reabrir() (ver db/bandeja-boletines).
// Solo ADMINISTRADOR, validado en el backend; el "revisado_por" lo pone el backend desde el JWT.

export type EstadoRevision = 'pendiente' | 'promovido' | 'vinculado' | 'descartado';
export type TipoRegistro = 'oferta' | 'convocatoria';

export interface FichaConocida {
  tabla: OrigenTabla;
  id: string;
}

export interface HallazgoBandeja {
  id: number;
  source_id: string;
  boletin: string;
  ambito: string | null;
  ccaa: string | null;
  provincia: string | null;
  publication_id: string;
  fecha_publicacion: string;
  url: string;
  seccion: string | null;
  ruta: string | null;
  proposito: string | null;
  datos_personales: boolean;
  paginas: number | null;
  paginas_categoria: number[] | null;
  menciona_categoria: boolean;
  estado_lectura: string;
  estado_revision: EstadoRevision;
  revisado_por: string | null;
  revisado_en: string | null;
  nota_revision: string | null;
  destino_tabla: OrigenTabla | null;
  destino_id: string | null;
  primera_vez: string;
  ultima_vez: string;
  veces_visto: number;
  conocido_en: FichaConocida[];
  /** Páginas que el scraper eligió para la IA (solo esas se le mandan). */
  paginas_ia?: number[] | null;
  /** Borrador de la IA: una persona lo verifica antes de promover. */
  sugerencia_ia?: SugerenciaIA | null;
  sugerencia_ia_en?: string | null;
  /** Comprobación por código de la sugerencia contra el texto del PDF. */
  verificacion_ia?: VerificacionIA | null;
  /** Enlaces oficiales impresos en el anuncio: pistas, sin comprobar. */
  enlaces_ia?: string[] | null;
  /** Columnas sacadas de las bases oficiales, cada una con su página. */
  complemento_ia?: ComplementoIA | null;
  /** Unidades del extractor de Nico: una por categoría y turno, con la página de cada dato. */
  candidatos_ia?: CandidatoIA[] | null;
  /** 017: ficha oficial del convocante (bases, temario, plazos, hitos) encontrada por la VM. Propuesta, no hecho. */
  ficha_oficial?: FichaOficial | null;
  /** Fichas del mismo organismo y categoría: aviso, la persona decide. */
  posibles_fichas?: PosibleFicha[];
  /** Otros avisos del mismo organismo y categoría en la bandeja. */
  posibles_duplicados?: PosibleDuplicado[];
  /** Portales que ya figuran en fichas de este organismo. */
  portales_conocidos?: string[];
  /** Plazas para priorizar: con varias unidades, su total (la ficha nunca las suma). */
  plazas_total?: number | null;
  /** Desglose cuando hay varias unidades, p. ej. "3+2+2". */
  plazas_detalle?: string | null;
  total_count?: string;
}

export interface CandidatoIA {
  category: 'administrativo' | 'auxiliar administrativo';
  turn: 'libre' | 'promocion_interna' | 'reserva_discapacidad' | 'por_verificar';
  seats: number | null;
  record_type: 'oferta' | 'convocatoria' | 'actualizacion' | 'por_verificar';
  selection_method: 'oposicion' | 'concurso_oposicion' | 'concurso_meritos' | 'por_verificar';
  group: '1' | '2' | '3' | null;
  facts: { field: string; page: number }[];
}

export type RolFicha = 'ficha' | 'portal' | 'bases' | 'temario' | 'convocatoria' | 'oferta' | 'portal_solicitud'
  | 'listas_provisionales' | 'listas_definitivas' | 'plantillas_provisionales' | 'aprobados' | 'resoluciones' | 'publicaciones';

export interface HitoFicha {
  kind: 'bases' | 'temario' | 'plazo_instancias' | 'fecha_examen' | 'lista_definitiva';
  page: number;
  date?: string;
  time?: string;
  days?: number;
  day_type?: string;
}

export interface FichaOficial {
  estado: 'collected_verified_source_drafts' | 'partial_requires_review' | 'not_attempted';
  enlaces: Partial<Record<RolFicha, string[]>>;
  hitos: HitoFicha[];
  pendientes: string[];
}

export interface ComplementoIA {
  fuente: string;
  campos: Partial<Record<'sistema_selectivo' | 'turno' | 'plazo_solicitud' | 'acceso' | 'titulacion', { valor: string; pagina: number }>>;
}

export interface PosibleFicha {
  tabla: OrigenTabla;
  id: string;
  organismo: string | null;
  cuerpo_categoria: string | null;
  provincia: string | null;
  estado: string | null;
  tipo_registro: string | null;
  plazas_num: number | null;
}

export interface PosibleDuplicado {
  id: number;
  source_id: string;
  publication_id: string;
  url: string;
  fecha_publicacion: string;
  estado_revision: EstadoRevision;
}

export interface VerificacionIA {
  estado: 'verificado' | 'revisar' | 'no_relevante';
  campos: Record<string, 'ok' | 'no_encontrado'>;
  motivos: string[];
}

export interface SugerenciaIA {
  es_relevante: boolean;
  tipo_registro?: 'oferta' | 'convocatoria' | 'otro';
  organismo?: string;
  cuerpo_categoria?: string;
  provincia?: string;
  municipio?: string;
  ccaa?: string;
  acceso?: string;
  plazas_num?: number;
  plazo_inicio?: string;
  plazo_fin?: string;
  grupo?: string;
  sistema?: string;
  resumen?: string;
  pagina_evidencia?: number;
  confianza?: number;
  modelo?: string;
}

export interface BoletinFuente {
  source_id: string;
  nombre: string;
  ambito: string;
  ccaa: string | null;
  provincia: string | null;
  url: string | null;
  en_recorrido: boolean;
  pendientes: number | string;
}

export interface BandejaFilters {
  estado?: EstadoRevision;
  source_id?: string;
  desde?: string; // YYYY-MM-DD
  hasta?: string;
  relevantes?: boolean;
  sin_personales?: boolean;
  conocido?: 'si' | 'no';
  search?: string;
  orden?: 'fecha' | 'plazas';
  limit?: number;
  offset?: number;
}

// Datos que escribe la persona que promueve; el scraper no los extrae.
export interface PromoverPayload {
  organismo: string;
  cuerpo_categoria: string;
  provincia: string;
  tipo_registro: TipoRegistro;
  municipio?: string | null;
  ccaa?: string | null;
  convocante?: string | null;
  acceso?: string | null;
  estado?: string | null;
  plazas_num?: number | null;
  nota?: string | null;
  sistema_selectivo?: string | null;
  turno?: string | null;
  plazo_solicitud?: string | null;
  bases_url?: string | null;
  portal_url?: string | null;
}

// Postgres/n8n puede devolver jsonb y arrays como string; los normalizamos.
const parseJson = <T,>(value: unknown, fallback: T): T => {
  if (value == null) return fallback;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return value as T;
};

const parseIntArray = (value: unknown): number[] | null => {
  if (value == null) return null;
  if (Array.isArray(value)) return value.map(Number);
  if (typeof value === 'string' && value.startsWith('{')) {
    // formato texto de Postgres: {2,3}
    return value.slice(1, -1).split(',').filter(Boolean).map(Number);
  }
  return null;
};

// La bandeja también recibe filas cargadas fuera de la VM: cada JSON se valida por forma
// antes de pintarlo, para que un dato con otra estructura no tumbe la pantalla.
const isObj = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === 'object' && !Array.isArray(x);
const arr = <T,>(x: unknown, keep: (v: unknown) => boolean): T[] => (Array.isArray(x) ? (x.filter(keep) as T[]) : []);
const isStr = (v: unknown) => typeof v === 'string';

const cleanVerificacion = (x: unknown): VerificacionIA | null => {
  if (!isObj(x) || typeof x.estado !== 'string') return null;
  return {
    estado: x.estado as VerificacionIA['estado'],
    campos: isObj(x.campos) ? (x.campos as VerificacionIA['campos']) : {},
    motivos: arr<string>(x.motivos, isStr),
  };
};

const cleanComplemento = (x: unknown): ComplementoIA | null => {
  if (!isObj(x) || !isObj(x.campos)) return null;
  const campos: ComplementoIA['campos'] = {};
  for (const [k, v] of Object.entries(x.campos)) {
    if (isObj(v) && v.valor != null) campos[k as keyof ComplementoIA['campos']] = { valor: String(v.valor), pagina: Number(v.pagina) || 0 };
  }
  return { fuente: typeof x.fuente === 'string' ? x.fuente : '', campos };
};

const cleanCandidatos = (x: unknown): CandidatoIA[] | null => {
  if (!Array.isArray(x)) return null;
  return x.filter(isObj).map((c) => ({
    category: c.category === 'auxiliar administrativo' ? 'auxiliar administrativo' : 'administrativo',
    turn: (typeof c.turn === 'string' ? c.turn : 'por_verificar') as CandidatoIA['turn'],
    seats: typeof c.seats === 'number' ? c.seats : null,
    record_type: (typeof c.record_type === 'string' ? c.record_type : 'por_verificar') as CandidatoIA['record_type'],
    selection_method: (typeof c.selection_method === 'string' ? c.selection_method : 'por_verificar') as CandidatoIA['selection_method'],
    group: (typeof c.group === 'string' ? c.group : null) as CandidatoIA['group'],
    facts: arr<{ field: string; page: number }>(c.facts, (f) => isObj(f) && typeof f.field === 'string' && typeof f.page === 'number'),
  }));
};

const cleanFicha = (x: unknown): FichaOficial | null => {
  if (!isObj(x) || !isObj(x.enlaces)) return null;
  const enlaces: FichaOficial['enlaces'] = {};
  for (const [k, v] of Object.entries(x.enlaces)) {
    const urls = arr<string>(v, (u) => typeof u === 'string' && u.startsWith('https://'));
    if (urls.length) enlaces[k as RolFicha] = urls;
  }
  return {
    estado: (typeof x.estado === 'string' ? x.estado : 'not_attempted') as FichaOficial['estado'],
    enlaces,
    hitos: arr<HitoFicha>(x.hitos, (h) => isObj(h) && typeof h.kind === 'string' && typeof h.page === 'number'),
    pendientes: arr<string>(x.pendientes, isStr),
  };
};

const normalizeHallazgo = (h: HallazgoBandeja): HallazgoBandeja => {
  const sugerencia = parseJson<unknown>(h.sugerencia_ia, null);
  return {
    ...h,
    id: Number(h.id),
    paginas_categoria: parseIntArray(h.paginas_categoria),
    conocido_en: arr<FichaConocida>(parseJson<unknown>(h.conocido_en, []), isObj),
    paginas_ia: parseIntArray(h.paginas_ia),
    sugerencia_ia: isObj(sugerencia) ? (sugerencia as unknown as SugerenciaIA) : null,
    verificacion_ia: cleanVerificacion(parseJson<unknown>(h.verificacion_ia, null)),
    enlaces_ia: arr<string>(parseJson<unknown>(h.enlaces_ia, []), isStr),
    complemento_ia: cleanComplemento(parseJson<unknown>(h.complemento_ia, null)),
    candidatos_ia: cleanCandidatos(parseJson<unknown>(h.candidatos_ia, null)),
    ficha_oficial: cleanFicha(parseJson<unknown>(h.ficha_oficial, null)),
    posibles_fichas: arr<PosibleFicha>(parseJson<unknown>(h.posibles_fichas, []), isObj),
    posibles_duplicados: arr<PosibleDuplicado>(parseJson<unknown>(h.posibles_duplicados, []), isObj),
    portales_conocidos: arr<string>(parseJson<unknown>(h.portales_conocidos, []), isStr),
    plazas_total: h.plazas_total == null || Number.isNaN(Number(h.plazas_total)) ? null : Number(h.plazas_total),
    plazas_detalle: typeof h.plazas_detalle === 'string' ? h.plazas_detalle : null,
  };
};

export const bandejaBoletinesService = {
  async getHallazgos(filters: BandejaFilters = {}): Promise<{ data: HallazgoBandeja[]; total: number }> {
    try {
      const params: Record<string, string | number> = {
        limit: filters.limit ?? 20,
        offset: filters.offset ?? 0,
      };
      if (filters.estado) params.estado = filters.estado;
      if (filters.source_id) params.source_id = filters.source_id;
      if (filters.desde) params.desde = filters.desde;
      if (filters.hasta) params.hasta = filters.hasta;
      if (filters.relevantes) params.relevantes = 1;
      if (filters.sin_personales) params.sin_personales = 1;
      if (filters.conocido) params.conocido = filters.conocido;
      if (filters.search) params.search = filters.search;
      if (filters.orden === 'plazas') params.orden = 'plazas';
      const response = await api.get<HallazgoBandeja[]>('/bandeja-boletines', { params });
      const total = response.data.length > 0 && response.data[0].total_count
        ? parseInt(response.data[0].total_count)
        : 0;
      return { data: response.data.map(normalizeHallazgo), total };
    } catch (error) {
      console.error('Error obteniendo la bandeja de boletines:', error);
      throw error;
    }
  },

  async getBoletines(): Promise<BoletinFuente[]> {
    try {
      const response = await api.get<BoletinFuente[]>('/boletines-fuente');
      return response.data;
    } catch (error) {
      console.error('Error obteniendo los boletines:', error);
      throw error;
    }
  },

  async promover(crudoId: number, datos: PromoverPayload): Promise<{ id_hallazgo: string }> {
    try {
      const response = await api.post<{ success: boolean; id_hallazgo: string }>('/bandeja-promover', {
        crudo_id: crudoId,
        datos,
      });
      return { id_hallazgo: response.data.id_hallazgo };
    } catch (error) {
      console.error('Error promoviendo hallazgo:', error);
      throw error;
    }
  },

  async vincular(crudoId: number, tabla: OrigenTabla, fichaId: string, nota?: string): Promise<void> {
    try {
      await api.post('/bandeja-vincular', { crudo_id: crudoId, tabla, ficha_id: fichaId, nota: nota || null });
    } catch (error) {
      console.error('Error vinculando hallazgo:', error);
      throw error;
    }
  },

  async descartar(ids: number[], nota?: string): Promise<{ descartados: number }> {
    try {
      const response = await api.post<{ success: boolean; descartados: number }>('/bandeja-descartar', {
        ids,
        nota: nota || null,
      });
      return { descartados: Number(response.data.descartados) };
    } catch (error) {
      console.error('Error descartando hallazgos:', error);
      throw error;
    }
  },

  async reabrir(crudoId: number): Promise<void> {
    try {
      await api.post('/bandeja-reabrir', { crudo_id: crudoId });
    } catch (error) {
      console.error('Error reabriendo hallazgo:', error);
      throw error;
    }
  },
};
