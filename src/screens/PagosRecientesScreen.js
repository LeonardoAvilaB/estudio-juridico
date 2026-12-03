import { useState, useEffect, useMemo } from 'react'
import {
  View, Text, SectionList, TouchableOpacity, RefreshControl, StyleSheet,
} from 'react-native'
import { supabase, obtenerUsuario } from '../lib/supabase'
import { formatMonto } from '../lib/utils'
import { crearEstilos, radios, espaciado, TOUCH_MIN } from '../lib/theme'
import { useTema } from '../lib/TemaContext'
import { useToast } from '../components/ToastProvider'
import { aFechaDB, parsearFechaDB } from '../lib/fechas'
import { formatearRango } from '../lib/calendario'
import {
  BarraTotal, Calendario, CampoTexto, EstadoError, EstadoVacio,
  SkeletonLista,
} from '../components'
import { Ionicons } from '@expo/vector-icons'


// Minúsculas y sin tildes, para que "perez" encuentre a "Pérez".
function normalizar(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
}

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

// '2026-11-29' -> 'Domingo 29 nov'
function tituloDia(fechaDB) {
  const f = parsearFechaDB(fechaDB)
  return `${DIAS[f.getDay()]} ${f.getDate()} ${MESES_CORTOS[f.getMonth()]}`
}

/**
 * Fila de pago dentro del grupo del día. Las filas de un mismo día forman una
 * sola superficie (esquinas redondeadas solo arriba y abajo), como el
 * historial de un banco, en lugar de una card por pago.
 */
function PagoFila({ item, primera, ultima }) {
  const { colors, tipografia, sombras } = useTema()
  const styles = usarEstilos(colors, tipografia, sombras)
  return (
    <View style={[styles.fila, primera && styles.filaPrimera, ultima && styles.filaUltima]}>
      {!primera ? <View style={styles.divisor} /> : null}
      <View style={styles.filaContenido}>
        <View style={styles.filaIcono}>
          <Ionicons
            name={item.tipo_pago === 'QR' ? 'qr-code-outline' : 'cash-outline'}
            size={17}
            color={colors.doradoTexto}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.pagoCliente} numberOfLines={1}>
            {item.clientes?.nombre || 'Cliente'}
          </Text>
          <Text style={styles.pagoMetaTexto} numberOfLines={1}>
            {item.tipo_pago || 'Efectivo'}
            {item.notas ? ` · ${item.notas}` : ''}
          </Text>
        </View>
        <Text style={styles.pagoMonto}>Bs. {formatMonto(item.monto)}</Text>
      </View>
    </View>
  )
}

