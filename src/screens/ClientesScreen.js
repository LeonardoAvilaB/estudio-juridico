import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  View, Text, FlatList, Animated, RefreshControl,
} from 'react-native'
import { useFocusEffect } from '@react-navigation/native'
import { supabase, obtenerUsuario } from '../lib/supabase'
import { formatMonto, iniciales, saldoCliente } from '../lib/utils'
import { crearEstilos, radios, espaciado } from '../lib/theme'
import { useTema } from '../lib/TemaContext'
import {
  BarraProgreso, Boton, CampoTexto, Card, Chip, EstadoError, EstadoVacio, SkeletonLista,
} from '../components'
import { useToast } from '../components/ToastProvider'
import { Menu } from 'react-native-paper'
import { Ionicons } from '@expo/vector-icons'

const ESTADOS = ['Todos', 'Activo', 'En espera', 'Cerrado']

// El orden se aplica sobre la lista ya traída: el saldo pendiente se calcula en
// el cliente (monto_total menos la suma de pagos), así que Postgres no lo puede
// ordenar sin una vista.
const ORDENES = [
  { id: 'reciente', label: 'Más recientes', icono: 'clock-outline', comparar: null },
  { id: 'deuda', label: 'Más deuda', icono: 'trending-down', comparar: (a, b) => b.pendiente - a.pendiente },
  { id: 'monto', label: 'Mayor monto', icono: 'cash', comparar: (a, b) => b.monto_total - a.monto_total },
  {
    id: 'nombre',
    label: 'Nombre (A-Z)',
    icono: 'sort-alphabetical-ascending',
    comparar: (a, b) => a.nombre.localeCompare(b.nombre, 'es'),
  },
]

// Tope de tarjetas que escalonan su entrada: sin esto, con 30 clientes la última
// tardaba más de dos segundos en aparecer.
const MAX_ESCALONADO = 6


// Badge tonal: fondo teñido y texto oscurecido. El texto blanco sobre verde,
// ámbar o gris daba entre 1.9:1 y 2.9:1, por debajo del mínimo de 4.5:1.
const TONO_ESTADO = {
  Activo: ['exitoFondo', 'exitoTexto'],
  'En espera': ['advertenciaFondo', 'advertenciaTexto'],
  Cerrado: ['grisFondo', 'grisTexto'],
}

function tonoEstado(colors, estado) {
  const [fondo, texto] = TONO_ESTADO[estado] || TONO_ESTADO.Activo
  return { fondo: colors[fondo], texto: colors[texto] }
}


function ClienteCard({ item, onPress, index }) {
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

  const translateY = entrada.interpolate({ inputRange: [0, 1], outputRange: [30, 0] })
  const tono = tonoEstado(colors, item.estado)
  const total = parseFloat(item.monto_total) || 0
  const pagado = Math.min(item.totalPagado || 0, total)
  const porcentaje = total > 0 ? (pagado / total) * 100 : 0

  return (
    <Animated.View style={{ opacity: entrada, transform: [{ translateY }] }}>
      <Card
        onPress={onPress}
        style={styles.card}
        accessibilityLabel={
          `${item.nombre}. ${item.estado || 'Activo'}. ` +
          (item.pendiente > 0
            ? `Pendiente ${formatMonto(item.pendiente)} bolivianos`
            : item.sinCobrar > 0
              ? `Caso cerrado, quedaron ${formatMonto(item.sinCobrar)} bolivianos sin cobrar`
              : 'Pagado')
        }
      >
        <View style={styles.cardContenido}>
          <View style={styles.cardHeader}>
            <View style={styles.avatar}>
              <Text style={styles.avatarTexto}>{iniciales(item.nombre)}</Text>
            </View>
            <View style={styles.cardTitulos}>
              <Text style={styles.nombre} numberOfLines={1}>{item.nombre}</Text>
              {item.descripcion_caso ? (
                <Text style={styles.caso} numberOfLines={1}>{item.descripcion_caso}</Text>
              ) : null}
            </View>
            <View style={[styles.estadoBadge, { backgroundColor: tono.fondo }]}>
              <Text style={[styles.estadoBadgeText, { color: tono.texto }]}>{item.estado || 'Activo'}</Text>
            </View>
          </View>
          {/* La barra de lo pagado hace el trabajo que antes hacía el filete:
              se ve de un vistazo cuánto falta. */}
          <BarraProgreso porcentaje={porcentaje} alto={6} fondo={colors.superficieAlt} style={styles.barra} />
          <View style={styles.pie}>
            <Text style={styles.pieTexto} numberOfLines={1}>
              Pagado <Text style={styles.pieCifra}>Bs. {formatMonto(pagado)}</Text> de {formatMonto(total)}
            </Text>
            {item.pendiente > 0 ? (
              <Text style={styles.pieTexto}>
                Saldo <Text style={[styles.saldo, { color: colors.errorTexto }]}>Bs. {formatMonto(item.pendiente)}</Text>
              </Text>
            ) : item.sinCobrar > 0 ? (
              // Caso cerrado sin pagar todo: se informa en gris, no como deuda.
              <Text style={styles.pieTexto}>
                Sin cobrar <Text style={[styles.saldo, { color: colors.grisTexto }]}>Bs. {formatMonto(item.sinCobrar)}</Text>
              </Text>
            ) : (
              <View style={styles.pagadoFila}>
                <Ionicons name="checkmark-circle" size={16} color={colors.exitoTexto} />
                <Text style={[styles.pieTexto, { color: colors.exitoTexto, fontWeight: '600' }]}>Pagado</Text>
              </View>
            )}
          </View>
        </View>
      </Card>
    </Animated.View>
  )
}

