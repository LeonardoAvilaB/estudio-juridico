import { TouchableOpacity } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { crearEstilos } from '../lib/theme'
import { useTema } from '../lib/TemaContext'

const DIAMETRO = 36

/**
 * Botón redondo de acción sobre una card (editar, eliminar), solo con ícono.
 *
 * Antes era un rótulo de texto con borde azul o rojo: el azul no existe en la
 * paleta de la marca y el bloque de texto competía con el monto. Ahora:
 * - normal: ícono dorado sobre un fondo dorado suave, como el resto de la app.
 * - peligro: ícono rojo sobre borde neutro, para que el rojo no domine la card.
 *
 * `label` no se ve, pero lo leen los lectores de pantalla.
 */
export default function BotonTag({ label, icono, peligro = false, onPress, style }) {
  const { colors, tipografia, sombras } = useTema()
  const styles = usarEstilos(colors, tipografia, sombras)
  const nombreIcono = icono || (peligro ? 'trash-outline' : 'create-outline')

  return (
    <TouchableOpacity
      style={[styles.boton, peligro ? styles.peligro : styles.normal, style]}
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons
        name={nombreIcono}
        size={17}
        color={peligro ? colors.error : colors.doradoTexto}
      />
    </TouchableOpacity>
  )
}

const usarEstilos = crearEstilos((colors) => ({
  // Radio exacto de la mitad: con valores enormes algunos Android no redondean.
  boton: {
    width: DIAMETRO,
    height: DIAMETRO,
    borderRadius: DIAMETRO / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  normal: { borderColor: colors.dorado, backgroundColor: colors.doradoFondo },
  peligro: { borderColor: colors.borde, backgroundColor: 'transparent' },
}))
