import { useCallback, useMemo, useState } from 'react'
import {
  View, Text, TouchableOpacity, SectionList, FlatList, RefreshControl, StyleSheet,
} from 'react-native'
import { useFocusEffect } from '@react-navigation/native'
import { Ionicons } from '@expo/vector-icons'
import { Menu } from 'react-native-paper'
import { supabase, obtenerUsuario } from '../lib/supabase'
import { formatMonto, iniciales, faltaTabla } from '../lib/utils'
import { crearEstilos, radios, espaciado, TOUCH_MIN } from '../lib/theme'
import { useTema } from '../lib/TemaContext'
import { parsearFechaDB, formatearFechaCorta } from '../lib/fechas'
import {
  BarraProgreso, BarraTotal, Boton, Card, Chip, ConfirmModal, EstadoError, EstadoVacio,
  SelectorSegmentos, SkeletonLista,
} from '../components'
import { useToast } from '../components/ToastProvider'

const SECCIONES = [
  { id: 'ganancias', label: 'Ganancias' },
  { id: 'deudores', label: 'Deudores' },
]

const PERIODOS = [
  { id: 'mes', label: 'Este mes' },
  { id: 'mes_anterior', label: 'Mes anterior' },
  { id: 'anio', label: 'Este año' },
  { id: 'todo', label: 'Todo' },
]

const TEXTO_PERIODO = {
  mes: 'este mes',
  mes_anterior: 'el mes anterior',
  anio: 'este año',
}

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

// '2026-11-29' -> 'Domingo 29 nov'
function tituloDia(fechaDB) {
  const f = parsearFechaDB(fechaDB)
  return `${DIAS[f.getDay()]} ${f.getDate()} ${MESES_CORTOS[f.getMonth()]}`
}

/** ¿La fecha 'YYYY-MM-DD' cae en el período elegido? Mismo criterio que el Resumen. */
export function enPeriodo(fechaDB, periodo) {
  if (periodo === 'todo') return true
  const f = parsearFechaDB(fechaDB)
  const hoy = new Date()
  if (periodo === 'anio') return f.getFullYear() === hoy.getFullYear()
  const ref = periodo === 'mes_anterior'
    ? new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1)
    : hoy
  return f.getMonth() === ref.getMonth() && f.getFullYear() === ref.getFullYear()
}

/** Saldo de un deudor: lo adeudado menos la suma de sus abonos. */
export function saldoDeudor(deudor) {
  const abonado = (deudor.abonos_deudor || []).reduce((s, a) => s + parseFloat(a.monto || 0), 0)
  const total = parseFloat(deudor.monto_total) || 0
  return { total, abonado, saldo: total - abonado, pagado: abonado >= total }
}

// ---------------------------------------------------------------------------
// Ganancias extra
// ---------------------------------------------------------------------------

function GananciaFila({ item, primera, ultima, onEditar, onEliminar }) {
  const { colors, tipografia, sombras } = useTema()
  const styles = usarEstilos(colors, tipografia, sombras)
  const [menu, setMenu] = useState(false)

  return (
    <View style={[styles.fila, primera && styles.filaPrimera, ultima && styles.filaUltima]}>
      {!primera ? <View style={styles.divisor} /> : null}
      {/* Editar y eliminar, solo desde el menú ⋯. */}
      <View style={styles.filaContenido}>
        <View style={styles.filaIcono}>
          <Ionicons
            name={item.tipo_pago === 'QR' ? 'qr-code-outline' : 'cash-outline'}
            size={17}
            color={colors.doradoTexto}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.filaTitulo} numberOfLines={1}>{item.nota || 'Ganancia extra'}</Text>
          <Text style={styles.filaSub} numberOfLines={1}>{item.tipo_pago || 'Efectivo'}</Text>
        </View>
        <Text style={styles.filaMonto}>Bs. {formatMonto(item.monto)}</Text>
        <Menu
          visible={menu}
          onDismiss={() => setMenu(false)}
          contentStyle={styles.menu}
          anchor={
            <TouchableOpacity
              style={styles.masBtn}
              onPress={() => setMenu(true)}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={`Más acciones para ${item.nota || 'la ganancia'}`}
            >
              <Ionicons name="ellipsis-vertical" size={18} color={colors.textoSuave} />
            </TouchableOpacity>
          }
        >
          <Menu.Item
            title="Editar"
            leadingIcon="pencil-outline"
            titleStyle={styles.menuItem}
            onPress={() => { setMenu(false); onEditar() }}
          />
          <Menu.Item
            title="Eliminar"
            leadingIcon="trash-can-outline"
            titleStyle={[styles.menuItem, { color: colors.errorTexto }]}
            onPress={() => { setMenu(false); onEliminar() }}
          />
        </Menu>
      </View>
    </View>
  )
}

