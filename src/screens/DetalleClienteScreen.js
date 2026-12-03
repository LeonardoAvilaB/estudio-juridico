import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  View, Text, TouchableOpacity, ScrollView, Platform, RefreshControl, StyleSheet,
} from 'react-native'
import { useFocusEffect } from '@react-navigation/native'
import { supabase, obtenerUsuario } from '../lib/supabase'
import * as Print from 'expo-print'
import * as Sharing from 'expo-sharing'
import {
  BarraProgreso, Boton, Card, ConfirmModal, EstadoVacio, ModalBase, SeccionTitulo, Skeleton,
} from '../components'
import { useToast } from '../components/ToastProvider'
import { formatMonto, saldoCliente } from '../lib/utils'
import { crearEstilos, radios, espaciado, TOUCH_MIN } from '../lib/theme'
import { useTema } from '../lib/TemaContext'
import { formatearFechaCorta } from '../lib/fechas'
import { abrirWhatsApp, llamar, numeroParaLlamar } from '../lib/contacto'
import { MESES } from '../lib/calendario'
import { Ionicons } from '@expo/vector-icons'
import { Menu } from 'react-native-paper'

const TIPOS_PAGO = [
  { valor: 'Efectivo', icono: 'cash-outline' },
  { valor: 'QR', icono: 'qr-code-outline' },
]

