export type TipoLabor = 
  | 'fitosanitario' 
  | 'fertilizacion' 
  | 'riego' 
  | 'poda' 
  | 'polinizacion' 
  | 'cosecha' 
  | 'monitoreo' 
  | 'mantenimiento' 
  | 'desmalezado';

export type ModuloPestanaId =
  | 'dashboard'
  | 'parcelas'
  | 'cosecha'
  | 'ordenes'
  | 'fitosanitarios'
  | 'triple_lavado'
  | 'materiales'
  | 'inventario'
  | 'pozo'
  | 'riego'
  | 'maquinarias'
  | 'fenologia'
  | 'brotacion'
  | 'botones'
  | 'polinizacion'
  | 'carga_raleo'
  | 'cuaja_semillas'
  | 'labores'
  | 'clima'
  | 'heladas'
  | 'monitoreo'
  | 'calculadora'
  | 'laboratorio'
  | 'auditoria'
  | 'planificacion'
  | 'informe'
  | 'usuarios';

export type NivelAcceso = 'admin' | 'editor_campo' | 'editor_selectivo' | 'solo_lectura';

export type RolUsuario = 
  | 'administrador' 
  | 'encargado_campo'
  | 'agronomo' 
  | 'capataz' 
  | 'aplicador_sag' 
  | 'operador_riego'
  | 'solo_lectura';

export interface ExplotacionAgricola {
  id: string;
  nombreFundo: string;
  rut: string;
  comuna: string;
  provincia: string;
  region: string;
  direccion: string;
  representanteLegal: string;
  rutRepresentante: string;
  asesorAgronomo: string;
  registroColegioAgronomos?: string;
  telefonoContacto: string;
  emailContacto: string;
  superficieTotalHa: number;
  superficieKiwisHa: number;
  variedadPrincipal: string; // 'Kiwi Hayward'
  polinizadores: string[]; // ['Tomuri', 'Chieftain', 'M91']
  certificaciones: string[]; // ['GlobalGAP IFA v6', 'Cuaderno Oficial SAG Chile', 'BPA Buenas Prácticas']
  latitud: number;
  longitud: number;
  fechaCosechaEstimada?: string; // Referencia para validación de carencias LMR
  estacionMeteoConfig?: {
    habilitada: boolean;
    proveedor: 'dropcontrol_wiseconn' | 'ecowitt_push' | 'davis_weatherlink' | 'ecowitt_cloud' | 'iot_webhook';
    estacionNombre: string;
    codigoEstacion: string;
    autoSincronizar: boolean;
    autoAlimentarHeladas: boolean;
  };
}

export interface Parcela {
  id: string;
  nombre: string;
  codigoCuartel: string;
  sectorRiegoNumero: number; // Sector de riego principal asociado
  superficieHa: number;
  variedad: string; // 'Kiwi Hayward', 'Kiwi Amarillo', etc.
  patronPortainjerto: string; // 'Franco / Semilla Hayward' o 'Bounty'
  polinizador: string; // 'Tomuri / Chieftain (1:8)'
  sistemaConduccion: string; // 'Parrón Español', 'Espaldera en T', 'T-Bar Pergola', o personalizado
  marcoPlantacion: string; // '4.5m x 4.0m'
  plantasPorHa: number; // 555
  anioPlantacion: number;
  estadoFenologico: string; // 'Yema hinchada', 'Floración', 'Cuaja', 'Crecimiento fruto', 'Maduración', 'Post-cosecha'
  fechaEstadoFenologico?: string; // Fecha ISO del último cambio de estado fenológico del cuartel
  estadoActual: string; // 'Normal', 'En Carencia SAG', 'Listo para Cosecha', 'En Riego', etc.
  lmrActivo?: string; // Nombre del producto en carencia
  diasCarenciaRestantes?: number;
  fechaUltimaAplicacion?: string;
  rendimientoEstimadoTonHa: number;
  colorHex: string;
  lat?: number;
  lng?: number;
  sectoresRiego?: (number | string)[]; // Soporte para más de un sector de riego destinado a un solo cuartel
  coordenadasPoligono: { lat: number; lng: number }[];
  notas?: string;
}

export interface SectorRiego {
  id: number | string;
  nombre: string;
  ha?: number;
  caudalDisenoLs?: number;
  descripcion?: string;
  colorHex?: string;
}

export type TipoLugarPredio = 
  | 'porton' 
  | 'bodega' 
  | 'caseta_riego' 
  | 'pozo' 
  | 'estacion_meteo' 
  | 'comedor' 
  | 'punto_limpio' 
  | 'taller_maquinaria'
  | 'barbecho'
  | 'oficina'
  | 'casa_patronal'
  | 'cuartel'
  | 'otro';

export interface LugarPredio {
  id: string;
  nombre: string;
  tipo: TipoLugarPredio;
  descripcion: string;
  lat: number;
  lng: number;
  superficieHa?: number; // Para barbechos u otras zonas
  colorHex?: string;
}

export type MetodoRiego =
  | 'Goteo'
  | 'Microaspersión'
  | 'Aspersión Antihelada'
  | 'Surco / Tendido'
  | 'Otro';

export interface TurnoRiego {
  id: string;
  fecha: string;
  horaInicio: string;
  horaTermino?: string;
  sectorRiegoId: number | string;
  sectorNombre: string;
  cuartelesIds?: string[];
  cuartelesInvolucrados: string[];
  superficieRegadaHa?: number;
  metodoRiego?: MetodoRiego;
  duracionHoras: number;
  laminaAguaMm: number; // Lámina Bruta (mm)
  laminaNetaMm?: number; // Lámina Neta (mm = Bruta * eficiencia%)
  eficienciaRiegoPct?: number; // ej. 90% goteo, 85% microaspersión, 75% aspersión
  volumenM3: number;
  caudalimetroInicialM3?: number;
  caudalimetroFinalM3?: number;
  caudalInicialLs?: number;
  caudalFinalLs?: number;
  caudalMedidoLs?: number; // Calculado: (volumenM3 * 1000) / (duracionHoras * 3600)
  conFertirriego: boolean;
  fertilizanteInyectado?: string;
  dosisFertilizanteKg?: number;
  solucionMadreFertilizanteKg?: number; // Kg de fertilizante disuelto en solución madre
  solucionMadreVolumenLitros?: number; // Litros de solución madre preparada (ej. 100 L)
  inyeccionLitrosPorMin?: number; // Caudal de inyección en Litros/minuto (L/min)
  presionPreFiltroBar?: number;
  presionCabezalBar: number;
  presionFinLineaBar: number;
  estadoFiltros?: 'Limpios' | 'Requiere Retrolavado' | 'Mantención';
  ceAguaDsM?: number;
  phAgua?: number;
  tensionSueloCb?: number;
  humedadSueloPct?: number;
  etoReferenciaMm?: number;
  kcAplicado?: number;
  operadorRiego: string;
  observaciones?: string;
}

