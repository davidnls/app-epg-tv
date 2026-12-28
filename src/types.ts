export type Category =
  | "Informativos"
  | "Series"
  | "Cine"
  | "Deportes"
  | "Documentales"
  | "Infantil"
  | "Magacín"
  | "Entretenimiento"
  | "Música"
  | "Otros";

export type ChannelGroup =
  | "Entretenimiento"
  | "Cine y series"
  | "Deportes"
  | "Documentales"
  | "Infantil"
  | "Noticias";

export type Channel = {
  id: string;
  name: string;
  short: string;
  number: number;
  group: string;
  brand: [string, string];
  quality: "HD" | "UHD";
  /** Solo en el modo demo: tipo de parrilla generada */
  archetype?: Archetype;
  /** Logotipo real (XMLTV <icon src>) */
  icon?: string;
};

export type Program = {
  id: string;
  channelId: string;
  day: number;
  start: number; // minutes from 00:00
  duration: number;
  title: string;
  sub?: string;
  cat: Category;
  desc: string;
  rating: string;
  live?: boolean;
  isNew?: boolean;
  rerun?: boolean;
  season?: number;
  episode?: number;
  /** Marca temporal real (ms) de inicio/fin, cuando la fuente la aporta */
  startAt?: number;
  endAt?: number;
};

export type Archetype =
  | "general"
  | "general2"
  | "general3"
  | "cultural"
  | "news"
  | "kids"
  | "kids2"
  | "premium"
  | "sports"
  | "movies"
  | "docs"
  | "docs2"
  | "series";

export type Reminder = {
  programId: string;
  channelId: string;
  channelName: string;
  title: string;
  /** Inicio real del programa (epoch ms) */
  at: number;
  /** Fin real del programa (epoch ms) */
  end: number;
  /** Minutos de antelación del aviso (0 = al empezar) */
  lead: number;
  /** Ya se ha lanzado el aviso */
  fired?: boolean;
  /** El programa ya había terminado cuando se abrió la app */
  missed?: boolean;
};
