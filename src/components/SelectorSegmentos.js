import { View, Text, TouchableOpacity } from 'react-native'
import { crearEstilos, radios, espaciado, TOUCH_MIN } from '../lib/theme'
import { useTema } from '../lib/TemaContext'
import { vibrarSeleccion } from '../lib/haptica'

/**
 * Control segmentado: dos o tres opciones excluyentes en una sola píldora, como
 * el de iOS. La opción activa va en negro de marca con texto dorado.
 *
 * `opciones`: [{ id, label }]
 */
export default function SelectorSegmentos({ opciones, valor, onCambiar, style }) {
  const { colors, tipografia, sombras } = useTema()
  const styles = usarEstilos(colors, tipografia, sombras)

  return (
    <View style={[styles.contenedor, style]} accessibilityRole="tablist">
      {opciones.map((o) => {
        const activo = o.id === valor
        return (
          <TouchableOpacity
            key={o.id}
            style={[styles.opcion, activo && styles.opcionActiva]}
            onPress={() => {
              if (activo) return
              vibrarSeleccion()
              onCambiar(o.id)
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: activo }}
          >
            <Text style={[styles.texto, activo && styles.textoActivo]}>{o.label}</Text>
          </TouchableOpacity>
        )
      })}
    </View>
  )
}

const usarEstilos = crearEstilos((colors, tipografia) => ({
  contenedor: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: radios.pill,
    backgroundColor: colors.superficieAlt,
    borderWidth: 1,
    borderColor: colors.bordeSutil,
  },
  opcion: {
    flex: 1,
    minHeight: TOUCH_MIN - 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radios.pill,
    paddingHorizontal: espaciado.md,
  },
  opcionActiva: { backgroundColor: colors.oscuro },
  texto: { ...tipografia.etiquetaFuerte, fontSize: 14, color: colors.textoSuave },
  textoActivo: { color: colors.dorado },
}))