export type CategoriaBodega = 'fitosanitario' | 'material_riego';

export type CategoriaFitosanitario = 
  | 'herbicida' 
  | 'fungicida' 
  | 'acaricida' 
  | 'insecticida' 
  | 'coadyuvante' 
  | 'bactericida' 
  | 'bioestimulante' 
  | 'fitorregulador' 
  | 'fungicida_bactericida' 
  | 'elicitor_psa' 
  | 'desinfectante'
  | 'protector_poda'
  | 'otro_kiwi'
  | 'enmienda'
  | 'fertilizante';

export type CategoriaMaterial = 
  | 'insumo_riego' 
  | 'alambre_estructura' 
  | 'polin_madera' 
  | 'malla_cobertor' 
  | 'herramienta_equipo' 
  | 'epp_seguridad' 
  | 'otro';

export type DestinoProducto = 
  | 'kiwi' 
  | 'quinta_frutal' 
  | 'vivero' 
  | 'casa_patronal'
  | 'fundo_los_castanos';

export type EstadoFertilizante = 'liquido' | 'granulado';
export type SolubilidadFertilizante = 'soluble' | 'no_soluble';

export type CategoriaInventario = 
  | 'fitosanitario' 
  | 'fertilizante' 
  | 'insumo_riego' 
  | 'alambre_estructura' 
  | 'polin_madera' 
  | 'malla_cobertor' 
  | 'herramienta_equipo' 
  | 'epp_seguridad' 
  | 'otro';

export type EstadoAutorizacionKiwi = 'autorizado' | 'no_autorizado' | 'revisar_etiqueta' | 'exento';

export interface LoteInsumoBodega {
  id: string;
  codigoLote: string;
  sinElaboracion?: boolean;
  fechaElaboracion?: string;
  fechaVencimiento?: string;
  sinVencimiento?: boolean;
  stockActual: number;
  fechaIngreso?: string;
  observaciones?: string;
}

export interface LoteConsumidoRef {
  insumoId: string;
  loteId?: string;
  codigoLote: string;
  fechaVencimiento?: string;
  cantidad: number;
}

export interface InsumoInventario {
  id: string;
  nombreComercial: string;
  categoriaBodega?: CategoriaBodega; // Separación estricta de Bodegas
  categoria?: CategoriaInventario;
  
  // Categoría específica de Fitosanitarios / Agroquímicos
  categoriaFito?: CategoriaFitosanitario;
  
  // Categoría específica de Materiales / Riego
  categoriaMaterial?: CategoriaMaterial;
  
  // Para Fitosanitarios
  ingredienteActivo?: string;
  
  // Para Fertilizantes
  estadoFertilizante?: EstadoFertilizante; // Líquido o Granulado
  solubilidadFertilizante?: SolubilidadFertilizante; // Soluble o No soluble
  composicionFertilizante?: string; // Composición N-P-K y microelementos
  
  // Fechas de fabricación / elaboración y vencimiento (soporta YYYY-MM o YYYY-MM-DD)
  sinElaboracion?: boolean;
  fechaElaboracion?: string;
  sinVencimiento?: boolean;
  fechaVencimiento?: string;
  
  // Destino autorizado del producto
  destinosUso?: DestinoProducto[]; // Kiwi, Quinta Frutal, Vivero, Casa Patronal, Fundo Los Castaños

  // Autorización oficial SAG / LMR para cultivo de Kiwi
  autorizadoKiwi?: boolean;
  estadoAutorizacionKiwi?: EstadoAutorizacionKiwi;
  autorizadoKiwiDetalle?: string;
  
  fabricante: string;
  numeroRegistroSAG?: string;
  tipo: string;
  stockActual: number;
  stockMinimo: number;
  unidadStockMinimo?: 'Kg' | 'Litros' | 'cc' | 'ml' | 'gramos' | 'kg' | 'L' | 'unidades' | 'metros' | 'rollos' | 'pares';
  alertaStockOculta?: boolean;
  unidad: 'Kg' | 'Litros' | 'cc' | 'ml' | 'gramos' | 'kg' | 'L' | 'unidades' | 'metros' | 'rollos' | 'pares';
  costoUnitarioCLP: number;
  lote?: string;
  lotes?: LoteInsumoBodega[]; // Control granular por lote y vencimiento FEFO
  tieneCarencia?: boolean; // No todos los productos tienen carencia SAG
  periodoCarenciaDias?: number; // LMR SAG (0 si no tiene)
  tiempoReingresoHoras?: number; // REI
  dosisRecomendadaHa?: string;
  especificacionTecnica?: string;
  ubicacionBodega?: string;
  observaciones?: string;
  codigoQR?: string;
  consumoHistoricoAcumulado: number;
}

export interface RegistroLabor {
  id: string;
  fecha: string;
  hora?: string;
  parcelaId: string;
  parcelaNombre: string;
  tipoLabor: TipoLabor;
  descripcion: string;
  
  // Específico para fitosanitarios y fertilizantes
  insumoId?: string;
  nombreInsumo?: string;
  ingredienteActivo?: string; // Ingrediente activo (fitosanitarios)
  composicionQuimica?: string; // Composición química N-P-K (fertilización)
  autorizadoKiwi?: boolean;
  estadoAutorizacionKiwi?: EstadoAutorizacionKiwi;
  autorizadoKiwiDetalle?: string;
  dosisPorHa?: number;
  dosisPorPlanta?: number;
  unidadDosisPlanta?: 'g/planta' | 'kg/planta' | 'cc/planta' | 'ml/planta' | string;
  plantasPorHaReferencia?: number;
  superficieTratadaHa?: number;
  volumenCaldoLHa?: number;
  totalAguaAplicadaL?: number; // Total litros de agua aplicados (superficie * mojamiento)
  totalInsumoUtilizado?: number;
  unidadMedida?: 'kg' | 'L' | 'unidades' | 'metros' | 'rollos' | 'pares' | string;
  loteAsignado?: string;
  lotesConsumidos?: LoteConsumidoRef[];
  metodoAplicacion?: string; // 'Turbo Pulverizador', 'Al Voleo Manual', 'Al Voleo Abonadora', etc.
  aplicadorNombre?: string; // Persona que ejecuta la aplicación
  tractoristaMaquinaria?: string;
  eppUtilizado?: string[];
  periodoCarenciaDias?: number;
  reingresoHoras?: number;
  objetivoPlagaEnfermedad?: string;

