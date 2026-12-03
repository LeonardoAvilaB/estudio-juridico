import { Platform } from 'react-native'
import * as Haptics from 'expo-haptics'

/**
 * Vibraciones cortas de confirmación. En web no hacen nada, y si el equipo no
 * tiene motor de vibración el error se ignora: es un detalle, nunca debe
 * romper el flujo.
 */
export function vibrarExito() {
  if (Platform.OS === 'web') return
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
}

export function vibrarSeleccion() {
  if (Platform.OS === 'web') return
  Haptics.selectionAsync().catch(() => {})
}
