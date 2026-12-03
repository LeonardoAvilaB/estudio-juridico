import { useEffect, useState } from 'react'
import { ScrollView, KeyboardAvoidingView, Platform, Text } from 'react-native'
import { supabase } from '../lib/supabase'
import { Card, ConfirmModal, FormularioPago, SuccessModal } from '../components'
import { useToast } from '../components/ToastProvider'
import { crearEstilos, espaciado } from '../lib/theme'
import { useTema } from '../lib/TemaContext'
import useConfirmarSalida from '../lib/useConfirmarSalida'
import { vibrarExito } from '../lib/haptica'
import { parsearFechaDB } from '../lib/fechas'

/**
 * Registrar o editar un abono de un deudor (si llega `abono`, es edición).
 * Mismo formulario que un pago de cliente, con el aviso de saldo superado.
 */
export default function FormularioAbonoScreen({ route, navigation }) {
  const { colors, tipografia, sombras } = useTema()
  const styles = usarEstilos(colors, tipografia, sombras)
  const { deudorId, deudorNombre, saldoPendiente, abono } = route.params
  const esEdicion = !!abono
  const mostrarToast = useToast()
  const [loading, setLoading] = useState(false)
  const [successModal, setSuccessModal] = useState(false)
  const [sucio, setSucio] = useState(false)
  const [guardado, setGuardado] = useState(false)
  const salida = useConfirmarSalida(navigation, sucio && !guardado)

  useEffect(() => {
    navigation.setOptions({ title: esEdicion ? 'Editar Abono' : 'Registrar Abono' })
  }, [navigation, esEdicion])

  async function guardar(valores) {
    setLoading(true)
    const fila = { ...valores, notas: valores.notas.trim() || null }
    const { error } = esEdicion
      ? await supabase.from('abonos_deudor').update(fila).eq('id', abono.id)
      : await supabase.from('abonos_deudor').insert({ deudor_id: deudorId, ...fila })
    setLoading(false)
    if (error) mostrarToast(error.message)
    else {
      vibrarExito()
      setGuardado(true)
      setSuccessModal(true)
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.contenido}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <ConfirmModal
          visible={salida.visible}
          titulo="Descartar cambios"
          mensaje="Tenés cambios sin guardar. ¿Querés salir y perderlos?"
          textoBoton="Sí, salir"
          textoCancelar="Seguir editando"
          onConfirmar={salida.confirmar}
          onCancelar={salida.cancelar}
        />

        <SuccessModal
          visible={successModal}
          titulo={esEdicion ? '¡Abono actualizado!' : '¡Abono registrado!'}
          mensaje={esEdicion ? 'El abono fue modificado correctamente.' : 'El abono fue registrado correctamente.'}
          onCerrar={() => {
            setSuccessModal(false)
            navigation.goBack()
          }}
        />

        {deudorNombre ? (
          <Card style={styles.deudorCard} accessibilityLabel={`Abono de ${deudorNombre}`}>
            <Text style={styles.deudorEtiqueta}>ABONO DE</Text>
            <Text style={styles.deudorNombre} numberOfLines={2}>{deudorNombre}</Text>
          </Card>
        ) : null}

        <FormularioPago
          inicial={esEdicion ? { ...abono, fecha: parsearFechaDB(abono.fecha_pago) } : {}}
          saldoPendiente={saldoPendiente}
          etiquetaFecha="Fecha del abono"
          mensajeMontoVacio="Ingresa el monto del abono"
          textoBoton={esEdicion ? 'Guardar Cambios' : 'Registrar Abono'}
          loading={loading}
          onSucioChange={setSucio}
          onGuardar={guardar}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const usarEstilos = crearEstilos((colors, tipografia) => ({
  container: { flex: 1, backgroundColor: colors.fondo },
  deudorCard: { marginBottom: espaciado.lg },
  deudorEtiqueta: {
    ...tipografia.micro,
    fontWeight: '600',
    letterSpacing: 1.2,
    color: colors.doradoTexto,
    marginBottom: espaciado.xs,
  },
  deudorNombre: { ...tipografia.titulo },
  contenido: { padding: espaciado.lg, paddingBottom: espaciado.xxl + espaciado.xl },
}))
