import { useEffect, useState } from 'react'
import {
  View, Text, TouchableOpacity, FlatList, RefreshControl, KeyboardAvoidingView, Platform,
} from 'react-native'
import { supabase, obtenerUsuario } from '../lib/supabase'
import {
  CampoTexto, ConfirmModal, EstadoVacio, SeccionTitulo, SkeletonLista,
} from '../components'
import { Menu } from 'react-native-paper'
import { useToast } from '../components/ToastProvider'
import { crearEstilos, radios, espaciado, TOUCH_MIN } from '../lib/theme'
import { useTema } from '../lib/TemaContext'
import { Ionicons } from '@expo/vector-icons'

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

// Columna de la fecha en la línea de tiempo: "1 dic" arriba y "15:20" abajo.
// El año solo aparece si no es el actual.
function partesFecha(iso) {
  const f = new Date(iso)
  const anio = f.getFullYear() !== new Date().getFullYear() ? ` ${f.getFullYear()}` : ''
  const hora = `${String(f.getHours()).padStart(2, '0')}:${String(f.getMinutes()).padStart(2, '0')}`
  return { dia: `${f.getDate()} ${MESES_CORTOS[f.getMonth()]}${anio}`, hora }
}

function InputNota({ value, onChange, onAgregar, guardando }) {
  const { colors, tipografia, sombras } = useTema()
  const styles = usarEstilos(colors, tipografia, sombras)
  return (
    <View style={styles.inputContainer}>
      <CampoTexto
        label="Escribe una nueva nota..."
        value={value}
        onChangeText={onChange}
        multilinea
        blurOnSubmit={false}
        estiloContenedor={styles.textarea}
      />
      <TouchableOpacity
        style={styles.agregarBtn}
        onPress={onAgregar}
        disabled={guardando}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel="Agregar nota"
      >
        <Ionicons name="add" size={22} color={colors.sobreDorado} />
      </TouchableOpacity>
    </View>
  )
}

export default function NotasClienteScreen({ route }) {
  const { colors, tipografia, sombras } = useTema()
  const styles = usarEstilos(colors, tipografia, sombras)
  const { cliente } = route.params
  const mostrarToast = useToast()
  const [notas, setNotas] = useState([])
  const [nuevaNota, setNuevaNota] = useState('')
  const [loading, setLoading] = useState(true)
  const [refrescando, setRefrescando] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [modal, setModal] = useState({ visible: false, id: null })
  const [menuNota, setMenuNota] = useState(null)

  useEffect(() => {
    fetchNotas()
  }, [])

  async function fetchNotas({ esRefresco = false } = {}) {
    if (esRefresco) setRefrescando(true)
    else setLoading(true)
    const user = await obtenerUsuario()
    const { data, error } = await supabase
      .from('notas')
      .select('*, clientes!inner(abogado_id)')
      .eq('cliente_id', cliente.id)
      .eq('clientes.abogado_id', user.id)
      .order('created_at', { ascending: false })
    if (error || !data) mostrarToast('No se pudieron cargar las notas')
    else setNotas(data)
    setLoading(false)
    setRefrescando(false)
  }

  async function agregarNota() {
    if (!nuevaNota.trim()) return
    setGuardando(true)
    const { error } = await supabase.from('notas').insert({
      cliente_id: cliente.id,
      contenido: nuevaNota.trim(),
    })
    setGuardando(false)
    if (error) mostrarToast('No se pudo guardar la nota')
    else {
      setNuevaNota('')
      fetchNotas()
    }
  }

  async function ejecutarEliminar() {
    setModal({ ...modal, visible: false })
    const { error } = await supabase.from('notas').delete().eq('id', modal.id)
    if (error) mostrarToast('No se pudo eliminar la nota')
    else fetchNotas()
  }

  function formatearFecha(fecha) {
    return new Date(fecha).toLocaleDateString('es-BO', {
      year: 'numeric', month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit'
    })
  }

  // La confirmación cita el comienzo de la nota, para no borrar la equivocada.
  const notaAEliminar = notas.find((n) => n.id === modal.id)
  const extracto = notaAEliminar?.contenido?.trim() || ''
  const cita = extracto.length > 60 ? `${extracto.slice(0, 60).trimEnd()}…` : extracto
  const mensajeEliminar = cita
    ? `¿Eliminar la nota "${cita}"? Esta acción no se puede deshacer.`
    : '¿Eliminar esta nota? Esta acción no se puede deshacer.'

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ConfirmModal
        visible={modal.visible}
        titulo="Eliminar nota"
        mensaje={mensajeEliminar}
        textoBoton="Sí, eliminar"
        onConfirmar={ejecutarEliminar}
        onCancelar={() => setModal({ ...modal, visible: false })}
      />

      {/* Header del cliente */}
      <View style={styles.header}>
        <View style={styles.headerLinea} />
        <View>
          <Text style={styles.clienteNombre}>{cliente.nombre}</Text>
          <Text style={styles.clienteSubtitulo}>Notas internas del caso</Text>
        </View>
      </View>

      <InputNota
        value={nuevaNota}
        onChange={setNuevaNota}
        onAgregar={agregarNota}
        guardando={guardando}
      />

      <SeccionTitulo icono="time-outline" contador={notas.length} style={styles.historialHeader}>
        Historial de notas
      </SeccionTitulo>

      <FlatList
        data={notas}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: espaciado.md, paddingBottom: espaciado.lg }}
        refreshControl={
          <RefreshControl
            refreshing={refrescando}
            onRefresh={() => fetchNotas({ esRefresco: true })}
            colors={[colors.doradoTexto]}
            tintColor={colors.doradoTexto}
          />
        }
        ListEmptyComponent={
          loading ? (
            <SkeletonLista cantidad={3} conMontos={false} />
          ) : (
            <EstadoVacio icono="document-text-outline" mensaje="No hay notas registradas" />
          )
        }
        // Línea de tiempo: el expediente se lee como una secuencia. Borrar queda
        // en el menú ⋯ de cada nota, no como botón rojo siempre visible.
        renderItem={({ item, index }) => {
          const { dia, hora } = partesFecha(item.created_at)
          const ultima = index === notas.length - 1
          return (
            <View style={styles.tl} accessible accessibilityLabel={`${formatearFecha(item.created_at)}. ${item.contenido}`}>
              <View style={styles.tlFecha}>
                <Text style={styles.tlDia}>{dia}</Text>
                <Text style={styles.tlHora}>{hora}</Text>
              </View>
              <View style={styles.tlEje}>
                <View style={styles.tlPunto} />
                {!ultima ? <View style={styles.tlLinea} /> : null}
              </View>
              <View style={styles.tlCuerpo}>
                <Text style={styles.notaTexto}>{item.contenido}</Text>
              </View>
              <Menu
                visible={menuNota === item.id}
                onDismiss={() => setMenuNota(null)}
                contentStyle={styles.menu}
                anchor={
                  <TouchableOpacity
                    style={styles.masBtn}
                    onPress={() => setMenuNota(item.id)}
                    accessibilityRole="button"
                    accessibilityLabel="Más acciones para esta nota"
                  >
                    <Ionicons name="ellipsis-vertical" size={18} color={colors.textoSuave} />
                  </TouchableOpacity>
                }
              >
                <Menu.Item
                  title="Eliminar nota"
                  leadingIcon="trash-can-outline"
                  titleStyle={[styles.menuItem, { color: colors.errorTexto }]}
                  onPress={() => { setMenuNota(null); setModal({ visible: true, id: item.id }) }}
                />
              </Menu>
            </View>
          )
        }}
      />
    </KeyboardAvoidingView>
  )
}

