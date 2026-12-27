// Wortlisten Deutsch für Wortsalat und Gegenteil (Sprache). Kuratiert: geläufige Wörter, keine Umlaute und kein ß im
// Wortsalat (Buchstaben-Kacheln), keine Wörter, die zugleich Anagramm eines anderen geläufigen Wortes sind
// (z. B. NADEL/LADEN, LAMPE/PALME, INSEL/LINSE, NEBEL/LEBEN, ORANGE/ORGANE). Tests prüfen Länge und Dubletten.
import type { OppositeEntry } from './opposite.ts';

/** Wortsalat: Wörter nach Länge 4 … 8 (Stufe 0 … 4). */
export const ANAGRAM_DE: readonly (readonly string[])[] = [
  ['BAUM', 'HAUS', 'BROT', 'HUND', 'MOND', 'WALD', 'BERG', 'BUCH', 'HAND', 'KOPF', 'ZAHL', 'BALL', 'SAFT', 'TOPF', 'GOLD',
    'WOLF', 'WIND', 'SAND', 'BURG', 'DACH', 'BETT', 'ZELT', 'MAUS', 'HERZ', 'PILZ', 'KORB', 'SOFA', 'AUTO', 'HELD', 'FELD'],
  ['TISCH', 'FISCH', 'STUHL', 'VOGEL', 'APFEL', 'BLUME', 'WOLKE', 'KATZE', 'PFERD', 'MILCH', 'STERN', 'KERZE', 'GABEL',
    'HONIG', 'BIRNE', 'BRIEF', 'TASSE', 'MAUER', 'BLATT', 'SCHAF', 'SONNE', 'REGEN', 'KLEID', 'JACKE', 'FARBE', 'ZANGE',
    'SPIEL', 'WURST', 'KUGEL', 'KISTE'],
  ['GARTEN', 'ZUCKER', 'TOMATE', 'PAPIER', 'KAFFEE', 'KUCHEN', 'SCHULE', 'BRUDER', 'MUTTER', 'WASSER', 'KIRCHE', 'STRAND',
    'HIMMEL', 'WINTER', 'SOMMER', 'HERBST', 'BANANE', 'SCHERE', 'KOFFER', 'KAMERA', 'FREUND', 'ZIMMER', 'TELLER', 'MESSER',
    'SCHIFF', 'SCHNEE', 'SOCKEN', 'NUDELN', 'DRACHE', 'PINSEL', 'KISSEN'],
  ['FLASCHE', 'TEPPICH', 'SPIEGEL', 'STIEFEL', 'ZEITUNG', 'FENSTER', 'SCHRANK', 'KLAVIER', 'GITARRE', 'TROMMEL', 'ELEFANT',
    'PINGUIN', 'SCHLOSS', 'KOMPASS', 'LAKRITZ', 'ZWIEBEL', 'KIRSCHE', 'LEUCHTE', 'FAHRRAD', 'DIAMANT', 'MUSCHEL', 'HAMSTER',
    'PAPAGEI', 'SCHWEIN', 'KONZERT', 'GEBIRGE', 'TAUCHER', 'VORHANG', 'GESICHT', 'ZITRONE'],
  ['GESCHENK', 'RUCKSACK', 'KASTANIE', 'APOTHEKE', 'TEEKANNE', 'PYRAMIDE', 'KROKODIL', 'GEWITTER', 'FLUGZEUG', 'KASSETTE',
    'MATRATZE', 'KRAWATTE', 'ZAUBERER', 'SCHLANGE', 'SCHAUKEL', 'ZYLINDER', 'FERNROHR', 'BAUSTEIN', 'ERDBEERE', 'HANDTUCH',
    'MITTWOCH', 'SCHNECKE', 'KOCHBUCH', 'AQUARIUM', 'FLAMINGO', 'SEESTERN'],
];

