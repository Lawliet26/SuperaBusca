// Tests sin dependencias: node --test src/utils/publicacionFichas.test.ts (Node >= 22.18)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normNombre,
  buscarMunicipio,
  municipioSugerido,
  componerPlazo,
  descomponerPlazo,
  finDePlazo,
  companiaPorDefecto,
  esPublicableEnBloque,
  overrideAprobado,
  etiquetaEstado,
  payloadSupera,
  motivoEstadoNoPublicable,
  esOfertaDirecta,
  faltanParaOferta,
  gruposDeEnlaces,
  enlaceDelOrganismo,
} from './publicacionFichas.ts';

const MUNICIPIOS = [
  { id: 1, nombre: 'Gavà' },
  { id: 2, nombre: 'Getafe' },
  { id: 3, nombre: 'Villanueva' },
  { id: 4, nombre: 'villanueva ' },
];

test('normNombre ignora mayúsculas, tildes y espacios de más', () => {
  assert.equal(normNombre('  Gavà '), 'gava');
  assert.equal(normNombre('MONTCADA   i  Reixac'), 'montcada i reixac');
  assert.equal(normNombre('Coruña'), 'coruna');
  assert.equal(normNombre(null), '');
});

test('buscarMunicipio solo devuelve un id si la coincidencia es única', () => {
  assert.equal(buscarMunicipio('gava', MUNICIPIOS), 1);
  assert.equal(buscarMunicipio('Villanueva', MUNICIPIOS), null); // ambiguo, como municipio_por_nombre
  assert.equal(buscarMunicipio('Montcada i Reixac', MUNICIPIOS), null);
  assert.equal(buscarMunicipio('', MUNICIPIOS), null);
});

test('municipioSugerido usa el municipio de la ficha o lo saca del organismo', () => {
  assert.equal(municipioSugerido('Montcada i Reixac', 'Ajuntament de Montcada i Reixac'), 'Montcada i Reixac');
  assert.equal(municipioSugerido(null, 'Ajuntament de Gavà'), 'Gavà');
  assert.equal(municipioSugerido(null, "Ajuntament d'Arenys de Mar"), 'Arenys de Mar');
  assert.equal(municipioSugerido(null, 'Concello de Ames'), 'Ames');
  assert.equal(municipioSugerido(null, 'Ayuntamiento de Las Rozas de Madrid (Madrid)'), 'Las Rozas de Madrid');
  assert.equal(municipioSugerido(null, 'Diputación de Cádiz'), null);
  assert.equal(municipioSugerido('  ', null), null);
});

test('componerPlazo deja el fin en el formato que entiende la publicación', () => {
  assert.equal(componerPlazo('2026-12-03', '2026-12-23', null), '03/12/2026 – 23/12/2026');
  assert.equal(componerPlazo(null, '2026-12-23', null), '? – 23/12/2026');
  assert.equal(componerPlazo('2026-12-03', null, null), '03/12/2026 – ?');
  assert.equal(componerPlazo(null, null, ' 20 días hábiles '), '20 días hábiles');
  assert.equal(componerPlazo('2026-12-03', '2026-12-23', '20 días hábiles'), '03/12/2026 – 23/12/2026 (20 días hábiles)');
  assert.equal(componerPlazo(null, null, null), null);
});

test('descomponerPlazo recupera fechas y nota de lo guardado', () => {
  assert.deepEqual(descomponerPlazo('03/12/2026 – 23/12/2026 (20 días hábiles)'),
    { inicio: '2026-12-03', fin: '2026-12-23', nota: '20 días hábiles' });
  assert.deepEqual(descomponerPlazo('? – 23/12/2026'), { inicio: null, fin: '2026-12-23', nota: null });
  assert.deepEqual(descomponerPlazo('20 días hábiles desde el BOE'), { inicio: null, fin: null, nota: '20 días hábiles desde el BOE' });
  assert.deepEqual(descomponerPlazo(null), { inicio: null, fin: null, nota: null });
  // ida y vuelta
  const t = componerPlazo('2026-01-31', '2026-02-20', 'ampliado');
  assert.equal(componerPlazo(...Object.values(descomponerPlazo(t)) as [string, string, string]), t);
});