const usarEstilos = crearEstilos((colors, tipografia, sombras) => ({
  container: { flex: 1, backgroundColor: colors.fondo },
  header: {
    backgroundColor: colors.oscuro,
    padding: espaciado.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.ms,
  },
  headerLinea: {
    width: 4,
    height: 40,
    backgroundColor: colors.dorado,
    borderRadius: radios.xs,
  },
  clienteNombre: { ...tipografia.subtitulo, color: colors.sobreOscuro },
  clienteSubtitulo: { ...tipografia.secundario, color: colors.doradoClaro, marginTop: 2 },
  inputContainer: {
    backgroundColor: colors.superficie,
    padding: espaciado.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borde,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.sm,
  },
  textarea: { flex: 1, marginBottom: 0 },
  agregarBtn: {
    backgroundColor: colors.dorado,
    width: 46,
    height: 46,
    borderRadius: radios.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historialHeader: {
    paddingHorizontal: espaciado.md,
    paddingVertical: espaciado.sm + 2,
    marginBottom: 0,
  },
  tl: { flexDirection: 'row' },
  tlFecha: { width: 58, alignItems: 'flex-end', paddingTop: 1 },
  tlDia: { ...tipografia.etiquetaFuerte },
  tlHora: { ...tipografia.secundario, marginTop: 1 },
  tlEje: { width: 28, alignItems: 'center' },
  tlPunto: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: colors.dorado,
    marginTop: 4,
    borderWidth: 2,
    borderColor: colors.fondo,
  },
  tlLinea: { flex: 1, width: 1.5, backgroundColor: colors.borde, marginTop: 2 },
  tlCuerpo: { flex: 1, paddingBottom: espaciado.lg },
  notaTexto: tipografia.parrafo,
  masBtn: { width: 36, height: TOUCH_MIN, alignItems: 'center', justifyContent: 'flex-start', paddingTop: 2 },
  menu: { backgroundColor: colors.superficie, borderRadius: radios.md },
  menuItem: { ...tipografia.etiqueta, fontSize: 14 },
}))