function Ganancias({ ganancias, loading, refrescando, onRefrescar, navigation, onEliminado }) {
  const { colors, tipografia, sombras } = useTema()
  const styles = usarEstilos(colors, tipografia, sombras)
  const mostrarToast = useToast()
  const [periodo, setPeriodo] = useState('mes')
  const [aEliminar, setAEliminar] = useState(null)

  const filtradas = useMemo(
    () => ganancias.filter((g) => enPeriodo(g.fecha, periodo)),
    [ganancias, periodo]
  )
  const total = filtradas.reduce((s, g) => s + parseFloat(g.monto || 0), 0)

  // Agrupado por día, como Pagos recientes. Ya viene ordenado por fecha.
  const secciones = useMemo(() => {
    const grupos = []
    for (const g of filtradas) {
      let grupo = grupos[grupos.length - 1]
      if (!grupo || grupo.fecha !== g.fecha) {
        grupo = { fecha: g.fecha, titulo: tituloDia(g.fecha), total: 0, data: [] }
        grupos.push(grupo)
      }
      grupo.data.push(g)
      grupo.total += parseFloat(g.monto || 0)
    }
    return grupos
  }, [filtradas])

  async function eliminar() {
    const id = aEliminar.id
    setAEliminar(null)
    const { error } = await supabase.from('ingresos_extra').delete().eq('id', id)
    if (error) mostrarToast('No se pudo eliminar la ganancia')
    else onEliminado()
  }

  return (
    <View style={{ flex: 1 }}>
      <ConfirmModal
        visible={!!aEliminar}
        titulo="Eliminar ganancia"
        mensaje={aEliminar
          ? `¿Eliminar "${aEliminar.nota || 'Ganancia extra'}" de Bs. ${formatMonto(aEliminar.monto)} del ${formatearFechaCorta(aEliminar.fecha)}? Esta acción no se puede deshacer.`
          : ''}
        textoBoton="Sí, eliminar"
        onConfirmar={eliminar}
        onCancelar={() => setAEliminar(null)}
      />

      <View style={styles.periodos}>
        {PERIODOS.map((p) => (
          <Chip
            key={p.id}
            label={p.label}
            activo={periodo === p.id}
            onPress={() => setPeriodo(p.id)}
            fondoInactivo={colors.superficie}
          />
        ))}
      </View>

      <BarraTotal
        descripcion={`${filtradas.length} ganancia${filtradas.length !== 1 ? 's' : ''} extra`}
        total={`Bs. ${formatMonto(total)}`}
      />

      <SectionList
        sections={secciones}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ padding: espaciado.md, paddingBottom: 90 }}
        refreshControl={
          <RefreshControl
            refreshing={refrescando}
            onRefresh={onRefrescar}
            colors={[colors.doradoTexto]}
            tintColor={colors.doradoTexto}
          />
        }
        ListEmptyComponent={
          loading ? (
            <SkeletonLista cantidad={4} conMontos={false} />
          ) : (
            <EstadoVacio
              icono="wallet-outline"
              mensaje={periodo === 'todo'
                ? 'Todavía no registraste ganancias extra'
                : `Sin ganancias extra ${TEXTO_PERIODO[periodo]}`}
              detalle="Ingresos que no vienen de un cliente: asesorías sueltas, trámites, etc."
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
          <GananciaFila
            item={item}
            primera={index === 0}
            ultima={index === section.data.length - 1}
            onEditar={() => navigation.navigate('FormularioGanancia', { ganancia: item })}
            onEliminar={() => setAEliminar(item)}
          />
        )}
      />

      <Boton
        label="Registrar ganancia"
        icono="add"
        variante="secundario"
        onPress={() => navigation.navigate('FormularioGanancia')}
        style={styles.fab}
      />
    </View>
  )
}

// ---------------------------------------------------------------------------
// Deudores
// ---------------------------------------------------------------------------

