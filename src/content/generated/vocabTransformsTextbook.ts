import type { VocabTransformMap } from './types'

/**
 * 영어Ⅱ 능률(오선영) 2과·4과 어휘 변형 풀 (110개 표현 × 9후보 = 990후보)
 * Key format: `${passageId}:${globalSentenceIndex}:${phrase}`
 */
export const vocabTransformsTextbook: VocabTransformMap = {
  // =========================================================================
  // 2과: The World of Scientific Discovery (tb-neungyul-2-l2, 55 focus units)
  // =========================================================================
  'tb-neungyul-2-l2:0:domain': {
    syn: ['field', 'realm', 'sphere'],
    ant: ['void', 'vacuum', 'wasteland'],
    skew: ['harbor', 'meadow', 'balcony'],
  },
  'tb-neungyul-2-l2:0:exclusively': {
    syn: ['solely', 'strictly', 'entirely'],
    ant: ['openly', 'broadly', 'universally'],
    skew: ['quietly', 'swiftly', 'gently'],
  },
  'tb-neungyul-2-l2:1:ordinary': {
    syn: ['everyday', 'commonplace', 'average'],
    ant: ['elite', 'extraordinary', 'privileged'],
    skew: ['coastal', 'wooden', 'tropical'],
  },
  'tb-neungyul-2-l2:2:perception': {
    syn: ['view', 'impression', 'notion'],
    ant: ['blindness', 'oblivion', 'misconception'],
    skew: ['freight', 'foliage', 'pottery'],
  },
  'tb-neungyul-2-l2:3:advancement': {
    syn: ['progress', 'progression', 'elevation'],
    ant: ['decline', 'regression', 'deterioration'],
    skew: ['harvest', 'shipment', 'auction'],
  },
  'tb-neungyul-2-l2:4:numerous': {
    syn: ['countless', 'abundant', 'plentiful'],
    ant: ['scarce', 'rare', 'minimal'],
    skew: ['brittle', 'humid', 'hollow'],
  },
  'tb-neungyul-2-l2:4:accomplishments': {
    syn: ['achievements', 'milestones', 'breakthroughs'],
    ant: ['failures', 'setbacks', 'defeats'],
    skew: ['invoices', 'orchards', 'lanterns'],
  },
  'tb-neungyul-2-l2:6:evolution': {
    syn: ['development', 'transformation', 'progression'],
    ant: ['stagnation', 'extinction', 'collapse'],
    skew: ['irrigation', 'punctuation', 'ventilation'],
  },
  'tb-neungyul-2-l2:7:time-consuming': {
    syn: ['laborious', 'tedious', 'protracted'],
    ant: ['effortless', 'instantaneous', 'swift'],
    skew: ['waterproof', 'edible', 'audible'],
  },
  'tb-neungyul-2-l2:8:classify': {
    syn: ['categorize', 'sort', 'group'],
    ant: ['jumble', 'scramble', 'mingle'],
    skew: ['evacuate', 'celebrate', 'decorate'],
  },
  'tb-neungyul-2-l2:9:individually': {
    syn: ['separately', 'singly', 'independently'],
    ant: ['collectively', 'jointly', 'as a whole'],
    skew: ['audibly', 'nervously', 'cheerfully'],
  },
  'tb-neungyul-2-l2:10:tremendous': {
    syn: ['massive', 'vast', 'colossal'],
    ant: ['negligible', 'trivial', 'minimal'],
    skew: ['ceramic', 'velvet', 'lunar'],
  },
  'tb-neungyul-2-l2:12:remaining': {
    syn: ['leftover', 'residual', 'unprocessed'],
    ant: ['completed', 'finished', 'settled'],
    skew: ['adjacent', 'synthetic', 'outdoor'],
  },
  'tb-neungyul-2-l2:13:complained': {
    syn: ['grumbled', 'protested', 'lamented'],
    ant: ['boasted', 'rejoiced', 'bragged'],
    skew: ['migrated', 'stumbled', 'whispered'],
  },
  'tb-neungyul-2-l2:14:turn to': {
    syn: ['rely on', 'resort to', 'consult'],
    ant: ['avoid', 'shun', 'ignore'],
    skew: ['inherit', 'escort', 'resemble'],
  },
  'tb-neungyul-2-l2:15:launching': {
    syn: ['initiating', 'inaugurating', 'establishing'],
    ant: ['halting', 'terminating', 'abolishing'],
    skew: ['roasting', 'folding', 'carving'],
  },
  'tb-neungyul-2-l2:16:interface': {
    syn: ['layout', 'dashboard', 'workspace'],
    ant: ['barrier', 'obstacle', 'bottleneck'],
    skew: ['peninsula', 'cathedral', 'monument'],
  },
  'tb-neungyul-2-l2:17:participate': {
    syn: ['take part', 'engage', 'join in'],
    ant: ['withdraw', 'abstain', 'opt out'],
    skew: ['hibernate', 'perspire', 'improvise'],
  },
  'tb-neungyul-2-l2:18:brief': {
    syn: ['short', 'concise', 'succinct'],
    ant: ['lengthy', 'prolonged', 'tedious'],
    skew: ['metallic', 'glacial', 'fragrant'],
  },
  'tb-neungyul-2-l2:19:features': {
    syn: ['traits', 'characteristics', 'attributes'],
    ant: ['flaws', 'defects', 'omissions'],
    skew: ['receipts', 'blankets', 'curtains'],
  },
  'tb-neungyul-2-l2:21:spiral': {
    syn: ['coil', 'helix', 'vortex'],
    ant: ['straight line', 'flat plane', 'rigid bar'],
    skew: ['pavilion', 'fountain', 'windmill'],
  },
  'tb-neungyul-2-l2:22:effectively': {
    syn: ['efficiently', 'competently', 'accurately'],
    ant: ['poorly', 'ineptly', 'inaccurately'],
    skew: ['politely', 'softly', 'bravely'],
  },
  'tb-neungyul-2-l2:23:spread the word': {
    syn: ['publicize the news', 'raise awareness', 'circulate information'],
    ant: ['suppress the news', 'hush up talk', 'hide the facts'],
    skew: ['write a poem', 'compose a song', 'paint a mural'],
  },
  'tb-neungyul-2-l2:24:classifications': {
    syn: ['categorizations', 'groupings', 'taxonomies'],
    ant: ['omissions', 'distortions', 'mismatches'],
    skew: ['reservations', 'sculptures', 'symphonies'],
  },
  'tb-neungyul-2-l2:27:decades': {
    syn: ['many years', 'generations', 'a lifetime'],
    ant: ['mere seconds', 'a brief moment', 'a split second'],
    skew: ['corridors', 'backpacks', 'envelopes'],
  },
  'tb-neungyul-2-l2:29:platforms': {
    syn: ['hubs', 'portals', 'venues'],
    ant: ['dead ends', 'barriers', 'blind alleys'],
    skew: ['glaciers', 'volcanoes', 'canyons'],
  },
  'tb-neungyul-2-l2:30:registered': {
    syn: ['enrolled', 'subscribed', 'affiliated'],
    ant: ['banned', 'expelled', 'unlisted'],
    skew: ['refrigerated', 'embroidered', 'illuminated'],
  },
  'tb-neungyul-2-l2:31:a wide range of': {
    syn: ['a broad variety of', 'a diverse array of', 'an extensive spectrum of'],
    ant: ['a tiny selection of', 'a narrow handful of', 'a limited trickle of'],
    skew: ['a narrow corridor of', 'a wooden crate of', 'a distant echo of'],
  },
  'tb-neungyul-2-l2:32:get involved': {
    syn: ['join in', 'take part', 'pitch in'],
    ant: ['stay out', 'stand aside', 'keep away'],
    skew: ['cool down', 'wake up', 'dress up'],
  },
  'tb-neungyul-2-l2:33:informal': {
    syn: ['unofficial', 'unstructured', 'independent'],
    ant: ['official', 'institutional', 'accredited'],
    skew: ['amber', 'alpine', 'aromatic'],
  },
  'tb-neungyul-2-l2:34:exceptional': {
    syn: ['extraordinary', 'remarkable', 'outstanding'],
    ant: ['mediocre', 'unimpressive', 'inferior'],
    skew: ['horizontal', 'spherical', 'perpendicular'],
  },
  'tb-neungyul-2-l2:36:notice': {
    syn: ['spot', 'detect', 'observe'],
    ant: ['overlook', 'miss', 'disregard'],
    skew: ['borrow', 'deliver', 'unpack'],
  },
  'tb-neungyul-2-l2:37:stretch': {
    syn: ['extend', 'span', 'reach'],
    ant: ['shrink', 'contract', 'recede'],
    skew: ['commute', 'applaud', 'hesitate'],
  },
  'tb-neungyul-2-l2:38:remained': {
    syn: ['stayed', 'lingered', 'persisted'],
    ant: ['vanished', 'faded', 'disappeared'],
    skew: ['translated', 'negotiated', 'graduated'],
  },
  'tb-neungyul-2-l2:39:possessed': {
    syn: ['exhibited', 'displayed', 'featured'],
    ant: ['lacked', 'forfeited', 'missed'],
    skew: ['repaired', 'rehearsed', 'harvested'],
  },
  'tb-neungyul-2-l2:39:notably': {
    syn: ['distinctly', 'markedly', 'strikingly'],
    ant: ['barely', 'marginally', 'scarcely'],
    skew: ['annually', 'illegally', 'financially'],
  },
  'tb-neungyul-2-l2:40:unfamiliar': {
    syn: ['unknown', 'unrecognized', 'unidentified'],
    ant: ['ordinary', 'everyday', 'identifiable'],
    skew: ['antique', 'elastic', 'acoustic'],
  },
  'tb-neungyul-2-l2:44:confirmed': {
    syn: ['verified', 'corroborated', 'affirmed'],
    ant: ['denied', 'refuted', 'dismissed'],
    skew: ['painted', 'planted', 'baked'],
  },
  'tb-neungyul-2-l2:44:resemble': {
    syn: ['look like', 'mirror', 'parallel'],
    ant: ['differ from', 'contrast with', 'diverge from'],
    skew: ['boil', 'knit', 'sculpt'],
  },
  'tb-neungyul-2-l2:45:properly': {
    syn: ['thoroughly', 'adequately', 'rigorously'],
    ant: ['poorly', 'superficially', 'carelessly'],
    skew: ['loudly', 'fondly', 'casually'],
  },
  'tb-neungyul-2-l2:46:funded': {
    syn: ['sponsored', 'financed', 'backed'],
    ant: ['canceled', 'defunded', 'suspended'],
    skew: ['sketched', 'folded', 'trimmed'],
  },
  'tb-neungyul-2-l2:47:gather': {
    syn: ['collect', 'compile', 'assemble'],
    ant: ['delete', 'discard', 'scatter'],
    skew: ['iron', 'peel', 'tune'],
  },
  'tb-neungyul-2-l2:48:in progress': {
    syn: ['underway', 'ongoing', 'active'],
    ant: ['concluded', 'terminated', 'abandoned'],
    skew: ['on display', 'in storage', 'under repair'],
  },
  'tb-neungyul-2-l2:49:In honor of': {
    syn: ['In tribute to', 'In recognition of', 'Out of respect for'],
    ant: ['In spite of', 'In defiance of', 'With disregard for'],
    skew: ['In front of', 'On top of', 'Across from'],
  },
  'tb-neungyul-2-l2:50:stands for': {
    syn: ['represents', 'denotes', 'signifies'],
    ant: ['conceals', 'obscures', 'contradicts'],
    skew: ['weighs', 'fetches', 'rents'],
  },
  'tb-neungyul-2-l2:51:acknowledged': {
    syn: ['recognized', 'admitted', 'conceded'],
    ant: ['disputed', 'denied', 'rejected'],
    skew: ['excavated', 'irrigated', 'decorated'],
  },
  'tb-neungyul-2-l2:51:dedicated': {
    syn: ['committed', 'devoted', 'tireless'],
    ant: ['indifferent', 'apathetic', 'halfhearted'],
    skew: ['cylindrical', 'suburban', 'biodegradable'],
  },
  'tb-neungyul-2-l2:51:deserve the credit': {
    syn: ['earn the recognition', 'merit the praise', 'warrant the honor'],
    ant: ['bear the blame', 'incur the penalty', 'face the criticism'],
    skew: ['pay the tariff', 'rent the studio', 'board the shuttle'],
  },
  'tb-neungyul-2-l2:52:unnoticed': {
    syn: ['overlooked', 'unrecognized', 'unobserved'],
    ant: ['widely known', 'prominent', 'conspicuous'],
    skew: ['unwrapped', 'unplugged', 'unlocked'],
  },
  'tb-neungyul-2-l2:53:proven': {
    syn: ['verified', 'substantiated', 'validated'],
    ant: ['disproven', 'refuted', 'debunked'],
    skew: ['shipped', 'brewed', 'molded'],
  },
  'tb-neungyul-2-l2:54:collaborate': {
    syn: ['work together', 'cooperate', 'partner'],
    ant: ['compete', 'clash', 'part ways'],
    skew: ['evaporate', 'meditate', 'overheat'],
  },
  'tb-neungyul-2-l2:56:advance': {
    syn: ['promote', 'propel', 'further'],
    ant: ['hinder', 'impede', 'obstruct'],
    skew: ['memorize', 'rehearse', 'illustrate'],
  },
  'tb-neungyul-2-l2:57:capable of': {
    syn: ['competent in', 'adept at', 'equipped for'],
    ant: ['incapable of', 'unsuited for', 'disqualified from'],
    skew: ['adjacent to', 'grateful for', 'fond of'],
  },
  'tb-neungyul-2-l2:58:curiosity': {
    syn: ['inquisitiveness', 'wonder', 'eagerness'],
    ant: ['apathy', 'indifference', 'disinterest'],
    skew: ['humidity', 'velocity', 'salinity'],
  },
  'tb-neungyul-2-l2:59:volunteering': {
    syn: ['donating', 'dedicating', 'contributing'],
    ant: ['withholding', 'hoarding', 'sparing'],
    skew: ['polishing', 'sketching', 'wrapping'],
  },

  // =========================================================================
  // 4과: Create a Greener Tomorrow (tb-neungyul-2-l4, 55 focus units)
  // =========================================================================
  'tb-neungyul-2-l4:0:accidentally': {
    syn: ['unintentionally', 'inadvertently', 'by mistake'],
    ant: ['deliberately', 'intentionally', 'on purpose'],
    skew: ['fluently', 'gracefully', 'patiently'],
  },
  'tb-neungyul-2-l4:1:cracked': {
    syn: ['fractured', 'shattered', 'split'],
    ant: ['intact', 'undamaged', 'flawless'],
    skew: ['seasoned', 'polished', 'marinated'],
  },
  'tb-neungyul-2-l4:2:hesitating': {
    syn: ['reluctant', 'unwilling', 'disinclined'],
    ant: ['rushing', 'eager', 'determined'],
    skew: ['whistling', 'jogging', 'gardening'],
  },
  'tb-neungyul-2-l4:5:reasonable': {
    syn: ['sensible', 'logical', 'rational'],
    ant: ['absurd', 'irrational', 'unwise'],
    skew: ['melodic', 'sculptural', 'colorful'],
  },
  'tb-neungyul-2-l4:7:contributing to': {
    syn: ['adding to', 'worsening', 'fueling'],
    ant: ['alleviating', 'mitigating', 'curbing'],
    skew: ['replying to', 'listening to', 'pointing to'],
  },
  'tb-neungyul-2-l4:9:discarded': {
    syn: ['thrown-away', 'abandoned', 'cast-off'],
    ant: ['brand-new', 'preserved', 'cherished'],
    skew: ['handwoven', 'organic', 'imported'],
  },
  'tb-neungyul-2-l4:9:appliances': {
    syn: ['household machines', 'home gadgets', 'domestic devices'],
    ant: ['raw materials', 'natural minerals', 'unprocessed ores'],
    skew: ['manuscripts', 'tapestries', 'passports'],
  },
  'tb-neungyul-2-l4:10:toxic': {
    syn: ['poisonous', 'hazardous', 'noxious'],
    ant: ['harmless', 'benign', 'nontoxic'],
    skew: ['musical', 'dramatic', 'historical'],
  },
  'tb-neungyul-2-l4:10:hazard': {
    syn: ['threat', 'peril', 'menace'],
    ant: ['safeguard', 'blessing', 'benefit'],
    skew: ['tariff', 'chorus', 'compass'],
  },
  'tb-neungyul-2-l4:11:alarming': {
    syn: ['appalling', 'astonishing', 'ominous'],
    ant: ['insignificant', 'encouraging', 'unremarkable'],
    skew: ['arctic', 'angular', 'aquatic'],
  },
  'tb-neungyul-2-l4:12:generated': {
    syn: ['produced', 'created', 'yielded'],
    ant: ['eliminated', 'reduced', 'reclaimed'],
    skew: ['recited', 'engraved', 'photographed'],
  },
  'tb-neungyul-2-l4:13:annually': {
    syn: ['yearly', 'every year', 'per annum'],
    ant: ['rarely', 'seldom', 'once a century'],
    skew: ['silently', 'firmly', 'neatly'],
  },
  'tb-neungyul-2-l4:14:address': {
    syn: ['tackle', 'confront', 'resolve'],
    ant: ['neglect', 'ignore', 'overlook'],
    skew: ['pronounce', 'compose', 'juggle'],
  },
  'tb-neungyul-2-l4:15:practical': {
    syn: ['workable', 'feasible', 'pragmatic'],
    ant: ['impractical', 'unrealistic', 'futile'],
    skew: ['magnetic', 'nocturnal', 'symphonic'],
  },
  'tb-neungyul-2-l4:16:dispose of': {
    syn: ['get rid of', 'discard', 'throw away'],
    ant: ['preserve', 'retain', 'salvage'],
    skew: ['admire', 'sketch', 'weigh'],
  },
  'tb-neungyul-2-l4:17:disassemble': {
    syn: ['take apart', 'dismantle', 'strip down'],
    ant: ['assemble', 'construct', 'fuse together'],
    skew: ['translate', 'broadcast', 'navigate'],
  },
  'tb-neungyul-2-l4:18:third-party': {
    syn: ['independent', 'non-manufacturer', 'external'],
    ant: ['manufacturer-only', 'in-house', 'proprietary'],
    skew: ['seasonal', 'maritime', 'overnight'],
  },
  'tb-neungyul-2-l4:19:intentionally': {
    syn: ['purposefully', 'deliberately', 'consciously'],
    ant: ['accidentally', 'inadvertently', 'unwittingly'],
    skew: ['vertically', 'diagonally', 'rhythmically'],
  },
  'tb-neungyul-2-l4:20:acquire': {
    syn: ['obtain', 'procure', 'secure'],
    ant: ['forfeit', 'relinquish', 'surrender'],
    skew: ['irrigate', 'ventilate', 'excavate'],
  },
  'tb-neungyul-2-l4:21:legislation': {
    syn: ['laws', 'statutes', 'enactments'],
    ant: ['deregulation', 'lawlessness', 'repeal'],
    skew: ['choreography', 'calligraphy', 'astronomy'],
  },
  'tb-neungyul-2-l4:22:demands': {
    syn: ['calls for', 'insists on', 'mandates'],
    ant: ['waives', 'renounces', 'drops'],
    skew: ['bakes', 'paints', 'harvests'],
  },
  'tb-neungyul-2-l4:23:available': {
    syn: ['accessible', 'obtainable', 'open'],
    ant: ['restricted', 'confidential', 'inaccessible'],
    skew: ['flammable', 'portable', 'digestible'],
  },
  'tb-neungyul-2-l4:24:obtain': {
    syn: ['secure', 'procure', 'acquire'],
    ant: ['surrender', 'forfeit', 'give up'],
    skew: ['whisper', 'carve', 'narrate'],
  },
  'tb-neungyul-2-l4:25:prohibited': {
    syn: ['banned', 'outlawed', 'forbidden'],
    ant: ['permitted', 'authorized', 'sanctioned'],
    skew: ['bottled', 'roasted', 'stitched'],
  },
  'tb-neungyul-2-l4:27:Advocates': {
    syn: ['Supporters', 'Proponents', 'Champions'],
    ant: ['Opponents', 'Critics', 'Adversaries'],
    skew: ['Astronauts', 'Carpenters', 'Violinists'],
  },
  'tb-neungyul-2-l4:27:accomplished': {
    syn: ['achieved', 'fulfilled', 'realized'],
    ant: ['abandoned', 'thwarted', 'unfulfilled'],
    skew: ['laundered', 'fermented', 'upholstered'],
  },
  'tb-neungyul-2-l4:29:the cause': {
    syn: ['the effort', 'the initiative', 'the crusade'],
    ant: ['the opposition', 'the resistance', 'the backlash'],
    skew: ['the orchard', 'the banquet', 'the harbor'],
  },
  'tb-neungyul-2-l4:30:passed a bill': {
    syn: ['enacted a law', 'ratified legislation', 'approved a statute'],
    ant: ['vetoed a bill', 'repealed a law', 'struck down a statute'],
    skew: ['boarded a ferry', 'hosted a concert', 'planted a vineyard'],
  },
  'tb-neungyul-2-l4:31:ranging from': {
    syn: ['spanning from', 'extending from', 'running from'],
    ant: ['excluded from', 'restricted from', 'disconnected from'],
    skew: ['printed from', 'translated from', 'converted from'],
  },
  'tb-neungyul-2-l4:32:takes into account': {
    syn: ['considers', 'factors in', 'weighs'],
    ant: ['disregards', 'overlooks', 'ignores'],
    skew: ['photocopies', 'refrigerates', 'decorates'],
  },
  'tb-neungyul-2-l4:32:spare parts': {
    syn: ['replacement components', 'backup modules', 'extra fittings'],
    ant: ['discarded scraps', 'obsolete shells', 'unusable debris'],
    skew: ['concert tickets', 'travel brochures', 'postage stamps'],
  },
  'tb-neungyul-2-l4:33:indicates': {
    syn: ['signals', 'signifies', 'denotes'],
    ant: ['conceals', 'obscures', 'masks'],
    skew: ['freezes', 'melts', 'dissolves'],
  },
  'tb-neungyul-2-l4:35:informed': {
    syn: ['well-considered', 'knowledgeable', 'judicious'],
    ant: ['blind', 'uninformed', 'reckless'],
    skew: ['rectangular', 'marble', 'striped'],
  },
  'tb-neungyul-2-l4:36:encourages': {
    syn: ['motivates', 'prompts', 'incentivizes'],
    ant: ['discourages', 'deters', 'dissuades'],
    skew: ['irrigates', 'illuminates', 'ventilates'],
  },
  'tb-neungyul-2-l4:37:landfills': {
    syn: ['dump sites', 'waste grounds', 'refuse pits'],
    ant: ['recycling hubs', 'salvage centers', 'repair depots'],
    skew: ['observatories', 'greenhouses', 'auditoriums'],
  },
  'tb-neungyul-2-l4:37:transition': {
    syn: ['shift', 'move', 'passage'],
    ant: ['stagnation', 'standstill', 'retreat'],
    skew: ['rehearsal', 'banquet', 'voyage'],
  },
  'tb-neungyul-2-l4:37:sustainable': {
    syn: ['eco-friendly', 'viable', 'green'],
    ant: ['wasteful', 'unsustainable', 'destructive'],
    skew: ['symmetrical', 'transparent', 'chronological'],
  },
  'tb-neungyul-2-l4:39:label': {
    syn: ['tag', 'mark', 'stamp'],
    ant: ['erase', 'unmark', 'conceal'],
    skew: ['toast', 'grill', 'simmer'],
  },
  'tb-neungyul-2-l4:40:anticipate': {
    syn: ['foresee', 'envision', 'picture'],
    ant: ['dread', 'rule out', 'resist'],
    skew: ['postpone', 'recall', 'forgive'],
  },
  'tb-neungyul-2-l4:40:innovative': {
    syn: ['pioneering', 'groundbreaking', 'trailblazing'],
    ant: ['outdated', 'conventional', 'archaic'],
    skew: ['salty', 'spicy', 'crunchy'],
  },
  'tb-neungyul-2-l4:41:occurs': {
    syn: ['happens', 'applies', 'accrues'],
    ant: ['never happens', 'is unrelated', 'is foreign'],
    skew: ['responds', 'listens', 'subscribes'],
  },
  'tb-neungyul-2-l4:44:staffed by': {
    syn: ['run by', 'operated by', 'manned by'],
    ant: ['abandoned by', 'deserted by', 'boycotted by'],
    skew: ['surrounded by', 'painted by', 'photographed by'],
  },
  'tb-neungyul-2-l4:46:neighboring': {
    syn: ['nearby', 'bordering', 'adjacent'],
    ant: ['distant', 'remote', 'faraway'],
    skew: ['opaque', 'velvety', 'porcelain'],
  },
  'tb-neungyul-2-l4:47:Before long': {
    syn: ['Soon afterward', 'Shortly thereafter', 'In no time'],
    ant: ['Never again', 'Not for centuries', 'Hardly ever'],
    skew: ['Downstairs', 'Overhead', 'Underground'],
  },
  'tb-neungyul-2-l4:48:invaluable': {
    syn: ['priceless', 'indispensable', 'precious'],
    ant: ['worthless', 'trivial', 'dispensable'],
    skew: ['inflatable', 'collapsible', 'rechargeable'],
  },
  'tb-neungyul-2-l4:48:maintenance': {
    syn: ['upkeep', 'servicing', 'preservation'],
    ant: ['neglect', 'abandonment', 'disrepair'],
    skew: ['navigation', 'graduation', 'hibernation'],
  },
  'tb-neungyul-2-l4:49:signing up': {
    syn: ['applying', 'registering', 'offering'],
    ant: ['refusing', 'declining', 'hesitating'],
    skew: ['pausing', 'lining up', 'stopping by'],
  },
  'tb-neungyul-2-l4:50:extend': {
    syn: ['prolong', 'lengthen', 'stretch'],
    ant: ['shorten', 'curtail', 'cut short'],
    skew: ['forecast', 'decipher', 'orchestrate'],
  },
  'tb-neungyul-2-l4:50:life spans': {
    syn: ['service lives', 'longevities', 'operating lives'],
    ant: ['breakdowns', 'expirations', 'obsolescence'],
    skew: ['staircases', 'landscapes', 'bookmarks'],
  },
  'tb-neungyul-2-l4:51:foster': {
    syn: ['nurture', 'cultivate', 'encourage'],
    ant: ['suppress', 'stifle', 'undermine'],
    skew: ['measure', 'polish', 'paddle'],
  },
  'tb-neungyul-2-l4:51:perspective': {
    syn: ['outlook', 'mindset', 'viewpoint'],
    ant: ['blind spot', 'misconception', 'ignorance'],
    skew: ['boulevard', 'courtyard', 'amphitheater'],
  },
  'tb-neungyul-2-l4:54:limited to': {
    syn: ['restricted to', 'confined to', 'narrowed to'],
    ant: ['freed from', 'exempt from', 'expanded beyond'],
    skew: ['allergic to', 'identical to', 'parallel to'],
  },
  'tb-neungyul-2-l4:55:replace': {
    syn: ['swap out', 'substitute', 'renew'],
    ant: ['discard', 'abandon', 'scrap'],
    skew: ['charter', 'annotate', 'interview'],
  },
  'tb-neungyul-2-l4:56:Alternatively': {
    syn: ['Otherwise', 'Instead', 'As another option'],
    ant: ['Inevitably', 'Compulsorily', 'Without exception'],
    skew: ['Outdoors', 'Abroad', 'Upstairs'],
  },
  'tb-neungyul-2-l4:59:generate': {
    syn: ['produce', 'create', 'yield'],
    ant: ['eliminate', 'eradicate', 'curb'],
    skew: ['recite', 'engrave', 'choreograph'],
  },
}
