export function formatMonto(valor) {
  return parseFloat(valor || 0)
    .toFixed(0)
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

// "María Fernanda Quispe" -> "MQ": primera letra del primer y del último nombre.
export function iniciales(nombre) {
  const partes = String(nombre || '').trim().split(/\s+/).filter(Boolean)
  if (partes.length === 0) return '?'
  const primera = partes[0][0]
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : ''
  return (primera + ultima).toUpperCase()
}

/**
 * Error de Supabase porque la tabla no existe todavía: pasa si la app se
 * actualiza antes de correr el SQL de una sección nueva (por ejemplo
 * supabase/extras.sql).
 */
export function faltaTabla(error) {
  if (!error) return false
  return error.code === '42P01' || error.code === 'PGRST205' ||
    /does not exist|could not find the table/i.test(error.message || '')
}

/**
 * Saldo de un cliente según su estado.
 *
 * - `pendiente`: lo que todavía se le puede cobrar. Un cliente "Cerrado" no
 *   debe nada aunque no haya pagado todo: el caso terminó y ese resto ya no se
 *   cobra, así que no suma a "Por cobrar" ni aparece en Clientes pendientes.
 * - `sinCobrar`: lo que quedó sin pagar en un caso cerrado, para mostrarlo
 *   aparte (en gris) y que no parezca que pagó el total.
 */
export function saldoCliente(cliente, totalPagado) {
  const resto = Math.max((parseFloat(cliente.monto_total) || 0) - (totalPagado || 0), 0)
  const cerrado = cliente.estado === 'Cerrado'
  return { pendiente: cerrado ? 0 : resto, sinCobrar: cerrado ? resto : 0 }
}
