// Word list, English, for "Seen it?" (PLAN-v17 §2.6): common, concrete, neutral nouns of 3–8 letters, lower case, no
// proper names, brands or upsetting words. Plus pairs that differ in exactly one letter ("house" / "mouse"); both words
// of every pair are also in the word list. Tests check lengths, duplicates and pairs.

const split = (s: string): string[] => s.split(/\s+/).filter(Boolean);

const BASIS: readonly string[] = split(`apple pear banana cherry plum grape lemon orange melon berry nut almond tomato cucumber carrot onion garlic potato
mushroom salad spinach bean pea corn rice noodle bread bun cake cookie butter cheese milk yogurt cream honey jam sugar
salt pepper soup sauce sausage ham egg fish chicken roast pizza candy coffee tea juice water wine beer plate
cup mug glass fork spoon knife bowl pot pan kettle bottle jar can basket bag sack bucket tray candle lamp table chair
bench sofa armchair bed pillow blanket mattress cupboard shelf drawer mirror carpet rug curtain window door lock key
bell stairs roof wall floor ceiling cellar garage balcony hall kitchen bathroom bedroom shower bath soap brush comb
towel broom shovel cloth sponge stove oven fridge toaster mixer scale clock radio phone mobile computer keyboard mouse
screen printer camera photo letter card book notebook paper pen pencil ruler scissors glue ink folder board chalk
backpack suitcase wallet coin ring necklace bracelet glasses hat cap scarf glove jacket coat shirt blouse trousers
skirt dress sweater sock shoe boot sandal belt button tie suit umbrella tent rope needle thread wool cotton silk
leather wood stone sand clay iron gold silver copper steel plastic rubber hammer pliers saw drill screw nail ladder
paint roller cable plug battery magnet compass dog cat horse cow sheep goat pig donkey rabbit hare mouse rat hedgehog
fox wolf bear deer lion tiger monkey ape elephant giraffe zebra rhino panda koala whale shark seal dolphin lobster
crab oyster snail frog toad snake lizard turtle bird eagle owl falcon dove sparrow duck goose swan stork parrot
peacock rooster hen chick bee wasp fly gnat beetle ant spider moth cricket trout salmon pike carp eel
herring tree bush shrub flower rose tulip daisy lily grass moss fern leaf branch twig root bark trunk oak beech
birch pine fir elm willow palm cactus seed bud meadow field farm forest garden park hedge fence gate path bridge
road street lane square market shop store baker butcher doctor nurse pilot painter cook farmer fisher hunter
teacher pupil child baby mother father brother sister uncle aunt friend neighbor guest boss dwarf giant prince
queen king knight pirate clown wizard fairy angel witch man woman boy girl village town city island coast beach
sea lake river creek pond spring harbor ship boat sail anchor oar raft ferry tunnel mountain hill valley
peak cliff cave desert jungle volcano sky cloud rain snow hail fog wind storm thunder sun moon star planet comet
rainbow frost dew puddle wave tide car bus train tram taxi truck tractor bike scooter wheel tire handle saddle
pedal brake horn track station ticket plane rocket balloon sled ski wagon cart stable barn mill tower castle
church chapel fountain statue museum theater cinema circus zoo school library bank hotel cafe factory office
pharmacy stadium slide swing seesaw ball doll puzzle game dice chess kite top marble flute violin guitar piano
drum trumpet harp organ song dance choir music picture painting vase bowl jug frame ribbon gift parcel head hair
brow eye nose mouth lip tooth tongue ear chin cheek neck shoulder arm elbow hand finger thumb nail chest belly
back hip leg knee foot toe heel skin bone heart lung stomach muscle hour minute week month year day night
morning evening noon spring summer autumn winter holiday trip picnic party feast dream idea plan circle square
triangle line dot corner edge tip middle rim goal step row stack pile pair box crate hook lid lever switch spring
pipe hose valve pump motor engine machine robot lens flame fire spark ash smoke coal chimney brick cement crane
spade rake bed pumpkin radish leek celery cabbage pepper olive fig date mango kiwi peach apricot
hazelnut walnut chestnut acorn cone oat wheat rye barley flour dough pretzel waffle pudding candy lollipop fries
burger pasta stew salami mustard vinegar oil marble granite crystal diamond pearl ruby emerald amber opal safe
bill receipt note label stamp seal envelope veil jewel crown throne flag shield sword bow arrow quiver lance
helmet armor cannon globe atlas novel poem riddle joke drawing sketch poster menu recipe spice herb mint thyme
dill laurel vanilla ginger nutmeg saffron fennel anise sesame clover orchid lavender ivy bamboo reed thistle
thorn hornet worm prawn tuna sardine sole perch newt mole beaver otter badger weasel hamster bat moose
reindeer llama camel buffalo bison gazelle gorilla leopard cheetah lynx puma panther pelican flamingo crane heron
gull cuckoo thrush finch crow raven magpie lark swallow quail pheasant ostrich toucan lamb calf foal piglet puppy
kitten shepherd rider runner swimmer diver sailor dancer singer mason barber gardener driver captain
soldier guard judge monk priest poet sculptor trader buyer customer snowman icicle snowball swimsuit
hammock windmill stamp postcard trail cabin campfire match lighter bulb socket speaker
headset album notebook disc tape triangle clarinet oboe cello banjo bagpipe thunder sundial bonfire
coconut papaya lime raisin plank beam gutter attic shed hut barrel tank tunnel signpost
pavement lantern torch wardrobe cushion stool hanger iron blender kettle grill pillar arch tile shelf rack hanger
anvil chisel wrench trowel hoe bolt wire chain hinge spring nozzle funnel sieve ladle whisk tongs peeler grater
napkin teapot teacup saucer pitcher goblet carafe flask thermos lunchbox
`);

