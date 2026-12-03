import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  View, Text, TouchableOpacity, ScrollView, RefreshControl, StyleSheet,
} from 'react-native'
import { useFocusEffect } from '@react-navigation/native'
import { Ionicons } from '@expo/vector-icons'
import { Menu } from 'react-native-paper'
import { supabase } from '../lib/supabase'
import {
  BarraProgreso, Boton, Card, ConfirmModal, EstadoVacio, SeccionTitulo, Skeleton,
} from '../components'
import { useToast } from '../components/ToastProvider'
import { formatMonto } from '../lib/utils'
import { crearEstilos, radios, espaciado, TOUCH_MIN } from '../lib/theme'
import { useTema } from '../lib/TemaContext'
import { formatearFechaCorta } from '../lib/fechas'
import { abrirWhatsApp, llamar, numeroParaLlamar } from '../lib/contacto'
import { MESES } from '../lib/calendario'

/**
 * Detalle de un deudor: lo que debe, lo abonado, el saldo y el historial de
 * abonos. Misma estructura que el detalle de un cliente. El deudor se vuelve a
 * leer al enfocar la pantalla, así que al volver de "Editar" ya se ve el cambio.
 */
export default function DetalleDeudorScreen({ route, navigation }) {
  const { colors, tipografia, sombras } = useTema()
  const styles = usarEstilos(colors, tipografia, sombras)
  const mostrarToast = useToast()
  const [deudor, setDeudor] = useState(route.params.deudor)
  const [abonos, setAbonos] = useState([])
  const [loading, setLoading] = useState(true)
  const [refrescando, setRefrescando] = useState(false)
  // { tipo: 'abono' | 'deudor', abono? }
  const [eliminar, setEliminar] = useState(null)
  const [menuAbono, setMenuAbono] = useState(null)

  useFocusEffect(
    useCallback(() => {
      cargar()
    }, [])
  )

  async function cargar({ esRefresco = false } = {}) {
    if (esRefresco) setRefrescando(true)
    const id = route.params.deudor.id
    const [rDeudor, rAbonos] = await Promise.all([
      supabase.from('deudores').select('*').eq('id', id).single(),
      supabase.from('abonos_deudor').select('*').eq('deudor_id', id).order('fecha_pago', { ascending: false }),
    ])
    if (rDeudor.data) setDeudor(rDeudor.data)
    if (rAbonos.error || !rAbonos.data) mostrarToast('No se pudieron cargar los abonos')
    else setAbonos(rAbonos.data)
    setLoading(false)
    setRefrescando(false)
  }

  useEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <View style={styles.headerAcciones}>
          <TouchableOpacity
            style={styles.headerBtn}
            onPress={() => navigation.navigate('FormularioDeudor', { deudor })}
            accessibilityRole="button"
            accessibilityLabel={`Editar ${deudor.nombre}`}
          >
            <Text style={styles.headerBtnTexto}>Editar</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.headerBtn}
            onPress={() => setEliminar({ tipo: 'deudor' })}
            accessibilityRole="button"
            accessibilityLabel={`Eliminar a ${deudor.nombre}`}
          >
            <Text style={[styles.headerBtnTexto, { color: colors.errorSobreOscuro }]}>Eliminar</Text>
          </TouchableOpacity>
        </View>
      ),
    })
  }, [navigation, deudor, styles, colors])

  async function confirmarEliminar() {
    const objetivo = eliminar
    setEliminar(null)
    if (objetivo.tipo === 'abono') {
      const { error } = await supabase.from('abonos_deudor').delete().eq('id', objetivo.abono.id)
      if (error) mostrarToast('No se pudo eliminar el abono')
      else cargar()
    } else {
      const { error } = await supabase.from('deudores').delete().eq('id', deudor.id)
      if (error) mostrarToast('No se pudo eliminar el deudor')
      else navigation.goBack()
    }
  }

  const total = parseFloat(deudor.monto_total) || 0
  const abonado = abonos.reduce((s, a) => s + parseFloat(a.monto || 0), 0)
  const saldo = total - abonado
  const pagado = !loading && abonado >= total
  const porcentaje = total > 0 ? Math.min((abonado / total) * 100, 100) : 100
  const puedeLlamar = !!numeroParaLlamar(deudor.telefono)

  // Abonos agrupados por mes ("Noviembre 2026"), con el total de cada mes.
  const abonosPorMes = useMemo(() => {
    const grupos = []
    for (const a of abonos) {
      const [anio, mes] = String(a.fecha_pago).split('-')
      const clave = `${anio}-${mes}`
      let grupo = grupos[grupos.length - 1]
      if (!grupo || grupo.clave !== clave) {
        grupo = { clave, titulo: `${MESES[Number(mes) - 1]} ${anio}`, total: 0, abonos: [] }
        grupos.push(grupo)
      }
      grupo.abonos.push(a)
      grupo.total += parseFloat(a.monto) || 0
    }
    return grupos
  }, [abonos])

  const mensajeEliminar = eliminar?.tipo === 'abono'
    ? `¿Eliminar el abono de Bs. ${formatMonto(eliminar.abono.monto)} del ${formatearFechaCorta(eliminar.abono.fecha_pago)}? Esta acción no se puede deshacer.`
    : `¿Eliminar a ${deudor.nombre}? También se eliminarán sus ${abonos.length} abono${abonos.length !== 1 ? 's' : ''}. Esta acción no se puede deshacer.`

  const accesos = puedeLlamar
    ? [
        { id: 'llamar', icono: 'call-outline', label: 'Llamar', onPress: () => llamar(deudor.telefono, mostrarToast) },
        { id: 'whatsapp', icono: 'logo-whatsapp', label: 'WhatsApp', onPress: () => abrirWhatsApp(deudor.telefono, mostrarToast) },
      ]
    : []

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingBottom: espaciado.lg }}
        refreshControl={
          <RefreshControl
            refreshing={refrescando}
            onRefresh={() => cargar({ esRefresco: true })}
            colors={[colors.doradoTexto]}
            tintColor={colors.doradoTexto}
          />
        }
      >
        <ConfirmModal
          visible={!!eliminar}
          titulo={eliminar?.tipo === 'abono' ? 'Eliminar abono' : 'Eliminar deudor'}
          mensaje={eliminar ? mensajeEliminar : ''}
          textoBoton="Sí, eliminar"
          onConfirmar={confirmarEliminar}
          onCancelar={() => setEliminar(null)}
        />

        <Card nivel={3} style={styles.infoCard}>
          <View style={styles.infoEncabezado}>
            <Text style={[styles.nombre, { flex: 1 }]}>{deudor.nombre}</Text>
            {!loading ? (
              <View style={[styles.badge, { backgroundColor: pagado ? colors.exitoFondo : colors.errorFondo }]}>
                <Text style={[styles.badgeTexto, { color: pagado ? colors.exitoTexto : colors.errorTexto }]}>
                  {pagado ? 'Pagado' : 'Debe'}
                </Text>
              </View>
            ) : null}
          </View>
          {deudor.telefono ? (
            <View style={styles.infoFila}>
              <Ionicons name="call-outline" size={14} color={colors.doradoTexto} />
              <Text style={styles.detalle}>{deudor.telefono}</Text>
            </View>
          ) : null}
          {deudor.descripcion ? (
            <View style={styles.infoFila}>
              <Ionicons name="briefcase-outline" size={14} color={colors.doradoTexto} />
              <Text style={styles.detalle}>{deudor.descripcion}</Text>
            </View>
          ) : null}
          <View style={styles.separador} />
          <View style={styles.filaMontos}>
            <View style={styles.montoBox}>
              <Text style={styles.montoLabel}>Debía</Text>
              <Text style={styles.montoValor}>Bs. {formatMonto(total)}</Text>
            </View>
            <View style={styles.montoDivider} />
            <View style={styles.montoBox}>
              <Text style={styles.montoLabel}>Abonado</Text>
              <Text style={[styles.montoValor, { color: colors.doradoTexto }]}>Bs. {formatMonto(abonado)}</Text>
            </View>
            <View style={styles.montoDivider} />
            <View style={styles.montoBox}>
              <Text style={styles.montoLabel}>Saldo</Text>
              <Text style={[styles.montoValor, { color: saldo > 0 ? colors.errorTexto : colors.exitoTexto }]}>
                {saldo > 0 ? `Bs. ${formatMonto(saldo)}` : 'Pagado'}
              </Text>
            </View>
          </View>
          <BarraProgreso porcentaje={porcentaje} alto={6} fondo={colors.superficieAlt} style={styles.barra} />
          <Text style={styles.barraTexto}>{Math.round(porcentaje)} % abonado</Text>
        </Card>

        {accesos.length > 0 ? (
          <View style={styles.accesos}>
            {accesos.map((a) => (
              <TouchableOpacity
                key={a.id}
                style={styles.acceso}
                onPress={a.onPress}
                accessibilityRole="button"
                accessibilityLabel={`${a.label} ${deudor.nombre}`}
              >
                <View style={styles.accesoCirculo}>
                  <Ionicons name={a.icono} size={20} color={colors.doradoTexto} />
                </View>
                <Text style={styles.accesoTexto}>{a.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}

        <View style={styles.seccion}>
          <SeccionTitulo>Abonos</SeccionTitulo>
          {loading ? (
            <Card nivel={1} padding={espaciado.md}>
              {[0, 1].map((i) => (
                <View key={i} style={{ gap: espaciado.sm - 2, marginBottom: i < 1 ? espaciado.md : 0 }}>
                  <Skeleton ancho="45%" alto={14} />
                  <Skeleton ancho="30%" alto={11} />
                </View>
              ))}
            </Card>
          ) : abonos.length === 0 ? (
            <EstadoVacio icono="receipt-outline" mensaje="Todavía no registró abonos" />
          ) : (
            <Card nivel={1} padding={0} style={{ overflow: 'visible' }}>
              {abonosPorMes.map((grupo) => (
                <View key={grupo.clave}>
                  <View style={styles.grupoTitulo}>
                    <Text style={styles.grupoTituloTexto}>{grupo.titulo}</Text>
                    <Text style={styles.grupoTituloTexto}>Bs. {formatMonto(grupo.total)}</Text>
                  </View>
                  {grupo.abonos.map((abono, i) => (
                    <View key={abono.id}>
                      {i > 0 ? <View style={styles.divisor} /> : null}
                      {/* Editar y eliminar, solo desde el menú ⋯. */}
                      <View style={styles.fila}>
                        <View style={styles.filaIcono}>
                          <Ionicons
                            name={abono.tipo_pago === 'QR' ? 'qr-code-outline' : 'cash-outline'}
                            size={18}
                            color={colors.doradoTexto}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.filaTitulo} numberOfLines={1}>{abono.notas || 'Abono'}</Text>
                          <Text style={styles.filaSub}>
                            {formatearFechaCorta(abono.fecha_pago)} · {abono.tipo_pago || 'Efectivo'}
                          </Text>
                        </View>
                        <Text style={styles.filaMonto}>Bs. {formatMonto(abono.monto)}</Text>
                        <Menu
                          visible={menuAbono === abono.id}
                          onDismiss={() => setMenuAbono(null)}
                          contentStyle={styles.menu}
                          anchor={
                            <TouchableOpacity
                              style={styles.masBtn}
                              onPress={() => setMenuAbono(abono.id)}
                              hitSlop={6}
                              accessibilityRole="button"
                              accessibilityLabel={`Más acciones para el abono de Bs. ${formatMonto(abono.monto)}`}
                            >
                              <Ionicons name="ellipsis-vertical" size={18} color={colors.textoSuave} />
                            </TouchableOpacity>
                          }
                        >
                          <Menu.Item
                            title="Editar"
                            leadingIcon="pencil-outline"
                            titleStyle={styles.menuItem}
                            onPress={() => {
                              setMenuAbono(null)
                              navigation.navigate('FormularioAbono', { abono, deudorNombre: deudor.nombre })
                            }}
                          />
                          <Menu.Item
                            title="Eliminar"
                            leadingIcon="trash-can-outline"
                            titleStyle={[styles.menuItem, { color: colors.errorTexto }]}
                            onPress={() => { setMenuAbono(null); setEliminar({ tipo: 'abono', abono }) }}
                          />
                        </Menu>
                      </View>
                    </View>
                  ))}
                </View>
              ))}
            </Card>
          )}
        </View>

      </ScrollView>

      <View style={styles.barraAccion}>
        <Boton
          label="Registrar abono"
          icono="add-circle-outline"
          variante="secundario"
          onPress={() => navigation.navigate('FormularioAbono', {
            deudorId: deudor.id,
            deudorNombre: deudor.nombre,
            saldoPendiente: saldo,
          })}
        />
      </View>
    </View>
  )
}

const usarEstilos = crearEstilos((colors, tipografia, sombras) => ({
  container: { flex: 1, backgroundColor: colors.fondo },
  headerAcciones: { flexDirection: 'row', marginRight: espaciado.sm },
  headerBtn: {
    minHeight: TOUCH_MIN,
    paddingHorizontal: espaciado.sm + 2,
    justifyContent: 'center',
  },
  headerBtnTexto: { ...tipografia.etiquetaFuerte, fontSize: 14, color: colors.dorado },
  infoCard: { margin: espaciado.md, marginBottom: espaciado.sm },
  infoEncabezado: { flexDirection: 'row', alignItems: 'flex-start', gap: espaciado.sm },
  nombre: { ...tipografia.titulo, marginBottom: espaciado.sm },
  badge: { paddingHorizontal: espaciado.sm + 1, paddingVertical: 3, borderRadius: 11, marginTop: 4 },
  badgeTexto: { fontSize: 12, fontWeight: '600' },
  infoFila: { flexDirection: 'row', alignItems: 'center', gap: espaciado.sm - 2, marginBottom: espaciado.xs },
  detalle: tipografia.detalle,
  separador: { height: 1, backgroundColor: colors.borde, marginVertical: espaciado.ms },
  filaMontos: { flexDirection: 'row', justifyContent: 'space-between' },
  montoBox: { alignItems: 'center', flex: 1 },
  montoDivider: { width: 1, backgroundColor: colors.borde },
  montoLabel: { ...tipografia.secundario, marginBottom: espaciado.xs, textAlign: 'center' },
  montoValor: { ...tipografia.montoPequeno, textAlign: 'center' },
  barra: { marginTop: espaciado.ms },
  barraTexto: { ...tipografia.secundario, marginTop: espaciado.xs, textAlign: 'right' },
  accesos: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: espaciado.xl,
    marginHorizontal: espaciado.md,
    marginBottom: espaciado.sm,
  },
  acceso: { alignItems: 'center', minWidth: 64, paddingVertical: espaciado.xs },
  accesoCirculo: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.superficie,
    borderWidth: 1,
    borderColor: colors.bordeSutil,
    marginBottom: espaciado.xs + 2,
    ...sombras.nivel1,
  },
  accesoTexto: { ...tipografia.secundario, color: colors.texto },
  seccion: { marginHorizontal: espaciado.md, marginBottom: espaciado.md },
  grupoTitulo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: espaciado.md,
    paddingTop: espaciado.ms,
    paddingBottom: espaciado.xs,
  },
  grupoTituloTexto: { ...tipografia.secundario, fontWeight: '600', fontVariant: ['tabular-nums'] },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.ms,
    paddingLeft: espaciado.md,
    paddingRight: espaciado.xs,
    minHeight: 60,
  },
  divisor: { height: StyleSheet.hairlineWidth, backgroundColor: colors.borde, marginLeft: 64 },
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
  barraAccion: {
    paddingHorizontal: espaciado.md,
    paddingTop: espaciado.sm,
    paddingBottom: espaciado.sm,
    backgroundColor: colors.fondo,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borde,
  },
}))