  // Específico para Riego
  volumenM3?: number;
  litrosAgua?: number;
  duracionRiegoHoras?: number;
  sectorRiego?: string;
  registroPozoId?: string;

  // Operación y Responsables
  registradoPor: string;
  rutAplicador?: string;
  numeroCarnetSAG?: string;
  aprobadoPorAgronomo?: string;
  condicionesClimaticas?: {
    temperaturaC?: number;
    humedadRelativa?: number;
    velocidadVientoKmH?: number;
  };
  observaciones?: string;
  hileraSector?: string;
  fotoEvidenciaDataUrl?: string;
  fotosEvidenciaDataUrls?: string[];
}

export interface RegistroExtraccionPozo {
  id: string;
  fecha: string; // Fecha de muestreo
  hora: string; // Hora inicio
  horaTermino?: string; // Hora término
  fechaHoraMuestreo?: string; // Timestamp de fiscalización DGA
  
  // Horómetro y Caudales exigidos por DGA
  horometroInicialHoras: number; // Horómetro inicial bomba (hrs)
  horometroFinalHoras: number; // Horómetro final bomba (hrs)
  horasHorometro: number; // Total horas horómetro
  caudalInicialLs: number; // Caudal inicial L/s al encender
  caudalFinalLs: number; // Caudal final L/s al apagar
  caudalPromedioLs: number; // Caudal promedio L/s
  
  // Flujómetro / Totalizador m³
  lecturaInicialM3: number;
  lecturaFinalM3: number;
  metrosCubicosExtraidos: number;
  litrosTotales: number;
  horasBombeo: number;
  
  // Niveles piezométricos DGA
  nivelEstaticoM?: number; // Nivel estático agua (m)
  nivelDinamicoM?: number; // Nivel dinámico bajo bombeo (m)
  
  // 4 Sectores de Riego
  sectorRiegoNumero?: number; // 1, 2, 3 o 4
  sectorDestino: string; // Sector 1, 2, 3 o 4
  operadorBomba: string;
  observaciones?: string;
}

export interface MuestreoMadurez {
  id: string;
  fecha: string;
  parcelaId: string;
  parcelaNombre: string;
  gradosBrixPromedio: number;
  solidoSolubleMin: number;
  solidoSolubleMax: number;
  firmezaPulpaLb: number; // penetrómetro 14-16 lb
  porcentajeMateriaSeca: number; // > 15.5%
  numeroMuestras: number;
  aptoParaCosechaSAG: boolean; // >= 6.2° Brix
  muestreadoPor: string;
  laboratorio?: string;
  observaciones?: string;
}

export interface RegistroCosechaLote {
  id: string;
  fecha: string;
  parcelaId: string;
  parcelaNombre: string;
  cantidadBins: number;
  pesoNetoKgEstimado: number; // ~390 kg/bin
  cuadrilla: string;
  calibrePredominante: string; // 'Calibre 27', 'Calibre 30', 'Calibre 33', 'Calibre 36'
  packingDestino: string; // 'Frusan Curicó', 'David del Curto', 'Copefrut Teno'
  numeroGuiaDespacho: string;
  choferCamion: string;
  patenteCamion: string;
  estado: 'en_cosecha' | 'despachado_packing' | 'recibido_planta';
  observaciones?: string;
}

export type TipoOrdenTrabajo = 'fitosanitaria' | 'entrega_material_riego';

export interface ProductoItemOrden {
  insumoId: string;
  nombreInsumo: string;
  categoria?: string;
  categoriaMaterial?: string;
  ubicacionBodega?: string;
  ingredienteActivoOComposicion?: string;
  numeroRegistroSAG?: string;
  autorizadoKiwi?: boolean;
  estadoAutorizacionKiwi?: EstadoAutorizacionKiwi;
  autorizadoKiwiDetalle?: string;
  ordenMezcla?: number;
  tipoFormulacion?: string;
  instruccionTanque?: string;
  dosisPorHa: number;
  totalProductoRequerido: number;
  soloCantidadTotal?: boolean;
  unidad: InsumoInventario['unidad'];
  carenciaDias: number;
  tiempoReingresoHoras: number;
  loteAsignado?: string;
  fechaVencimientoLote?: string;
  lotesConsumidos?: LoteConsumidoRef[];
}

export interface OrdenTrabajoFitosanitaria {
  id: string;
  tipoOrden?: TipoOrdenTrabajo;
  codigoReceta: string;
  fechaEmision: string;
  fechaProgramada: string;
  
  // Destino(s) de la Aplicación o Entrega: 'kiwi' | 'quinta_frutal' | 'vivero' | 'casa_patronal' | 'fundo_los_castanos' | 'general'
  destinoAplicacion?: DestinoProducto | 'general';
  destinosAplicacion?: (DestinoProducto | 'general')[];
  
  // True cuando la orden corresponde a destinos distintos de Kiwi y solo registra cantidades totales de producto (sin mojamiento L/ha)
  sinMojamiento?: boolean;
  
  // Si incluye destino 'kiwi', se seleccionan 1 o más cuarteles
  parcelaIds: string[];
  parcelasNombres: string[];
  
  // Si incluye destino !== 'kiwi' (Quinta Frutal, Vivero, Casa Patronal, Fundo Los Castaños, General)
  nombreSectorNoKiwi?: string;
  
  superficieTotalHa: number;
  objetivoFitosanitario: string; // En fitosanitarias: objetivo; en entregas bodega riego: faena / motivo de entrega
  
  // Lista de múltiples productos (fitosanitarios o materiales de bodega de riego)
  productos?: ProductoItemOrden[];
  