/** Similar pairs: unterscheiden sich in genau einem Buchstaben, beide sind geläufige Substantive. */
export const SEEN_PAIRS_EN: readonly (readonly [string, string])[] = split(`
house-mouse horse-house mouse-moose goose-moose nurse-purse mouth-month cat-hat bat-hat
bat-cat rat-cat mat-rat cap-map map-mat pan-pen pen-hen bag-bug
bug-rug rug-mug mug-jug pig-wig wig-fig dog-log log-fog fog-hog
box-fox cow-bow bow-row sun-bun hand-land land-sand sand-band band-hand
wall-ball ball-bell coat-boat boat-goat goat-moat coat-coal coal-foal foal-goal
cake-lake lake-lace lace-face lace-lane lane-line line-lime pine-line wine-pine
wine-wire wing-wine king-wing ring-king rose-nose rose-rope robe-rope robe-rose
tail-nail nail-mail mail-sail sail-soil soil-foil rail-mail pail-rail pail-pair
pair-hair pear-bear bear-beer beer-deer pear-peak peak-beak beak-bean bean-beam
beam-seam seam-seal seal-seat seat-meat meat-heat seal-meal fork-cork cork-pork
fork-pork pork-park park-bark bark-barn barn-yarn yarn-yard dart-cart cart-card
card-cord cord-word word-wood wood-wool wood-hood hood-hook hook-hoof hoof-roof
roof-room room-boom room-rook rook-rock rock-sock sock-sack sack-back back-pack
pack-rack back-bank bank-band bank-tank pump-bump bump-lump lump-lamp mask-mast
dust-rust nest-vest neck-deck deck-duck duck-dock dock-lock stack-stock stock-stick
stake-stage snake-stake cup-pup top-tip tip-lip lip-hip mop-map pot-pet
pet-pen pen-pin pin-pan pan-fan fan-van van-vat vat-bat pit-pot
pit-pin tie-pie pie-pig pig-peg peg-leg boot-book book-cook cook-hook
boot-boat boot-foot foot-soot root-roof boot-root bolt-colt colt-coat dish-fish
chair-choir chair-chain beach-peach beach-bench bench-bunch stone-store store-stove cone-bone
bone-tone cone-cane cane-cave cave-cage cage-page cake-cage vase-case case-cake
rice-dice tide-tire tide-side side-site site-kite mile-mule tile-tale tire-tile
coin-corn corn-horn tea-sea sea-pea tea-pea toad-road road-load load-loaf
loaf-leaf grain-brain brain-train train-drain drain-grain
`).map((p) => p.split('-') as [string, string]);

export const WORDS_SEEN_EN: readonly string[] = [...new Set([...BASIS, ...SEEN_PAIRS_EN.flat()])];
