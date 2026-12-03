import api from '../config/api';
import { Oposicion, OposicionAdmin } from '../types';

interface OposicionAPI {
  id: number;
  titulo: string;
  num_plazas: number;
  url_bases_oficiales: string;
  url_convocatoria?: string;
  fecha_convocatoria: string;
  tiene_temario_listo: boolean;
  provincia_id: number;
  tipo?: string;
  nombre_provincia: string;
  categoria_id: number;
  nombre_categoria: string;
  estado?: string;
  municipio_id?: number;
  nombre_municipio?: string;
  fecha_fin?: string;
  observaciones?: string;
  ccaa?: string;
  convocante?: string;
  sistema_acceso?: string;
  total_count?: string;
  total_estudiantes?: string;
}

interface CompararTemarioPayload {
  user_id: number;
  oposicion_id: number;
}

interface UpdateOposicionPayload {
  id: number;
  titulo?: string;
  provincia_id?: number;
  categoria?: number;
  municipio_id?: number;
  tipo?: string;
  estado?: string;
  num_plazas?: number;
  url_bases_oficiales?: string;
  url_convocatoria?: string;
  fecha_convocatoria?: string;
  fecha_fin?: string;
  observaciones?: string;
  compania?: string;
}

interface CreateOposicionPayload {
  provincia_nombre: string;
  categoria_nombre: string;
  ccaa?: string;
  num_plazas: number;
  url_bases_oficiales: string;
  url_convocatoria?: string;
  fecha_convocatoria: string;
  tipo: string;
  provincia_id: number;
  convocante: string;
  municipio_id?: number;
  categoria_id: number;
  estado: string;
  fecha_fin?: string;
  observaciones?: string;
  compania?: string;
}

interface OposicionesAdminFilters {
  search?: string;
  provincia_id?: number;
  municipio_id?: number;
  categoria_id?: number;
  estado?: string;
  tipo?: string;
  fecha_inicio?: string;
  fecha_fin?: string;
  compania?: string;
  limit?: number;
  offset?: number;
}