  // Campos del producto principal (compatibilidad)
  insumoId: string;
  nombreInsumo: string;
  ingredienteActivo: string;
  numeroRegistroSAG: string;
  dosisPorHa: number;
  volumenCaldoLHa: number;
  totalAguaAplicadaL?: number;
  capacidadEstanqueL?: number;
  equipoAplicacion?: string;
  tipoEquipoAplicacion?: 'nebulizador' | 'bomba_espalda' | 'otro';
  maquinariaId?: string;
  planAsesorId?: string;
  totalProductoRequerido: number;
  unidad: InsumoInventario['unidad'];
  
  eppRequerido: string[];
  tiempoReingresoHoras: number;
  carenciaDias: number;
  ingenieroAgronomoNombre: string;
  destinatarioEntrega?: string;
  recibidoPorFirma?: string;
  estado: 'pendiente' | 'en_proceso' | 'completada' | 'cancelada';
  descontadoInventario: boolean; // Descontado automáticamente al emitir la orden
  fechaDescuentoBodega?: string;
  lotesConsumidos?: LoteConsumidoRef[];
  aplicadorNombre?: string;
  aplicadorFirma?: string;
  fechaEjecucion?: string;
  observacionesTecnicas?: string;
  ventanaPulverizacionEstado?: string;
  condicionesPulverizacion?: {
    temperaturaC?: number;
    humedadRelativa?: number;
    velocidadVientoKmH?: number;
    probabilidadLluvia?: number;
  };
  fechaCosechaEstimadaRef?: string;
  alertaCarenciaSuperaCosecha?: boolean;
}

export type PeriodicidadRegistroTermico = 'diario' | 'semanal' | 'mensual';

export interface RegistroTermicoHuerto {
  id: string;
  periodicidad: PeriodicidadRegistroTermico;
  fechaInicio: string; // YYYY-MM-DD
  fechaFin: string; // YYYY-MM-DD (igual a fechaInicio si es diario)
  etiquetaPeriodo?: string;
  tempMinC?: number;
  tempMaxC?: number;
  tempBaseGddC?: number;
  diasPeriodo?: number;
  horasFrioPeriodo: number; // Horas Frío (< 7.2°C) en el período
  gradosDiaPeriodo: number; // Grados Día (°D) acumulados en el período
  fuenteDato?: 'Estación Predial' | 'Open-Meteo' | 'Manual';
  observaciones?: string;
}

export interface CondicionHorasFrio {
  fechaCorte: string;
  totalAcumuladoHF: number;
  metaVariedadHF: number; // 850 para Hayward
  modeloCalculo: 'Weinberger (< 7.2°C)' | 'Utah' | 'Dinámico';
  porcentajeCumplimiento: number;
  estadoDormancia: 'Dormancia profunda' | 'Transición' | 'Salida de receso' | 'Yema hinchada';
  recomendacionRompedor: string;
  // Ventanas estacionales y Grados Día (GDD)
  fechaInicioHF?: string; // Ej. 22 de Mayo (YYYY-05-22)
  fechaFinHF?: string; // Ej. 31 de Agosto (YYYY-08-31)
  fechaInicioGD?: string; // Ej. 1 de Julio (YYYY-07-01)
  fechaFinGD?: string; // Ej. 30 de Abril (YYYY-04-30)
  tempBaseGddC?: number; // Default 10°C para Kiwi Hayward
  tempTechoGddC?: number; // Default 30°C umbral superior
  totalAcumuladoGD?: number;
  metaVariedadGD?: number; // Default 1850 °D para madurez Hayward (>= 6.2° Brix)
  sincronizarDesdeRegistros?: boolean; // Recalcular totales sumando los registros dentro de cada ventana
  autoActualizarDiario?: boolean; // Actualización automática día a día desde Open-Meteo / estación predial
  ultimaCoordAuto?: string; // Lat,Lng usada en la última sincronización térmica automática
  ultimaModeloAuto?: CondicionHorasFrio['modeloCalculo']; // Modelo de horas frío usado en la última sincronización
  ultimaFormulaAuto?: string; // Versión de fórmula térmica aplicada a registros automáticos (ej. baskerville_emin_v1)
  calibracionEstacionActiva?: boolean; // Si true, los acumulados anclan al corte de la estación predial
  calibracionFechaCorte?: string; // Fecha YYYY-MM-DD de la lectura base de estación (ej. ayer 2026-12-16)
  calibracionBaseHF?: number; // Horas Frío acumuladas medidas por estación hasta calibracionFechaCorte
  calibracionBaseGD?: number; // Grados Día acumulados medidos por estación hasta calibracionFechaCorte
}

export interface SeguimientoFenologico {
  id: string;
  fecha: string;
  fechaFin?: string;
  parcelaId: string;
  parcelaNombre: string;
  escalaBBCH: string;
  nombreEtapa?: string;
  estadoEtapa?: 'programado' | 'en_curso' | 'completado';
  estadoDescripcion: string;
  porcentajeAvance: number;
  observaciones: string;
}

export type EstadoPuntoAuditoriaBPA = 'pendiente' | 'cumple' | 'no_cumple' | 'na';

export interface ItemAuditoriaBPA {
  id: string;
  codigo: string;
  seccion: string;
  requisito: string;
  criterioCumplimiento?: string;
  criticidad: 'Mayor' | 'Menor' | 'Recomendación';
  estado: EstadoPuntoAuditoriaBPA;
  observacion?: string;
  accionCorrectiva?: string;
  fechaLimiteAccion?: string;
  responsable?: string;
  fechaVerificacion?: string;
  evidenciaFotoDataUrl?: string;
  autoCheckKey?: string;
  esPersonalizado?: boolean;
}

export type SintomaFocoPsa =
  | 'exudado_rojo'
  | 'exudado_blanco'
  | 'cancro_tronco'
  | 'tizon_floral'
  | 'muerte_regresiva'
  | 'mancha_foliar';

export type EstadoFocoPsa = 'activo' | 'en_tratamiento' | 'controlado' | 'erradicado';

export interface FocoPsaRegistro {
  id: string;
  fecha: string;
  parcelaId: string;
  parcelaNombre: string;
  hilera: string;
  plantaNumero: string;
  sintoma: SintomaFocoPsa;
  severidad: 'Leve' | 'Moderada' | 'Severa';
  accionRealizada: string;
  productoUtilizado?: string;
  estado: EstadoFocoPsa;
  responsable?: string;
  fechaSeguimiento?: string;
  observaciones?: string;
}

export type ElementoBioseguridad =
  | 'Tijeras de poda'
  | 'Serrucho / Herramienta corte'
  | 'Tractor / Nebulizador'
  | 'Calzado / Escala / Bins'
  | 'Vehículo ingreso'
  | 'Otro';