test('finDePlazo replica la regla de la publicación (guion + fecha) y la de 018 (al / hasta)', () => {
  assert.equal(finDePlazo('03/12/2026 – 23/12/2026'), '2026-12-23');
  assert.equal(finDePlazo('03/12/2026 - 23/12/2026'), '2026-12-23');
  assert.equal(finDePlazo('del 03/12/2026 al 23/12/2026'), '2026-12-23');
  assert.equal(finDePlazo('hasta el 23/12/2026'), '2026-12-23');
  assert.equal(finDePlazo('03/12/2026'), null); // una fecha sola puede ser el inicio: no se adivina
  assert.equal(finDePlazo('31/02/2026 – 31/02/2026'), null); // fecha imposible
  assert.equal(finDePlazo(null), null);
});

test('companiaPorDefecto: Supera para Auxiliar y Administrativo, salvo que ya haya una aprobada', () => {
  assert.equal(companiaPorDefecto(null, 'Auxiliar Administrativo'), 'Supera');
  assert.equal(companiaPorDefecto(null, 'Administrativo'), 'Supera');
  assert.equal(companiaPorDefecto('Patrio', 'Administrativo'), 'Patrio');
  assert.equal(companiaPorDefecto(null, 'Policía Local'), null);
  assert.equal(companiaPorDefecto(null, undefined), null);
});

test('esPublicableEnBloque: lista, sin aprobación previa y de Auxiliar/Administrativo', () => {
  const base = { situacion: 'lista', aprobado_por: null, aprobacion_compania: null, propuesta_url_convocatoria: 'https://x.es/c' };
  assert.equal(esPublicableEnBloque(base, 'Auxiliar Administrativo'), true);
  assert.equal(esPublicableEnBloque({ ...base, situacion: 'incompleta' }, 'Administrativo'), false);
  assert.equal(esPublicableEnBloque({ ...base, situacion: 'publicada' }, 'Administrativo'), false);
  // con aprobación previa se revisa a mano: reenviar sin sus ajustes los borraría
  assert.equal(esPublicableEnBloque({ ...base, aprobado_por: 'x@y' }, 'Administrativo'), false);
  assert.equal(esPublicableEnBloque(base, 'Policía Local'), false);
});

test('overrideAprobado: conserva lo aprobado aunque coincida con la propuesta', () => {
  // sin aprobación: solo lo que cambia respecto a la propuesta
  assert.equal(overrideAprobado<number>(5, 5, null), null);
  assert.equal(overrideAprobado<number>(6, 5, null), 6);
  assert.equal(overrideAprobado<number>(undefined, 5, null), null);
  // con aprobación: se reenvía para no perderla (la propuesta ya la incluye)
  assert.equal(overrideAprobado<number>(5, 5, 5), 5);
  assert.equal(overrideAprobado('Cerrada', 'Cerrada', 'Cerrada'), 'Cerrada');
  // la persona vació el campo: vuelve a mandar la ficha
  assert.equal(overrideAprobado<number>(null, 5, 5), null);
});

test('etiquetaEstado: una oferta se muestra como Ofertada', () => {
  assert.equal(etiquetaEstado('Abierta', 'Oferta'), 'Ofertada');
  assert.equal(etiquetaEstado('Cerrada', 'Oferta'), 'Ofertada'); // el backend nunca deja una oferta cerrada
  assert.equal(etiquetaEstado('En curso', 'Oferta'), 'En curso');
  assert.equal(etiquetaEstado('Abierta', 'Convocatoria'), 'Abierta');
  assert.equal(etiquetaEstado('Cerrada', null), 'Cerrada');
});