export default function ClientesScreen({ navigation }) {
  const { colors, tipografia, sombras } = useTema()
  const styles = usarEstilos(colors, tipografia, sombras)
  const mostrarToast = useToast()
  const [clientes, setClientes] = useState([])
  const [busqueda, setBusqueda] = useState('')
  const [estadoFiltro, setEstadoFiltro] = useState('Todos')
  const [orden, setOrden] = useState('reciente')
  const [menuOrden, setMenuOrden] = useState(false)
  const [loading, setLoading] = useState(true)
  const [refrescando, setRefrescando] = useState(false)
  const [falloCarga, setFalloCarga] = useState(false)

  useFocusEffect(
    useCallback(() => {
      fetchClientes({ silencioso: true })
    }, [])
  )

  const filtrados = useMemo(() => {
    let resultado = clientes
    if (estadoFiltro !== 'Todos') {
      resultado = resultado.filter((c) => c.estado === estadoFiltro)
    }
    if (busqueda.trim() !== '') {
      const texto = busqueda.toLowerCase()
      resultado = resultado.filter(
        (c) =>
          c.nombre.toLowerCase().includes(texto) ||
          (c.descripcion_caso && c.descripcion_caso.toLowerCase().includes(texto)) ||
          (c.telefono && c.telefono.includes(texto))
      )
    }
    // 'reciente' es el orden con el que llega la consulta, así que no reordena.
    const criterio = ORDENES.find((o) => o.id === orden)
    if (criterio?.comparar) {
      resultado = [...resultado].sort(criterio.comparar)
    }
    return resultado
  }, [busqueda, clientes, estadoFiltro, orden])

  // silencioso: actualiza por detrás sin tapar con el esqueleto lo que ya se ve.
  async function fetchClientes({ esRefresco = false, silencioso = false } = {}) {
    if (esRefresco) setRefrescando(true)
    else if (!silencioso) setLoading(true)
    const user = await obtenerUsuario()
    const { data: clientesData, error } = await supabase
      .from('clientes')
      .select('*, pagos(monto)')
      .eq('abogado_id', user.id)
      .order('fecha_registro', { ascending: false })

    if (error || !clientesData) {
      mostrarToast('No se pudieron cargar los clientes')
      setFalloCarga(true)
    } else {
      const clientesConSaldo = clientesData.map((c) => {
        const totalPagado = (c.pagos || []).reduce((sum, p) => sum + parseFloat(p.monto || 0), 0)
        const { pendiente, sinCobrar } = saldoCliente(c, totalPagado)
        return { ...c, totalPagado, pendiente, sinCobrar }
      })
      setClientes(clientesConSaldo)
      setFalloCarga(false)
    }
    setLoading(false)
    setRefrescando(false)
  }

  if (falloCarga && clientes.length === 0) {
    return (
      <EstadoError
        mensaje="No se pudieron cargar los clientes"
        onReintentar={() => fetchClientes()}
      />
    )
  }

  const hayFiltros = busqueda.trim() !== '' || estadoFiltro !== 'Todos'
  const ordenActivo = ORDENES.find((o) => o.id === orden) || ORDENES[0]

  function limpiarFiltros() {
    setBusqueda('')
    setEstadoFiltro('Todos')
  }

  return (
    <View style={styles.container}>
      {/* Buscador y filtros */}
      <View style={styles.filtroContainer}>
        <CampoTexto
          placeholder="Buscar por nombre, caso o teléfono..."
          accessibilityLabel="Buscar clientes"
          value={busqueda}
          onChangeText={setBusqueda}
          style={styles.buscador}
          iconoIzquierda="magnify"
          iconoDerecha={busqueda ? 'close' : undefined}
          onPressIconoDerecha={() => setBusqueda('')}
        />
        <View style={styles.filtroEstados}>
          {ESTADOS.map((e) => (
            <Chip
              key={e}
              label={e}
              activo={estadoFiltro === e}
              onPress={() => setEstadoFiltro(e)}
            />
          ))}

          <Menu
            visible={menuOrden}
            onDismiss={() => setMenuOrden(false)}
            anchor={
              <Chip
                label={ordenActivo.label}
                icono="swap-vertical"
                iconoFin={menuOrden ? 'chevron-up' : 'chevron-down'}
                activo={orden !== 'reciente'}
                onPress={() => setMenuOrden(true)}
              />
            }
            contentStyle={styles.menu}
          >
            {ORDENES.map((o) => (
              <Menu.Item
                key={o.id}
                title={o.label}
                leadingIcon={o.icono}
                trailingIcon={orden === o.id ? 'check' : undefined}
                titleStyle={[styles.menuItem, orden === o.id && styles.menuItemActivo]}
                onPress={() => {
                  setOrden(o.id)
                  setMenuOrden(false)
                }}
              />
            ))}
          </Menu>
        </View>
      </View>

      {/* Contador */}
      <View style={styles.contadorContainer}>
        <Text style={styles.contadorText}>
          {filtrados.length} cliente{filtrados.length !== 1 ? 's' : ''}
        </Text>
      </View>

      {loading ? (
        <SkeletonLista />
      ) : (
        <FlatList
          key={`${estadoFiltro}-${orden}`}
          data={filtrados}
          keyExtractor={(item) => item.id}
          renderItem={({ item, index }) => (
            <ClienteCard
              item={item}
              index={index}
              onPress={() => navigation.navigate('DetalleCliente', { cliente: item })}
            />
          )}
          ListEmptyComponent={
            hayFiltros ? (
              <EstadoVacio
                icono="search-outline"
                mensaje="No se encontraron resultados"
                detalle="Probá con otro texto o quitá los filtros."
                accion={{
                  label: 'Limpiar filtros',
                  icono: 'close-outline',
                  onPress: limpiarFiltros,
                }}
              />
            ) : (
              <EstadoVacio
                icono="people-outline"
                mensaje="Todavía no tenés clientes"
                detalle="Registrá el primero para empezar a llevar sus pagos."
                accion={{
                  label: 'Registrar primer cliente',
                  icono: 'person-add-outline',
                  onPress: () => navigation.navigate('NuevoCliente'),
                }}
              />
            )
          }
          refreshControl={
            <RefreshControl
              refreshing={refrescando}
              onRefresh={() => fetchClientes({ esRefresco: true })}
              colors={[colors.doradoTexto]}
              tintColor={colors.doradoTexto}
            />
          }
          contentContainerStyle={{ padding: espaciado.md, paddingBottom: 90 }}
        />
      )}

      {/* Acción principal */}
      <Boton
        label="Nuevo Cliente"
        icono="add"
        variante="secundario"
        onPress={() => navigation.navigate('NuevoCliente')}
        style={styles.fab}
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
  buscador: { height: 44 },
  filtroEstados: { flexDirection: 'row', gap: espaciado.sm, flexWrap: 'wrap' },
  menu: { backgroundColor: colors.superficie, borderRadius: radios.md },
  menuItem: { ...tipografia.etiqueta, fontSize: 14 },
  menuItemActivo: { color: colors.doradoTexto, fontWeight: '600' },
  contadorContainer: {
    paddingHorizontal: espaciado.md,
    paddingVertical: espaciado.sm,
    backgroundColor: colors.fondo,
  },
  contadorText: tipografia.secundario,
  card: {
    marginBottom: espaciado.sm + 2,
    padding: 0,
  },
  cardContenido: { padding: espaciado.md },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: espaciado.ms },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.doradoFondo,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarTexto: { ...tipografia.etiquetaFuerte, fontSize: 14, color: colors.doradoTexto },
  cardTitulos: { flex: 1 },
  nombre: tipografia.nombreCard,
  caso: { ...tipografia.etiqueta, color: colors.textoSuave, marginTop: 2 },
  estadoBadge: {
    paddingHorizontal: espaciado.sm + 1,
    paddingVertical: 3,
    borderRadius: 11,
  },
  estadoBadgeText: { fontSize: 12, fontWeight: '600' },
  barra: { marginTop: espaciado.ms, marginBottom: espaciado.sm },
  pie: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: espaciado.sm },
  pieTexto: { ...tipografia.secundario, flexShrink: 1 },
  pieCifra: { color: colors.texto, fontWeight: '600', fontVariant: ['tabular-nums'] },
  saldo: { ...tipografia.montoPequeno },
  pagadoFila: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  fab: {
    position: 'absolute',
    // La pantalla está dentro del tab navigator, así que la tab bar ya absorbió
    // el margen seguro de abajo: sumar insets.bottom acá lo contaría dos veces.
    bottom: espaciado.sm + 2,
    left: espaciado.md,
    right: espaciado.md,
    ...sombras.nivel3,
  },
}))
