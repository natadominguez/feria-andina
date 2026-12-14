export interface ProductorRespuesta {
  id: number;
  cooperativaId: number;
  nombre: string;
  apellido: string;
  telefono: string | null;
  localidad: string | null;
  activo: boolean;
  createdAt: string;
}
