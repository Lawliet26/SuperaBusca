import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Table, Button, Space, Tag, Input, Select, Modal, Form, InputNumber, Switch,
  Typography, Card, Spin, Tooltip, Segmented, Alert, Popconfirm, Descriptions, Empty,
  ConfigProvider, theme, Row, Col, DatePicker, Progress, List, Checkbox,
} from 'antd';
import {
  ReloadOutlined, SearchOutlined, FilterOutlined, CheckCircleOutlined,
  WarningOutlined, LinkOutlined, CloudUploadOutlined, PlusOutlined, ThunderboltOutlined, DeleteOutlined,
} from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { notify } from '@/utils/notify';
import {
  fichasPublicacionService,
  FichaPublicacion,
  CandidatoConciliacion,
  SituacionFicha,
  OrigenTabla,
  EnlaceFicha,
  SISTEMAS_ACCESO,
} from '../../services/fichasPublicacionService';
import { provinciasService, Provincia } from '../../services/provinciasService';
import { municipiosService, Municipio } from '../../services/municipiosService';
import { categoriasService, Categoria } from '../../services/categoriasService';
import {
  buscarMunicipio, municipioSugerido, normNombre, companiaPorDefecto, esPublicableEnBloque, overrideAprobado,
  payloadSupera, gruposDeEnlaces,
} from '@/utils/publicacionFichas';
import './AdminOposiciones.css';

const { Title, Text } = Typography;

const COMPANIAS = ['Supera', 'Patrio'];
const ESTADOS_CATALOGO = ['Abierta', 'Cerrada'];
// Una Oferta (OEP) se publica como «Ofertada»: en el catálogo es tipo Oferta con estado Abierta,
// que es lo que ya aplica el backend (una oferta nunca queda Cerrada).
const opcionesEstado = (tipo: string | null) =>
  tipo === 'Oferta'
    ? [{ value: 'Abierta', label: 'Ofertada (sin convocatoria publicada)' }]
    : ESTADOS_CATALOGO.map((e) => ({ value: e, label: e }));
const AYUDA_ESTADO = 'Ofertada: plazas anunciadas, sin convocatoria publicada. Abierta: plazo de inscripción abierto. Cerrada: plazo terminado.';
const TIPO_LABEL: Record<string, string> = { Oferta: 'Oferta (OEP)', Convocatoria: 'Convocatoria' };

const SITUACION_INFO: Record<SituacionFicha, { label: string; color: string }> = {
  lista: { label: 'Lista para publicar', color: 'green' },
  incompleta: { label: 'Le faltan datos', color: 'orange' },
  publicada: { label: 'Publicada', color: 'blue' },
};

const TABLA_LABEL: Record<OrigenTabla, string> = {
  registro_unico: 'Registro',
  hallazgos_boletines: 'Hallazgos',
};

const errorMessage = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

// Enlaces guardados en la ficha. Uno de ellos es el que se publica (campo «Enlace a la oferta /
// convocatoria» del formulario): se marca, y el resto se puede elegir con un clic.
const Enlaces: React.FC<{ links: EnlaceFicha[]; elegido: string; campo: string; onElegir: (url: string) => void }> = ({
  links, elegido, campo, onElegir,
}) => (
  <Space orientation="vertical" size={4} style={{ width: '100%' }}>
    {links.map((l) => (
      <div key={l.url + l.texto} style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'space-between' }}>
        <a href={l.url} target="_blank" rel="noopener noreferrer" title={l.url} style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
          <LinkOutlined /> {l.texto || l.url}
        </a>
        {l.url === elegido ? (
          <Tooltip title={`Está en «${campo}»: es el que se publica`}>
            <Tag color="green" icon={<CheckCircleOutlined />} style={{ marginInlineEnd: 0, flexShrink: 0 }}>Se publica</Tag>
          </Tooltip>
        ) : (
          <Tooltip title={`Lo pone en «${campo}», abajo: es el enlace que verán en la oposición`}>
            <Button size="small" onClick={() => onElegir(l.url)} style={{ flexShrink: 0 }}>Publicar este</Button>
          </Tooltip>
        )}
      </div>
    ))}
  </Space>
);

