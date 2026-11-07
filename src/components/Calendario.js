import { useState } from 'react'
import { View, Text, TouchableOpacity } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import ModalBase from './ModalBase'
import Boton from './Boton'
import Chip from './Chip'
import { crearEstilos, espaciado } from '../lib/theme'
import { useTema } from '../lib/TemaContext'
import { formatearFechaLarga } from '../lib/fechas'
import {
  DIAS_SEMANA, MESES, celdasDelMes, crearAtajos, formatearRango, inicioDeMes,
  mismoDia, posicionEnRango, siguienteRango, soloDia, sumarMeses,
} from '../lib/calendario'

const ALTO_CELDA = 40
const DIAMETRO_DIA = 36

/**
 * Calendario propio con los colores de la marca. Reemplaza al selector nativo,
 * que en Android sale con los colores del sistema y en web no muestra nada.
 *
 * modo="unico": elige un día. `valor` es el Date inicial y `onConfirmar(fecha)`.
 * modo="rango": elige desde/hasta, con atajos. `desde`/`hasta` pueden ser null
 *   y `onConfirmar({ desde, hasta })`; los dos en null significa sin filtro.
 */
export default function Calendario({ visible, onCerrar, ...props }) {
  // El contenido se monta recién al abrir: así cada vez arranca desde lo que ya
  // estaba elegido afuera, y cerrar sin confirmar no deja cambios a medias.
  return (
    <ModalBase visible={visible} onCerrar={onCerrar}>
      {visible && <ContenidoCalendario onCerrar={onCerrar} {...props} />}
    </ModalBase>
  )
}

function ContenidoCalendario({
  modo = 'unico',
  titulo,
  valor,
  desde,
  hasta,
  onConfirmar,
  onCerrar,
}) {
  const { colors, tipografia, sombras } = useTema()
  const styles = usarEstilos(colors, tipografia, sombras)
  const esRango = modo === 'rango'

  const [mesVisible, setMesVisible] = useState(() =>
    inicioDeMes((esRango ? hasta || desde : valor) || new Date())
  )
  const [dia, setDia] = useState(() => soloDia(valor || new Date()))
  const [rango, setRango] = useState(() => ({ desde: desde || null, hasta: hasta || null }))

  const hoy = new Date()
  const celdas = celdasDelMes(mesVisible)
  const atajos = esRango ? crearAtajos(hoy) : []
  const atajoActivo = atajos.find(
    (a) => mismoDia(a.desde, rango.desde) && mismoDia(a.hasta, rango.hasta)
  )

  function tocarDia(fecha) {
    if (esRango) setRango((actual) => siguienteRango(actual, fecha))
    else setDia(fecha)
  }

  function elegirAtajo(atajo) {
    setRango({ desde: atajo.desde, hasta: atajo.hasta })
    // Se muestra el mes que contiene el final del rango, sin pasar de hoy.
    const referencia = atajo.hasta > hoy ? hoy : atajo.hasta
    setMesVisible(inicioDeMes(referencia))
  }

  function irAHoy() {
    setDia(soloDia(hoy))
    setMesVisible(inicioDeMes(hoy))
  }

  function confirmar() {
    if (esRango) onConfirmar(rango)
    else onConfirmar(dia)
  }

  function renderDia(fecha, indice) {
    if (!fecha) return <View key={`hueco-${indice}`} style={styles.celda} />

    const posicion = esRango ? posicionEnRango(fecha, rango.desde, rango.hasta) : null
    const elegido = esRango
      ? posicion === 'inicio' || posicion === 'fin' || posicion === 'unico'
      : mismoDia(fecha, dia)
    const esHoy = mismoDia(fecha, hoy)

    return (
      <TouchableOpacity
        key={indice}
        style={styles.celda}
        onPress={() => tocarDia(fecha)}
        accessibilityRole="button"
        accessibilityState={{ selected: elegido }}
        accessibilityLabel={`${formatearFechaLarga(fecha)}${esHoy ? ', hoy' : ''}`}
      >
        {/* Todas las marcas son círculos: los extremos en dorado lleno y los
            días intermedios en dorado suave, así la forma no cambia al
            completar el rango. */}
        <View
          style={[
            styles.dia,
            posicion === 'medio' && styles.diaEnRango,
            esHoy && styles.diaHoy,
            elegido && styles.diaElegido,
          ]}
        >
          <Text
            style={[
              styles.diaTexto,
              esHoy && styles.diaTextoHoy,
              elegido && styles.diaTextoElegido,
            ]}
          >
            {fecha.getDate()}
          </Text>
        </View>
      </TouchableOpacity>
    )
  }

  return (
    <>
      <View style={styles.encabezado}>
        <Text style={styles.titulo}>{titulo}</Text>
        <TouchableOpacity
          onPress={onCerrar}
          style={styles.cerrar}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Cerrar calendario"
        >
          <Ionicons name="close" size={20} color={colors.textoSuave} />
        </TouchableOpacity>
      </View>

      {esRango && (
        <View style={styles.atajos}>
          {atajos.map((atajo) => (
            <Chip
              key={atajo.id}
              label={atajo.label}
              activo={atajoActivo?.id === atajo.id}
              onPress={() => elegirAtajo(atajo)}
            />
          ))}
        </View>
      )}

      <View style={styles.navegacion}>
        <TouchableOpacity
          style={styles.flecha}
          onPress={() => setMesVisible((m) => sumarMeses(m, -1))}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel="Mes anterior"
        >
          <Ionicons name="chevron-back" size={18} color={colors.doradoTexto} />
        </TouchableOpacity>
        <Text style={styles.mes} accessibilityRole="header">
          {MESES[mesVisible.getMonth()]} {mesVisible.getFullYear()}
        </Text>
        <TouchableOpacity
          style={styles.flecha}
          onPress={() => setMesVisible((m) => sumarMeses(m, 1))}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel="Mes siguiente"
        >
          <Ionicons name="chevron-forward" size={18} color={colors.doradoTexto} />
        </TouchableOpacity>
      </View>

      <View style={styles.grilla}>
        {DIAS_SEMANA.map((d) => (
          <View key={d} style={styles.celdaSemana}>
            <Text style={styles.diaSemana}>{d}</Text>
          </View>
        ))}
        {celdas.map(renderDia)}
      </View>

      {esRango && (
        <Text style={styles.ayuda}>
          {rango.desde && !rango.hasta
            ? 'Toca otro día para cerrar el rango'
            : 'Toca el primer y el último día'}
        </Text>
      )}

      <View style={styles.pie}>
        <Boton
          label={esRango ? 'Limpiar' : 'Hoy'}
          variante="neutro"
          compacto
          onPress={esRango ? () => setRango({ desde: null, hasta: null }) : irAHoy}
          style={styles.botonPie}
        />
        <Boton
          label={esRango ? formatearRango(rango.desde, rango.hasta, hoy) : 'Listo'}
          compacto
          onPress={confirmar}
          style={styles.botonPie}
        />
      </View>
    </>
  )
}