export const oposicionesService = {
  // async getOposiciones(): Promise<Oposicion[]> {
  //   try {
  //     const response = await api.get<OposicionAPI[]>('/lista-oposiciones');

  //     return response.data.map(item => ({
  //       id: item.id.toString(),
  //       titulo: item.titulo,
  //       descripcion: `${item.nombre_categoria} - ${item.nombre_provincia}`,
  //       categoria: item.nombre_categoria,
  //       categoriaId: item.categoria_id,
  //       provincia: item.nombre_provincia,
  //       provinciaId: item.provincia_id,
  //       fechaConvocatoria: item.fecha_convocatoria,
  //       plazas: item.num_plazas,
  //       estado: item.tiene_temario_listo ? 'abierta' : 'proxima',
  //       urlBasesOficiales: item.url_bases_oficiales,
  //       tieneTemarioListo: item.tiene_temario_listo,
  //       nombre_municipio: item.nombre_municipio,
  //       municipio_id: item.municipio_id,
  //       fecha_fin: item.fecha_fin,
  //       observaciones: item.observaciones,
  //       ccaa: item.ccaa,
  //       convocante: item.convocante
  //     }));
  //   } catch (error) {
  //     console.error('Error obteniendo oposiciones:', error);
  //     throw error;
  //   }
  // },

  async compararTemario(userId: number, oposicionId: number, pagoPdf: File): Promise<void> {
    try {
      const formData = new FormData();
      formData.append('user_id', userId.toString());
      formData.append('oposicion_id', oposicionId.toString());
      formData.append('pago_tazas_pdf', pagoPdf);
      const response = await api.post('/comparar-temario', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return response.data;
    } catch (error) {
      console.error('Error comparando temario:', error);
      throw error;
    }
  },

  async compararTemarioAdmin(payload: CompararTemarioPayload): Promise<void> {
    try {
      const response = await api.post('/temario-manual', payload);
      return response.data;
    } catch (error) {
      console.error('Error comparando temario:', error);
      throw error;
    }
  },

  async getOposicionesAdmin(filters?: OposicionesAdminFilters): Promise<{ data: OposicionAdmin[], total: number }> {
    try {
      const params: any = {};

      if (filters?.search) params.search = filters.search;
      if (filters?.provincia_id) params.provincia_id = filters.provincia_id;
      if (filters?.municipio_id) params.municipio_id = filters.municipio_id;
      if (filters?.categoria_id) params.categoria_id = filters.categoria_id;
      if (filters?.estado) params.estado = filters.estado;
      if (filters?.tipo) params.tipo = filters.tipo;
      if (filters?.fecha_inicio) params.fecha_inicio = filters.fecha_inicio;
      if (filters?.fecha_fin) params.fecha_fin = filters.fecha_fin;
      if (filters?.compania) params.compania = filters.compania;

      params.limit = filters?.limit || 10;
      params.offset = filters?.offset || 0;

      const response = await api.get<OposicionAPI[]>('/lista-oposiciones', { params });

      // Obtener el total_count del primer elemento de la respuesta
      const totalCount = response.data.length > 0 && response.data[0].total_count
        ? parseInt(response.data[0].total_count)
        : 0;

      const mappedData = response.data.map(item => ({
        id: item.id,
        titulo: item.titulo,
        num_plazas: item.num_plazas,
        url_bases_oficiales: item.url_bases_oficiales,
        url_convocatoria: item.url_convocatoria,
        fecha_convocatoria: item.fecha_convocatoria,
        tiene_temario_listo: item.tiene_temario_listo,
        provincia_id: item.provincia_id,
        nombre_provincia: item.nombre_provincia,
        categoria_id: item.categoria_id,
        convocante: item.convocante || '',
        total_estudiantes: item.total_estudiantes ? parseInt(item.total_estudiantes) : 0,
        nombre_categoria: item.nombre_categoria,
        tipo: item.tipo || 'Convocatoria',
        estado: item.estado || 'Abierto',
        municipio_id: item.municipio_id,
        nombre_municipio: item.nombre_municipio,
        fecha_fin: item.fecha_fin,
        observaciones: item.observaciones,
        ccaa: item.ccaa,
        compania: item.compania,
        sistema_acceso: item.sistema_acceso
      }));

      return { data: mappedData, total: totalCount };
    } catch (error) {
      console.error('Error obteniendo oposiciones admin:', error);
      throw error;
    }
  },

  async updateOposicion(payload: UpdateOposicionPayload): Promise<void> {
    try {
      await api.patch('/lista-oposiciones', payload);
    } catch (error) {
      console.error('Error actualizando oposición:', error);
      throw error;
    }
  },

  async createOposicion(payload: CreateOposicionPayload): Promise<void> {
    try {
      await api.post('/lista-oposiciones', payload);
    } catch (error) {
      console.error('Error creando oposición:', error);
      throw error;
    }
  },

  // Elimina la oposición y todo lo asociado (solicitudes, temarios, revisiones,
  // recursos, etc.). Solo ADMINISTRADOR (validado en el backend).
  async deleteOposicion(id: number): Promise<void> {
    try {
      await api.delete('/eliminar-oposicion', { params: { id } });
    } catch (error) {
      console.error('Error eliminando oposición:', error);
      throw error;
    }
  },

  // Lista de estudiantes que solicitaron el temario de una oposición (nº + id + email). Solo admin.
  async getSolicitantes(oposicionId: number): Promise<{ num: number; usuario_id: number; email: string }[]> {
    try {
      const response = await api.post<{ num: number; usuario_id: number; email: string }[]>(
        '/solicitantes-temario',
        { oposicion_id: oposicionId }
      );
      return Array.isArray(response.data) ? response.data : [];
    } catch (error) {
      console.error('Error obteniendo solicitantes:', error);
      throw error;
    }
  },

  // Envía un correo (asunto + mensaje + links opcionales, como botones) solo a los
  // alumnos apuntados a esa oposición.
  async enviarCorreoOposicion(
    oposicionId: number,
    asunto: string,
    mensaje: string,
    links?: { label: string; url: string }[]
  ): Promise<{ success: boolean; message: string; enviados?: number }> {
    const response = await api.post<{ success: boolean; message: string; enviados?: number }>(
      '/enviar-correo-oposicion',
      { oposicion_id: oposicionId, asunto, mensaje, links: links || [] }
    );
    return response.data;
  }
};