export interface RegistroDesinfeccionHuerto {
  id: string;
  fecha: string;
  hora?: string;
  elemento: ElementoBioseguridad;
  productoId?: string;
  productoNombre: string;
  dilucionConcentracion: string;
  cuartelOrigen?: string;
  cuartelDestino?: string;
  cuadrillaOperador: string;
  cantidadConsumida?: number;
  unidad?: string;
  conformeProtocolo: boolean;
  observaciones?: string;
}

export interface PlanillaAuditoriaBPA {
  id: string;
  titulo: string;
  temporada: string;
  tipoAuditoria: 'Autoevaluación BPA' | 'GlobalG.A.P. IFA v6' | 'Fiscalización SAG' | 'Pre-Auditoría Exportadora';
  fechaInicio: string;
  fechaUltimaRevision: string;
  auditorResponsable: string;
  notasGenerales?: string;
  items: ItemAuditoriaBPA[];
  focosPsa?: FocoPsaRegistro[];
  bioseguridadLogs?: RegistroDesinfeccionHuerto[];
}

export interface RegistroPolinizacion {
  id: string;
  fecha: string;
  colmenasApisInstaladas: number;
  colmenasBombusInstaladas: number;
  porcentajeFloracionFemenina: number;
  porcentajeFloracionMasculina: number;
  actividadAbejasCalificacion: 'Baja (< 10 abejas/m²)' | 'Media (10-25 abejas/m²)' | 'Óptima (> 25 abejas/m²)';
  temperaturaMediaC: number;
  humedadRelativa: number;
  observaciones: string;
}

export interface UsuarioPredio {
  id: string;
  nombre: string;
  rut: string;
  email: string;
  password: string; // Clave personal de acceso a la app
  rol: RolUsuario;
  nivelAcceso?: NivelAcceso; // Control de permisos: admin | editor_campo | editor_selectivo | solo_lectura
  pestanasEditables?: ModuloPestanaId[]; // Pestañas específicas donde puede editar (el resto queda en Solo Lectura)
  carnetSAGVigente: boolean;
  numeroCarnetSAG?: string;
  fechaVencimientoCarnetSAG?: string;
  telefono: string;
  cargo: string;
}

export interface RegistroMantencionMaquinaria {
  id: string;
  maquinariaId: string;
  maquinariaNombre: string;
  fecha: string;
  horometro: number;
  sinHorometro?: boolean;
  tipoMantencion: string; // 'Cambio aceite motor y filtros', 'Calibración pastillas nebulizador', 'Engrase general', etc.
  tallerOMecanico: string;
  costoCLP: number;
  repuestosUtilizados: string;
  observaciones?: string;
  fotoEvidenciaDataUrl?: string;
}

export type ModalidadMantencionMaquinaria = 'horometro' | 'calendario' | 'esporadica';

export interface MaquinariaEquipo {
  id: string;
  codigoInterno: string; // 'TRAC-01', 'PULV-01', etc.
  nombre: string;
  tipo: 'tractor' | 'pulverizador' | 'atomizador' | 'bomba_espalda' | 'camioneta' | 'coloso' | 'desbrozadora' | 'generador' | 'motobomba' | 'otro';
  marcaModelo: string;
  patenteOSerie: string;
  sinPatente?: boolean;
  anio: number;
  tieneHorometro?: boolean; // false para carros, colosos, bombas manuales o equipos sin marcador
  horometroActual: number; // o Kilómetros
  horometroUltimaMantencion: number;
  frecuenciaMantencionHoras: number; // ej. 250 horas (0 si no controla por horas)
  modalidadMantencion?: ModalidadMantencionMaquinaria; // 'horometro' (default legado), 'calendario' (ej. anual), 'esporadica'
  frecuenciaMantencionMeses?: number; // ej. 12 para mantención anual, 6 semestral
  estado: 'operativo' | 'mantencion_proxima' | 'en_taller' | 'fuera_servicio';
  operadorAsignado: string;
  fechaUltimaMantencion: string;
  fechaProximaMantencion: string;
  observaciones?: string;
}

export type NivelRiesgoUv = 'Bajo' | 'Moderado' | 'Alto' | 'Muy Alto' | 'Extremo';

export interface ClimaCondiciones {
  temperaturaActual: number;
  tempMinima: number;
  tempMaxima: number;
  humedadRelativa: number;
  velocidadVientoKmH: number;
  direccionViento: string;
  probabilidadLluvia: number;
  alertaHelada: boolean;
  riesgoPsa: 'Bajo' | 'Medio' | 'Alto' | 'Crítico';
  riesgoBotrytis: 'Bajo' | 'Medio' | 'Alto';
  evapotranspiracionEtoMmDia: number;
  kcCultivo?: number;
  kcEstacionLabel?: string;
  estadoCielo: 'Soleado' | 'Parcialmente Nublado' | 'Nublado' | 'Lluvia Moderada';
  indiceUvActual?: number;
  indiceUvMaximo?: number;
  nivelRiesgoUv?: NivelRiesgoUv;
  horaPicoUv?: string;
  fuenteDatos?: 'Open-Meteo Satelital' | 'DropControl Wiseconn' | 'Estación Ecowitt' | 'Estación Davis' | 'Estación Local IoT' | 'Manual';
  estacionId?: string;
  estacionNombre?: string;
  estacionUltimaLecturaIso?: string;
  temperaturaBulboHumedoC?: number;
  puntoRocioC?: number;
  humedadFoliarPct?: number;
  precipitacionDiaMm?: number;
  radiacionSolarWm2?: number;
  lluviaAnualManualPorAnio?: Record<
    string,
    {
      totalMm: number;
      fechaCorte?: string;
      nota?: string;
    }
  >;
}

export interface MuestreoBrotacion {
  id: string;
  fecha: string;
  parcelaId: string;
  parcelaNombre: string;
  hilera?: string; // ej. "Hilera 5" o número de hilera
  plantasMuestreadas?: number;
  variedad: string;
  cargadoresEvaluados: number;
  yemasTotales: number;
  yemasBrotadas: number;
  porcentajeBrotacion: number; // (yemasBrotadas / yemasTotales) * 100
  brotesConFlor: number;
  brotesVegetativosCiegos: number;
  porcentajeBrotesConFlor: number; // (brotesConFlor / yemasBrotadas) * 100
  brotacionBasePct: number;
  brotacionMedioPct: number;
  brotacionPuntaPct: number;
  evaluador: string;
  observaciones?: string;
}

