import type { Archetype, Category, Channel, Program } from "@/types";
import { CHANNELS } from "./channels";
import { dayKeyFromOffset } from "@/lib/time";

/* ------------------------------------------------------------------ *
 *  Utilidades pseudo-aleatorias deterministas (misma parrilla cada día)
 * ------------------------------------------------------------------ */
function hash(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T,>(r: () => number, arr: T[]): T => arr[Math.floor(r() * arr.length)];

/* ------------------------------------------------------------------ *
 *  Cartelera
 * ------------------------------------------------------------------ */
type Movie = [string, number, number, string, string, string, string];
const MOVIES: Movie[] = [
  ["Interestelar", 2014, 169, "Ciencia ficción", "12", "Christopher Nolan", "Un equipo de exploradores viaja más allá de la galaxia para buscar un nuevo hogar para la humanidad."],
  ["Dunkerque", 2017, 106, "Bélica", "12", "Christopher Nolan", "La evacuación de 400.000 soldados aliados rodeados por el enemigo en las costas de Francia."],
  ["Misión: Imposible - Fallout", 2018, 147, "Acción", "12", "Christopher McQuarrie", "Ethan Hunt y su equipo se enfrentan a las consecuencias de una misión fallida."],
  ["Origen", 2010, 148, "Ciencia ficción", "12", "Christopher Nolan", "Un especialista en extraer secretos de los sueños recibe el encargo inverso: implantar una idea."],
  ["Blade Runner 2049", 2017, 164, "Ciencia ficción", "16", "Denis Villeneuve", "Un nuevo blade runner descubre un secreto que podría sumergir al mundo en el caos."],
  ["El Irlandés", 2019, 209, "Crimen", "16", "Martin Scorsese", "La vida de Frank Sheeran, sicario de la mafia y su relación con Jimmy Hoffa."],
  ["Django desencadenado", 2012, 165, "Western", "18", "Quentin Tarantino", "Un esclavo liberado y un cazarrecompensas recorren el sur para rescatar a su esposa."],
  ["Mad Max: Furia en la carretera", 2015, 120, "Acción", "16", "George Miller", "En un mundo postapocalíptico, Max y Furiosa huyen de un tirano en una carrera infernal."],
  ["El Secreto de sus Ojos", 2009, 129, "Thriller", "16", "Juan José Campanella", "Un jubilado agente judicial escribe una novela sobre un asesinato que nunca pudo cerrar."],
  ["Coco", 2017, 105, "Animación", "TP", "Lee Unkrich", "Miguel viaja a la Tierra de los Muertos para descubrir la verdad sobre sus antepasados."],
  ["Monstruos S.A.", 2001, 92, "Animación", "TP", "Pete Docter", "Sulley y Mike asustan niños para generar energía hasta que llega una niña a su mundo."],
  ["Toy Story 4", 2019, 100, "Animación", "TP", "Josh Cooley", "Woody y el resto del juguete se embarcan en un viaje con Forky, un juguete que no sabe que lo es."],
  ["Campeones", 2018, 124, "Comedia", "TP", "Javier Fesser", "Un entrenador sancionado debe dirigir un equipo de baloncesto de discapacidad intelectual."],
  ["Ocho apellidos vascos", 2014, 98, "Comedia", "12", "Emilio Martínez Lázaro", "Un sevillano viaja al País Vasco para reconquistar a la mujer de la que se ha enamorado."],
  ["La La Land", 2016, 128, "Musical", "TP", "Damien Chazelle", "Un pianista y una aspirante actriz se enamoran mientras persiguen sus sueños en Los Ángeles."],
  ["Gravity", 2013, 91, "Ciencia ficción", "12", "Alfonso Cuarón", "Una ingeniera médica queda a la deriva en el espacio tras un accidente en órbita."],
  ["Argo", 2012, 120, "Thriller", "16", "Ben Affleck", "La CIA organiza una falsa producción de cine para rescatar a seis rehenes en Irán."],
  ["Atrápame si puedes", 2002, 141, "Comedia", "12", "Steven Spielberg", "La historia real de un joven estafador que embaucó a medio mundo con cheques falsos."],
  ["El laberinto del fauno", 2006, 118, "Fantasía", "16", "Guillermo del Toro", "En la posguerra, una niña descubre un laberinto donde vive un extraño ser."],
  ["Harry Potter y la piedra filosofal", 2001, 152, "Fantasía", "TP", "Chris Columbus", "Un niño descubre que es mago y entra en un colegio lleno de secretos."],
  ["Jurassic Park", 1993, 127, "Aventuras", "12", "Steven Spielberg", "Un parque de dinosaurios clonados sale fuera de control durante la visita inaugural."],
  ["Los Vengadores: Endgame", 2019, 181, "Acción", "12", "Hermanos Russo", "Los héroes restantes intentan revertir el destino de medio universo."],
  ["Black Panther", 2018, 134, "Acción", "12", "Ryan Coogler", "T'Challa regresa a Wakanda para reinar y enfrentarse a un rival del pasado."],
  ["El Padrino", 1972, 175, "Crimen", "16", "Francis Ford Coppola", "El patriarca de una familia mafiosa prepara la sucesión de su imperio."],
  ["Un monstruo viene a verme", 2016, 108, "Drama", "12", "J. A. Bayona", "Un niño enfrentado a la enfermedad de su madre recibe la visita de un monstruo nocturno."],
  ["Slumdog Millionaire", 2008, 120, "Drama", "12", "Danny Boyle", "Un joven de Bombay participa en un concurso y explica cómo conoce las respuestas."],
  ["Senderos de gloria", 1957, 88, "Bélica", "TP", "Stanley Kubrick", "Un coronel defiende a tres soldados acusados de cobardía tras un ataque fallido."],
  ["Psicosis", 1960, 109, "Thriller", "16", "Alfred Hitchcock", "Una fugitiva se detiene en un motel gestionado por un joven y su dominante madre."],
  ["Ciudadano Kane", 1941, 119, "Drama", "TP", "Orson Welles", "Un periodista investiga el significado de la última palabra de un magnate fallecido."],
  ["Ben-Hur", 1959, 212, "Épica", "TP", "William Wyler", "Un noble judío es esclavizado y busca vengarse en las carreras de cuadrigas."],
];

const SPORTS: [string, string, number, Category][] = [
  ["LaLiga: Real Madrid - FC Barcelona", "Fútbol", 130, "Deportes"],
  ["LaLiga: Atlético de Madrid - Real Sociedad", "Fútbol", 120, "Deportes"],
  ["LaLiga: Sevilla FC - Real Betis", "Fútbol", 125, "Deportes"],
  ["Champions League: Manchester City - Bayern", "Fútbol", 140, "Deportes"],
  ["Euroliga: Real Madrid - Barcelona", "Baloncesto", 115, "Deportes"],
  ["Fórmula 1: Gran Premio de España", "Motor", 150, "Deportes"],
  ["MotoGP: Gran Premio de la Comunitat Valenciana", "Motor", 130, "Deportes"],
  ["Roland Garros: cuarta ronda", "Tenis", 180, "Deportes"],
  ["Copa del Rey de baloncesto: semifinal", "Baloncesto", 110, "Deportes"],
  ["Vuelta a España: etapa 14", "Ciclismo", 200, "Deportes"],
  ["Liga de Campeones de balonmano", "Balonmano", 105, "Deportes"],
  ["Mundial de atletismo: sesiones matinales", "Atletismo", 160, "Deportes"],
  ["Liga F: partido de la jornada", "Fútbol", 115, "Deportes"],
  ["NBA: Lakers - Celtics", "Baloncesto", 150, "Deportes"],
];

/* ------------------------------------------------------------------ *
 *  Programas con nombre propio por canal
 * ------------------------------------------------------------------ */
type ShowNames = {
  morning: string;
  midday: string;
  evening: string;
  access: string;
  prime: string;
  late: string;
  series: string;
};
const SHOWS: Record<string, ShowNames> = {
  la1: {
    morning: "La mañana de La 1",
    midday: "Telediario 1",
    access: "Cuéntame cómo pasó",
    evening: "Telediario 2",
    prime: "MasterChef Celebrity",
    late: "Españoles en el mundo",
    series: "Águila Roja",
  },
  antena3: {
    morning: "Espejo público",
    midday: "Antena 3 Noticias 14:00",
    access: "Amar es para siempre",
    evening: "Antena 3 Noticias 21:00",
    prime: "La Voz",
    late: "El hormiguero 3.0",
    series: "Física o química",
  },
  cuatro: {
    morning: "Todo es mentira",
    midday: "Noticias Cuatro 1",
    access: "First Dates",
    evening: "Noticias Cuatro 2",
    prime: "Cuarto milenio",
    late: "Horizonte",
    series: "Presunto culpable",
  },
  telecinco: {
    morning: "El programa de Ana Rosa",
    midday: "Informativos Telecinco 15:00",
    access: "Sálvame",
    evening: "Informativos Telecinco 21:00",
    prime: "Gran Hermano",
    late: "De viernes",
    series: "La que se avecina",
  },
  lasexta: {
    morning: "Más vale tarde",
    midday: "laSexta Noticias 14:30",
    access: "El Intermedio",
    evening: "laSexta Noticias 21:00",
    prime: "El Objetivo",
    late: "Torres y Reyes",
    series: "Luimelia",
  },
  cero: {
    morning: "Futuros #0",
    midday: "#0 Reportajes",
    access: "Método Lanzani",
    evening: "#0 Reportajes: cierre",
    prime: "La resistencia",
    late: "El_fragmentario",
    series: "Movistar Sinfonía",
  },
};

/* ------------------------------------------------------------------ *
 *  Plantillas de parrilla por arquetipo de canal
 * ------------------------------------------------------------------ */
type Slot = {
  t?: string;
  k?: keyof ShowNames;
  c: Category;
  d: number;
  x: string;
  r?: string;
  l?: boolean;
  e?: boolean;
  m?: boolean;
  sp?: boolean;
  nw?: boolean;
};

const DOC_POOL = [
  "Planeta salvaje",
  "Los océanos desde dentro",
  "Ingeniería imposible",
  "Sociedad: la gran pregunta",
  "Aves de presa",
  "El camino de la seda",
  "Volcanes en erupción",
  "Ciudades bajo tierra",
];

const TEMPLATES: Record<Archetype, Slot[]> = {
  general: [
    { m: true, c: "Cine", d: 115, x: "Largometraje de la madrugada." },
    { t: "Teletienda", c: "Otros", d: 60, x: "Ofertas y productos a domicilio." },
    { t: "Reposiciones de madrugada", c: "Series", d: 120, x: "Episodios emitidos anteriormente de las series de la casa.", e: true },
    { t: "Madrugada musical", c: "Música", d: 65, x: "Videoclips y actuaciones de artistas nacionales." },
    { k: "morning", c: "Magacín", d: 185, x: "Actualidad, salud, cocina y tertulia con los temas del día.", l: true },
    { t: "Saber vivir", c: "Documentales", d: 55, x: "Reportajes sobre bienestar y vida sana." },
    { k: "series", c: "Series", d: 55, x: "Serie de sobremesa con los capítulos más celebrados.", e: true },
    { t: "El comecocos", c: "Magacín", d: 60, x: "Cocina de temporada con cocineros invitados." },
    { k: "midday", c: "Informativos", d: 60, x: "Toda la información nacional, internacional y deportiva.", l: true, r: "12" },
    { t: "Corazón", c: "Magacín", d: 30, x: "La actualidad de los famosos y del mundo del espectáculo." },
    { t: "Series de sobremesa", c: "Series", d: 120, x: "Maratón de episodios de la serie más vista de la casa.", e: true },
    { t: "El tiempo", c: "Informativos", d: 15, x: "Predicción meteorológica para los próximos días.", l: true },
    { t: "Magacín de tarde", c: "Magacín", d: 90, x: "Reportajes de actualidad y servidores públicos en directo." },
    { k: "access", c: "Series", d: 75, x: "Serie de acceso de máxima audiencia.", e: true, nw: true },
    { k: "prime", c: "Entretenimiento", d: 90, x: "Programa de máxima audiencia con concursantes y grandes retos.", l: true, nw: true },
    { k: "evening", c: "Informativos", d: 40, x: "Cierre de edición con el resumen del día.", l: true, r: "12" },
    { m: true, c: "Cine", d: 130, x: "Película de la noche." },
    { k: "late", c: "Entretenimiento", d: 60, x: "Territorio de entrevistas y reportajes de actualidad." },
    { t: "Conciertos y música", c: "Música", d: 55, x: "Recital y actuaciones en directo." },
  ],
  general2: [
    { m: true, c: "Cine", d: 100, x: "Cine de madrugada." },
    { t: "Teletienda", c: "Otros", d: 90, x: "Compra desde casa." },
    { t: "Reposiciones de madrugada", c: "Series", d: 120, x: "Capítulos anteriores de la ficción de la casa.", e: true },
    { t: "Videoclips de la noche", c: "Música", d: 150, x: "Música y videoclips para acompañar la madrugada." },
    { k: "morning", c: "Magacín", d: 180, x: "Magacín matinal con tertulia política y social.", l: true, r: "12" },
    { k: "series", c: "Series", d: 120, x: "Doble episodio de la ficción de la casa.", e: true },
    { t: "El tiempo", c: "Informativos", d: 10, x: "El tiempo en tu comunidad.", l: true },
    { k: "midday", c: "Informativos", d: 55, x: "Informativo de mediodía.", l: true, r: "12" },
    { t: "Talk show", c: "Entretenimiento", d: 90, x: "Historias reales contadas por sus protagonistas." },
    { k: "access", c: "Magacín", d: 120, x: "Magacín de tarde con reportajes y actualidad del corazón.", nw: true },
    { t: "Cine de tarde", c: "Cine", d: 115, x: "Película para toda la familia.", m: true },
    { t: "Reality show", c: "Entretenimiento", d: 90, x: "Convivencia en directo con los protagonistas de la casa.", l: true, r: "12" },
    { k: "evening", c: "Informativos", d: 35, x: "Noticias de la noche.", l: true, r: "12" },
    { k: "prime", c: "Entretenimiento", d: 100, x: "Gran formato de entretenimiento en directo.", l: true, nw: true },
    { t: "Debate", c: "Entretenimiento", d: 75, x: "Tertulia posterior al concurso con los expulsados de la semana.", r: "12" },
    { m: true, c: "Cine", d: 120, x: "Cine de medianoche." },
    { k: "late", c: "Magacín", d: 65, x: "Late night con monólogos y entrevistas." },
  ],
  general3: [
    { m: true, c: "Cine", d: 105, x: "Cine de madrugada." },
    { t: "Programa de compras", c: "Otros", d: 60, x: "Teletienda." },
    { t: "Reposiciones", c: "Series", d: 120, x: "Doble episodio repetido de la comedia de la casa.", e: true },
    { t: "Madrugada musical", c: "Música", d: 75, x: "Videoclips y actuaciones en directo." },
    { t: "Aruser@s", c: "Magacín", d: 180, x: "Magacín humorístico con actualidad y viral.", l: true },
    { t: "Divulgación", c: "Documentales", d: 60, x: "Serie documental de divulgación científica." },
    { k: "series", c: "Series", d: 120, x: "Doble episodio de la comedia más vista.", e: true },
    { k: "midday", c: "Informativos", d: 50, x: "Informativo de mediodía con análisis político.", l: true, r: "12" },
    { t: "Zapeando", c: "Magacín", d: 60, x: "Repaso humorístico a la televisión del día anterior." },
    { t: "Al rojo vivo", c: "Informativos", d: 60, x: "Análisis de la actualidad con invitados en plató.", l: true, r: "12" },
    { m: true, c: "Cine", d: 115, x: "Cine de tarde." },
    { k: "access", c: "Entretenimiento", d: 45, x: "Comedia de actualidad en clave de humor.", nw: true },
    { t: "Debate de actualidad", c: "Informativos", d: 60, x: "Mesa de análisis con periodistas y políticos.", l: true, r: "12" },
    { k: "prime", c: "Informativos", d: 50, x: "Programa de entrevistas y reportajes de investigación.", l: true, r: "12" },
    { m: true, c: "Cine", d: 120, x: "Cine de prime time." },
    { k: "late", c: "Entretenimiento", d: 55, x: "Late night con entrevistas y secciones de humor." },
  ],
  cultural: [
    { m: true, c: "Cine", d: 105, x: "Cine clásico restaurado." },
    { t: "Domo: planetario en casa", c: "Documentales", d: 30, x: "Recorrido por el cielo nocturno del mes." },
    { t: "La 2 Documenta", c: "Documentales", d: 55, x: "Documental de autor sobre ciencia y naturaleza." },
    { t: "Escenarios del mundo", c: "Música", d: 85, x: "Concierto grabado en los grandes auditorios del planeta." },
    { t: "Historia de España", c: "Documentales", d: 60, x: "Serie documental sobre nuestro pasado." },
    { t: "Paisajes de Iberia", c: "Documentales", d: 30, x: "Un viaje audiovisual por los parques naturales." },
    { t: "A hombros de gigantes", c: "Documentales", d: 50, x: "Divulgación científica con los grandes investigadores." },
    { t: "Ópera y ballet", c: "Música", d: 150, x: "Título del repertorio interpretado en el Teatro Real." },
    { t: "Cine clásico", c: "Cine", d: 115, x: "Una obra maestra del cine en versión original." },
    { t: "Cultural: conversaciones", c: "Documentales", d: 55, x: "Entrevistas con creadores y pensadores." },
    { t: "Banda sonora", c: "Música", d: 45, x: "Especial sobre la música en el cine." },
  ],
  news: [
    { t: "24H Noticias", c: "Informativos", d: 30, x: "Última hora, nacional e internacional en directo.", l: true, r: "12" },
    { t: "El tiempo", c: "Informativos", d: 10, x: "Predicción meteorológica.", l: true },
    { t: "24H Deportes", c: "Deportes", d: 15, x: "Resumen de la jornada deportiva.", l: true },
    { t: "Reportajes 24H", c: "Documentales", d: 20, x: "Reportaje de actualidad semanal." },
    { t: "Bolsa y economía", c: "Informativos", d: 15, x: "Cierre de mercados y análisis económico.", l: true, r: "12" },
  ],
  kids: [
    { t: "Pocoyo", c: "Infantil", d: 15, x: "Aventuras del pequeño Pocoyo y sus amigos.", e: true },
    { t: "Peppa Pig", c: "Infantil", d: 15, x: "Peppa y su familia viven pequeñas grandes aventuras.", e: true },
    { t: "Los Simpson", c: "Infantil", d: 25, x: "La familia más famosa de Springfield.", e: true, r: "12" },
    { t: "Saila y los astronautas", c: "Infantil", d: 15, x: "Una niña exploradora viaja por el espacio con su robot.", e: true },
    { t: "Canal Panda: dibujos", c: "Infantil", d: 30, x: "Bloque de animación para los más pequeños.", e: true },
    { t: "Yo soy Franky", c: "Infantil", d: 45, x: "Serie juvenil sobre un androide que quiere ser humano.", e: true },
    { t: "Art Attack", c: "Infantil", d: 30, x: "Manualidades y grandes creaciones con materiales caseros." },
    { t: "Padre de familia", c: "Infantil", d: 25, x: "Humor animado para toda la familia.", e: true, r: "12" },
  ],
  kids2: [
    { t: "Phineas y Ferb", c: "Infantil", d: 20, x: "Dos hermanos construyen inventos imposibles en verano.", e: true },
    { t: "Gravity Falls", c: "Infantil", d: 25, x: "Mellizos resuelven misterios en un pueblo extraño.", e: true },
    { t: "Soy Luna", c: "Infantil", d: 45, x: "Series juvenil sobre música, patines y amistad.", e: true },
    { t: "Disney: cortos", c: "Infantil", d: 30, x: "Bloque de cortos de animación clásicos.", e: true },
    { t: "Big City Greens", c: "Infantil", d: 20, x: "Las travesuras de una familia en la gran ciudad.", e: true },
    { t: "Los Simpson", c: "Infantil", d: 25, x: "Maratón de episodios de la familia amarilla.", e: true, r: "12" },
    { t: "Pelicula Disney", c: "Cine", d: 95, x: "Largometraje de animación Disney.", m: true },
    { t: "Disney ECO: naturaleza", c: "Documentales", d: 45, x: "Documental sobre conservación y fauna." },
  ],
  premium: [
    { m: true, c: "Cine", d: 120, x: "Estreno del mes en #0." },
    { t: "Serie #0", c: "Series", d: 55, x: "Capítulo de la serie de autor de la plataforma.", e: true, nw: true },
    { t: "Documental original", c: "Documentales", d: 70, x: "Documental original sobre temas de actualidad.", nw: true },
    { t: "Música en directo", c: "Música", d: 60, x: "Concierto exclusivo grabado en 4K." },
    { k: "series", c: "Series", d: 50, x: "Ficción original con episodios semanales.", e: true, nw: true },
    { m: true, c: "Cine", d: 110, x: "Cine de calidad." },
    { t: "Debate y análisis", c: "Entretenimiento", d: 60, x: "Programa de entrevistas sobre cultura y sociedad." },
    { k: "prime", c: "Entretenimiento", d: 75, x: "Late night con entrevistas y música en directo.", l: true, nw: true },
  ],
  sports: [
    { sp: true, c: "Deportes", d: 120, x: "Retransmisión en directo de la competición.", l: true },
    { t: "Deporte y vida", c: "Deportes", d: 30, x: "Reportaje sobre deportistas de élite." },
    { t: "Zona mixta", c: "Deportes", d: 60, x: "Tertulia deportiva con análisis de la jornada.", l: true },
    { sp: true, c: "Deportes", d: 110, x: "Competición en directo con previa y post-partido.", l: true },
    { t: "Resumen de jornada", c: "Deportes", d: 55, x: "Todos los goles y las mejores jugadas." },
    { t: "Fútbol indoor", c: "Deportes", d: 45, x: "Competiciones de futbito y fútbol sala." },
    { t: "Mundos de deporte", c: "Documentales", d: 50, x: "Documental sobre leyendas del deporte." },
    { sp: true, c: "Deportes", d: 130, x: "Directo de la competición internacional.", l: true },
    { t: "Sportcenter noche", c: "Deportes", d: 30, x: "Resumen de la jornada con entrevistas.", l: true },
  ],
  movies: [
    { m: true, c: "Cine", d: 115, x: "Película de la parrilla." },
    { t: "Tráilers y avances", c: "Otros", d: 15, x: "Novedades de la cartelera." },
    { m: true, c: "Cine", d: 105, x: "Largometraje de acción." },
    { m: true, c: "Cine", d: 125, x: "Película para toda la familia." },
    { m: true, c: "Cine", d: 95, x: "Comedia de la noche." },
    { m: true, c: "Cine", d: 140, x: "Estreno de la semana." },
    { m: true, c: "Cine", d: 110, x: "Cine de culto." },
  ],
  docs: [
    { t: "Cómo se hace", c: "Documentales", d: 45, x: "Descubre el proceso de fabricación de objetos cotidianos.", e: true },
    { t: "Carreteras imposibles", c: "Documentales", d: 50, x: "Conductores extremos en las rutas más peligrosas del mundo.", e: true },
    { t: "Aeropuerto: área restringida", c: "Documentales", d: 55, x: "El día a día de un gran aeropuerto.", e: true },
    { t: "Unidades de élite", c: "Documentales", d: 45, x: "Operaciones de los cuerpos especiales de policía.", e: true, r: "12" },
    { t: "Restauradores", c: "Documentales", d: 40, x: "Talleres que devuelven la vida a piezas únicas.", e: true },
    { t: "Compra y venta", c: "Documentales", d: 35, x: "Subastas y gangas de coches clásicos.", e: true },
    { t: "Supervivencia extrema", c: "Documentales", d: 60, x: "Retos de supervivencia en los entornos más hostiles.", e: true, r: "12" },
  ],
  docs2: [
    { t: "Planeta salvaje", c: "Documentales", d: 55, x: "Serie de naturaleza grabada en 4K.", e: true },
    { t: "Egipto: secretos de las pirámides", c: "Documentales", d: 50, x: "Las últimas investigaciones en el valle de los Reyes.", e: true },
    { t: "Ingeniería imposible", c: "Documentales", d: 45, x: "Cómo se construyen las mayores estructuras del mundo.", e: true },
    { t: "Segunda Guerra Mundial: en color", c: "Documentales", d: 60, x: "Imágenes restauradas del conflicto.", e: true, r: "12" },
    { t: "Un día en la historia", c: "Documentales", d: 45, x: "Los hechos que cambiaron el siglo XX.", e: true },
    { t: "Ciudades perdidas", c: "Documentales", d: 55, x: "Expediciones en busca de civilizaciones desaparecidas.", e: true },
    { t: "Ciencia al límite", c: "Documentales", d: 40, x: "Experimentos que explican el universo.", e: true },
  ],
  series: [
    { t: "El secreto de Puente Viejo", c: "Series", d: 70, x: "Doble episodio de la serie de tarde.", e: true },
    { t: "Mujeres de lujo", c: "Series", d: 55, x: "Serie de época en el Madrid de los años 40.", e: true },
    { t: "Cine de tarde", c: "Cine", d: 110, x: "Película romántica de la tarde.", m: true },
    { t: "Dos vidas", c: "Series", d: 60, x: "Ficción diaria con secretos de familia.", e: true },
    { t: "Investigaciones criminales", c: "Series", d: 50, x: "Serie procesal con casos inspirados en hechos reales.", e: true, r: "16" },
    { t: "Reality show", c: "Entretenimiento", d: 90, x: "Programa de telerrealidad con convivencia.", nw: true },
    { t: "Comedia de sobremesa", c: "Series", d: 45, x: "Sitcom en versión original subtitulada.", e: true },
    { t: "Novela turca", c: "Series", d: 120, x: "Doble episodio de la ficción del momento.", e: true },
  ],
};

/* ------------------------------------------------------------------ *
 *  Generador de parrilla
 * ------------------------------------------------------------------ */
const cache = new Map<string, Program[]>();

/** Arquetipos cuya plantilla se repite a lo largo del día (temáticos) */
const REPEAT = new Set<Archetype>([
  "cultural",
  "news",
  "kids",
  "kids2",
  "premium",
  "sports",
  "movies",
  "docs",
  "docs2",
  "series",
]);

/** Relleno de madrugada para los canales generalistas */
const FILL: Slot[] = [
  { t: "Teletienda", c: "Otros", d: 60, x: "Ofertas y productos a domicilio." },
  { t: "Programación de continuidad", c: "Otros", d: 55, x: "Contenido de continuidad de la cadena." },
  { t: "Música de madrugada", c: "Música", d: 45, x: "Videoclips y actuaciones en directo." },
];

export function getSchedule(channel: Channel, day: number): Program[] {
  const date = dayKeyFromOffset(day);
  const key = `${channel.id}|${date}|${day}`;
  const hit = cache.get(key);
  if (hit) return hit;

  // la parrilla depende de la fecha real: mañana será "hoy" con el mismo contenido
  const r = rng(hash(`${channel.id}|${date}`));
  const slots = TEMPLATES[channel.archetype ?? "general"];
  const shows = SHOWS[channel.id];
  const repeat = REPEAT.has(channel.archetype ?? "general");
  const out: Program[] = [];
  let t = 0;
  let i = 0;
  let guard = 0;

  while (t < 1440 && guard++ < 80) {
    const slot = repeat
      ? slots[i % slots.length]
      : i < slots.length
        ? slots[i]
        : FILL[(i - slots.length) % FILL.length];
    i++;

    let title = slot.t ?? (shows ? shows[slot.k as keyof ShowNames] : "") ?? "";
    let cat: Category = slot.c;
    let dur = slot.d;
    let desc = slot.x;
    let rating = slot.r ?? "TP";
    const flags: Partial<Program> = {};

    if (slot.m) {
      const mv = pick(r, MOVIES);
      title = mv[0];
      cat = "Cine";
      dur = mv[2];
      rating = mv[4];
      desc = `${mv[3]} · ${mv[1]} · Dir. ${mv[5]}. ${mv[6]}`;
    } else if (slot.sp) {
      const sp = pick(r, SPORTS);
      title = sp[0];
      dur = sp[2];
      desc = `${sp[1]} · Retransmisión en directo desde el estadio con previa y comentarios.`;
      flags.live = true;
    } else if (slot.e) {
      flags.season = 1 + Math.floor(r() * 9);
      flags.episode = 1 + Math.floor(r() * 24);
      flags.sub = cat === "Infantil" ? undefined : "Episodio";
      flags.isNew = slot.nw;
    } else if (!slot.t && !slot.k && cat === "Documentales") {
      title = pick(r, DOC_POOL);
    }

    // Los informativos marcan la hora de su edición
    if (cat === "Informativos" && slot.t?.includes("24H")) {
      title = `24H Noticias ${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
    }

    if (slot.l) flags.live = true;
    if (slot.nw && !slot.e) flags.isNew = true;

    if (t + dur > 1440) dur = 1440 - t;
    if (dur <= 0) break;

    const title2 = title.trim() === "" ? "Programación" : title;

    out.push({
      id: `${channel.id}|${date}|${t}`,
      channelId: channel.id,
      day,
      start: t,
      duration: dur,
      title: title2,
      sub: flags.sub,
      cat,
      desc,
      rating,
      live: flags.live,
      isNew: flags.isNew,
      rerun: slot.e && !slot.nw,
      season: flags.season,
      episode: flags.episode,
    });

    t += dur;
  }

  // Segundo pase de la misma plantilla => repeticiones realistas
  cache.set(key, out);
  return out;
}

export function getDaySchedule(day: number): Record<string, Program[]> {
  const map: Record<string, Program[]> = {};
  for (const c of CHANNELS) map[c.id] = getSchedule(c, day);
  return map;
}

/** Programas destacados de la franja de máxima audiencia */
export function primeTimePicks(day: number): Program[] {
  const all = Object.values(getDaySchedule(day)).flat();
  return all
    .filter((p) => p.start >= 1200 && p.start <= 1380 && p.duration >= 45)
    .sort((a, b) => b.duration - a.duration)
    .slice(0, 12)
    .sort((a, b) => a.start - b.start)
    .slice(0, 8);
}

export const CATEGORY_STYLE: Record<Category, { fg: string; bg: string; dot: string }> = {
  Informativos: { fg: "text-rose-300", bg: "bg-rose-500/15", dot: "bg-rose-400" },
  Series: { fg: "text-violet-300", bg: "bg-violet-500/15", dot: "bg-violet-400" },
  Cine: { fg: "text-amber-300", bg: "bg-amber-500/15", dot: "bg-amber-400" },
  Deportes: { fg: "text-emerald-300", bg: "bg-emerald-500/15", dot: "bg-emerald-400" },
  Documentales: { fg: "text-teal-300", bg: "bg-teal-500/15", dot: "bg-teal-400" },
  Infantil: { fg: "text-pink-300", bg: "bg-pink-500/15", dot: "bg-pink-400" },
  Magacín: { fg: "text-sky-300", bg: "bg-sky-500/15", dot: "bg-sky-400" },
  Entretenimiento: { fg: "text-orange-300", bg: "bg-orange-500/15", dot: "bg-orange-400" },
  Música: { fg: "text-fuchsia-300", bg: "bg-fuchsia-500/15", dot: "bg-fuchsia-400" },
  Otros: { fg: "text-zinc-300", bg: "bg-zinc-500/15", dot: "bg-zinc-400" },
};

export const ALL_CATEGORIES: Category[] = [
  "Informativos",
  "Series",
  "Cine",
  "Deportes",
  "Documentales",
  "Infantil",
  "Magacín",
  "Entretenimiento",
  "Música",
  "Otros",
];