test('payloadSupera publica con Supera y deja que la base proponga el resto', () => {
  const p = payloadSupera('hallazgos_boletines', 'BOL-0042');
  assert.equal(p.origen_tabla, 'hallazgos_boletines');
  assert.equal(p.origen_id, 'BOL-0042');
  assert.equal(p.compania, 'Supera');
  assert.equal(p.sincronizar, true);
  for (const k of ['estado', 'num_plazas', 'provincia_id', 'municipio_id', 'categoria_id', 'titulo', 'sistema_acceso',
    'fecha_fin', 'fecha_convocatoria', 'url_bases', 'url_convocatoria', 'observaciones'] as const) {
    assert.equal(p[k], null, k);
  }
});

test('motivoEstadoNoPublicable: una convocatoria necesita abierta o cerrada; una oferta sale como Ofertada', () => {
  assert.equal(motivoEstadoNoPublicable('convocatoria', 'abierta'), null);
  assert.equal(motivoEstadoNoPublicable('convocatoria', 'cerrada'), null);
  assert.match(motivoEstadoNoPublicable('convocatoria', 'por verificar') ?? '', /abierta o cerrada/);
  assert.match(motivoEstadoNoPublicable('convocatoria', 'en curso') ?? '', /abierta o cerrada/);
  assert.equal(motivoEstadoNoPublicable('oferta', 'por verificar'), null);
  assert.equal(motivoEstadoNoPublicable('oferta', 'pendiente de convocatoria'), null);
  assert.match(motivoEstadoNoPublicable('oferta', 'en curso') ?? '', /en curso/);
  assert.equal(motivoEstadoNoPublicable(undefined, 'abierta'), null);
});

const OFERTA_IA = {
  sugerencia_ia: { es_relevante: true, tipo_registro: 'oferta' },
  verificacion_ia: { estado: 'verificado' },
  conocido_en: [] as unknown[],
  datos_personales: false,
  estado_revision: 'pendiente',
};

test('esOfertaDirecta: solo ofertas comprobadas, pendientes, nuevas y sin datos personales', () => {
  assert.equal(esOfertaDirecta(OFERTA_IA), true);
  assert.equal(esOfertaDirecta({ ...OFERTA_IA, sugerencia_ia: { es_relevante: true, tipo_registro: 'convocatoria' } }), false);
  assert.equal(esOfertaDirecta({ ...OFERTA_IA, sugerencia_ia: { es_relevante: false, tipo_registro: 'oferta' } }), false);
  // 020: con los seis datos no hace falta que cada uno salga literal en el PDF…
  assert.equal(esOfertaDirecta({ ...OFERTA_IA, verificacion_ia: { estado: 'revisar', motivos: ['plazas_num', 'evidencia_unsupported_seat_category_link'] } }), true);
  // …pero sí que sea una oferta nueva y de una sola categoría
  for (const motivo of ['no_es_oferta', 'posible_seguimiento', 'correccion_de_otra_publicacion', 'varias_unidades', 'ambito_dudoso', 'organismo']) {
    assert.equal(esOfertaDirecta({ ...OFERTA_IA, verificacion_ia: { estado: 'revisar', motivos: [motivo] } }), false, motivo);
  }
  assert.equal(esOfertaDirecta({ ...OFERTA_IA, verificacion_ia: { estado: 'no_relevante' } }), false);
  assert.equal(esOfertaDirecta({ ...OFERTA_IA, verificacion_ia: null }), false);
  assert.equal(esOfertaDirecta({ ...OFERTA_IA, conocido_en: [{ id: 'BOL-1' }] }), false);
  assert.equal(esOfertaDirecta({ ...OFERTA_IA, datos_personales: true }), false);
  assert.equal(esOfertaDirecta({ ...OFERTA_IA, estado_revision: 'promovido' }), false);
  assert.equal(esOfertaDirecta({ ...OFERTA_IA, sugerencia_ia: null }), false);
});

