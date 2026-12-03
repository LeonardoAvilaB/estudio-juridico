import { aFechaDB } from './fechas'

/**
 * Lógica del calendario propio, sin nada de interfaz para poder probarla sola.
 *
 * Las fechas se comparan siempre como 'YYYY-MM-DD' (aFechaDB): así no influye
 * la hora del Date ni la zona horaria, el mismo criterio que usa fechas.js.
 */

// La semana arranca en lunes, como se usa en Bolivia.
export const DIAS_SEMANA = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do']

export const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** Primer día del mes de `fecha`, a medianoche local. */
export function inicioDeMes(fecha) {
  return new Date(fecha.getFullYear(), fecha.getMonth(), 1)
}

/** Primer día del mes que está `n` meses antes (negativo) o después. */
export function sumarMeses(fecha, n) {
  return new Date(fecha.getFullYear(), fecha.getMonth() + n, 1)
}

/** Medianoche local del día de `fecha`, para no arrastrar la hora. */
export function soloDia(fecha) {
  return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate())
}

export function mismoDia(a, b) {
  return !!a && !!b && aFechaDB(a) === aFechaDB(b)
}

/**
 * Celdas de la grilla del mes: un Date por día y null en los huecos. Siempre
 * son 42 (6 semanas) para que el cuadro no cambie de alto al pasar de mes.
 */
export function celdasDelMes(mes) {
  const anio = mes.getFullYear()
  const m = mes.getMonth()
  const huecosIniciales = (new Date(anio, m, 1).getDay() + 6) % 7
  const diasDelMes = new Date(anio, m + 1, 0).getDate()

  const celdas = Array(huecosIniciales).fill(null)
  for (let dia = 1; dia <= diasDelMes; dia++) celdas.push(new Date(anio, m, dia))
  while (celdas.length < 42) celdas.push(null)
  return celdas
}

/**
 * Siguiente rango al tocar `dia`. El primer toque fija "desde", el segundo
 * "hasta"; si el segundo es anterior al primero se invierten, y con el rango
 * completo un toque nuevo empieza otro.
 */
export function siguienteRango({ desde, hasta }, dia) {
  if (!desde || hasta) return { desde: dia, hasta: null }
  if (aFechaDB(dia) < aFechaDB(desde)) return { desde: dia, hasta: desde }
  return { desde, hasta: dia }
}

/** Posición de `dia` respecto del rango, para pintarlo. */
export function posicionEnRango(dia, desde, hasta) {
  if (!dia || !desde) return null
  const d = aFechaDB(dia)
  const inicio = aFechaDB(desde)
  if (!hasta) return d === inicio ? 'unico' : null
  const fin = aFechaDB(hasta)
  if (inicio === fin && d === inicio) return 'unico'
  if (d === inicio) return 'inicio'
  if (d === fin) return 'fin'
  if (d > inicio && d < fin) return 'medio'
  return null
}

/** Rangos de un toque para el filtro de pagos. */
export function crearAtajos(hoy = new Date()) {
  const anio = hoy.getFullYear()
  const mes = hoy.getMonth()
  const hoyDia = soloDia(hoy)
  return [
    {
      id: 'este_mes',
      label: 'Este mes',
      desde: new Date(anio, mes, 1),
      hasta: new Date(anio, mes + 1, 0),
    },
    {
      id: 'mes_anterior',
      label: 'Mes anterior',
      desde: new Date(anio, mes - 1, 1),
      hasta: new Date(anio, mes, 0),
    },
    {
      id: 'ultimos_7',
      label: 'Últimos 7 días',
      desde: new Date(anio, mes, hoy.getDate() - 6),
      hasta: hoyDia,
    },
    {
      id: 'este_anio',
      label: 'Este año',
      desde: new Date(anio, 0, 1),
      hasta: new Date(anio, 11, 31),
    },
  ]
}

/** '3 nov' o '3 nov 2025' si no es del año en curso. */
function fechaCorta(fecha, anioActual) {
  const base = `${fecha.getDate()} ${MESES_CORTOS[fecha.getMonth()]}`
  return fecha.getFullYear() === anioActual ? base : `${base} ${fecha.getFullYear()}`
}

/** Texto del rango para el botón de confirmar: '3 – 14 nov', 'Desde 3 nov'… */
export function formatearRango(desde, hasta, hoy = new Date()) {
  if (!desde) return 'Ver todos'
  const anio = hoy.getFullYear()
  if (!hasta) return `Desde ${fechaCorta(desde, anio)}`
  if (mismoDia(desde, hasta)) return fechaCorta(desde, anio)
  const mismoMes =
    desde.getMonth() === hasta.getMonth() && desde.getFullYear() === hasta.getFullYear()
  if (mismoMes) return `${desde.getDate()} – ${fechaCorta(hasta, anio)}`
  return `${fechaCorta(desde, anio)} – ${fechaCorta(hasta, anio)}`
}