function DeudorCard({ item, onPress }) {
  const { colors, tipografia, sombras } = useTema()
  const styles = usarEstilos(colors, tipografia, sombras)
  const { total, abonado, saldo, pagado } = saldoDeudor(item)
  const porcentaje = total > 0 ? Math.min((abonado / total) * 100, 100) : 100

  return (
    <Card
      onPress={onPress}
      style={styles.card}
      accessibilityLabel={`${item.nombre}. ${pagado ? 'Pagado' : `Debe ${formatMonto(saldo)} bolivianos`}`}
    >
      <View style={styles.cardContenido}>
        <View style={styles.cardHeader}>
          <View style={styles.avatar}>
            <Text style={styles.avatarTexto}>{iniciales(item.nombre)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.nombre} numberOfLines={1}>{item.nombre}</Text>
            {item.descripcion ? (
              <Text style={styles.descripcion} numberOfLines={1}>{item.descripcion}</Text>
            ) : null}
          </View>
          {/* El estado no se elige: sale del saldo. */}
          <View style={[styles.badge, { backgroundColor: pagado ? colors.exitoFondo : colors.errorFondo }]}>
            <Text style={[styles.badgeTexto, { color: pagado ? colors.exitoTexto : colors.errorTexto }]}>
              {pagado ? 'Pagado' : 'Debe'}
            </Text>
          </View>
        </View>
        <BarraProgreso porcentaje={porcentaje} alto={6} fondo={colors.superficieAlt} style={styles.barra} />
        <View style={styles.pie}>
          <Text style={styles.pieTexto} numberOfLines={1}>
            Abonado <Text style={styles.pieCifra}>Bs. {formatMonto(abonado)}</Text> de {formatMonto(total)}
          </Text>
          {pagado ? (
            <View style={styles.pagadoFila}>
              <Ionicons name="checkmark-circle" size={16} color={colors.exitoTexto} />
              <Text style={[styles.pieTexto, { color: colors.exitoTexto, fontWeight: '600' }]}>Pagado</Text>
            </View>
          ) : (
            <Text style={styles.pieTexto}>
              Saldo <Text style={[styles.saldo, { color: colors.errorTexto }]}>Bs. {formatMonto(saldo)}</Text>
            </Text>
          )}
        </View>
      </View>
    </Card>
  )
}

function Deudores({ deudores, loading, refrescando, onRefrescar, navigation }) {
  const { colors, tipografia, sombras } = useTema()
  const styles = usarEstilos(colors, tipografia, sombras)

  // Primero los que deben (el saldo más alto arriba), al final los pagados.
  const ordenados = useMemo(() => {
    return deudores
      .map((d) => ({ d, ...saldoDeudor(d) }))
      .sort((a, b) => (a.pagado - b.pagado) || (b.saldo - a.saldo))
      .map((x) => x.d)
  }, [deudores])

  const conSaldo = ordenados.filter((d) => !saldoDeudor(d).pagado)
  const porCobrar = conSaldo.reduce((s, d) => s + saldoDeudor(d).saldo, 0)

  return (
    <View style={{ flex: 1 }}>
      <BarraTotal
        descripcion={
          deudores.length === 0
            ? 'Sin deudores registrados'
            : `${deudores.length} deudor${deudores.length !== 1 ? 'es' : ''} · ${conSaldo.length} con saldo`
        }
        etiquetaTotal="Por cobrar"
        total={`Bs. ${formatMonto(porCobrar)}`}
        colorTotal={porCobrar > 0 ? colors.errorSobreOscuro : colors.dorado}
      />

      <FlatList
        data={ordenados}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: espaciado.md, paddingBottom: 90 }}
        refreshControl={
          <RefreshControl
            refreshing={refrescando}
            onRefresh={onRefrescar}
            colors={[colors.doradoTexto]}
            tintColor={colors.doradoTexto}
          />
        }
        ListEmptyComponent={
          loading ? (
            <SkeletonLista cantidad={3} />
          ) : (
            <EstadoVacio
              icono="people-outline"
              mensaje="No hay deudores registrados"
              detalle="Abogados o personas que le deben al estudio por un trabajo externo."
            />
          )
        }
        renderItem={({ item }) => (
          <DeudorCard
            item={item}
            onPress={() => navigation.navigate('DetalleDeudor', { deudor: item })}
          />
        )}
      />

      <Boton
        label="Nuevo deudor"
        icono="add"
        variante="secundario"
        onPress={() => navigation.navigate('FormularioDeudor')}
        style={styles.fab}
      />
    </View>
  )
}

// ---------------------------------------------------------------------------
// Pantalla
// ---------------------------------------------------------------------------