export default function PagosRecientesScreen() {
  const { colors, tipografia, sombras } = useTema()
  const mostrarToast = useToast()
  const styles = usarEstilos(colors, tipografia, sombras)
  const [pagos, setPagos] = useState([])
  const [loading, setLoading] = useState(true)
  const [refrescando, setRefrescando] = useState(false)
  const [falloCarga, setFalloCarga] = useState(false)
  const [fechaDesde, setFechaDesde] = useState(null)
  const [fechaHasta, setFechaHasta] = useState(null)
  const [mostrarCalendario, setMostrarCalendario] = useState(false)
  const [busqueda, setBusqueda] = useState('')

  const filtroActivo = !!(fechaDesde || fechaHasta)
  const hayBusqueda = busqueda.trim() !== ''

  // La lista se deriva siempre de los pagos + búsqueda + fechas. Antes se
  // guardaba aparte y, al refrescar con un filtro activo, volvía a mostrar
  // todos los pagos aunque el campo siguiera indicando el período.
  const filtrados = useMemo(() => {
    let resultado = pagos
    // fecha_pago es 'YYYY-MM-DD', así que comparar como texto ordena bien.
    if (fechaDesde) resultado = resultado.filter(p => p.fecha_pago >= aFechaDB(fechaDesde))
    if (fechaHasta) resultado = resultado.filter(p => p.fecha_pago <= aFechaDB(fechaHasta))
    if (hayBusqueda) {
      const texto = normalizar(busqueda)
      resultado = resultado.filter(p => normalizar(p.clientes?.nombre).includes(texto))
    }
    return resultado
  }, [pagos, fechaDesde, fechaHasta, busqueda, hayBusqueda])

  useEffect(() => {
    fetchPagos()
  }, [])

  async function fetchPagos({ esRefresco = false } = {}) {
    if (esRefresco) setRefrescando(true)
    else setLoading(true)
    const user = await obtenerUsuario()
    const { data, error } = await supabase
      .from('pagos')
      .select('*, clientes!inner(nombre, abogado_id)')
      .eq('clientes.abogado_id', user.id)
      .order('fecha_pago', { ascending: false })
      .limit(100)

    if (error || !data) {
      mostrarToast('No se pudieron cargar los pagos')
      setFalloCarga(true)
    } else {
      setPagos(data)
      setFalloCarga(false)
    }
    setLoading(false)
    setRefrescando(false)
  }

  const textoPeriodo = filtroActivo
    ? formatearRango(fechaDesde, fechaHasta)
    : 'Todas las fechas'

  // El calendario entrega el rango ya elegido; los dos en null quita el filtro.
  function aplicarFiltro({ desde, hasta }) {
    setMostrarCalendario(false)
    setFechaDesde(desde || null)
    setFechaHasta(hasta || null)
  }

  function limpiarFiltro() {
    setFechaDesde(null)
    setFechaHasta(null)
  }

  const hayFiltros = filtroActivo || hayBusqueda
  const descripcionTotal = `${filtrados.length} pago${filtrados.length !== 1 ? 's' : ''}${
    hayFiltros ? ' encontrado' + (filtrados.length !== 1 ? 's' : '') : ' registrados'
  }`

  const totalFiltrado = filtrados.reduce((sum, p) => sum + parseFloat(p.monto || 0), 0)

  // Agrupado por día, con el total de cada día en el encabezado. La lista ya
  // viene ordenada por fecha, así que basta con cortar cuando cambia el día.
  const secciones = useMemo(() => {
    const grupos = []
    for (const p of filtrados) {
      let grupo = grupos[grupos.length - 1]
      if (!grupo || grupo.fecha !== p.fecha_pago) {
        grupo = { fecha: p.fecha_pago, titulo: tituloDia(p.fecha_pago), total: 0, data: [] }
        grupos.push(grupo)
      }
      grupo.data.push(p)
      grupo.total += parseFloat(p.monto || 0)
    }
    return grupos
  }, [filtrados])

  if (falloCarga && pagos.length === 0) {
    return (
      <EstadoError
        mensaje="No se pudieron cargar los pagos"
        onReintentar={() => fetchPagos()}
      />
    )
  }

  return (
    <View style={styles.container}>
      <Calendario
        visible={mostrarCalendario}
        modo="rango"
        titulo="Filtrar por fecha"
        desde={fechaDesde}
        hasta={fechaHasta}
        onConfirmar={aplicarFiltro}
        onCerrar={() => setMostrarCalendario(false)}
      />

      {/* Filtro: buscador y calendario en una sola fila. El período elegido
          queda a la vista como una etiqueta que se quita con la ✕. */}
      <View style={styles.filtroContainer}>
        <View style={styles.filtroFila}>
          <View style={{ flex: 1 }}>
            <CampoTexto
              placeholder="Buscar por cliente"
              value={busqueda}
              onChangeText={setBusqueda}
              iconoIzquierda="magnify"
              colorIconoIzquierda={colors.doradoTexto}
              iconoDerecha={hayBusqueda ? 'close' : undefined}
              onPressIconoDerecha={() => setBusqueda('')}
              autoCorrect={false}
              returnKeyType="search"
              accessibilityLabel="Buscar pagos por nombre del cliente"
              dense
            />
          </View>
          <TouchableOpacity
            style={[styles.calendarioBtn, filtroActivo && styles.calendarioBtnActivo]}
            onPress={() => setMostrarCalendario(true)}
            accessibilityRole="button"
            accessibilityLabel={`Filtrar por fecha. Período: ${textoPeriodo}`}
          >
            <Ionicons name="calendar-outline" size={20} color={colors.doradoTexto} />
          </TouchableOpacity>
        </View>
        {filtroActivo && (
          <TouchableOpacity
            style={styles.etiquetaFiltro}
            onPress={limpiarFiltro}
            accessibilityRole="button"
            accessibilityLabel={`Quitar filtro: ${textoPeriodo}`}
          >
            <Text style={styles.etiquetaFiltroTexto}>{textoPeriodo}</Text>
            <Ionicons name="close" size={15} color={colors.dorado} />
          </TouchableOpacity>
        )}
      </View>

      <BarraTotal
        descripcion={descripcionTotal}
        total={`Bs. ${formatMonto(totalFiltrado)}`}
      />

      <SectionList
        sections={secciones}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ padding: espaciado.md, paddingBottom: espaciado.lg }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl
            refreshing={refrescando}
            onRefresh={() => fetchPagos({ esRefresco: true })}
            colors={[colors.doradoTexto]}
            tintColor={colors.doradoTexto}
          />
        }
        ListEmptyComponent={
          loading ? (
            <SkeletonLista cantidad={4} conMontos={false} />
          ) : (
            <EstadoVacio
              icono={hayFiltros ? 'search-outline' : 'receipt-outline'}
              mensaje={hayFiltros ? 'Ningún pago coincide con la búsqueda' : 'No hay pagos registrados'}
            />
          )
        }
        renderSectionHeader={({ section }) => (
          <View style={styles.dia}>
            <Text style={styles.diaTexto}>{section.titulo}</Text>
            <Text style={styles.diaTexto}>Bs. {formatMonto(section.total)}</Text>
          </View>
        )}
        renderItem={({ item, index, section }) => (
          <PagoFila item={item} primera={index === 0} ultima={index === section.data.length - 1} />
        )}
      />
    </View>
  )
}

