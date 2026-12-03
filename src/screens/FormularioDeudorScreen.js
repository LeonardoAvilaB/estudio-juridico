import { useEffect, useState } from 'react'
import { ScrollView, KeyboardAvoidingView, Platform } from 'react-native'
import { supabase, obtenerUsuario } from '../lib/supabase'
import { ConfirmModal, FormularioCliente, SuccessModal } from '../components'
import { useToast } from '../components/ToastProvider'
import { crearEstilos, espaciado } from '../lib/theme'
import { useTema } from '../lib/TemaContext'
import useConfirmarSalida from '../lib/useConfirmarSalida'
import { vibrarExito } from '../lib/haptica'

/**
 * Registrar o editar un deudor (si llega `deudor` en los params, es edición).
 * Usa el mismo formulario que un cliente, sin el selector de estado: el de un
 * deudor sale solo del saldo. Los deudores no cuentan para el límite del plan.
 */
export default function FormularioDeudorScreen({ route, navigation }) {
  const { colors, tipografia, sombras } = useTema()
  const styles = usarEstilos(colors, tipografia, sombras)
  const deudor = route.params?.deudor
  const esEdicion = !!deudor
  const mostrarToast = useToast()
  const [loading, setLoading] = useState(false)
  const [successModal, setSuccessModal] = useState(false)
  const [sucio, setSucio] = useState(false)
  const [guardado, setGuardado] = useState(false)
  const salida = useConfirmarSalida(navigation, sucio && !guardado)

  useEffect(() => {
    navigation.setOptions({ title: esEdicion ? 'Editar Deudor' : 'Nuevo Deudor' })
  }, [navigation, esEdicion])

  async function guardar({ nombre, telefono, descripcion_caso, monto_total }) {
    setLoading(true)
    const fila = {
      nombre: nombre.trim(),
      telefono: telefono.trim() || null,
      descripcion: descripcion_caso.trim() || null,
      monto_total,
    }
    let error
    if (esEdicion) {
      ({ error } = await supabase.from('deudores').update(fila).eq('id', deudor.id))
    } else {
      const user = await obtenerUsuario()
      ;({ error } = await supabase.from('deudores').insert({ abogado_id: user.id, ...fila }))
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
          titulo={esEdicion ? '¡Deudor actualizado!' : '¡Deudor registrado!'}
          mensaje={esEdicion
            ? 'Los datos del deudor fueron modificados correctamente.'
            : 'El deudor fue agregado correctamente.'}
          onCerrar={() => {
            setSuccessModal(false)
            navigation.goBack()
          }}
        />

        <FormularioCliente
          inicial={esEdicion
            ? { nombre: deudor.nombre, telefono: deudor.telefono, descripcion_caso: deudor.descripcion, monto_total: deudor.monto_total }
            : {}}
          conEstado={false}
          etiquetas={{
            nombre: 'Nombre del abogado o persona *',
            caso: 'Trabajo realizado',
            monto: 'Monto que debe (Bs.) *',
            faltaNombre: 'Ingresa el nombre del deudor',
            faltaMonto: 'Ingresa el monto que debe',
          }}
          textoBoton={esEdicion ? 'Guardar Cambios' : 'Registrar Deudor'}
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