test('faltanParaOferta: los seis datos de una oferta (más el organismo para crear la ficha)', () => {
  const completa = {
    organismo: 'Ayuntamiento de Getafe', enlace: 'https://www.bocm.es/a.pdf', plazas_num: 2,
    cuerpo_categoria: 'Auxiliar Administrativo', municipio: 'Getafe', provincia: 'Madrid', ccaa: 'Comunidad de Madrid',
  };
  assert.deepEqual(faltanParaOferta(completa), []);
  assert.deepEqual(faltanParaOferta({ ...completa, cuerpo_categoria: 'Administrativo/a' }), []);
  assert.deepEqual(faltanParaOferta({ ...completa, plazas_num: undefined, municipio: ' ' }), ['número de plazas', 'municipio']);
  assert.deepEqual(faltanParaOferta({ ...completa, cuerpo_categoria: 'Administrativo y Auxiliar Administrativo' }), ['tipo de oposición']);
  assert.deepEqual(faltanParaOferta({}),
    ['enlace', 'número de plazas', 'tipo de oposición', 'municipio', 'provincia', 'comunidad autónoma', 'organismo']);
});

test('esPublicableEnBloque: una oferta sin enlace o sin municipio sigue siendo manual', () => {
  const oferta = { situacion: 'lista', aprobado_por: null, propuesta_tipo: 'Oferta', propuesta_url_convocatoria: 'https://x.es/o', propuesta_municipio_id: 3 };
  assert.equal(esPublicableEnBloque(oferta, 'Administrativo'), true);
  assert.equal(esPublicableEnBloque({ ...oferta, propuesta_url_convocatoria: null }, 'Administrativo'), false);
  assert.equal(esPublicableEnBloque({ ...oferta, propuesta_municipio_id: null }, 'Administrativo'), false);
  assert.equal(esPublicableEnBloque({ ...oferta, propuesta_tipo: 'Convocatoria', propuesta_municipio_id: null }, 'Administrativo'), true);
  // Estela 17/12: ninguna ficha se publica sin su enlace
  assert.equal(esPublicableEnBloque({ ...oferta, propuesta_tipo: 'Convocatoria', propuesta_url_convocatoria: null }, 'Administrativo'), false);
});

test('gruposDeEnlaces: todos los enlaces de la ficha, sin vacíos y con la oferta primero si es una oferta', () => {
  const l = (url: string) => [{ texto: 't', url }];
  const f = { propuesta_tipo: 'Oferta', bases_links: null, convocatoria_enlace_links: l('https://x.es/c'), oferta_enlace_links: l('https://x.es/o'), portal_links: [{ texto: 'mal', url: '' }] };
  assert.deepEqual(gruposDeEnlaces(f).map((g) => g.titulo), ['Oferta', 'Convocatoria']);
  assert.deepEqual(gruposDeEnlaces({ ...f, propuesta_tipo: 'Convocatoria' }).map((g) => g.titulo), ['Convocatoria', 'Oferta']);
  // antes de la 019 el backend no manda los campos nuevos
  assert.deepEqual(gruposDeEnlaces({ propuesta_tipo: 'Convocatoria', bases_links: l('https://x.es/b'), convocatoria_enlace_links: null }).map((g) => g.titulo), ['Bases']);
});

test('enlaceDelOrganismo: la web que cita el anuncio, nunca la del propio boletín', () => {
  assert.equal(enlaceDelOrganismo(['https://arjona.sedelectronica.es/transparency/1/', 'https://bop.dipujaen.es'], 'https://bop.dipujaen.es/a.pdf'), 'https://arjona.sedelectronica.es/transparency/1/');
  assert.equal(enlaceDelOrganismo(['https://www.dacoruna.gal'], 'https://bop.dacoruna.gal/bopportal/1.pdf'), undefined);
  assert.equal(enlaceDelOrganismo(['https://www.gencat.cat/dogc'], 'https://portaldogc.gencat.cat/x'), undefined);
  assert.equal(enlaceDelOrganismo(['no es url', 'http://inseguro.es'], 'https://bop.diba.cat/1'), undefined);
  assert.equal(enlaceDelOrganismo(null, 'https://bop.diba.cat/1'), undefined);
});