const usarEstilos = crearEstilos((colors, tipografia) => ({
  encabezado: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: espaciado.sm,
  },
  titulo: {
    ...tipografia.micro,
    fontWeight: '600',
    letterSpacing: 1.2,
    color: colors.doradoTexto,
    textTransform: 'uppercase',
  },
  cerrar: { padding: espaciado.xs },
  atajos: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espaciado.xs + 2,
    marginBottom: espaciado.sm + 4,
  },
  navegacion: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: espaciado.sm,
  },
  flecha: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.dorado,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mes: { ...tipografia.subtitulo },
  grilla: { flexDirection: 'row', flexWrap: 'wrap' },
  celdaSemana: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: espaciado.xs },
  diaSemana: { ...tipografia.micro, fontWeight: '600' },
  celda: {
    width: `${100 / 7}%`,
    height: ALTO_CELDA,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Radio exacto de la mitad: con un valor enorme (999) algunos Android no
  // redondean bien y la marca se ve cuadrada.
  // El círculo tiene SIEMPRE borde y fondo (transparentes por defecto) y al
  // marcarlo solo cambian los colores. En Android, agregar o quitar el borde
  // o el fondo en caliente puede hacer que pierda el redondeo y se vea cuadrado.
  dia: {
    width: DIAMETRO_DIA,
    height: DIAMETRO_DIA,
    borderRadius: DIAMETRO_DIA / 2,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: 'transparent',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  diaEnRango: { backgroundColor: colors.doradoFondo, borderColor: colors.doradoFondo },
  diaHoy: { borderColor: colors.doradoTexto },
  // Relleno dorado: el fondo oscuro de marca se confundía con la card en tema
  // oscuro y quedaba igual que el anillo de "hoy".
  diaElegido: { backgroundColor: colors.dorado, borderColor: colors.dorado },
  diaTexto: { ...tipografia.etiqueta, fontSize: 14 },
  diaTextoHoy: { color: colors.doradoTexto, fontWeight: '700' },
  diaTextoElegido: { color: colors.sobreDorado, fontWeight: '700' },
  ayuda: { ...tipografia.micro, textAlign: 'center', marginTop: espaciado.xs },
  pie: { flexDirection: 'row', gap: espaciado.sm + 2, marginTop: espaciado.md },
  botonPie: { flex: 1 },
}))