export interface ConteoBotonesFlorales {
  id: string;
  fecha: string;
  parcelaId: string;
  parcelaNombre: string;
  hilera?: string; // ej. "Hilera 8" o número de hilera
  plantasMuestreadas?: number;
  brotesEvaluados: number;
  botonesPorBrotePromedio: number;
  botonesUnicosKing: number;
  botonesDoblesTriplesMariposas: number;
  floresDefectuosasPlanas: number;
  densidadBotonesPorM2: number;
  estadoRaleoBotones: 'Pendiente' | 'En curso' | 'Finalizado';
  porcentajeAvanceRaleo: number;
  jornalesPorHaUtilizados?: number;
  evaluador: string;
  observaciones?: string;
}

export interface SincroniaFloral {
  id: string;
  fecha: string;
  parcelaId: string;
  parcelaNombre: string;
  porcentajeFloracionHembra: number; // % flor abierta Hayward
  porcentajeFloracionMacho: number; // % flor abierta Tomuri / Chieftain
  estadoSincronia: 'Sincronizado' | 'Macho adelantado' | 'Macho retrasado';
  diasDesfase: number;
  colmenasApisInstaladas: number;
  colmenasBombusInstaladas: number;
  abejasPorM2: number;
  actividadPolinizadores: 'Baja (< 10 abejas/m²)' | 'Media (10-25 abejas/m²)' | 'Óptima (> 25 abejas/m²)';
  temperaturaAmbienteC: number;
  humedadRelativa: number;
  observaciones?: string;
}

export interface AplicacionPolenAsistido {
  id: string;
  fecha: string;
  hora: string;
  parcelasIds: string[];
  parcelasNombres: string[];
  tipoPolen: 'Polen Puro Liofilizado Tomuri' | 'Polen Fresco Cosecha Propia' | 'Polen Comercial Certificado';
  lotePolen: string;
  viabilidadPolenPorcentaje: number;
  metodoAplicacion: 'Pulverización Líquida en Suspensión' | 'Electrostático Neumático (Duster en Seco)' | 'Aplicador Manual';
  dosisGramosPorHa: number;
  volumenAguaLHa?: number;
  equipoMaquinaria: string;
  operador: string;
  condicionesClimaticas: string;
  observaciones?: string;
}

export interface PlanCargaRaleo {
  id: string;
  fechaPlanificacion: string;
  parcelaId: string;
  parcelaNombre: string;
  superficieHa: number;
  plantasPorHa: number;
  porcentajePlantasHembra: number;
  tonHaObjetivo: number;
  pesoFrutoObjetivoGr: number;
  margenSeguridadPct: number;
  frutosObjetivoHa: number;
  frutosObjetivoM2: number;
  frutosObjetivoPlanta: number;
  cargaActualPorPlanta: number;
  excedentePorPlanta: number;
  porcentajeRaleoRequerido: number;
  totalFrutosARalearCuartel: number;
  fechaInicioPlanificada: string;
  fechaTerminoPlanificada: string;
  rendimientoJornalPlantasDia: number;
  cuadrillaPersonas: number;
  costoJornalCLP: number;
  jornalesEstimadosTotales: number;
  diasEstimadosFaena: number;
  costoEstimadoTotalCLP: number;
  prioridadRaleo: '1° Flores laterales y mariposas' | '2° Frutos deformes y chicos' | '3° Ajuste de carga final';
  estado: 'Planificado' | 'En ejecución' | 'Completado';
  avanceRealPct: number;
  responsable: string;
  observaciones?: string;
}

export interface EvaluacionCuajaSemillas {
  id: string;
  fecha: string;
  diasPostPlenaFlor: number;
  parcelaId: string;
  parcelaNombre: string;
  hilera?: string;
  floresEvaluadas: number;
  frutosCuajados: number;
  porcentajeCuaja: number;
  frutosCuajadosPorPlanta?: number;
  frutosPorM2Estimado: number;
  frutosDeformesAbanicoPct: number;
  pesoPromedioFrutoMuestraGr: number;
  frutosCortadosMuestra: number;
  semillasPromedioPorFruto: number;
  semillasMinFruto: number;
  semillasMaxFruto: number;
  porcentajeFrutosSobre1000Semillas: number;
  calibreProyectado: string;
  calificacionPolinizacion: 'Excelente' | 'Aceptable' | 'Deficiente';
  evaluador: string;
  observaciones?: string;
}

export interface LiquidacionPacking {
  id: string;
  cosechaLoteId?: string;
  numeroGuiaDespacho: string;
  fechaLiquidacion: string;
  parcelaId: string;
  parcelaNombre: string;
  packingExportadora: string;
  kilosRecibidosKg: number;
  kilosEmbaladosExportacionKg: number;
  kilosDescarteKg: number;
  porcentajeExportable: number;
  cajasExportables: number;
  distribucionCalibres: string; // ej. "C27: 25%, C30: 42%, C33: 23%, C36: 10%"
  retornoTotalUSD: number;
  tipoCambioCLP: number;
  retornoTotalCLP: number;
  precioPromedioUSDKg: number;
  estado: 'Pendiente' | 'Parcial' | 'Liquidado';
  observaciones?: string;
}

export type TipoAnalisisLaboratorio = 'suelo' | 'agua' | 'foliar' | 'multirresiduos' | 'psa_patologia';

export interface AnalisisLaboratorio {
  id: string;
  tipo: TipoAnalisisLaboratorio;
  fechaMuestreo: string;
  fechaResultado: string;
  temporada: string;
  parcelaId: string; // ID de cuartel o 'predio-pozo'
  parcelaNombre: string;
  laboratorio: string;
  codigoInforme: string;
  resultadoGlobal: 'Óptimo' | 'Atención / Corregir' | 'Crítico / Rechazo' | 'Negativo (Limpio)' | 'Positivo';
  // Parámetros Suelo / Foliar / Agua
  ph?: number;
  ceDsM?: number;
  materiaOrganicaPct?: number;
  nitrogenoPpm?: number;
  fosforoPpm?: number;
  potasioPpm?: number;
  boroPpm?: number;
  zincPpm?: number;
  // Parámetros Agua (GlobalGAP / BPA)
  coliformesFecales?: string;
  eColi?: string;
  nitratosMgL?: number;
  // Parámetros Multirresiduos (LMR)
  moleculasDetectadas?: string;
  bajoNormaLmr?: boolean;
  mercadoObjetivo?: string;
  // Patología / Psa
  organoMuestreado?: string;
  agenteDetectado?: string;
  urlDocumento?: string;
  fotoEvidenciaDataUrl?: string;
  observaciones?: string;
}

