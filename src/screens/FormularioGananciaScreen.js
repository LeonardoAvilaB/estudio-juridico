import { useEffect, useState } from 'react'
import { ScrollView, KeyboardAvoidingView, Platform } from 'react-native'
import { supabase, obtenerUsuario } from '../lib/supabase'
import { ConfirmModal, FormularioPago, SuccessModal } from '../components'
import { useToast } from '../components/ToastProvider'
import { crearEstilos, espaciado } from '../lib/theme'
import { useTema } from '../lib/TemaContext'
import useConfirmarSalida from '../lib/useConfirmarSalida'
import { vibrarExito } from '../lib/haptica'
import { parsearFechaDB } from '../lib/fechas'

/**
 * Registrar o editar una ganancia extra (si llega `ganancia` en los params, es
 * edición). Pide lo mismo que un pago, así que reutiliza FormularioPago con
 * otros rótulos.
 */
export default function FormularioGananciaScreen({ route, navigation }) {
  const { colors, tipografia, sombras } = useTema()
  const styles = usarEstilos(colors, tipografia, sombras)
  const ganancia = route.params?.ganancia
  const esEdicion = !!ganancia
  const mostrarToast = useToast()
  const [loading, setLoading] = useState(false)
  const [successModal, setSuccessModal] = useState(false)
  const [sucio, setSucio] = useState(false)
  const [guardado, setGuardado] = useState(false)
  const salida = useConfirmarSalida(navigation, sucio && !guardado)

  useEffect(() => {
    navigation.setOptions({ title: esEdicion ? 'Editar Ganancia' : 'Registrar Ganancia' })
  }, [navigation, esEdicion])

  async function guardar({ monto, fecha_pago, notas, tipo_pago }) {
    setLoading(true)
    const fila = { monto, fecha: fecha_pago, nota: notas.trim() || null, tipo_pago }
    let error
    if (esEdicion) {
      ({ error } = await supabase.from('ingresos_extra').update(fila).eq('id', ganancia.id))
    } else {
      const user = await obtenerUsuario()
      ;({ error } = await supabase.from('ingresos_extra').insert({ abogado_id: user.id, ...fila }))
    }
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
          titulo={esEdicion ? '¡Ganancia actualizada!' : '¡Ganancia registrada!'}
          mensaje={esEdicion
            ? 'La ganancia extra fue modificada correctamente.'
            : 'La ganancia extra fue registrada correctamente.'}
          onCerrar={() => {
            setSuccessModal(false)
            navigation.goBack()
          }}
        />

        <FormularioPago
          inicial={esEdicion
            ? { monto: ganancia.monto, notas: ganancia.nota, tipo_pago: ganancia.tipo_pago, fecha: parsearFechaDB(ganancia.fecha) }
            : {}}
          etiquetaFecha="Fecha"
          etiquetaNotas="Nota (de qué es el ingreso)"
          notasArriba
          mensajeMontoVacio="Ingresa el monto de la ganancia"
          textoBoton={esEdicion ? 'Guardar Cambios' : 'Registrar Ganancia'}
          loading={loading}
          onSucioChange={setSucio}
          onGuardar={guardar}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const usarEstilos = crearEstilos((colors) => ({
  container: { flex: 1, backgroundColor: colors.fondo },
  contenido: { padding: espaciado.lg, paddingBottom: espaciado.xxl + espaciado.xl },
}))
