import { useState } from 'react'
import { View, TouchableOpacity, Animated } from 'react-native'
import { radios, espaciado } from '../lib/theme'
import { useTema } from '../lib/TemaContext'

// Mismo recurso que en Boton: se anima el propio touchable para no romper a los
// llamadores que lo posicionan de forma absoluta.
const TouchableAnimado = Animated.createAnimatedComponent(TouchableOpacity)

/**
 * Card base de la app: superficie con un canto fino (`bordeSutil`) y sombra.
 *
 * El filete de color al costado ya NO va por defecto: cuando todas las cards lo
 * llevaban dejó de señalar algo. Se pasa `acento` solo cuando significa algo
 * (por ejemplo, un saldo vencido en rojo). `sinAcento` se mantiene por
 * compatibilidad, pero ya es el comportamiento normal.
 *
 * El acento se dibuja con `borderLeftWidth` y no con una View hija, porque en
 * Android el `overflow: 'hidden'` que hacía falta para recortar esa View también
 * recortaba la sombra y dejaba las cards planas.
 *
 * Al ser pulsable usa el mismo hundido elástico que los botones: antes bajaba la
 * opacidad, así que el mismo gesto tenía dos respuestas distintas según dónde
 * tocaras.
 *
 * A partir del nivel 3 usa `superficieElevada`, porque en tema oscuro una sombra
 * negra sobre negro no se ve y la jerarquía se expresa aclarando la superficie.
 */
export default function Card({
  children,
  acento,
  sinAcento = false,
  nivel = 2,
  // Un solo radio para cards de primer nivel; las piezas internas usan md.
  radio = radios.lg,
  padding = espaciado.md,
  onPress,
  style,
  ...rest
}) {
  const { colors, sombras } = useTema()
  const [escala] = useState(() => new Animated.Value(1))
  const conAcento = !!acento && !sinAcento

  const estilo = [
    {
      backgroundColor: nivel >= 3 ? colors.superficieElevada : colors.superficie,
      borderRadius: radio,
      padding,
      borderWidth: 1,
      borderColor: colors.bordeSutil,
      ...(conAcento ? { borderLeftWidth: 4, borderLeftColor: acento } : null),
      ...sombras[`nivel${nivel}`],
    },
    style,
  ]

  if (!onPress) {
    return <View style={estilo} {...rest}>{children}</View>
  }

  function animarEscala(valor) {
    Animated.spring(escala, { toValue: valor, useNativeDriver: true }).start()
  }

  return (
    <TouchableAnimado
      style={[...estilo, { transform: [{ scale: escala }] }]}
      onPress={onPress}
      onPressIn={() => animarEscala(0.98)}
      onPressOut={() => animarEscala(1)}
      activeOpacity={1}
      accessibilityRole="button"
      {...rest}
    >
      {children}
    </TouchableAnimado>
  )
}
