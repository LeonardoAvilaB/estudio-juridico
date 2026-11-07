import { useState, useEffect, useMemo } from 'react'
import {
  View, Text, FlatList, TouchableOpacity, Animated, RefreshControl,
} from 'react-native'
import { supabase, obtenerUsuario } from '../lib/supabase'
import { formatMonto } from '../lib/utils'
import { crearEstilos, radios, espaciado, TOUCH_MIN } from '../lib/theme'
import { useTema } from '../lib/TemaContext'
import { useToast } from '../components/ToastProvider'
import { aFechaDB, formatearFechaCorta } from '../lib/fechas'
import { formatearRango } from '../lib/calendario'
import {
  BarraTotal, Calendario, CampoTexto, Card, EstadoError, EstadoVacio, SeccionTitulo,
  SkeletonLista,
} from '../components'
import { Ionicons } from '@expo/vector-icons'

const MAX_ESCALONADO = 6

// Minúsculas y sin tildes, para que "perez" encuentre a "Pérez".
function normalizar(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
}

function PagoItem({ item, index }) {
  const { colors, tipografia, sombras } = useTema()
  const styles = usarEstilos(colors, tipografia, sombras)
  const [entrada] = useState(() => new Animated.Value(0))

  useEffect(() => {
    Animated.timing(entrada, {
      toValue: 1,
      duration: 400,
      delay: Math.min(index, MAX_ESCALONADO) * 60,
      useNativeDriver: true,
    }).start()
  }, [])

  const translateY = entrada.interpolate({ inputRange: [0, 1], outputRange: [20, 0] })

  return (
    <Animated.View style={{ opacity: entrada, transform: [{ translateY }] }}>
      <Card nivel={1} style={styles.pagoCard} padding={espaciado.sm + 6}>
        <View style={{ flex: 1 }}>
          <Text style={styles.pagoCliente} numberOfLines={1}>
            {item.clientes?.nombre || 'Cliente'}
          </Text>
          <View style={styles.pagoMeta}>
            <Ionicons
              name={item.tipo_pago === 'QR' ? 'qr-code-outline' : 'cash-outline'}
              size={11}
              color={colors.textoSuave}
            />
            <Text style={styles.pagoMetaTexto} numberOfLines={1}>
              {formatearFechaCorta(item.fecha_pago)}
              {item.tipo_pago ? ` · ${item.tipo_pago}` : ''}
              {item.notas ? ` · ${item.notas}` : ''}
            </Text>
          </View>
        </View>
        <Text style={styles.pagoMonto}>Bs. {formatMonto(item.monto)}</Text>
      </Card>
    </Animated.View>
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

      {/* Filtro */}
      <View style={styles.filtroContainer}>
        <SeccionTitulo icono="search-outline">Buscar pagos</SeccionTitulo>
        <CampoTexto
          placeholder="Nombre del cliente"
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
        {/* Un solo campo: el calendario ya elige desde y hasta juntos. */}
        <View style={styles.filtroFila}>
          <TouchableOpacity
            style={[styles.fechaBtn, { flex: 1 }]}
            onPress={() => setMostrarCalendario(true)}
            accessibilityRole="button"
            accessibilityLabel={`Período: ${textoPeriodo}`}
          >
            <Ionicons name="calendar-outline" size={16} color={colors.doradoTexto} />
            <Text style={[styles.fechaBtnText, !filtroActivo && { color: colors.textoSuave }]}>
              {textoPeriodo}
            </Text>
            <Ionicons name="chevron-down" size={14} color={colors.textoSuave} />
          </TouchableOpacity>
          {filtroActivo && (
            <TouchableOpacity
              style={styles.quitarBtn}
              onPress={limpiarFiltro}
              accessibilityRole="button"
              accessibilityLabel="Quitar filtro de fecha"
            >
              <Ionicons name="close" size={18} color={colors.textoSuave} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <BarraTotal
        descripcion={descripcionTotal}
        total={`Bs. ${formatMonto(totalFiltrado)}`}
      />

      <FlatList
        data={filtrados}
        keyExtractor={(item) => item.id}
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
        renderItem={({ item, index }) => <PagoItem item={item} index={index} />}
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
  filtroFila: { flexDirection: 'row', marginBottom: espaciado.sm + 2, gap: espaciado.sm + 4 },
  fechaBtn: {
    minHeight: TOUCH_MIN - 4,
    backgroundColor: colors.superficieAlt,
    padding: espaciado.sm + 2,
    borderRadius: radios.md,
    borderWidth: 1,
    borderColor: colors.borde,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.sm - 2,
  },
  fechaBtnText: { ...tipografia.etiqueta, color: colors.texto, flex: 1 },
  quitarBtn: {
    width: TOUCH_MIN - 4,
    minHeight: TOUCH_MIN - 4,
    borderRadius: radios.md,
    borderWidth: 1,
    borderColor: colors.borde,
    backgroundColor: colors.superficieAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pagoCard: {
    marginBottom: espaciado.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
  },
  pagoCliente: { ...tipografia.nombreCard, marginBottom: espaciado.xs },
  pagoMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.xs + 1,
    marginTop: 3,
  },
  pagoMetaTexto: { ...tipografia.secundario, flex: 1 },
  pagoMonto: { ...tipografia.monto, color: colors.doradoTexto, paddingLeft: espaciado.sm + 4 },
}))
