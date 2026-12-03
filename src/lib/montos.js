/**
 * Montos que escribe el usuario.
 *
 * Los montos son bolivianos enteros, sin centavos: lo decidió el cliente porque
 * cobra montos enteros y los decimales confundían al leer. Por eso el campo
 * guarda solo dígitos ('15000') y los puntos de miles ('15.000') son únicamente
 * para mostrar. Así nunca se puede confundir un separador de miles con uno
 * decimal, que es lo que pasaba con parseFloat('1.500') === 1.5.
 */

// 999.999.999 Bs. alcanza de sobra y evita cifras absurdas por un dedo de más.
export const MAX_DIGITOS_MONTO = 9

/** Deja solo los dígitos, sin ceros a la izquierda: '01.500' -> '1500'. */
export function soloDigitos(texto) {
  return String(texto ?? '')
    .replace(/\D/g, '')
    .replace(/^0+(?=\d)/, '')
    .slice(0, MAX_DIGITOS_MONTO)
}

/** '15000' -> '15.000'. Recibe solo dígitos. */
export function separarMiles(digitos) {
  return String(digitos ?? '').replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

/**
 * Valor guardado en la base -> dígitos para el campo. Acepta número o texto
 * ('1500.00' llega así de un numeric) y redondea, porque se manejan enteros.
 */
export function montoADigitos(valor) {
  if (valor === undefined || valor === null || valor === '') return ''
  const numero = Math.round(Number(valor))
  return Number.isFinite(numero) && numero >= 0 ? String(numero) : ''
}

/** Dígitos del campo -> número entero para guardar. */
export function digitosAMonto(digitos) {
  return parseInt(digitos, 10) || 0
}

/** Mensaje de error del monto, o null si es válido. */
export function validarMonto(digitos, mensajeVacio = 'Ingresa el monto') {
  if (!digitos) return mensajeVacio
  if (digitosAMonto(digitos) <= 0) return 'El monto debe ser mayor a 0'
  return null
}
