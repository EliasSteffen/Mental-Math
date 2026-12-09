// Wortliste Deutsch für „Schon gesehen?“ (PLAN-v17 §2.6): geläufige, konkrete, neutrale Substantive mit 3–8 Buchstaben,
// großgeschrieben, ohne Eigennamen, Marken und Belastendes. Dazu Paare, die sich in genau einem Buchstaben unterscheiden
// („Haus“ / „Maus“); beide Wörter jedes Paares stehen auch in der Wortliste. Tests prüfen Längen, Dubletten und Paare.

const split = (s: string): string[] => s.split(/\s+/).filter(Boolean);

const BASIS: readonly string[] = split(`Apfel Birne Banane Kirsche Pflaume Traube Zitrone Orange Melone Beere Nuss Mandel Tomate Gurke Karotte Zwiebel
Pilz Salat Spinat Bohne Erbse Mais Reis Nudel Brot Brötchen Kuchen Torte Keks Butter Käse Milch Joghurt Sahne
Honig Zucker Salz Pfeffer Suppe Soße Wurst Schinken Fisch Huhn Braten Pizza Eis Bonbon Kaffee Tee
Saft Wasser Limonade Wein Bier Teller Tasse Becher Glas Gabel Löffel Messer Schüssel Topf Pfanne Kanne Flasche Dose Korb
Tüte Sack Eimer Tablett Kerze Lampe Tisch Stuhl Bank Sofa Sessel Bett Kissen Decke Matratze Schrank Regal Kommode Spiegel
Teppich Vorhang Fenster Tür Schloss Klingel Treppe Dach Wand Boden Keller Garage Balkon Terrasse Flur
Küche Bad Zimmer Dusche Wanne Seife Bürste Kamm Handtuch Föhn Besen Schaufel Lappen Schwamm Herd
Ofen Toaster Mixer Waage Uhr Wecker Radio Telefon Handy Computer Tastatur Maus Drucker
Kamera Foto Brief Karte Buch Heft Zeitung Seite Papier Stift Füller Lineal Schere
Kleber Tinte Mappe Ordner Tafel Kreide Rucksack Tasche Koffer Münze Schein Ring Kette Armband Brille Hut Mütze
Schal Jacke Mantel Hemd Bluse Hose Rock Kleid Pullover Socke Schuh Stiefel Sandale Gürtel Knopf Tuch Anzug
Krawatte Schirm Zelt Seil Nadel Faden Wolle Stoff Leder Holz Stein Sand Lehm Eisen Gold Silber Kupfer
Plastik Gummi Hammer Zange Säge Bohrer Schraube Nagel Leiter Farbe Pinsel Rolle Kabel Stecker Batterie Magnet Kompass
Hund Katze Pferd Kuh Schaf Ziege Schwein Esel Hase Ratte Igel Fuchs Wolf Bär Hirsch Reh Löwe Tiger
Affe Elefant Giraffe Zebra Nashorn Känguru Pinguin Delfin Wal Hai Robbe Hummer Muschel Schnecke Frosch Kröte
Schlange Eidechse Krokodil Vogel Adler Eule Falke Taube Spatz Ente Gans Schwan Storch Papagei Pfau
Hahn Biene Wespe Fliege Mücke Käfer Ameise Spinne Raupe Falter Libelle Grille Forelle Karpfen Hecht Lachs
Baum Busch Strauch Blume Rose Tulpe Nelke Lilie Gras Moos Farn Blatt Ast Zweig Wurzel Rinde Stamm Eiche Buche Birke
Tanne Fichte Kiefer Linde Weide Palme Kaktus Samen Knospe Wiese Feld Acker Wald Garten Park Hecke Zaun Tor Weg Pfad
Brücke Straße Gasse Platz Markt Laden Kiosk Bäcker Metzger Arzt Pilot Maler Koch Bauer Fischer Jäger Förster Lehrer
Schüler Kind Baby Mutter Vater Bruder Oma Opa Onkel Tante Freund Nachbar Gast Chef Zwerg Riese Prinz
König Ritter Pirat Clown Zauberer Fee Engel Hexe Mann Frau Junge Mädchen Dorf Stadt Land Insel Küste Strand
Meer See Fluss Bach Teich Quelle Hafen Schiff Boot Segel Anker Ruder Floß Fähre Tunnel Berg Hügel Tal Gipfel
Felsen Höhle Wüste Vulkan Himmel Wolke Regen Schnee Hagel Nebel Wind Sturm Blitz Donner Sonne Mond
Stern Planet Komet Frost Tau Pfütze Welle Auto Bus Zug Bahn Tram Taxi Traktor
Fahrrad Roller Rad Reifen Lenker Sattel Pedal Bremse Hupe Gleis Bahnhof Ticket Flugzeug Rakete
Ballon Ski Kutsche Wagen Karren Stall Scheune Mühle Turm Burg Kirche Kapelle Kloster Brunnen
Museum Theater Kino Zirkus Zoo Schule Rathaus Post Hotel Café Fabrik Büro
Apotheke Stadion Rutsche Schaukel Wippe Ball Puppe Teddy Klötze
Puzzle Spiel Würfel Schach Drachen Kreisel Murmel Flöte Geige Gitarre Klavier Trommel Trompete Harfe Orgel
Pauke Glocke Lied Tanz Chor Musik Bild Gemälde Statue Vase Schale Krug Rahmen Schleife Geschenk Paket
Kopf Haar Stirn Auge Nase Mund Lippe Zahn Zunge Ohr Kinn Wange Hals Nacken Schulter Arm Ellbogen Hand Finger Daumen
Brust Bauch Rücken Hüfte Bein Knie Fuß Zeh Ferse Haut Knochen Herz Lunge Magen Muskel Stunde Minute Woche
Monat Jahr Tag Nacht Morgen Abend Mittag Frühling Sommer Herbst Winter Montag Dienstag Mittwoch Freitag Samstag Sonntag
Ferien Urlaub Reise Ausflug Fest Feier Party Ostern Traum Idee Plan
Kreis Quadrat Dreieck Linie Punkt Ecke Kante Spitze Mitte Rand Ziel Stufe Reihe Stapel Haufen Paar Kiste Fach
Haken Griff Deckel Hebel Schalter Feder Rohr Schlauch Ventil Pumpe Motor Maschine
Roboter Fernglas Lupe Laterne Fackel Feuer Funke Asche Rauch Kohle Kamin
Ziegel Mörtel Beton Zement Gerüst Kran Bagger Spaten Harke Rechen Beet
Kürbis Rettich Lauch Sellerie Kohl Brokkoli Paprika Olive Feige Dattel Ananas Mango Kiwi Pfirsich
Aprikose Erdbeere Himbeere Walnuss Kastanie Eichel Zapfen
Hafer Weizen Roggen Gerste Mehl Teig Semmel Brezel Waffel Pudding Marzipan Lakritz Kaugummi Lutscher
Pommes Burger Nudeln Gulasch Eintopf Salami Senf Essig Marmor Granit Kristall Diamant Perle Rubin
Smaragd Opal Tresor Kasse Rechnung Zettel Notiz Etikett Stempel Siegel Umschlag
Schleier Schmuck Krone Zepter Thron Fahne Flagge Wappen Schild Schwert Bogen Pfeil Köcher Lanze Helm
Rüstung Kanone Globus Atlas Lexikon Märchen Roman Gedicht Rätsel Witz Skizze Plakat
Katalog Menü Rezept Zutat Gewürz Kräuter Minze Thymian Dill Lorbeer Vanille Zimt Ingwer
Muskat Safran Fenchel Anis Kümmel Mohn Sesam Raps Klee Veilchen Orchidee Lavendel Efeu Bambus
Schilf Distel Dorn Stachel Hornisse Hummel Zecke Floh Wurm Qualle Seestern Seepferd Krabbe Garnele Auster Aal Hering
Sardine Makrele Scholle Zander Barsch Molch Maulwurf Biber Otter Dachs
Marder Hamster Elch Rentier Lama Kamel Büffel Bison Gazelle
Gorilla Panda Koala Nilpferd Leopard Gepard Luchs Puma Panther Pelikan Flamingo
Kranich Reiher Möwe Kuckuck Amsel Drossel Meise Fink Star Rabe Krähe Elster Specht Lerche Schwalbe
Wachtel Fasan Strauß Kolibri Tukan Küken Lamm Kalb Fohlen Ferkel Welpe
Kätzchen Hirte Schäfer Reiter Läufer Taucher Segler Tänzer Sänger Maurer Tischler
Friseur Gärtner Fahrer Kapitän Matrose Soldat Wächter Richter Mönch Pfarrer Dichter
Sammler Händler Kunde Käufer Weinberg Obstbaum Birnbaum Nussbaum
Badehose Sandburg
Ampel
Parkbank Hütte
Mikrofon
Kassette Triangel Tamburin Xylofon Posaune
Oboe Fagott Cello Bratsche Gewitter
`);