export type ZonaBodegaFitosanitaria =
  | 'bodega_fertilizantes'
  | 'bodega_fitosanitaria'
  | 'vestidor'
  | 'bombas_espalda'
  | 'espacio_triple_lavado'
  | 'campo_limpio'
  | 'otro';

export interface RegistroEnvaseLimpio {
  id: string;
  fecha: string;
  insumoId?: string;
  productoNombre: string;
  tipoEnvase?: string; // ej. 'Bidón plástico', 'Botella', 'Saco', 'Bolsa', 'Tambor'
  cantidadEnvases: number;
  capacidadUnidad: string; // ej. '1 L', '5 L', '20 Kg'
  tripleLavadoRealizado: boolean;
  perforadoInutilizado: boolean;
  zonaBodegaDestino?: ZonaBodegaFitosanitaria;
  destinoBodegaNombre?: string; // Nombre editable del destino (default: 'Bodega Fitosanitaria')
  ubicacionDetalle?: string; // Detalle interno (ej. 'Estante 2, jaula norte')
  estadoEnvase?: 'en_bodega' | 'entregado_acopio';
  fechaEntregaAcopio?: string;
  centroAcopioDestino: string; // ej. 'Bodega Fitosanitaria' o 'Campo Limpio - Acopio Comunal'
  numeroComprobante?: string;
  responsable: string;
  observaciones?: string;
}

export interface CalibracionEquipo {
  id: string;
  fechaCalibracion: string;
  fechaProximaCalibracion: string;
  equipoNombre: string;
  tipoEquipo: 'Pulverizador / Nebulizador' | 'Refractómetro' | 'Penetrómetro' | 'Romana / Báscula' | 'Medidor pH/CE' | 'Otro';
  patronMetodo: string;
  desviacionPct: number;
  numeroCertificado?: string;
  resultado: 'Aprobado / Calibrado' | 'Requiere Ajuste' | 'Fuera de Servicio';
  responsable: string;
  fotoEvidenciaDataUrl?: string;
  observaciones?: string;
}

export type CategoriaTareaHuerto =
  | 'Poda & Amarre'
  | 'Riego & Pozo'
  | 'Fitosanitario'
  | 'Fertilización'
  | 'Polinización & Raleo'
  | 'Cosecha & Madurez'
  | 'Maquinaria & Calibración'
  | 'Auditoría & Laboratorio';

export interface CambioFechaPlanAsesor {
  fechaAnterior: string;
  fechaNueva: string;
  motivo: string;
  fechaCambio: string;
}

export interface TareaAgronomica {
  id: string;
  titulo: string;
  categoria: CategoriaTareaHuerto;
  fechaLimite: string;
  temporada: string;
  parcelaId?: string;
  parcelaNombre?: string;
  responsable: string;
  prioridad: 'Alta' | 'Media' | 'Baja';
  estado: 'Pendiente' | 'En curso' | 'Completada';
  observaciones?: string;
  // Extensiones para Plan Anual del Asesor (almacenado en tareasHuerto para mantener <= 40 claves en Firestore)
  esPlanAsesor?: boolean;
  fechaOriginalAproximada?: string;
  motivoReprogramacion?: string;
  historialFechas?: CambioFechaPlanAsesor[];
  asesorNombre?: string;
  tratamientoTipo?: 'Fitosanitario' | 'Fertilización' | 'Nutrición Foliar' | 'Rompedor / Regulador' | 'Otro';
  etapaFenologicaObjetivo?: string;
  productosSugeridos?: string;
  dosisSugerencia?: string;
  ordenTrabajoGeneradaId?: string;
  ordenCodigoRef?: string;
  omitido?: boolean;
}

export interface ResumenTemporada {
  id: string;
  temporada: string; // ej. "2024-2025"
  horasFrioTotales: number;
  gradosDiaTotales: number;
  aguaConsumidaM3Ha: number;
  porcentajeCuajaPromedio: number;
  cosechaTonHa: number;
  retornoPromedioUSDKg: number;
  observaciones?: string;
}

export type TipoEventualidad =
  | 'Helada Radiativa'
  | 'Helada Advectiva'
  | 'Granizo'
  | 'Lluvia Intensa / Temporal'
  | 'Viento Fuerte'
  | 'Ola de Calor'
  | 'Corte Energía / Agua'
  | 'Otra';

export interface EventualidadHuerto {
  id: string;
  fecha: string;
  horaInicio?: string;
  horaTermino?: string;
  duracionHoras?: number;
  anio: number;
  tipo: TipoEventualidad;
  severidad: 'Leve' | 'Moderada' | 'Severa' | 'Crítica';
  tempMinimaC?: number;
  tempMaximaC?: number;
  precipitacionMm?: number;
  vientoKmH?: number;
  parcelasIds: string[];
  parcelasNombres: string[];
  estadoFenologico?: string;
  danioEstimadoPct?: number;
  medidaMitigacion?: string;
  registradoPor: string;
  observaciones?: string;
  fotoEvidenciaDataUrl?: string;
}

export interface EstadoFenologicoCatalogo {
  id: string;
  code: string;
  nombre: string;
  descripcion?: string;
}

export type MetodoControlHelada =
  | 'Aspersión Antihelada Sobre-Copa'
  | 'Microaspersión Sub-Copa'
  | 'Torres de Viento / Ventiladores'
  | 'Calefactores / Estufas'
  | 'Riego Nocturno / Suelo Húmedo'
  | 'Barreras / Manejo Cobertura'
  | 'Combinado';

export type EstadoTurnoHelada =
  | 'En Alerta'
  | 'Activo en Operación'
  | 'Finalizado'
  | 'Evaluado Post-Evento';

export interface ChecklistControlHeladas {
  aspersoresLimpiosDestapados: boolean;
  bombaPresionVerificada: boolean;
  caudalimetroOperativo: boolean;
  combustibleEnergiaRespaldo: boolean;
  sensoresTermicosCalibrados: boolean;
  sueloHumedoSinMalezaAlta: boolean;
  fechaUltimaVerificacion?: string;
  responsableChecklist?: string;
}