export default function DetalleClienteScreen({ route, navigation }) {
  const { colors, tipografia, sombras } = useTema()
  const styles = usarEstilos(colors, tipografia, sombras)
  const { cliente } = route.params
  const mostrarToast = useToast()
  const [pagos, setPagos] = useState([])
  const [loading, setLoading] = useState(true)
  const [refrescando, setRefrescando] = useState(false)
  const [modal, setModal] = useState({ visible: false, tipo: null, id: null })
  const [modalPDF, setModalPDF] = useState(false)
  const [modalTipoPago, setModalTipoPago] = useState({ visible: false, pagoId: null, tipoActual: null })
  // Id del pago cuyo menú ⋯ está abierto.
  const [menuPago, setMenuPago] = useState(null)

  useFocusEffect(
    useCallback(() => {
      fetchPagos({ silencioso: true })
    }, [])
  )

  // silencioso: actualiza por detrás sin tapar con el esqueleto lo que ya se ve.
  async function fetchPagos({ esRefresco = false, silencioso = false } = {}) {
    if (esRefresco) setRefrescando(true)
    else if (!silencioso) setLoading(true)
    const user = await obtenerUsuario()
    const { data, error } = await supabase
      .from('pagos')
      .select('*, clientes!inner(abogado_id)')
      .eq('cliente_id', cliente.id)
      .eq('clientes.abogado_id', user.id)
      .order('fecha_pago', { ascending: false })
    if (error || !data) mostrarToast('No se pudieron cargar los pagos')
    else setPagos(data)
    setLoading(false)
    setRefrescando(false)
  }

  function confirmarEliminarPago(id) {
    setModal({ visible: true, tipo: 'pago', id })
  }

  function confirmarEliminarCliente() {
    setModal({ visible: true, tipo: 'cliente', id: cliente.id })
  }

  async function ejecutarEliminar() {
    setModal({ ...modal, visible: false })
    if (modal.tipo === 'pago') {
      const { error } = await supabase.from('pagos').delete().eq('id', modal.id)
      if (error) mostrarToast('No se pudo eliminar el pago')
      else fetchPagos({ silencioso: true })
    } else if (modal.tipo === 'cliente') {
      const { error } = await supabase.from('clientes').delete().eq('id', modal.id)
      if (error) mostrarToast('No se pudo eliminar el cliente')
      else navigation.goBack()
    }
  }

  async function cambiarTipoPago(nuevoTipo) {
    const { error } = await supabase
      .from('pagos')
      .update({ tipo_pago: nuevoTipo })
      .eq('id', modalTipoPago.pagoId)
    if (error) {
      mostrarToast('No se pudo cambiar el tipo de pago')
    } else {
      setModalTipoPago({ visible: false, pagoId: null, tipoActual: nuevoTipo })
      fetchPagos({ silencioso: true })
    }
  }

  async function exportarPDF(incluirNotas = true) {
    const totalPagado = pagos.reduce((sum, p) => sum + parseFloat(p.monto), 0)
    const { pendiente, sinCobrar } = saldoCliente(cliente, totalPagado)
    const cajaSaldo = sinCobrar > 0
      ? { fondo: '#7F8C8D', titulo: 'SIN COBRAR (CASO CERRADO)', valor: sinCobrar }
      : { fondo: pendiente > 0 ? '#C0392B' : '#1E7A45', titulo: 'SALDO PENDIENTE', valor: pendiente }

    const user = await obtenerUsuario()
    const [{ data: perfil }, { data: notasCliente }] = await Promise.all([
      supabase
        .from('profiles')
        .select('nombre, email, telefono')
        .eq('id', user.id)
        .single(),
      supabase
        .from('notas')
        .select('*, clientes!inner(abogado_id)')
        .eq('cliente_id', cliente.id)
        .eq('clientes.abogado_id', user.id)
        .order('created_at', { ascending: false }),
    ])

    const fechaHoy = new Date().toLocaleDateString('es-BO', {
      year: 'numeric', month: 'long', day: 'numeric'
    })

    const html = `
      <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: Arial, sans-serif; color: #333; margin: 0; padding: 0; }
            .pagina { min-height: 100vh; display: flex; flex-direction: column; }
            .contenido { flex: 1; padding: 32px; }
            table { width: 100%; border-collapse: collapse; }
            th, td { padding: 10px; border: 1px solid #eee; font-size: 12px; }
            thead tr { background: #1A1A1A; color: #C9A84C; }
            @media print {
              body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            }
          </style>
        </head>
        <body>
          <div style="background:#1A1A1A;padding:32px;text-align:center">
            <h1 style="color:#C9A84C;margin:0;font-size:24px;letter-spacing:2px">AVILA GUTIERREZ</h1>
            <p style="color:#E8C97A;margin:4px 0 0 0;letter-spacing:3px;font-size:13px">& ASOCIADOS</p>
          </div>
          <div style="background:#f0f0f0;padding:16px 32px;border-bottom:3px solid #C9A84C">
            <h2 style="margin:0;color:#1A1A1A;font-size:16px">REPORTE DE PAGOS</h2>
            <p style="margin:4px 0 0 0;color:#888;font-size:12px">Fecha de emisión: ${fechaHoy}</p>
          </div>
          <div style="padding:32px">
            <table style="margin-bottom:32px">
              <tr>
                <td style="width:50%;vertical-align:top;padding-right:16px;border:none">
                  <div style="background:#f9f9f9;border:1px solid #eee;border-left:4px solid #C9A84C;padding:16px;border-radius:4px">
                    <h3 style="margin:0 0 12px 0;color:#1A1A1A;font-size:13px;text-transform:uppercase">Abogado Responsable</h3>
                    <p style="margin:6px 0;font-size:13px"><strong>${perfil?.nombre || 'N/A'}</strong></p>
                    <p style="margin:6px 0;font-size:12px;color:#666">${perfil?.email || 'N/A'}</p>
                    <p style="margin:6px 0;font-size:12px;color:#666">${perfil?.telefono || 'N/A'}</p>
                  </div>
                </td>
                <td style="width:50%;vertical-align:top;padding-left:16px;border:none">
                  <div style="background:#f9f9f9;border:1px solid #eee;border-left:4px solid #C9A84C;padding:16px;border-radius:4px">
                    <h3 style="margin:0 0 12px 0;color:#1A1A1A;font-size:13px;text-transform:uppercase">Datos del Cliente</h3>
                    <p style="margin:6px 0;font-size:13px"><strong>${cliente.nombre}</strong></p>
                    <p style="margin:6px 0;font-size:12px;color:#666">${cliente.telefono || 'No registrado'}</p>
                    <p style="margin:6px 0;font-size:12px;color:#666">${cliente.descripcion_caso || 'Sin descripción'}</p>
                    <p style="margin:6px 0;font-size:12px">Estado: <span style="background:#1A1A1A;color:#C9A84C;padding:2px 8px;border-radius:12px;font-size:11px">${cliente.estado || 'Activo'}</span></p>
                  </div>
                </td>
              </tr>
            </table>

            <h3 style="color:#1A1A1A;margin:0 0 12px 0;font-size:14px;text-transform:uppercase;border-bottom:2px solid #C9A84C;padding-bottom:6px">Resumen Financiero</h3>
            <table style="margin-bottom:32px">
              <tr>
                <td style="background:#1A1A1A;color:#C9A84C;padding:16px;text-align:center;border-radius:8px 0 0 8px;border:none">
                  <div style="font-size:11px;opacity:0.8;margin-bottom:4px">TOTAL ACORDADO</div>
                  <div style="font-size:20px;font-weight:bold">Bs. ${parseFloat(cliente.monto_total).toLocaleString('es-BO')}</div>
                </td>
                <td style="background:#C9A84C;color:#1A1A1A;padding:16px;text-align:center;border:none">
                  <div style="font-size:11px;opacity:0.8;margin-bottom:4px">TOTAL PAGADO</div>
                  <div style="font-size:20px;font-weight:bold">Bs. ${totalPagado.toLocaleString('es-BO')}</div>
                </td>
                <td style="background:${cajaSaldo.fondo};color:#fff;padding:16px;text-align:center;border-radius:0 8px 8px 0;border:none">
                  <div style="font-size:11px;opacity:0.8;margin-bottom:4px">${cajaSaldo.titulo}</div>
                  <div style="font-size:20px;font-weight:bold">Bs. ${cajaSaldo.valor.toLocaleString('es-BO')}</div>
                </td>
              </tr>
            </table>

            <h3 style="color:#1A1A1A;margin:0 0 12px 0;font-size:14px;text-transform:uppercase;border-bottom:2px solid #C9A84C;padding-bottom:6px">Historial de Pagos</h3>
            ${pagos.length === 0 ? '<p style="color:#aaa;text-align:center;padding:24px">No hay pagos registrados</p>' : `
            <table style="margin-bottom:24px">
              <thead>
                <tr>
                  <th style="text-align:left">#</th>
                  <th style="text-align:left">Fecha</th>
                  <th style="text-align:left">Tipo</th>
                  <th style="text-align:right">Monto</th>
                  <th style="text-align:left">Notas</th>
                </tr>
              </thead>
              <tbody>
                ${pagos.map((p, i) => `
                  <tr style="background:${i % 2 === 0 ? '#f9f9f9' : '#fff'}">
                    <td>${i + 1}</td>
                    <td>${formatearFechaCorta(p.fecha_pago)}</td>
                    <td>${p.tipo_pago || 'Efectivo'}</td>
                    <td style="text-align:right;color:#C9A84C;font-weight:bold">Bs. ${parseFloat(p.monto).toLocaleString('es-BO')}</td>
                    <td style="color:#666">${p.notas || '-'}</td>
                  </tr>
                `).join('')}
              </tbody>
              <tfoot>
                <tr style="background:#1A1A1A">
                  <td colspan="3" style="color:#C9A84C;font-weight:bold">TOTAL</td>
                  <td style="color:#C9A84C;font-weight:bold;text-align:right">Bs. ${totalPagado.toLocaleString('es-BO')}</td>
                  <td></td>
                </tr>
              </tfoot>
            </table>`}

            ${incluirNotas ? `
            <h3 style="color:#1A1A1A;margin:24px 0 12px 0;font-size:14px;text-transform:uppercase;border-bottom:2px solid #C9A84C;padding-bottom:6px">Notas del Caso</h3>
            ${!notasCliente || notasCliente.length === 0
              ? '<p style="color:#aaa;text-align:center;padding:16px">No hay notas registradas</p>'
              : notasCliente.map((n, i) => `
                <div style="background:${i % 2 === 0 ? '#f9f9f9' : '#fff'};border-left:4px solid #C9A84C;padding:12px 16px;margin-bottom:8px">
                  <p style="margin:0 0 4px 0;font-size:11px;color:#888">
                    ${new Date(n.created_at).toLocaleDateString('es-BO', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </p>
                  <p style="margin:0;font-size:13px;color:#333;line-height:1.6">${n.contenido}</p>
                </div>
              `).join('')}
            ` : ''}
          </div>

          <div style="padding:16px 32px;text-align:center;border-top:2px solid #C9A84C;font-size:11px;color:#aaa;background:#1A1A1A">
            <p style="margin:0;color:#C9A84C;">© ${new Date().getFullYear()} Avila Gutierrez & Asociados — Documento generado el ${fechaHoy}</p>
          </div>
        </body>
      </html>
    `

    try {
      if (Platform.OS === 'web') {
        const { default: html2canvas } = await import('html2canvas')
        const { default: jsPDF } = await import('jspdf')
        const contenedor = document.createElement('div')
        contenedor.innerHTML = html
        contenedor.style.position = 'absolute'
        contenedor.style.left = '-9999px'
        contenedor.style.width = '800px'
        document.body.appendChild(contenedor)
        const canvas = await html2canvas(contenedor, { scale: 2, useCORS: true, backgroundColor: '#ffffff' })
        document.body.removeChild(contenedor)
        const imgData = canvas.toDataURL('image/png')
        const pdf = new jsPDF('p', 'mm', 'a4')
        const pdfWidth = pdf.internal.pageSize.getWidth()
        const pdfHeight = (canvas.height * pdfWidth) / canvas.width
        pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight)
        pdf.save(`reporte-${cliente.nombre.replace(/ /g, '-')}.pdf`)
      } else {
        const { uri } = await Print.printToFileAsync({ html })
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf' })
      }
    } catch {
      mostrarToast('No se pudo generar el PDF')
    }
  }

  useEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <View style={styles.headerAcciones}>
          <TouchableOpacity
            style={styles.headerBtn}
            onPress={() => navigation.navigate('EditarCliente', { cliente })}
            accessibilityRole="button"
            accessibilityLabel={`Editar ${cliente.nombre}`}
          >
            <Text style={styles.headerBtnTexto}>Editar</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.headerBtn}
            onPress={confirmarEliminarCliente}
            accessibilityRole="button"
            accessibilityLabel={`Eliminar a ${cliente.nombre}`}
          >
            <Text style={[styles.headerBtnTexto, { color: colors.errorSobreOscuro }]}>Eliminar</Text>
          </TouchableOpacity>
        </View>
      ),
    })
  }, [navigation, cliente, colors])

  const puedeLlamar = !!numeroParaLlamar(cliente.telefono)
  const montoTotal = parseFloat(cliente.monto_total) || 0
  const totalPagado = pagos.reduce((sum, p) => sum + parseFloat(p.monto), 0)
  // Resto real, para avisar si un pago nuevo lo supera.
  const restoAcordado = parseFloat(cliente.monto_total) - totalPagado
  // Lo que se muestra como deuda: un caso cerrado ya no debe nada.
  const { pendiente, sinCobrar } = saldoCliente(cliente, totalPagado)

  // La confirmación dice qué se borra, para no eliminar el pago equivocado.
  const pagoAEliminar = modal.tipo === 'pago' ? pagos.find((p) => p.id === modal.id) : null
  const mensajeEliminar = modal.tipo === 'pago'
    ? pagoAEliminar
      ? `¿Eliminar el pago de Bs. ${formatMonto(pagoAEliminar.monto)} del ${formatearFechaCorta(pagoAEliminar.fecha_pago)}? Esta acción no se puede deshacer.`
      : '¿Eliminar este pago? Esta acción no se puede deshacer.'
    : `¿Eliminar a ${cliente.nombre}? También se eliminarán sus ${pagos.length} pago${pagos.length !== 1 ? 's' : ''} y sus notas. Esta acción no se puede deshacer.`
  const porcentajePagado = montoTotal > 0 ? Math.min((totalPagado / montoTotal) * 100, 100) : 0

  // Pagos agrupados por mes ("Noviembre 2026"), con el total de cada mes.
  const pagosPorMes = useMemo(() => {
    const grupos = []
    for (const pago of pagos) {
      const [anio, mes] = String(pago.fecha_pago).split('-')
      const clave = `${anio}-${mes}`
      let grupo = grupos[grupos.length - 1]
      if (!grupo || grupo.clave !== clave) {
        grupo = { clave, titulo: `${MESES[Number(mes) - 1]} ${anio}`, total: 0, pagos: [] }
        grupos.push(grupo)
      }
      grupo.pagos.push(pago)
      grupo.total += parseFloat(pago.monto) || 0
    }
    return grupos
  }, [pagos])

  const accesos = [
    puedeLlamar && { id: 'llamar', icono: 'call-outline', label: 'Llamar', onPress: () => llamar(cliente.telefono, mostrarToast) },
    puedeLlamar && { id: 'whatsapp', icono: 'logo-whatsapp', label: 'WhatsApp', onPress: () => abrirWhatsApp(cliente.telefono, mostrarToast) },
    { id: 'notas', icono: 'document-text-outline', label: 'Notas', onPress: () => navigation.navigate('NotasCliente', { cliente }) },
    { id: 'pdf', icono: 'download-outline', label: 'PDF', onPress: () => setModalPDF(true) },
  ].filter(Boolean)

  return (
    <View style={styles.container}>
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingBottom: espaciado.lg }}
      refreshControl={
        <RefreshControl
          refreshing={refrescando}
          onRefresh={() => fetchPagos({ esRefresco: true })}
          colors={[colors.doradoTexto]}
          tintColor={colors.doradoTexto}
        />
      }
    >
      <ConfirmModal
        visible={modal.visible}
        titulo={modal.tipo === 'pago' ? 'Eliminar pago' : 'Eliminar cliente'}
        mensaje={mensajeEliminar}
        textoBoton="Sí, eliminar"
        onConfirmar={ejecutarEliminar}
        onCancelar={() => setModal({ ...modal, visible: false })}
      />
      <ConfirmModal
        visible={modalPDF}
        titulo="Exportar PDF"
        mensaje="¿Deseas incluir las notas del caso en el reporte?"
        textoBoton="Sí"
        textoCancelar="No"
        colorBoton={colors.oscuro}
        onConfirmar={() => { setModalPDF(false); exportarPDF(true) }}
        onCancelar={() => { setModalPDF(false); exportarPDF(false) }}
      />

      {/* Modal tipo de pago */}
      <ModalBase
        visible={modalTipoPago.visible}
        onCerrar={() => setModalTipoPago({ visible: false, pagoId: null, tipoActual: null })}
      >
        <Text style={styles.modalTitulo}>Cambiar tipo de pago</Text>
        <View style={styles.tipoFila}>
          {TIPOS_PAGO.map(({ valor, icono }) => (
            <Boton
              key={valor}
              label={valor}
              icono={icono}
              variante={modalTipoPago.tipoActual === valor ? 'primario' : 'neutro'}
              onPress={() => cambiarTipoPago(valor)}
              style={{ flex: 1 }}
            />
          ))}
        </View>
        <Boton
          label="Cancelar"
          variante="neutro"
          compacto
          style={{ backgroundColor: 'transparent' }}
          onPress={() => setModalTipoPago({ visible: false, pagoId: null, tipoActual: null })}
        />
      </ModalBase>

      {/* Info del cliente */}
      <Card nivel={3} style={styles.infoCard}>
        <Text style={styles.nombre}>{cliente.nombre}</Text>
        {cliente.telefono ? (
          <View style={styles.infoFila}>
            <Ionicons name="call-outline" size={14} color={colors.doradoTexto} />
            <Text style={styles.detalle}>{cliente.telefono}</Text>
          </View>
        ) : null}
        {cliente.descripcion_caso ? (
          <View style={styles.infoFila}>
            <Ionicons name="document-text-outline" size={14} color={colors.doradoTexto} />
            <Text style={styles.detalle}>{cliente.descripcion_caso}</Text>
          </View>
        ) : null}
        <View style={styles.separador} />
        {/* Mismas palabras que el PDF: Acordado, Pagado, Saldo. Antes decía
            "Total cobrado" para lo acordado, y el Resumen usa "Cobrado" para lo
            pagado. */}
        <View style={styles.filaMontos}>
          <View style={styles.montoBox}>
            <Text style={styles.montoLabel}>Acordado</Text>
            <Text style={styles.montoValor}>Bs. {formatMonto(montoTotal)}</Text>
          </View>
          <View style={styles.montoDivider} />
          <View style={styles.montoBox}>
            <Text style={styles.montoLabel}>Pagado</Text>
            <Text style={[styles.montoValor, { color: colors.doradoTexto }]}>Bs. {formatMonto(totalPagado)}</Text>
          </View>
          <View style={styles.montoDivider} />
          <View style={styles.montoBox}>
            <Text style={styles.montoLabel}>{sinCobrar > 0 ? 'Sin cobrar' : 'Saldo'}</Text>
            <Text
              style={[
                styles.montoValor,
                { color: sinCobrar > 0 ? colors.grisTexto : pendiente > 0 ? colors.errorTexto : colors.exitoTexto },
              ]}
            >
              {sinCobrar > 0
                ? `Bs. ${formatMonto(sinCobrar)}`
                : pendiente > 0 ? `Bs. ${formatMonto(pendiente)}` : 'Pagado'}
            </Text>
          </View>
        </View>
        <BarraProgreso porcentaje={porcentajePagado} alto={6} fondo={colors.superficieAlt} style={styles.barra} />
        <Text style={styles.barraTexto}>{Math.round(porcentajePagado)} % pagado</Text>
      </Card>

      {/* Accesos: como la ficha de contacto del teléfono */}
      <View style={styles.accesos}>
        {accesos.map((a) => (
          <TouchableOpacity
            key={a.id}
            style={styles.acceso}
            onPress={a.onPress}
            accessibilityRole="button"
            accessibilityLabel={a.id === 'pdf' ? 'Exportar PDF' : `${a.label} ${cliente.nombre}`}
          >
            <View style={styles.accesoCirculo}>
              <Ionicons name={a.icono} size={20} color={colors.doradoTexto} />
            </View>
            <Text style={styles.accesoTexto}>{a.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Historial de pagos: una sola superficie, agrupada por mes. Tocar la
          fila edita; cambiar el tipo y eliminar quedan en el menú ⋯, lejos de
          la acción frecuente. */}
      <View style={styles.seccion}>
        <SeccionTitulo>Pagos</SeccionTitulo>
        {loading ? (
          <Card nivel={1} padding={espaciado.md}>
            {[0, 1, 2].map((i) => (
              <View key={i} style={{ gap: espaciado.sm - 2, marginBottom: i < 2 ? espaciado.md : 0 }}>
                <Skeleton ancho="45%" alto={14} />
                <Skeleton ancho="30%" alto={11} />
              </View>
            ))}
          </Card>
        ) : pagos.length === 0 ? (
          <EstadoVacio icono="receipt-outline" mensaje="No hay pagos registrados" />
        ) : (
          <Card nivel={1} padding={0} style={styles.grupo}>
            {pagosPorMes.map((grupo) => (
              <View key={grupo.clave}>
                <View style={styles.grupoTitulo}>
                  <Text style={styles.grupoTituloTexto}>{grupo.titulo}</Text>
                  <Text style={styles.grupoTituloTexto}>Bs. {formatMonto(grupo.total)}</Text>
                </View>
                {grupo.pagos.map((pago, i) => (
                  <View key={pago.id}>
                  {i > 0 ? <View style={styles.divisor} /> : null}
                  {/* La fila no se toca: editar y eliminar están solo en el menú ⋯,
                      para no abrir un pago por accidente al hacer scroll. */}
                  <View style={styles.fila}>
                    <View style={styles.filaIcono}>
                      <Ionicons
                        name={pago.tipo_pago === 'QR' ? 'qr-code-outline' : 'cash-outline'}
                        size={18}
                        color={colors.doradoTexto}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.filaTitulo} numberOfLines={1}>{pago.notas || 'Pago'}</Text>
                      <Text style={styles.filaSub}>
                        {formatearFechaCorta(pago.fecha_pago)} · {pago.tipo_pago || 'Efectivo'}
                      </Text>
                    </View>
                    <Text style={styles.filaMonto}>Bs. {formatMonto(pago.monto)}</Text>
                    <Menu
                      visible={menuPago === pago.id}
                      onDismiss={() => setMenuPago(null)}
                      contentStyle={styles.menu}
                      anchor={
                        <TouchableOpacity
                          style={styles.masBtn}
                          onPress={() => setMenuPago(pago.id)}
                          hitSlop={6}
                          accessibilityRole="button"
                          accessibilityLabel={`Más acciones para el pago de Bs. ${formatMonto(pago.monto)}`}
                        >
                          <Ionicons name="ellipsis-vertical" size={18} color={colors.textoSuave} />
                        </TouchableOpacity>
                      }
                    >
                      <Menu.Item
                        title="Editar"
                        leadingIcon="pencil-outline"
                        titleStyle={styles.menuItem}
                        onPress={() => { setMenuPago(null); navigation.navigate('EditarPago', { pago }) }}
                      />
                      <Menu.Item
                        title="Cambiar tipo de pago"
                        leadingIcon="swap-horizontal"
                        titleStyle={styles.menuItem}
                        onPress={() => {
                          setMenuPago(null)
                          setModalTipoPago({ visible: true, pagoId: pago.id, tipoActual: pago.tipo_pago || 'Efectivo' })
                        }}
                      />
                      <Menu.Item
                        title="Eliminar"
                        leadingIcon="trash-can-outline"
                        titleStyle={[styles.menuItem, { color: colors.errorTexto }]}
                        onPress={() => { setMenuPago(null); confirmarEliminarPago(pago.id) }}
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

    {/* Acción principal fija abajo y en dorado: siempre a la vista, aunque
        el cliente tenga muchos pagos. */}
    <View style={styles.barraAccion}>
      <Boton
        label="Registrar pago"
        icono="add-circle-outline"
        variante="secundario"
        onPress={() => navigation.navigate('NuevoPago', {
          clienteId: cliente.id,
          clienteNombre: cliente.nombre,
          saldoPendiente: restoAcordado,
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
  nombre: { ...tipografia.titulo, marginBottom: espaciado.sm },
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
    justifyContent: 'space-around',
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
  grupo: { overflow: 'visible' },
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
  // Divisor con sangría: arranca después del ícono, como en las listas del sistema.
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
  modalTitulo: { ...tipografia.tituloModal, marginBottom: espaciado.md },
  tipoFila: { flexDirection: 'row', gap: espaciado.ms, marginBottom: espaciado.md },
}))