/** Gegenteil: leicht (Stufe 0–1), mittel (2–3, mit naheliegender Falle), schwer (4). */
export const OPPOSITES_DE: readonly (readonly OppositeEntry[])[] = [
  [
    ['heiß', 'kalt', 'a'], ['groß', 'klein', 'a'], ['jung', 'alt', 'a'], ['hell', 'dunkel', 'a'], ['schnell', 'langsam', 'a'],
    ['laut', 'leise', 'a'], ['voll', 'leer', 'a'], ['lang', 'kurz', 'a'], ['dick', 'dünn', 'a'], ['nass', 'trocken', 'a'],
    ['hart', 'weich', 'a'], ['schwer', 'leicht', 'a'], ['früh', 'spät', 'a'], ['reich', 'arm', 'a'], ['stark', 'schwach', 'a'],
    ['teuer', 'billig', 'a'], ['sauber', 'schmutzig', 'a'], ['gut', 'schlecht', 'a'], ['richtig', 'falsch', 'a'],
    ['offen', 'geschlossen', 'a'],
    ['kommen', 'gehen', 'v'], ['lachen', 'weinen', 'v'], ['geben', 'nehmen', 'v'], ['fragen', 'antworten', 'v'],
    ['kaufen', 'verkaufen', 'v'], ['gewinnen', 'verlieren', 'v'], ['öffnen', 'schließen', 'v'], ['sitzen', 'stehen', 'v'],
    ['Tag', 'Nacht', 'n'], ['Anfang', 'Ende', 'n'], ['Freund', 'Feind', 'n'], ['Sommer', 'Winter', 'n'], ['Krieg', 'Frieden', 'n'],
    ['Sieg', 'Niederlage', 'n'], ['Eingang', 'Ausgang', 'n'],
  ],
  [
    ['fleißig', 'faul', 'a', 'eifrig'], ['mutig', 'feige', 'a', 'tapfer'], ['ehrlich', 'verlogen', 'a', 'aufrichtig'],
    ['großzügig', 'geizig', 'a', 'spendabel'], ['ordentlich', 'schlampig', 'a', 'sorgfältig'], ['klug', 'dumm', 'a', 'schlau'],
    ['selten', 'häufig', 'a', 'rar'], ['einfach', 'schwierig', 'a', 'simpel'], ['gesund', 'krank', 'a', 'fit'],
    ['glücklich', 'traurig', 'a', 'froh'], ['künstlich', 'natürlich', 'a', 'synthetisch'], ['ruhig', 'hektisch', 'a', 'gelassen'],
    ['modern', 'altmodisch', 'a', 'aktuell'], ['bekannt', 'fremd', 'a', 'vertraut'], ['streng', 'nachsichtig', 'a', 'hart'],
    ['breit', 'schmal', 'a', 'weit'],
    ['erlauben', 'verbieten', 'v', 'gestatten'], ['loben', 'tadeln', 'v', 'preisen'], ['steigen', 'sinken', 'v', 'klettern'], ['annehmen', 'ablehnen', 'v', 'akzeptieren'], ['verstecken', 'zeigen', 'v', 'verbergen'],
    ['bauen', 'abreißen', 'v', 'errichten'], ['erinnern', 'vergessen', 'v', 'gedenken'],
    ['Mangel', 'Überfluss', 'n', 'Knappheit'], ['Ursache', 'Wirkung', 'n', 'Grund'], ['Theorie', 'Praxis', 'n', 'These'],
    ['Stärke', 'Schwäche', 'n', 'Kraft'], ['Vorteil', 'Nachteil', 'n', 'Nutzen'], ['Mehrheit', 'Minderheit', 'n', 'Mehrzahl'],
    ['Import', 'Export', 'n', 'Einfuhr'], ['Angebot', 'Nachfrage', 'n', 'Offerte'], ['Ebbe', 'Flut', 'n', 'Gezeiten'],
  ],
  [
    ['optimistisch', 'pessimistisch', 'a', 'zuversichtlich'], ['konkret', 'abstrakt', 'a', 'greifbar'],
    ['objektiv', 'subjektiv', 'a', 'sachlich'], ['konvex', 'konkav', 'a', 'gewölbt'], ['explizit', 'implizit', 'a', 'ausdrücklich'],
    ['aktiv', 'passiv', 'a', 'tätig'], ['chronisch', 'akut', 'a', 'dauerhaft'], ['extrovertiert', 'introvertiert', 'a', 'gesellig'], ['temporär', 'permanent', 'a', 'vorübergehend'], ['analog', 'digital', 'a', 'entsprechend'],
    ['homogen', 'heterogen', 'a', 'einheitlich'], ['progressiv', 'konservativ', 'a', 'fortschrittlich'],
    ['expandieren', 'schrumpfen', 'v', 'wachsen'], ['addieren', 'subtrahieren', 'v', 'summieren'], ['beschleunigen', 'bremsen', 'v', 'antreiben'],
    ['aufwerten', 'abwerten', 'v', 'verbessern'],
    ['Inflation', 'Deflation', 'n', 'Teuerung'], ['Zentrum', 'Peripherie', 'n', 'Mitte'], ['Chaos', 'Ordnung', 'n', 'Wirrwarr'],
    ['Konsens', 'Dissens', 'n', 'Einigkeit'], ['Prolog', 'Epilog', 'n', 'Vorwort'], ['Maximum', 'Minimum', 'n', 'Höchstwert'],
  ],
];