/** Ähnliche Paare: unterscheiden sich in genau einem Buchstaben, beide sind geläufige Substantive. */
export const SEEN_PAIRS_DE: readonly (readonly [string, string])[] = split(`
Haus-Maus Hand-Land Sand-Rand Wand-Band Tisch-Fisch Rad-Bad Rad-Rat Dach-Fach
Fach-Bach Bach-Dach Nase-Hase Hase-Vase Hase-Hose Hose-Dose Dose-Rose Tasse-Kasse
Tasse-Gasse Kamm-Damm Kamm-Lamm Mund-Hund Mund-Mond Mund-Bund Rind-Kind Kind-Wind
Wiese-Riese Rolle-Wolle Wolle-Welle Wolke-Wolle Welle-Zelle Gabel-Kabel Kabel-Nabel Kamel-Kabel
Nadel-Nabel Waage-Wange Wange-Zange Tanne-Kanne Kanne-Panne Tanne-Tonne Sonne-Tonne Kanne-Kante
Matte-Latte Latte-Watte Katze-Tatze Linde-Rinde Rinde-Binde Binde-Winde Fuchs-Luchs Wolf-Golf
Gold-Golf Post-Rost Dorn-Korn Korn-Horn Dorf-Dorn Dorf-Torf Topf-Kopf Kopf-Zopf
Zelt-Welt Feld-Geld Bein-Wein Schal-Schaf Brot-Boot Ohr-Uhr Fass-Pass Seil-Teil
Seil-Beil Beil-Bein Besen-Wesen Hafen-Haken Mantel-Mandel Hahn-Bahn Bahn-Zahn Zahn-Zahl
Zahl-Wahl Seite-Saite Faden-Laden Gast-Mast Mast-Last Kiste-Liste Turm-Wurm Sturm-Sturz
Ziel-Kiel Kiel-Kies Tuch-Buch Stern-Stein Löwe-Möwe Ente-Ende Hecke-Decke Bürste-Würste
Zunge-Lunge Zunge-Zange Knopf-Kropf Birne-Birke Ball-Wall Halle-Falle Falle-Galle Stall-Stahl
Stuhl-Stahl Nest-Fest Nest-Rest Bluse-Blase Hirt-Hirn Boden-Bogen Rock-Bock Rock-Dock
Gans-Gang Bild-Wild Bier-Tier Tor-Ton Tee-See Baum-Raum Baum-Saum Stiel-Spiel
Ziege-Wiege Liege-Wiege Liege-Ziege Fliege-Fliese Reis-Reif Fest-Rest Sack-Pack
`).map((p) => p.split('-') as [string, string]);

export const WORDS_SEEN_DE: readonly string[] = [...new Set([...BASIS, ...SEEN_PAIRS_DE.flat()])];