export interface NotificacionesProactivasConfig {
  habilitadas: boolean;
  notificarAdministrador: boolean;
  notificarTodosUsuarios: boolean;
  incluirBulboHumedo: boolean;
  pushNavegadorHabilitado: boolean;
  cooldownMinutos: number;
}

export interface NotificacionHeladaDestinatario {
  usuarioId: string;
  nombre: string;
  rol: RolUsuario;
  esAdministrador: boolean;
  email?: string;
  telefono?: string;
  estadoEntrega: 'enviada' | 'leida';
  fechaLecturaIso?: string;
}

export interface NotificacionHelada {
  id: string;
  fechaHoraIso: string;
  tipo: 'umbral_critico_sensor' | 'umbral_bulbo_humedo' | 'aviso_manual';
  severidad: 'critica' | 'advertencia';
  titulo: string;
  mensaje: string;
  tempSensorC: number;
  tempMinimaPronosticoC: number;
  tempBulboHumedoC?: number;
  umbralCriticoConfiguradoC: number;
  estadoFenologico: string;
  emitidoPor: string;
  canales: string[];
  destinatarios: NotificacionHeladaDestinatario[];
}

export interface ConfigControlHeladas {
  umbralAlertaC: number;
  umbralEncendidoC: number;
  umbralCriticoC?: number;
  umbralApagadoC: number;
  estadoFenologicoReferencia: string;
  metodoPrincipalPredio: MetodoControlHelada;
  tasaPrecipitacionMmHora?: number;
  checklist: ChecklistControlHeladas;
  protocoloEmergenciaNotas?: string;
  notificacionesProactivas?: NotificacionesProactivasConfig;
  historialNotificaciones?: NotificacionHelada[];
}

export interface ControlHeladaRegistro {
  id: string;
  fecha: string;
  anio: number;
  temporada: string;
  tipoHelada: 'Helada Radiativa' | 'Helada Advectiva' | 'Mixta / Preventivo';
  metodoControl: MetodoControlHelada;
  estadoTurno: EstadoTurnoHelada;
  horaInicio: string;
  horaTermino?: string;
  duracionHoras: number;
  tempEncendidoC: number;
  tempMinimaAireC: number;
  tempBulboHumedoC?: number;
  tempApagadoC?: number;
  vientoKmH?: number;
  humedadRelativaPct?: number;
  presionOperacionBar?: number;
  caudalimetroInicialM3?: number;
  caudalimetroFinalM3?: number;
  volumenAguaM3?: number;
  horasEquipo?: number;
  litrosCombustible?: number;
  parcelasIds: string[];
  parcelasNombres: string[];
  superficieProtegidaHa: number;
  estadoFenologico: string;
  danioEstimadoPct?: number;
  tratamientoPostHelada?: string;
  operadorResponsable: string;
  observaciones?: string;
  fotoEvidenciaDataUrl?: string;
}

export interface PushSubscriptionRecord {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  deviceLabel?: string;
  usuarioId?: string;
  createdAtIso: string;
}

export interface NotificacionUv {
  id: string;
  fechaLocal: string;
  fechaHoraIso: string;
  horaProgramada: string;
  uvOchoAm: number;
  uvActual: number;
  uvMaximoDia: number;
  horaPicoUv: string;
  horasRiesgoAlto: string;
  nivelRiesgo: NivelRiesgoUv;
  ubicacionNombre: string;
  latitud: number;
  longitud: number;
  zonaHoraria?: string;
  recomendacion: string;
  canales: string[];
  leida?: boolean;
}

export interface ConfigAlertaUv {
  habilitada: boolean;
  horaEnvio: string; // '08:00' por defecto
  umbralMinimoUv: number; // 0 = enviar todos los días a las 08:00 AM
  usarUbicacionClima: boolean;
  latitudPersonalizada?: number;
  longitudPersonalizada?: number;
  ubicacionNombre?: string;
  notificarTodosUsuarios: boolean;
  pushCelularHabilitado: boolean;
  ultimaAlertaFecha?: string;
  ultimaAlertaPushFecha?: string;
  pushSubscriptions?: PushSubscriptionRecord[];
  historialUv?: NotificacionUv[];
}

export interface AppStateData {
  explotacion: ExplotacionAgricola;
  parcelas: Parcela[];
  labores: RegistroLabor[];
  inventario: InsumoInventario[];
  registrosPozo: RegistroExtraccionPozo[];
  maquinarias: MaquinariaEquipo[];
  registrosMantencion: RegistroMantencionMaquinaria[];
  lugares: LugarPredio[];
  usuarios: UsuarioPredio[];
  activeUserId: string;
  muestreosMadurez: MuestreoMadurez[];
  cosechasLote: RegistroCosechaLote[];
  ordenesTrabajo: OrdenTrabajoFitosanitaria[];
  horasFrio: CondicionHorasFrio;
  registrosTermicos?: RegistroTermicoHuerto[];
  fenologia: SeguimientoFenologico[];
  estadosFenologicosPersonalizados?: EstadoFenologicoCatalogo[];
  polinizacion: RegistroPolinizacion[];
  muestreosBrotacion?: MuestreoBrotacion[];
  conteosBotones?: ConteoBotonesFlorales[];
  sincroniasFlorales?: SincroniaFloral[];
  aplicacionesPolen?: AplicacionPolenAsistido[];
  planesCargaRaleo?: PlanCargaRaleo[];
  evaluacionesCuajaSemillas?: EvaluacionCuajaSemillas[];
  sectoresRiego?: SectorRiego[];
  turnosRiego?: TurnoRiego[];
  clima?: ClimaCondiciones;
  alertaUvConfig?: ConfigAlertaUv;
  eventualidades?: EventualidadHuerto[];
  controlesHelada?: ControlHeladaRegistro[];
  configControlHeladas?: ConfigControlHeladas;
  liquidacionesPacking?: LiquidacionPacking[];
  analisisLaboratorio?: AnalisisLaboratorio[];
  registrosEnvases?: RegistroEnvaseLimpio[];
  calibracionesEquipo?: CalibracionEquipo[];
  auditoriaManual?: Record<string, boolean>;
  planillaBpa?: PlanillaAuditoriaBPA;
  tareasHuerto?: TareaAgronomica[];
  resumenesTemporada?: ResumenTemporada[];
  ultimaActualizacion?: string;
}




