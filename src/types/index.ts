export interface Oposicion {
  id: string;
  titulo: string;
  descripcion: string;
  categoria: string;
  categoriaId?: number;
  provincia: string;
  provinciaId?: number;
  fechaConvocatoria: string;
  fechaFinalizacion?: string;
  plazas: number;
  estado: 'abierta' | 'cerrada' | 'en curso';
  urlBasesOficiales?: string;
  urlConvocatoria?: string;
  tieneTemarioListo?: boolean;
  tipo?: string;
  nombre_municipio?: string;
  municipio_id?: number;
  convocante?: string;
  // 016: 'Oposición' | 'Concurso-oposición' | 'Concurso'. Con 'Concurso' no hay temario que solicitar.
  sistemaAcceso?: string;
}


export interface User {
  profesor_id?: string;
  id: string;
  username: string;
  nombre: string;
  rol: 'PROFESOR' | 'ESTUDIANTE' | 'ADMINISTRADOR';
  // Línea a la que pertenece el estudiante (viene de SuperaBusca: "supera" / "patrio").
  company_organization?: string;
  // DNI del estudiante (viene de SuperaBusca). Si falta, no puede pedir temarios.
  dni?: string | null;
}

export interface Recurso {
  filename: string;
  url: string;
}

export interface RecursoGet {
  id?: number;
  titulo: string;
  url: string;
  mimetype: string;
  tipo: 'link' | 'audio' | 'video' | 'documento' | 'image';
}

export interface RecursosResponse {
  recursos: RecursoGet[];
}

export interface TemaTemario {
  titulo_tema_oposicion: string;
  recursos: Recurso[];
}

export interface OposicionData {
  id_oposicion: number;
  titulo_oposicion: string;
  estado_solicitud: string;
  manual: boolean;
  temario: TemaTemario[];
  // Datos de la oposición (enriquecidos desde n8n para el detalle)
  estado?: string;
  provincia?: string;
  nombre_municipio?: string;
  categoria?: string;
  num_plazas?: number;
  fecha_convocatoria?: string;
  fecha_fin?: string;
  url_bases_oficiales?: string;
  url_convocatoria?: string;
  observaciones?: string;
}

export interface OposicionAdmin {
  id: number;
  titulo: string;
  total_estudiantes?: number;
  num_plazas: number;
  url_bases_oficiales: string;
  url_convocatoria?: string;
  fecha_convocatoria: string;
  tiene_temario_listo: boolean;
  provincia_id: number;
  nombre_provincia: string;
  categoria_id: number;
  // categoria_nombre: string;
  nombre_categoria: string;
  tipo: string;
  convocante: string;
  estado: string;
  municipio_id?: number;
  nombre_municipio?: string;
  fecha_fin?: string;
  observaciones?: string;
  ccaa?: string;
  compania?: string;
  sistema_acceso?: string;
}
export interface Categoria {
  id: number;
  nombre: string;
}