export default function ExtrasScreen({ navigation, route }) {
  const { colors, tipografia, sombras } = useTema()
  const styles = usarEstilos(colors, tipografia, sombras)
  const mostrarToast = useToast()
  const [seccion, setSeccion] = useState(route.params?.seccion || 'ganancias')
  const [ganancias, setGanancias] = useState([])
  const [deudores, setDeudores] = useState([])
  const [loading, setLoading] = useState(true)
  const [refrescando, setRefrescando] = useState(false)
  // 'tablas' = falta correr supabase/extras.sql; 'red' = cualquier otro fallo.
  const [fallo, setFallo] = useState(null)

  useFocusEffect(
    useCallback(() => {
      cargar()
    }, [])
  )

  async function cargar({ esRefresco = false } = {}) {
    if (esRefresco) setRefrescando(true)
    const user = await obtenerUsuario()
    const [rGanancias, rDeudores] = await Promise.all([
      supabase
        .from('ingresos_extra')
        .select('*')
        .eq('abogado_id', user.id)
        .order('fecha', { ascending: false }),
      supabase
        .from('deudores')
        .select('*, abonos_deudor(monto)')
        .eq('abogado_id', user.id)
        .order('created_at', { ascending: false }),
    ])
    const error = rGanancias.error || rDeudores.error
    if (error) {
      setFallo(faltaTabla(error) ? 'tablas' : 'red')
      if (!faltaTabla(error)) mostrarToast('No se pudieron cargar los extras')
    } else {
      setGanancias(rGanancias.data || [])
      setDeudores(rDeudores.data || [])
      setFallo(null)
    }
    setLoading(false)
    setRefrescando(false)
  }

  if (fallo === 'tablas') {
    return (
      <EstadoError
        mensaje="Falta preparar la base de datos para Extras"
        detalle="Corre el archivo supabase/extras.sql en el SQL Editor de Supabase y vuelve a intentar."
        onReintentar={() => cargar()}
      />
    )
  }
  if (fallo === 'red' && ganancias.length === 0 && deudores.length === 0) {
    return <EstadoError mensaje="No se pudieron cargar los extras" onReintentar={() => cargar()} />
  }

  const props = {
    loading,
    refrescando,
    navigation,
    onRefrescar: () => cargar({ esRefresco: true }),
  }

  return (
    <View style={styles.container}>
      <View style={styles.selectorBanda}>
        <SelectorSegmentos opciones={SECCIONES} valor={seccion} onCambiar={setSeccion} />
      </View>
      {seccion === 'ganancias' ? (
        <Ganancias {...props} ganancias={ganancias} onEliminado={() => cargar()} />
      ) : (
        <Deudores {...props} deudores={deudores} />
      )}
    </View>
  )
}

const usarEstilos = crearEstilos((colors, tipografia, sombras) => ({
  container: { flex: 1, backgroundColor: colors.fondo },
  selectorBanda: {
    backgroundColor: colors.superficie,
    paddingHorizontal: espaciado.md,
    paddingTop: espaciado.ms,
    paddingBottom: espaciado.ms,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borde,
  },
  periodos: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espaciado.sm,
    paddingHorizontal: espaciado.md,
    paddingVertical: espaciado.ms,
  },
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
    paddingLeft: espaciado.md,
    paddingRight: espaciado.xs,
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
  filaTitulo: { ...tipografia.etiquetaFuerte, fontSize: 14 },
  filaSub: { ...tipografia.secundario, marginTop: 1 },
  filaMonto: tipografia.montoPequeno,
  masBtn: { width: 36, height: TOUCH_MIN, alignItems: 'center', justifyContent: 'center' },
  menu: { backgroundColor: colors.superficie, borderRadius: radios.md },
  menuItem: { ...tipografia.etiqueta, fontSize: 14 },
  card: { marginBottom: espaciado.sm + 2, padding: 0 },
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
  nombre: tipografia.nombreCard,
  descripcion: { ...tipografia.etiqueta, color: colors.textoSuave, marginTop: 2 },
  badge: { paddingHorizontal: espaciado.sm + 1, paddingVertical: 3, borderRadius: 11 },
  badgeTexto: { fontSize: 12, fontWeight: '600' },
  barra: { marginTop: espaciado.ms, marginBottom: espaciado.sm },
  pie: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: espaciado.sm },
  pieTexto: { ...tipografia.secundario, flexShrink: 1 },
  pieCifra: { color: colors.texto, fontWeight: '600', fontVariant: ['tabular-nums'] },
  saldo: tipografia.montoPequeno,
  pagadoFila: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  fab: {
    position: 'absolute',
    bottom: espaciado.sm + 2,
    left: espaciado.md,
    right: espaciado.md,
    ...sombras.nivel3,
  },
}))