const AdminPublicacionFichas: React.FC = () => {
  const [vista, setVista] = useState<'fichas' | 'conciliacion'>('fichas');

  // Catálogos para los selects del formulario
  const [provincias, setProvincias] = useState<Provincia[]>([]);
  const [municipios, setMunicipios] = useState<Municipio[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);

  // Fichas
  const [fichas, setFichas] = useState<FichaPublicacion[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [situacion, setSituacion] = useState<SituacionFicha | undefined>('lista');
  const [origenTabla, setOrigenTabla] = useState<OrigenTabla | undefined>();
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Modal de revisión
  const [fichaActual, setFichaActual] = useState<FichaPublicacion | null>(null);
  const [publicando, setPublicando] = useState(false);
  const [form] = Form.useForm();

  // Municipio nuevo desde el propio formulario
  const [municipioBusqueda, setMunicipioBusqueda] = useState('');
  const [creandoMunicipio, setCreandoMunicipio] = useState(false);

  // Publicación rápida / en bloque con Supera
  const [publicandoRapida, setPublicandoRapida] = useState<string | null>(null);
  const [bloqueAbierto, setBloqueAbierto] = useState(false);
  const [bloqueCargando, setBloqueCargando] = useState(false);
  const [bloqueCandidatas, setBloqueCandidatas] = useState<FichaPublicacion[]>([]);
  // Doble paso: publicar sin abrir la ficha exige marcar que se han revisado los datos y confirmar.
  const [bloqueRevisado, setBloqueRevisado] = useState(false);
  const [aConfirmar, setAConfirmar] = useState<FichaPublicacion | null>(null);
  const [confirmadaRevision, setConfirmadaRevision] = useState(false);
  const [bloqueHechas, setBloqueHechas] = useState(0);
  const [bloqueErrores, setBloqueErrores] = useState<{ id: string; motivo: string }[]>([]);
  const [bloqueEnCurso, setBloqueEnCurso] = useState(false);
  const [bloqueTerminado, setBloqueTerminado] = useState(false);
  const detenerBloque = useRef(false);

  // Conciliación
  const [candidatos, setCandidatos] = useState<CandidatoConciliacion[]>([]);
  const [loadingConc, setLoadingConc] = useState(false);
  const [vinculando, setVinculando] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      provinciasService.getProvincias(),
      municipiosService.getMunicipios(),
      categoriasService.getCategorias(),
    ])
      .then(([p, m, c]) => { setProvincias(p); setMunicipios(m); setCategorias(c); })
      .catch(() => notify.error('No se pudieron cargar provincias, municipios o categorías'));
  }, []);

  // Búsqueda con debounce para no llamar al backend en cada tecla
  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchText.trim()); setPage(1); }, 400);
    return () => clearTimeout(t);
  }, [searchText]);

  const loadFichas = async () => {
    setLoading(true);
    try {
      const { data, total } = await fichasPublicacionService.getFichas({
        situacion,
        origen_tabla: origenTabla,
        search: search || undefined,
        limit: pageSize,
        offset: (page - 1) * pageSize,
      });
      setFichas(data);
      setTotal(total);
    } catch (err) {
      notify.error(errorMessage(err, 'Error al cargar las fichas'));
    } finally {
      setLoading(false);
    }
  };

  const loadConciliacion = async () => {
    setLoadingConc(true);
    try {
      setCandidatos(await fichasPublicacionService.getConciliacion());
    } catch (err) {
      notify.error(errorMessage(err, 'Error al cargar la conciliación'));
    } finally {
      setLoadingConc(false);
    }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (vista === 'fichas') loadFichas(); }, [vista, situacion, origenTabla, search, page, pageSize]);
  useEffect(() => { if (vista === 'conciliacion') loadConciliacion(); }, [vista]);

  const nombreProvincia = (id: number | null) => provincias.find((p) => p.id === id)?.nombre;
  const nombreCategoria = (id: number | null) => categorias.find((c) => c.id === id)?.nombre;

  // --- Modal ----------------------------------------------------------------

  const abrirRevision = (f: FichaPublicacion) => {
    setFichaActual(f);
    setMunicipioBusqueda('');
    const categoriaId = f.aprobacion_categoria_id ?? f.propuesta_categoria_id;
    // Si ya hay aprobación, se precargan sus valores; si no, lo que propone la ficha.
    form.setFieldsValue({
      // Auxiliar y Administrativo son de Supera: se propone sola (se puede cambiar).
      compania: companiaPorDefecto(f.aprobacion_compania, nombreCategoria(categoriaId)) ?? undefined,
      // Una oferta solo puede ser «Ofertada» (Abierta en el catálogo): el backend nunca la deja Cerrada.
      estado: f.propuesta_tipo === 'Oferta' ? 'Abierta' : f.aprobacion_estado ?? f.propuesta_estado ?? undefined,
      num_plazas: f.aprobacion_num_plazas ?? f.propuesta_num_plazas ?? undefined,
      provincia_id: f.aprobacion_provincia_id ?? f.propuesta_provincia_id ?? undefined,
      // Si la ficha trae el nombre pero no casó con el catálogo, se busca sin tildes ni mayúsculas.
      municipio_id: f.aprobacion_municipio_id ?? f.propuesta_municipio_id
        ?? buscarMunicipio(municipioSugerido(f.municipio, f.organismo), municipios) ?? undefined,
      categoria_id: f.aprobacion_categoria_id ?? f.propuesta_categoria_id ?? undefined,
      titulo: f.aprobacion_titulo ?? f.propuesta_titulo ?? '',
      sincronizar: f.aprobacion_sincronizar ?? true,
      // 016: la propuesta ya incluye la última aprobación, si la hay
      sistema_acceso: f.propuesta_sistema_acceso ?? undefined,
      fecha_fin: f.propuesta_fecha_fin ? dayjs(f.propuesta_fecha_fin) : undefined,
      fecha_convocatoria: f.propuesta_fecha_convocatoria ? dayjs(f.propuesta_fecha_convocatoria) : undefined,
      url_bases: f.propuesta_url_bases ?? '',
      url_convocatoria: f.propuesta_url_convocatoria ?? '',
      observaciones: f.propuesta_observaciones ?? '',
    });
  };

  const dia = (d?: dayjs.Dayjs | null) => (d ? d.format('YYYY-MM-DD') : null);
  const texto = (s?: string | null) => (s ?? '').trim() || null;

  const cerrarRevision = () => { setFichaActual(null); form.resetFields(); };

  // Solo se manda como override lo que difiere de la propuesta de la ficha (así, si la ficha se
  // corrige más adelante, se vuelve a usar su valor), salvo lo que ya estaba aprobado: la propuesta
  // incluye la última aprobación y mandar null la borraría al volver a publicar.
  const override = overrideAprobado;
  // Campos de 016: la vista los expone aprobados desde 018; antes, si hay aprobación se reenvían.
  const aprobado016 = <T,>(f: FichaPublicacion, campo: keyof FichaPublicacion, propuesta: T | null): T | null =>
    campo in f ? ((f[campo] as T | null) ?? null) : (f.aprobado_por ? propuesta : null);

  const publicar = async () => {
    if (!fichaActual) return;
    const v = await form.validateFields();
    const f = fichaActual;
    setPublicando(true);
    try {
      const titulo = (v.titulo ?? '').trim();
      const { oposicion_id } = await fichasPublicacionService.publicarFicha({
        origen_tabla: f.origen_tabla,
        origen_id: f.origen_id,
        compania: v.compania,
        estado: override(v.estado, f.propuesta_estado, f.aprobacion_estado) as 'Abierta' | 'Cerrada' | null,
        num_plazas: override(v.num_plazas, f.propuesta_num_plazas, f.aprobacion_num_plazas),
        provincia_id: override(v.provincia_id, f.propuesta_provincia_id, f.aprobacion_provincia_id),
        municipio_id: override(v.municipio_id, f.propuesta_municipio_id, f.aprobacion_municipio_id),
        categoria_id: override(v.categoria_id, f.propuesta_categoria_id, f.aprobacion_categoria_id),
        titulo: override(titulo || null, f.propuesta_titulo, f.aprobacion_titulo),
        sincronizar: v.sincronizar,
        sistema_acceso: override(v.sistema_acceso, f.propuesta_sistema_acceso ?? null,
          aprobado016(f, 'aprobacion_sistema_acceso', f.propuesta_sistema_acceso ?? null)),
        fecha_fin: override(dia(v.fecha_fin), f.propuesta_fecha_fin?.slice(0, 10) ?? null,
          aprobado016<string>(f, 'aprobacion_fecha_fin', f.propuesta_fecha_fin ?? null)?.slice(0, 10)),
        fecha_convocatoria: override(dia(v.fecha_convocatoria), f.propuesta_fecha_convocatoria?.slice(0, 10) ?? null,
          aprobado016<string>(f, 'aprobacion_fecha_convocatoria', f.propuesta_fecha_convocatoria ?? null)?.slice(0, 10)),
        url_bases: override(texto(v.url_bases), f.propuesta_url_bases,
          aprobado016(f, 'aprobacion_url_bases', f.propuesta_url_bases)),
        url_convocatoria: override(texto(v.url_convocatoria), f.propuesta_url_convocatoria,
          aprobado016(f, 'aprobacion_url_convocatoria', f.propuesta_url_convocatoria)),
        observaciones: texto(v.observaciones),
      });
      notify.success(`Ficha ${f.origen_id} publicada (oposición #${oposicion_id})`);
      cerrarRevision();
      loadFichas();
    } catch (err) {
      // El backend devuelve el motivo exacto (p. ej. posible duplicado o dato que falta)
      notify.error(errorMessage(err, 'No se pudo publicar la ficha'));
    } finally {
      setPublicando(false);
    }
  };

  const [borrando, setBorrando] = useState(false);
  const borrar = async () => {
    if (!fichaActual) return;
    const f = fichaActual;
    setBorrando(true);
    try {
      await fichasPublicacionService.borrarFicha(f.origen_tabla, f.origen_id);
      notify.success(`Ficha ${f.origen_id} borrada`);
      cerrarRevision();
      loadFichas();
    } catch (err) {
      notify.error(errorMessage(err, 'No se pudo borrar la ficha'));
    } finally {
      setBorrando(false);
    }
  };

  // --- Municipio nuevo ---------------------------------------------------------

  const crearMunicipio = async (nombre: string) => {
    const limpio = nombre.trim().replace(/\s+/g, ' ');
    if (!limpio) return;
    setCreandoMunicipio(true);
    try {
      const m = await municipiosService.createMunicipio(limpio);
      setMunicipios((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
      form.setFieldValue('municipio_id', m.id);
      setMunicipioBusqueda('');
      notify.success(`Municipio «${m.nombre}» listo`);
    } catch (err) {
      notify.error(errorMessage(err, 'No se pudo crear el municipio'));
    } finally {
      setCreandoMunicipio(false);
    }
  };

  // --- Publicar con Supera (una o en bloque) -----------------------------------------
  // Solo fichas «lista» (sin ningún dato pendiente), sin aprobación previa y de Auxiliar o
  // Administrativo: se publican tal cual con la compañía Supera, sin abrir el formulario.

  const publicarConSupera = async (f: FichaPublicacion) => {
    const key = `${f.origen_tabla}|${f.origen_id}`;
    setPublicandoRapida(key);
    try {
      const { oposicion_id } = await fichasPublicacionService.publicarFicha(payloadSupera(f.origen_tabla, f.origen_id));
      notify.success(`Ficha ${f.origen_id} publicada con Supera (oposición #${oposicion_id})`);
      loadFichas();
    } catch (err) {
      notify.error(errorMessage(err, 'No se pudo publicar la ficha'));
    } finally {
      setPublicandoRapida(null);
    }
  };

  const abrirBloque = async () => {
    setBloqueAbierto(true);
    setBloqueRevisado(false);
    setBloqueCargando(true);
    setBloqueCandidatas([]);
    setBloqueHechas(0);
    setBloqueErrores([]);
    setBloqueTerminado(false);
    try {
      const listas = await fichasPublicacionService.getTodasLasFichas('lista');
      setBloqueCandidatas(listas.filter((f) => esPublicableEnBloque(f, nombreCategoria(f.propuesta_categoria_id))));
    } catch (err) {
      notify.error(errorMessage(err, 'No se pudieron cargar las fichas listas'));
      setBloqueAbierto(false);
    } finally {
      setBloqueCargando(false);
    }
  };

  const ejecutarBloque = async () => {
    detenerBloque.current = false;
    setBloqueEnCurso(true);
    setBloqueHechas(0);
    setBloqueErrores([]);
    let hechas = 0;
    // Una a una: cada publicación comprueba duplicados contra lo ya publicado.
    for (const f of bloqueCandidatas) {
      if (detenerBloque.current) break;
      try {
        await fichasPublicacionService.publicarFicha(payloadSupera(f.origen_tabla, f.origen_id));
      } catch (err) {
        setBloqueErrores((prev) => [...prev, { id: f.origen_id, motivo: errorMessage(err, 'Error al publicar') }]);
      }
      hechas += 1;
      setBloqueHechas(hechas);
    }
    setBloqueEnCurso(false);
    setBloqueTerminado(true);
    loadFichas();
  };

  const cerrarBloque = () => {
    if (bloqueEnCurso) return;
    setBloqueAbierto(false);
  };

  // --- Tabla de fichas --------------------------------------------------------

  const columnasFichas: ColumnsType<FichaPublicacion> = [
    {
      title: 'Ficha',
      key: 'ficha',
      width: 130,
      render: (_, f) => (
        <Space orientation="vertical" size={0}>
          <Text strong>{f.origen_id}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>{TABLA_LABEL[f.origen_tabla]}</Text>
        </Space>
      ),
    },
    {
      title: 'Organismo / categoría',
      key: 'organismo',
      render: (_, f) => (
        <Space orientation="vertical" size={0}>
          <Text>{f.organismo || '—'}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>{f.cuerpo_categoria}</Text>
        </Space>
      ),
    },
    {
      title: 'Provincia',
      dataIndex: 'provincia',
      key: 'provincia',
      width: 140,
      render: (v) => v || '—',
    },
    {
      title: 'Estado ficha',
      dataIndex: 'estado_ficha',
      key: 'estado_ficha',
      width: 130,
      render: (v) => <Tag>{v || '—'}</Tag>,
    },
    {
      title: 'Plazas',
      dataIndex: 'plazas_ficha',
      key: 'plazas_ficha',
      width: 80,
      render: (v) => v || '—',
    },
    {
      title: 'Enlace',
      key: 'enlace',
      width: 120,
      render: (_, f) => {
        if (f.propuesta_url_convocatoria) {
          return <a href={f.propuesta_url_convocatoria} target="_blank" rel="noopener noreferrer"><LinkOutlined /> Abrir</a>;
        }
        return gruposDeEnlaces(f).length > 0
          ? <Tooltip title="La ficha tiene otros enlaces: ábrela y elige cuál se publica"><Tag color="orange">Por elegir</Tag></Tooltip>
          : <Tag color="red">Sin enlace</Tag>;
      },
    },
    {
      title: 'Situación',
      key: 'situacion',
      width: 190,
      render: (_, f) => {
        const info = SITUACION_INFO[f.situacion];
        const tag = <Tag color={info.color}>{info.label}</Tag>;
        if (f.situacion === 'incompleta' && f.problemas.length > 0) {
          return (
            <Tooltip title={<ul style={{ margin: 0, paddingLeft: 16 }}>{f.problemas.map((p) => <li key={p}>{p}</li>)}</ul>}>
              {tag}
            </Tooltip>
          );
        }
        if (f.situacion === 'publicada' && f.oposicion_id) {
          return <Space size={4}>{tag}<Text type="secondary">#{f.oposicion_id}</Text></Space>;
        }
        return tag;
      },
    },
    {
      title: '',
      key: 'acciones',
      width: 250,
      render: (_, f) => {
        const rapida = esPublicableEnBloque(f, nombreCategoria(f.propuesta_categoria_id));
        return (
          <Space size={6}>
            {rapida && (
              <Button
                type="primary"
                icon={<ThunderboltOutlined />}
                loading={publicandoRapida === `${f.origen_tabla}|${f.origen_id}`}
                onClick={() => { setConfirmadaRevision(false); setAConfirmar(f); }}
              >
                Supera
              </Button>
            )}
            <Button type={f.situacion === 'lista' && !rapida ? 'primary' : 'default'} onClick={() => abrirRevision(f)}>
              {f.situacion === 'publicada' ? 'Ver / actualizar' : 'Revisar'}
            </Button>
          </Space>
        );
      },
    },
  ];

  // --- Tabla de conciliación --------------------------------------------------

  const columnasConciliacion: ColumnsType<CandidatoConciliacion> = [
    {
      title: 'Oposición del catálogo',
      key: 'oposicion',
      render: (_, c) => (
        <Space orientation="vertical" size={0}>
          <Text strong>#{c.oposicion_id} · {c.titulo}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>{nombreCategoria(c.categoria_id)} · {c.compania}</Text>
        </Space>
      ),
    },
    {
      title: 'Ficha candidata',
      key: 'ficha',
      render: (_, c) => (
        <Space orientation="vertical" size={0}>
          <Text strong>{c.origen_id} <Text type="secondary">({TABLA_LABEL[c.origen_tabla]})</Text></Text>
          <Text type="secondary" style={{ fontSize: 12 }}>{c.organismo} · {c.cuerpo_categoria}</Text>
        </Space>
      ),
    },
    {
      title: 'Coincidencia',
      key: 'coincidencia',
      width: 210,
      render: (_, c) => {
        const n = Number(c.candidatos);
        return (
          <Space orientation="vertical" size={2}>
            {c.categoria_coincide
              ? <Tag color="green">Misma categoría</Tag>
              : <Tag color="red">Categoría distinta</Tag>}
            {n > 1 && <Tag color="orange">Ambigua: {n} fichas candidatas</Tag>}
            {c.ficha_ya_vinculada && <Tag>Ficha ya vinculada a otra</Tag>}
          </Space>
        );
      },
    },
    {
      title: 'Convocatoria',
      dataIndex: 'url_convocatoria',
      key: 'url',
      width: 120,
      render: (url) => <a href={url} target="_blank" rel="noopener noreferrer"><LinkOutlined /> Abrir</a>,
    },
    {
      title: '',
      key: 'acciones',
      width: 120,
      render: (_, c) => {
        const key = `${c.oposicion_id}|${c.origen_tabla}|${c.origen_id}`;
        return (
          <Popconfirm
            title="¿Es la misma oposición?"
            description="Se enlaza con la ficha sin cambiar ningún dato del catálogo."
            okText="Sí, vincular"
            cancelText="Cancelar"
            disabled={c.ficha_ya_vinculada}
            onConfirm={async () => {
              setVinculando(key);
              try {
                await fichasPublicacionService.vincularOposicion(c.oposicion_id, c.origen_tabla, c.origen_id);
                notify.success(`Oposición #${c.oposicion_id} vinculada con ${c.origen_id}`);
                loadConciliacion();
              } catch (err) {
                notify.error(errorMessage(err, 'No se pudo vincular'));
              } finally {
                setVinculando(null);
              }
            }}
          >
            <Button disabled={c.ficha_ya_vinculada} loading={vinculando === key}>Vincular</Button>
          </Popconfirm>
        );
      },
    },
  ];

  const opcionesMunicipio = useMemo(
    () => municipios.map((m) => ({ value: m.id, label: m.nombre })),
    [municipios],
  );
  const filtrarMunicipio = (input: string, option?: { label?: unknown }) =>
    normNombre(String(option?.label ?? '')).includes(normNombre(input));
  const municipioEnCatalogo = (nombre: string) => municipios.some((m) => normNombre(m.nombre) === normNombre(nombre));

  // --- Render -----------------------------------------------------------------

  const f = fichaActual;
  // Sin enlace la base sí dejaría publicar, pero la regla del equipo es que toda ficha lleve el suyo.
  const problemasPendientes = f
    ? [...f.problemas, ...(f.propuesta_url_convocatoria ? [] : ['Falta el enlace de la oferta o convocatoria'])]
    : [];
  const enlacesFicha = f ? gruposDeEnlaces(f) : [];
  const campoEnlace = f?.propuesta_tipo === 'Oferta' ? 'Enlace a la oferta' : 'Enlace a la convocatoria';
  // Municipio que trae la ficha (o su «Ayuntamiento de …») y que todavía no está en el catálogo
  const municipioElegido: number | undefined = Form.useWatch('municipio_id', form);
  const enlaceElegido: string | undefined = Form.useWatch('url_convocatoria', form);
  const municipioPorCrear = (() => {
    const n = f && municipioElegido == null ? municipioSugerido(f.municipio, f.organismo) : null;
    return n && !municipioEnCatalogo(n) ? n : null;
  })();

  return (
    <div>
      <div className="admin-header">
        <div className="header-content">
          <Title level={2} className="admin-title">Publicar fichas</Title>
          <Text type="secondary" className="admin-subtitle">
            Revisa las fichas del registro y publícalas en el catálogo de oposiciones
          </Text>
        </div>
        <Segmented
          value={vista}
          onChange={(v) => setVista(v as 'fichas' | 'conciliacion')}
          options={[
            { value: 'fichas', label: 'Fichas' },
            { value: 'conciliacion', label: 'Conciliar catálogo existente' },
          ]}
        />
      </div>

      {vista === 'fichas' ? (
        <>
          <Card className="filters-card">
            <div className="filters-header">
              <Space>
                <FilterOutlined />
                <Text strong>Filtros</Text>
              </Space>
              <Space>
                <Tooltip title="Publica de una vez, con Supera, las fichas listas de Auxiliar y Administrativo que nadie ha aprobado aún">
                  <Button icon={<ThunderboltOutlined />} onClick={abrirBloque}>Publicar listas con Supera</Button>
                </Tooltip>
                <Button icon={<ReloadOutlined />} onClick={loadFichas} loading={loading}>Recargar</Button>
              </Space>
            </div>
            <div className="filters-content">
              <Input
                placeholder="Buscar por ID, organismo, provincia..."
                prefix={<SearchOutlined />}
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                className="search-input"
                allowClear
              />
              <Select
                placeholder="Situación"
                value={situacion}
                onChange={(v) => { setSituacion(v); setPage(1); }}
                allowClear
                className="filter-select-sm"
                options={(Object.keys(SITUACION_INFO) as SituacionFicha[]).map((s) => ({ value: s, label: SITUACION_INFO[s].label }))}
              />
              <Select
                placeholder="Origen"
                value={origenTabla}
                onChange={(v) => { setOrigenTabla(v); setPage(1); }}
                allowClear
                className="filter-select-sm"
                options={(Object.keys(TABLA_LABEL) as OrigenTabla[]).map((t) => ({ value: t, label: TABLA_LABEL[t] }))}
              />
            </div>
          </Card>

          <Card className="table-card">
            {loading ? (
              <div className="loading-container"><Spin size="large" tip="Cargando fichas..." /></div>
            ) : (
              <Table
                columns={columnasFichas}
                dataSource={fichas}
                rowKey={(r) => `${r.origen_tabla}|${r.origen_id}`}
                size="middle"
                className="admin-table"
                scroll={{ x: 1120 }}
                locale={{ emptyText: <Empty description="No hay fichas con estos filtros" /> }}
                pagination={{
                  current: page,
                  pageSize,
                  total,
                  showSizeChanger: true,
                  pageSizeOptions: ['10', '20', '50'],
                  showTotal: (t, range) => <Text type="secondary">{range[0]}-{range[1]} de {t} fichas</Text>,
                  onChange: (p, s) => { setPage(p); setPageSize(s); },
                }}
              />
            )}
          </Card>
        </>
      ) : (
        <Card className="table-card">
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
            title="Oposiciones que ya estaban en el catálogo y coinciden con una ficha por su convocatoria"
            description="Vincular no cambia ningún dato de la oposición: solo evita que esa ficha se publique como una oposición nueva duplicada. Revisa las ambiguas o de categoría distinta antes de vincular."
          />
          {loadingConc ? (
            <div className="loading-container"><Spin size="large" tip="Buscando coincidencias..." /></div>
          ) : (
            <Table
              columns={columnasConciliacion}
              dataSource={candidatos}
              rowKey={(c) => `${c.oposicion_id}|${c.origen_tabla}|${c.origen_id}`}
              size="middle"
              className="admin-table"
              pagination={{ pageSize: 20 }}
              locale={{ emptyText: <Empty description="No hay oposiciones pendientes de conciliar" /> }}
            />
          )}
        </Card>
      )}

      <ConfigProvider
        theme={{
          algorithm: theme.defaultAlgorithm,
          token: { colorBgContainer: '#ffffff', colorText: '#1a2332', colorTextSecondary: '#5a6678', colorBorder: '#d1d5db', colorPrimary: '#23C27B' },
        }}
      >
      <Modal
        open={!!f}
        title={f ? `Ficha ${f.origen_id} · ${TABLA_LABEL[f.origen_tabla]}` : ''}
        onCancel={cerrarRevision}
        width={760}
        className="admin-modal"
        destroyOnHidden
        footer={[
          f?.situacion === 'publicada' ? (
            <Tooltip key="borrar" title="Está publicada: elimina antes la oposición en «Oposiciones»">
              <Button danger disabled icon={<DeleteOutlined />} style={{ float: 'left' }}>Borrar</Button>
            </Tooltip>
          ) : (
            <Popconfirm
              key="borrar"
              title="¿Borrar esta ficha?"
              description="Desaparece de «Publicar fichas». Si vino de la bandeja, su aviso queda descartado."
              okText="Borrar"
              cancelText="Cancelar"
              okButtonProps={{ danger: true }}
              onConfirm={borrar}
            >
              <Button danger icon={<DeleteOutlined />} loading={borrando} disabled={publicando} style={{ float: 'left' }}>Borrar</Button>
            </Popconfirm>
          ),
          <Button key="cancel" onClick={cerrarRevision}>Cancelar</Button>,
          <Button key="ok" type="primary" icon={<CloudUploadOutlined />} disabled={borrando} loading={publicando} onClick={publicar}>
            {f?.situacion === 'publicada' ? 'Aprobar y actualizar' : 'Aprobar y publicar'}
          </Button>,
        ]}
      >
        {f && (
          <>
            {problemasPendientes.length > 0 ? (
              <Alert
                type="warning"
                showIcon
                icon={<WarningOutlined />}
                style={{ marginBottom: 16 }}
                title="La ficha no trae estos datos verificados: complétalos abajo"
                description={<ul style={{ margin: 0, paddingLeft: 16 }}>{problemasPendientes.map((p) => <li key={p}>{p}</li>)}</ul>}
              />
            ) : (
              <Alert
                type="success"
                showIcon
                icon={<CheckCircleOutlined />}
                style={{ marginBottom: 16 }}
                title="La ficha tiene todos los datos necesarios"
              />
            )}

            <Descriptions
              size="small"
              column={2}
              bordered
              style={{ marginBottom: 20 }}
              styles={{ label: { width: 140, fontWeight: 500 } }}
            >
              <Descriptions.Item label="Organismo" span={2}>{f.organismo || '—'}</Descriptions.Item>
              <Descriptions.Item label="Categoría">{f.cuerpo_categoria || '—'}</Descriptions.Item>
              <Descriptions.Item label="Acceso">{f.acceso || '—'}</Descriptions.Item>
              <Descriptions.Item label="Tipo">{f.propuesta_tipo ? TIPO_LABEL[f.propuesta_tipo] ?? f.propuesta_tipo : '—'}</Descriptions.Item>
              <Descriptions.Item label="Estado en la ficha">{f.estado_ficha || '—'}</Descriptions.Item>
              <Descriptions.Item label="Plazas en la ficha">{f.plazas_ficha || '—'}</Descriptions.Item>
              <Descriptions.Item label="Provincia / municipio">
                {[f.provincia, f.municipio].filter(Boolean).join(' · ') || '—'}
              </Descriptions.Item>
              <Descriptions.Item label="Fin de plazo">
                {f.propuesta_fecha_fin ? dayjs(f.propuesta_fecha_fin).format('DD/MM/YYYY') : '—'}
              </Descriptions.Item>
              {f.plazo_solicitud !== undefined && (
                <Descriptions.Item label="Plazo en la ficha" span={2}>{f.plazo_solicitud || '—'}</Descriptions.Item>
              )}
              {enlacesFicha.length > 0 && (
                <Descriptions.Item label="Enlaces" span={2}>
                  <Text type="secondary">
                    Enlaces guardados en la ficha. El marcado «Se publica» es el de «{campoEnlace}»; con «Publicar este» lo cambias.
                  </Text>
                </Descriptions.Item>
              )}
              {enlacesFicha.length === 0 && (
                <Descriptions.Item label="Enlaces" span={2}><Text type="secondary">La ficha no tiene ningún enlace: añádelo abajo</Text></Descriptions.Item>
              )}
              {enlacesFicha.map((g) => (
                <Descriptions.Item key={g.titulo} label={g.titulo} span={2}>
                  <Enlaces
                    links={g.links}
                    elegido={(enlaceElegido ?? '').trim()}
                    campo={campoEnlace}
                    onElegir={(url) => {
                      form.setFieldValue('url_convocatoria', url);
                      form.validateFields(['url_convocatoria']).catch(() => undefined);
                      notify.success(`Enlace puesto en «${campoEnlace}»`);
                    }}
                  />
                </Descriptions.Item>
              ))}
            </Descriptions>

            <Form form={form} layout="vertical" requiredMark className="modal-form-light">
              <Row gutter={16}>
                <Col xs={24} sm={8}>
                  <Form.Item name="compania" label="Compañía" rules={[{ required: true, message: 'Indica la compañía' }]}>
                    <Select placeholder="Compañía" options={COMPANIAS.map((c) => ({ value: c, label: c }))} />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={8}>
                  <Form.Item name="estado" label="Estado en el catálogo" tooltip={AYUDA_ESTADO} rules={[{ required: true, message: 'Indica el estado' }]}>
                    <Select placeholder="Estado" options={opcionesEstado(f.propuesta_tipo)} />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={8}>
                  <Form.Item
                    name="num_plazas"
                    label="Plazas"
                    rules={[{ required: true, message: 'Indica las plazas verificadas' }]}
                    tooltip="Solo plazas verificadas en las bases o la convocatoria; nunca estimadas."
                  >
                    <InputNumber min={1} placeholder="Plazas" style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
              </Row>
              <Row gutter={16}>
                <Col xs={24} sm={8}>
                  <Form.Item name="categoria_id" label="Categoría" rules={[{ required: true, message: 'Indica la categoría' }]}>
                    <Select placeholder="Categoría" options={categorias.map((c) => ({ value: c.id, label: c.nombre }))} />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={8}>
                  <Form.Item name="provincia_id" label="Provincia" rules={[{ required: true, message: 'Indica la provincia' }]}>
                    <Select showSearch optionFilterProp="label" placeholder="Provincia" options={provincias.map((p) => ({ value: p.id, label: p.nombre }))} />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={8}>
                  <Form.Item
                    name="municipio_id"
                    label="Municipio"
                    extra={municipioPorCrear && (
                      <Button type="link" size="small" style={{ padding: 0 }} icon={<PlusOutlined />} loading={creandoMunicipio}
                        onClick={() => crearMunicipio(municipioPorCrear)}>
                        Crear «{municipioPorCrear}» y usarlo
                      </Button>
                    )}
                  >
                    <Select
                      showSearch={{ filterOption: filtrarMunicipio, onSearch: setMunicipioBusqueda }}
                      allowClear
                      placeholder="Municipio (opcional)"
                      options={opcionesMunicipio}
                      notFoundContent={municipioBusqueda.trim() ? (
                        <Button type="link" size="small" icon={<PlusOutlined />} loading={creandoMunicipio}
                          onClick={() => crearMunicipio(municipioBusqueda)}>
                          Crear «{municipioBusqueda.trim()}»
                        </Button>
                      ) : 'Sin resultados'}
                    />
                  </Form.Item>
                </Col>
              </Row>
              <Row gutter={16}>
                <Col xs={24} sm={8}>
                  <Form.Item
                    name="sistema_acceso"
                    label="Sistema de acceso"
                    tooltip="Con «Concurso» (méritos, sin examen) la app no muestra el botón «Solicitar temario»."
                  >
                    <Select allowClear placeholder="Sin indicar" options={SISTEMAS_ACCESO.map((s) => ({ value: s, label: s }))} />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={8}>
                  <Form.Item name="fecha_convocatoria" label="Fecha de convocatoria">
                    <DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={8}>
                  <Form.Item name="fecha_fin" label="Fin de plazo">
                    <DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
              </Row>
              <Row gutter={16}>
                <Col xs={24} sm={12}>
                  <Form.Item name="url_bases" label="Enlace a las bases" rules={[{ type: 'url', message: 'Enlace no válido' }, { max: 500 }]}>
                    <Input placeholder="https://…" />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                  <Form.Item name="url_convocatoria" label={campoEnlace} extra="Es el enlace que verán en la oposición. Puedes elegir uno de los de arriba." rules={[{ required: true, message: 'Sin enlace no se puede publicar' }, { type: 'url', message: 'Enlace no válido' }]}>
                    <Input placeholder="https://…" />
                  </Form.Item>
                </Col>
              </Row>
              <Form.Item name="titulo" label="Título en el catálogo" rules={[{ max: 255 }]}>
                <Input placeholder={f.propuesta_titulo ?? ''} />
              </Form.Item>
              <Form.Item name="observaciones" label="Observaciones" rules={[{ max: 2000 }]}>
                <Input.TextArea rows={2} placeholder="Opcional: se muestra en el detalle de la oposición" />
              </Form.Item>
              <Form.Item
                name="sincronizar"
                label="Mantener sincronizada con la ficha"
                valuePropName="checked"
                tooltip="Si lo desactivas, una vez publicada la oposición no se volverá a sobrescribir con datos de la ficha."
              >
                <Switch />
              </Form.Item>
            </Form>

            {f.aprobado_por && (
              <Text type="secondary" style={{ fontSize: 12 }}>
                Última aprobación: {f.aprobado_por}
                {f.aprobado_en ? ` · ${dayjs(f.aprobado_en).format('DD/MM/YYYY HH:mm')}` : ''}
                {f.propuesta_provincia_id && ` · Provincia propuesta: ${nombreProvincia(f.propuesta_provincia_id)}`}
              </Text>
            )}
          </>
        )}
      </Modal>

      <Modal
        open={bloqueAbierto}
        title="Publicar con Supera las fichas listas"
        onCancel={cerrarBloque}
        closable={!bloqueEnCurso}
        maskClosable={false}
        width={720}
        className="admin-modal"
        destroyOnHidden
        footer={bloqueTerminado ? [
          <Button key="cerrar" type="primary" onClick={cerrarBloque}>Cerrar</Button>,
        ] : bloqueEnCurso ? [
          <Button key="detener" danger onClick={() => { detenerBloque.current = true; }}>Detener</Button>,
        ] : [
          <Button key="cancel" onClick={cerrarBloque}>Cancelar</Button>,
          <Popconfirm
            key="ok"
            title={`¿Publicar ${bloqueCandidatas.length} fichas en el catálogo?`}
            description="Quedarán visibles en OpoRadar con la compañía Supera."
            okText="Sí, publicar"
            cancelText="Volver"
            disabled={!bloqueRevisado}
            onConfirm={ejecutarBloque}
          >
            <Button type="primary" icon={<CloudUploadOutlined />} disabled={bloqueCargando || bloqueCandidatas.length === 0 || !bloqueRevisado}>
              Publicar {bloqueCandidatas.length} con Supera
            </Button>
          </Popconfirm>,
        ]}
      >
        {bloqueCargando ? (
          <div className="loading-container"><Spin tip="Buscando fichas listas..." /></div>
        ) : bloqueCandidatas.length === 0 ? (
          <Empty description="No hay fichas listas de Auxiliar o Administrativo pendientes de aprobar" />
        ) : (
          <>
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 16 }}
              title={`${bloqueCandidatas.length} fichas tienen todos los datos y solo les falta la compañía`}
              description="Se publican tal cual con la compañía Supera. Entran solo las de Auxiliar o Administrativo que nadie ha aprobado aún; las que den error (p. ej. posible duplicado) se quedan sin publicar y se listan abajo para revisarlas a mano."
            />
            {(bloqueEnCurso || bloqueTerminado) && (
              <Progress
                percent={Math.round((bloqueHechas / bloqueCandidatas.length) * 100)}
                format={() => `${bloqueHechas}/${bloqueCandidatas.length}`}
                status={bloqueEnCurso ? 'active' : bloqueErrores.length > 0 ? 'exception' : 'success'}
                style={{ marginBottom: 16 }}
              />
            )}
            {bloqueTerminado && (
              <Alert
                type={bloqueErrores.length > 0 ? 'warning' : 'success'}
                showIcon
                style={{ marginBottom: 16 }}
                title={`Publicadas ${bloqueHechas - bloqueErrores.length} de ${bloqueCandidatas.length}${bloqueHechas < bloqueCandidatas.length ? ' (detenido)' : ''}`}
                description={bloqueErrores.length > 0 && (
                  <ul style={{ margin: 0, paddingLeft: 16 }}>
                    {bloqueErrores.map((e) => <li key={e.id}><strong>{e.id}</strong>: {e.motivo}</li>)}
                  </ul>
                )}
              />
            )}
            {!bloqueTerminado && (
              <List
                size="small"
                bordered
                style={{ maxHeight: 320, overflow: 'auto' }}
                dataSource={bloqueCandidatas}
                renderItem={(c) => (
                  <List.Item>
                    <Text strong>{c.origen_id}</Text>
                    <Text type="secondary" style={{ marginLeft: 8 }}>
                      {[c.organismo, nombreCategoria(c.propuesta_categoria_id), c.provincia,
                        c.propuesta_num_plazas ? `${c.propuesta_num_plazas} plazas` : null].filter(Boolean).join(' · ')}
                    </Text>
                  </List.Item>
                )}
              />
            )}
            {!bloqueEnCurso && !bloqueTerminado && (
              <Checkbox checked={bloqueRevisado} onChange={(e) => setBloqueRevisado(e.target.checked)} style={{ marginTop: 16 }}>
                He revisado las {bloqueCandidatas.length} fichas de la lista
              </Checkbox>
            )}
          </>
        )}
      </Modal>

      <Modal
        open={!!aConfirmar}
        title="Publicar con Supera"
        onCancel={() => setAConfirmar(null)}
        width={560}
        className="admin-modal"
        destroyOnHidden
        footer={[
          <Button key="cancel" onClick={() => setAConfirmar(null)}>Cancelar</Button>,
          <Popconfirm
            key="ok"
            title="¿Publicar esta ficha en el catálogo?"
            description="Quedará visible en OpoRadar con la compañía Supera."
            okText="Sí, publicar"
            cancelText="Volver"
            disabled={!confirmadaRevision}
            onConfirm={() => { const f = aConfirmar; setAConfirmar(null); if (f) publicarConSupera(f); }}
          >
            <Button type="primary" icon={<CloudUploadOutlined />} disabled={!confirmadaRevision}>Publicar</Button>
          </Popconfirm>,
        ]}
      >
        {aConfirmar && (
          <>
            <Descriptions size="small" column={1} bordered style={{ marginBottom: 16 }} styles={{ label: { width: 140, fontWeight: 500 } }}>
              <Descriptions.Item label="Ficha">{aConfirmar.origen_id}</Descriptions.Item>
              <Descriptions.Item label="Organismo">{aConfirmar.organismo || '—'}</Descriptions.Item>
              <Descriptions.Item label="Categoría">{nombreCategoria(aConfirmar.propuesta_categoria_id) || '—'}</Descriptions.Item>
              <Descriptions.Item label="Tipo y estado">
                {[aConfirmar.propuesta_tipo, aConfirmar.propuesta_tipo === 'Oferta' ? 'Ofertada' : aConfirmar.propuesta_estado].filter(Boolean).join(' · ') || '—'}
              </Descriptions.Item>
              <Descriptions.Item label="Plazas">{aConfirmar.propuesta_num_plazas ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="Provincia / municipio">{[aConfirmar.provincia, aConfirmar.municipio].filter(Boolean).join(' · ') || '—'}</Descriptions.Item>
              <Descriptions.Item label="Enlace">
                {aConfirmar.propuesta_url_convocatoria
                  ? <a href={aConfirmar.propuesta_url_convocatoria} target="_blank" rel="noopener noreferrer" style={{ overflowWrap: 'anywhere' }}><LinkOutlined /> {aConfirmar.propuesta_url_convocatoria}</a>
                  : '—'}
              </Descriptions.Item>
            </Descriptions>
            <Checkbox checked={confirmadaRevision} onChange={(e) => setConfirmadaRevision(e.target.checked)}>
              He revisado los datos y el enlace
            </Checkbox>
          </>
        )}
      </Modal>
      </ConfigProvider>
    </div>
  );
};

export default AdminPublicacionFichas;
