import { useState } from 'react'
import { ScrollView, KeyboardAvoidingView, Platform, Text } from 'react-native'
import { supabase } from '../lib/supabase'
import { Card, ConfirmModal, FormularioPago, SuccessModal } from '../components'
import { useToast } from '../components/ToastProvider'
import { crearEstilos, espaciado } from '../lib/theme'
import { useTema } from '../lib/TemaContext'
import useConfirmarSalida from '../lib/useConfirmarSalida'
import { vibrarExito } from '../lib/haptica'

export default function NuevoPagoScreen({ route, navigation }) {
  const { colors, tipografia, sombras } = useTema()
  const styles = usarEstilos(colors, tipografia, sombras)
  const { clienteId, clienteNombre, saldoPendiente } = route.params
  const mostrarToast = useToast()
  const [loading, setLoading] = useState(false)
  const [successModal, setSuccessModal] = useState(false)
  const [sucio, setSucio] = useState(false)
  const [guardado, setGuardado] = useState(false)
  const salida = useConfirmarSalida(navigation, sucio && !guardado)

  async function guardarPago(valores) {
    setLoading(true)
    const { error } = await supabase.from('pagos').insert({
      cliente_id: clienteId,
      ...valores,
    })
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
          titulo="¡Pago registrado!"
          mensaje="El pago fue registrado correctamente."
          onCerrar={() => {
            setSuccessModal(false)
            navigation.goBack()
          }}
        />

        {/* Confirma a quién se le registra el pago antes de llenar el formulario. */}
        {clienteNombre ? (
          <Card style={styles.clienteCard} accessibilityLabel={`Pago de ${clienteNombre}`}>
            <Text style={styles.clienteEtiqueta}>PAGO DE</Text>
            <Text style={styles.clienteNombre} numberOfLines={2}>{clienteNombre}</Text>
          </Card>
        ) : null}

        <FormularioPago
          saldoPendiente={saldoPendiente}
          textoBoton="Registrar Pago"
          loading={loading}
          onSucioChange={setSucio}
          onGuardar={guardarPago}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const usarEstilos = crearEstilos((colors, tipografia) => ({
  container: { flex: 1, backgroundColor: colors.fondo },
  clienteCard: { marginBottom: espaciado.lg },
  clienteEtiqueta: {
    ...tipografia.micro,
    fontWeight: '600',
    letterSpacing: 1.2,
    color: colors.doradoTexto,
    marginBottom: espaciado.xs,
  },
  clienteNombre: { ...tipografia.titulo },
  // El espacio extra abajo deja el botón de guardar alcanzable con el teclado abierto.
  contenido: { padding: espaciado.lg, paddingBottom: espaciado.xxl + espaciado.xl },
}))
