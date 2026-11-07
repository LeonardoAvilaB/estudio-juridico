import { forwardRef } from 'react'
import CampoTexto from './CampoTexto'
import { separarMiles, soloDigitos } from '../lib/montos'

/**
 * Campo de monto en bolivianos enteros: separa los miles mientras se escribe
 * (1500 -> 1.500) y solo acepta números.
 *
 * `value` y `onChangeText` trabajan con los dígitos sin puntos ('1500'); los
 * puntos son solo para mostrar. El teclado es numérico sin punto ni coma, así
 * que no se pueden escribir decimales.
 */
const CampoMonto = forwardRef(function CampoMonto({ value, onChangeText, ...rest }, ref) {
  return (
    <CampoTexto
      ref={ref}
      keyboardType="number-pad"
      iconoIzquierda="currency-usd"
      {...rest}
      value={separarMiles(value)}
      onChangeText={(texto) => onChangeText(soloDigitos(texto))}
    />
  )
})

export default CampoMonto