const usarEstilos = crearEstilos((colors, tipografia, sombras) => ({
  container: { flex: 1, backgroundColor: colors.fondo },
  filtroContainer: {
    backgroundColor: colors.superficie,
    padding: espaciado.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borde,
  },
  filtroFila: { flexDirection: 'row', alignItems: 'center', gap: espaciado.sm },
  calendarioBtn: {
    width: TOUCH_MIN,
    height: TOUCH_MIN,
    borderRadius: radios.md,
    borderWidth: 1,
    borderColor: colors.borde,
    backgroundColor: colors.superficieAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarioBtnActivo: { borderColor: colors.dorado, backgroundColor: colors.doradoFondo },
  etiquetaFiltro: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.xs,
    minHeight: 32,
    marginTop: espaciado.sm,
    paddingLeft: espaciado.ms,
    paddingRight: espaciado.sm,
    borderRadius: radios.pill,
    borderWidth: 1,
    borderColor: colors.dorado,
    backgroundColor: colors.oscuro,
  },
  etiquetaFiltroTexto: { ...tipografia.etiquetaFuerte, color: colors.dorado },
  dia: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: espaciado.xs,
    paddingTop: espaciado.md,
    paddingBottom: espaciado.sm - 2,
  },
  diaTexto: { ...tipografia.secundario, fontWeight: '600', fontVariant: ['tabular-nums'] },
  fila: {
    backgroundColor: colors.superficie,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: colors.bordeSutil,
  },
  filaPrimera: {
    borderTopWidth: 1,
    borderTopLeftRadius: radios.lg,
    borderTopRightRadius: radios.lg,
  },
  filaUltima: {
    borderBottomWidth: 1,
    borderBottomLeftRadius: radios.lg,
    borderBottomRightRadius: radios.lg,
  },
  divisor: { height: StyleSheet.hairlineWidth, backgroundColor: colors.borde, marginLeft: 64 },
  filaContenido: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.ms,
    paddingHorizontal: espaciado.md,
    minHeight: 60,
  },
  filaIcono: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.superficieAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pagoCliente: { ...tipografia.etiquetaFuerte, fontSize: 14 },
  pagoMetaTexto: { ...tipografia.secundario, marginTop: 1 },
  pagoMonto: tipografia.montoPequeno,
}))
