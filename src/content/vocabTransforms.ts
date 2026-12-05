export type TransformKind = 'syn' | 'ant' | 'skew'

export type VocabTransformEntry = {
  /** Contextually appropriate synonym/paraphrase (정답: 문맥상 적절) */
  syn: [string, ...string[]]
  /** Contextually opposite antonym (오답: 반의어) */
  ant: [string, ...string[]]
  /** Contextually unrelated skew word with matching grammar (오답: 꼬인어) */
  skew: [string, ...string[]]
}

/**
 * Key format: `${passageId}:${sentenceIndex}:${phrase}`
 * Every replacement matches the exact part of speech, tense, number, capitalization,
 * and surrounding preposition/article grammar of the original sentence.
 */
export const vocabTransforms: Record<string, VocabTransformEntry> = {
  // === 18번 ===
  'mock-2026-09-18:1:promotional brochure': {
    syn: ['publicity booklet', 'promotional leaflet'],
    ant: ['confidential report', 'internal memo'],
    skew: ['weather forecast', 'kitchen appliance'],
  },
  'mock-2026-09-18:2:overall': {
    syn: ['general', 'comprehensive'],
    ant: ['partial', 'minor'],
    skew: ['edible', 'coastal'],
  },
  'mock-2026-09-18:3:suit our needs': {
    syn: ['meet our requirements', 'fit our purpose'],
    ant: ['fall short of our needs', 'conflict with our goals'],
    skew: ['boil our kettle', 'orbit our planet'],
  },
  'mock-2026-09-18:4:intend to': {
    syn: ['plan to', 'aim to'],
    ant: ['refuse to', 'hesitate to'],
    skew: ['happen to', 'pretend to'],
  },
  'mock-2026-09-18:5:proceeding': {
    syn: ['moving forward', 'going ahead'],
    ant: ['halting', 'canceling'],
    skew: ['swimming', 'whispering'],
  },
  'mock-2026-09-18:6:budget': {
    syn: ['spending plan', 'financial plan'],
    ant: ['debt', 'deficit'],
    skew: ['aquarium', 'wardrobe'],
  },
  'mock-2026-09-18:7:assistance': {
    syn: ['support', 'help'],
    ant: ['interference', 'obstruction'],
    skew: ['rainfall', 'sculpture'],
  },
  'mock-2026-09-18:8:look forward to': {
    syn: ['eagerly await', 'anticipate'],
    ant: ['dread', 'avoid'],
    skew: ['misspell', 'refrigerate'],
  },

  // === 20번 ===
  'mock-2026-09-20:1:may well': {
    syn: ['might naturally', 'have good reason to'],
    ant: ['can hardly', 'would rarely'],
    skew: ['must silently', 'should sideways'],
  },
  'mock-2026-09-20:1:look to': {
    syn: ['rely on', 'count on'],
    ant: ['dismiss', 'disregard'],
    skew: ['bake', 'fold'],
  },
  'mock-2026-09-20:2:critical insight': {
    syn: ['sharp judgment', 'analytical perspective'],
    ant: ['blind praise', 'unquestioning flattery'],
    skew: ['seasonal luggage', 'metallic texture'],
  },
  'mock-2026-09-20:2:closeness': {
    syn: ['intimacy', 'personal warmth'],
    ant: ['distance', 'detachment'],
    skew: ['altitude', 'humidity'],
  },
  'mock-2026-09-20:3:will do': {
    syn: ['will suffice', 'is good enough'],
    ant: ['will fail', 'is inadequate'],
    skew: ['will melt', 'will hibernate'],
  },
  'mock-2026-09-20:4:admire': {
    syn: ['respect', 'look up to'],
    ant: ['despise', 'look down on'],
    skew: ['irrigate', 'photocopy'],
  },

  // === 21번 ===
  'mock-2026-09-21:0:flexible-time culture': {
    syn: ['fluid-schedule culture', 'loose-schedule culture'],
    ant: ['rigid-time culture', 'strict-schedule culture'],
    skew: ['saltwater-fishing culture', 'ceramic-pottery culture'],
  },
  'mock-2026-09-21:1:agenda': {
    syn: ['outline', 'itinerary'],
    ant: ['unplanned void', 'empty sheet'],
    skew: ['umbrella', 'aquarium'],
  },
  'mock-2026-09-21:1:circulated': {
    syn: ['distributed', 'shared around'],
    ant: ['withheld', 'concealed'],
    skew: ['roasted', 'excavated'],
  },
  'mock-2026-09-21:2:serve as': {
    syn: ['act as', 'function as'],
    ant: ['undermine', 'break apart'],
    skew: ['evaporate into', 'resemble'],
  },
  'mock-2026-09-21:3:in a linear manner': {
    syn: ['in a straight sequence', 'step by step'],
    ant: ['in a random manner', 'in a zigzag way'],
    skew: ['in a wooden bucket', 'in a humid climate'],
  },
  'mock-2026-09-21:4:priority': {
    syn: ['top concern', 'main focus'],
    ant: ['trivial matter', 'minor detail'],
    skew: ['beverage', 'lighthouse'],
  },
  'mock-2026-09-21:4:branch off': {
    syn: ['diverge', 'spread out'],
    ant: ['stay fixed', 'narrow down'],
    skew: ['freeze over', 'evaporate'],
  },
  'mock-2026-09-21:5:sprout': {
    syn: ['emerge', 'spring up'],
    ant: ['wither', 'vanish'],
    skew: ['commute', 'rust'],
  },
  'mock-2026-09-21:6:timely': {
    syn: ['relevant', 'well-timed'],
    ant: ['outdated', 'untimely'],
    skew: ['salty', 'magnetic'],
  },
  'mock-2026-09-21:7:unpredictable': {
    syn: ['unexpected', 'unforeseen'],
    ant: ['predictable', 'fixed'],
    skew: ['transparent', 'flammable'],
  },
  'mock-2026-09-21:7:capitalize on': {
    syn: ['take advantage of', 'make the most of'],
    ant: ['squander', 'miss out on'],
    skew: ['decorate', 'memorize'],
  },
  'mock-2026-09-21:8:Interruptions': {
    syn: ['Disruptions', 'Sudden breaks'],
    ant: ['Unbroken flows', 'Continuities'],
    skew: ['Ingredients', 'Submarines'],
  },

  // === 22번 ===
  'mock-2026-09-22:0:ingesting': {
    syn: ['consuming', 'taking in'],
    ant: ['rejecting', 'expelling'],
    skew: ['polishing', 'knitting'],
  },
  'mock-2026-09-22:1:overloading': {
    syn: ['overwhelming', 'burdening'],
    ant: ['relieving', 'easing'],
    skew: ['measuring', 'painting'],
  },
  'mock-2026-09-22:2:digest': {
    syn: ['process', 'absorb'],
    ant: ['ignore', 'block out'],
    skew: ['manufacture', 'repair'],
  },
  'mock-2026-09-22:2:diverted': {
    syn: ['redirected', 'drawn away'],
    ant: ['focused', 'concentrated'],
    skew: ['harvested', 'bottled'],
  },
  'mock-2026-09-22:4:are skilled at': {
    syn: ['are adept at', 'excel at'],
    ant: ['are clumsy at', 'struggle with'],
    skew: ['are allergic to', 'are distant from'],
  },
  'mock-2026-09-22:5:half-hearted': {
    syn: ['perfunctory', 'lukewarm'],
    ant: ['wholehearted', 'devoted'],
    skew: ['rectangular', 'portable'],
  },
  'mock-2026-09-22:5:shorthand': {
    syn: ['abbreviated', 'condensed'],
    ant: ['lengthy', 'elaborate'],
    skew: ['wooden', 'frozen'],
  },
  'mock-2026-09-22:6:clarifying': {
    syn: ['explanatory', 'clearing-up'],
    ant: ['confusing', 'obscuring'],
    skew: ['decorative', 'edible'],
  },
  'mock-2026-09-22:6:indigestion': {
    syn: ['stomach upset', 'digestive trouble'],
    ant: ['smooth digestion', 'physical comfort'],
    skew: ['snowfall', 'architecture'],
  },

  // === 23번 ===
  'mock-2026-09-23:0:in and of itself': {
    syn: ['by itself', 'on its own'],
    ant: ['only through outside help', 'dependently'],
    skew: ['under the staircase', 'at high altitude'],
  },
  'mock-2026-09-23:2:tension': {
    syn: ['suspense', 'strain'],
    ant: ['relaxation', 'calmness'],
    skew: ['furniture', 'gravel'],
  },
  'mock-2026-09-23:2:movement': {
    syn: ['progression', 'musical flow'],
    ant: ['standstill', 'halt'],
    skew: ['luggage', 'pavement'],
  },
  'mock-2026-09-23:3:arises': {
    syn: ['emerges', 'occurs'],
    ant: ['fades away', 'disappears'],
    skew: ['freezes', 'retires'],
  },
  'mock-2026-09-23:4:measureless': {
    syn: ['unmeasured', 'free-flowing'],
    ant: ['strictly metered', 'rigidly timed'],
    skew: ['waterproof', 'spicy'],
  },
  'mock-2026-09-23:4:prelude': {
    syn: ['introductory piece', 'opening passage'],
    ant: ['finale', 'closing section'],
    skew: ['casserole', 'telescope'],
  },
  'mock-2026-09-23:5:ambiguity': {
    syn: ['uncertainty', 'vagueness'],
    ant: ['clarity', 'precision'],
    skew: ['humidity', 'velocity'],
  },
  'mock-2026-09-23:6:fluid': {
    syn: ['flowing', 'flexible'],
    ant: ['rigid', 'stiff'],
    skew: ['metallic', 'edible'],
  },
  'mock-2026-09-23:6:subsequent': {
    syn: ['following', 'ensuing'],
    ant: ['preceding', 'prior'],
    skew: ['coastal', 'fragile'],
  },
  'mock-2026-09-23:7:in turn': {
    syn: ['consequently', 'in sequence'],
    ant: ['separately', 'unrelatedly'],
    skew: ['outdoors', 'silently'],
  },
  'mock-2026-09-23:7:unambiguous': {
    syn: ['clear-cut', 'definite'],
    ant: ['vague', 'unclear'],
    skew: ['edible', 'wooden'],
  },
  'mock-2026-09-23:7:modulations': {
    syn: ['key changes', 'harmonic shifts'],
    ant: ['unchanging pitches', 'monotony'],
    skew: ['bicycles', 'glaciers'],
  },

  // === 24번 ===
  'mock-2026-09-24:0:Progressive': {
    syn: ['Forward-thinking', 'Innovative'],
    ant: ['Conservative', 'Old-fashioned'],
    skew: ['Transparent', 'Vertical'],
  },
  'mock-2026-09-24:0:attention literacy': {
    syn: ['focus awareness', 'attentional competence'],
    ant: ['mindless scrolling', 'attentional blindness'],
    skew: ['marine biology', 'postal delivery'],
  },
  'mock-2026-09-24:1:deliberately': {
    syn: ['intentionally', 'purposefully'],
    ant: ['accidentally', 'unintentionally'],
    skew: ['quietly', 'annually'],
  },
  'mock-2026-09-24:1:provoke': {
    syn: ['stimulate', 'stir up'],
    ant: ['soothe', 'calm'],
    skew: ['photograph', 'refrigerate'],
  },
  'mock-2026-09-24:2:credibility': {
    syn: ['reliability', 'trustworthiness'],
    ant: ['unreliability', 'falseness'],
    skew: ['temperature', 'thickness'],
  },
  'mock-2026-09-24:2:distraction': {
    syn: ['inattention', 'diversion'],
    ant: ['concentration', 'focus'],
    skew: ['nutrition', 'decoration'],
  },
  'mock-2026-09-24:3:be tasked with': {
    syn: ['be assigned the job of', 'be entrusted with'],
    ant: ['be excused from', 'be barred from'],
    skew: ['be painted with', 'be compared with'],
  },
  'mock-2026-09-24:3:fragmentation': {
    syn: ['splintering', 'broken focus'],
    ant: ['continuity', 'unbroken focus'],
    skew: ['fermentation', 'evaporation'],
  },
  'mock-2026-09-24:4:unpacking': {
    syn: ['analyzing', 'breaking down'],
    ant: ['glossing over', 'ignoring'],
    skew: ['watering', 'folding'],
  },
  'mock-2026-09-24:5:infinite': {
    syn: ['endless', 'boundless'],
    ant: ['finite', 'limited'],
    skew: ['salty', 'circular'],
  },
  'mock-2026-09-24:6:notifications': {
    syn: ['alerts', 'pop-up signals'],
    ant: ['silences', 'blackouts'],
    skew: ['umbrellas', 'postcards'],
  },
  'mock-2026-09-24:7:rooted in': {
    syn: ['grounded in', 'based on'],
    ant: ['detached from', 'unrelated to'],
    skew: ['wrapped in', 'stored inside'],
  },
  'mock-2026-09-24:7:passive': {
    syn: ['uncritical', 'receptive'],
    ant: ['active', 'proactive'],
    skew: ['fragile', 'wooden'],
  },

  // === 26번 ===
  'mock-2026-09-26:0:landscape architecture': {
    syn: ['outdoor park design', 'scenic land design'],
    ant: ['underground mining', 'indoor plumbing'],
    skew: ['classical opera', 'dental surgery'],
  },
  'mock-2026-09-26:1:scenery': {
    syn: ['natural views', 'landscapes'],
    ant: ['concrete slums', 'bleak interiors'],
    skew: ['grammar', 'machinery'],
  },
  'mock-2026-09-26:2:severe': {
    syn: ['serious', 'harsh'],
    ant: ['mild', 'minor'],
    skew: ['musical', 'rectangular'],
  },
  'mock-2026-09-26:2:sumac poisoning': {
    syn: ['toxic plant reaction', 'botanical poisoning'],
    ant: ['herbal remedy', 'medical cure'],
    skew: ['ticket reservation', 'piano recital'],
  },
  'mock-2026-09-26:3:clerk': {
    syn: ['shop assistant', 'store assistant'],
    ant: ['chief executive', 'business owner'],
    skew: ['violinist', 'volcano'],
  },
  'mock-2026-09-26:4:design competition': {
    syn: ['planning contest', 'design tournament'],
    ant: ['private appointment', 'uncontested handout'],
    skew: ['cooking class', 'train station'],
  },
  'mock-2026-09-26:5:served as': {
    syn: ['worked as', 'acted as'],
    ant: ['resigned from', 'boycotted'],
    skew: ['stared at', 'collided with'],
  },
  'mock-2026-09-26:6:successors': {
    syn: ['followers', 'heirs'],
    ant: ['predecessors', 'ancestors'],
    skew: ['neighbors', 'tourists'],
  },
  'mock-2026-09-26:7:designated': {
    syn: ['named', 'officially recognized'],
    ant: ['demolished', 'revoked'],
    skew: ['painted', 'repaired'],
  },
  'mock-2026-09-26:7:legacy': {
    syn: ['heritage', 'lasting impact'],
    ant: ['oblivion', 'erasure'],
    skew: ['luggage', 'recipe'],
  },

  // === 27번 ===
  'mock-2026-09-27:0:Reforestation': {
    syn: ['Woodland Restoration', 'Tree-Planting'],
    ant: ['Deforestation', 'Clear-Cutting'],
    skew: ['Refrigeration', 'Punctuation'],
  },
  'mock-2026-09-27:1:annual': {
    syn: ['yearly', 'once-a-year'],
    ant: ['one-time', 'unscheduled'],
    skew: ['underwater', 'spicy'],
  },
  'mock-2026-09-27:2:seedlings': {
    syn: ['saplings', 'young trees'],
    ant: ['dead stumps', 'felled logs'],
    skew: ['envelopes', 'headphones'],
  },
  'mock-2026-09-27:2:restore': {
    syn: ['revive', 'rebuild'],
    ant: ['destroy', 'degrade'],
    skew: ['translate', 'broadcast'],
  },
  'mock-2026-09-27:4:Wilderness': {
    syn: ['Nature Reserve', 'Natural Area'],
    ant: ['Downtown Mall', 'Industrial Zone'],
    skew: ['Cafeteria', 'Auditorium'],
  },
  'mock-2026-09-27:6:commemorative': {
    syn: ['souvenir', 'keepsake'],
    ant: ['disposable', 'forgettable'],
    skew: ['magnetic', 'salty'],
  },
  'mock-2026-09-27:7:reusable': {
    syn: ['refillable', 'multi-use'],
    ant: ['single-use', 'disposable'],
    skew: ['magnetic', 'musical'],
  },
  'mock-2026-09-27:8:on-site sign-ups': {
    syn: ['in-person registrations', 'walk-in entries'],
    ant: ['advance-only lockouts', 'closed admissions'],
    skew: ['bicycle repairs', 'weather balloons'],
  },
  'mock-2026-09-27:9:shovels': {
    syn: ['spades', 'digging tools'],
    ant: ['empty hands', 'bare fingers'],
    skew: ['violins', 'blankets'],
  },

  // === 29번 ===
  'mock-2026-09-29:0:Capitalism': {
    syn: ['The market system', 'Free-market capitalism'],
    ant: ['State socialism', 'Communal sharing'],
    skew: ['Astronomy', 'Calligraphy'],
  },
  'mock-2026-09-29:1:Reproducing': {
    syn: ['Sustaining', 'Maintaining'],
    ant: ['Depleting', 'Destroying'],
    skew: ['Translating', 'Sketching'],
  },
  'mock-2026-09-29:1:cash nexus': {
    syn: ['monetary network', 'paid exchange system'],
    ant: ['gift economy', 'unpaid commons'],
    skew: ['postal route', 'mountain ridge'],
  },
  'mock-2026-09-29:2:rolled back': {
    syn: ['cut down', 'reduced'],
    ant: ['raised', 'increased'],
    skew: ['photographed', 'ironed'],
  },
  'mock-2026-09-29:2:bring about': {
    syn: ['trigger', 'give rise to'],
    ant: ['prevent', 'suppress'],
    skew: ['measure', 'borrow'],
  },
  'mock-2026-09-29:3:dignity': {
    syn: ['self-respect', 'fair treatment'],
    ant: ['humiliation', 'degradation'],
    skew: ['furniture', 'altitude'],
  },
  'mock-2026-09-29:4:burn through': {
    syn: ['use up', 'exhaust'],
    ant: ['conserve', 'replenish'],
    skew: ['decorate', 'interview'],
  },
  'mock-2026-09-29:5:abundantly': {
    syn: ['plentifully', 'richly'],
    ant: ['scarcely', 'sparsely'],
    skew: ['politely', 'loudly'],
  },
  'mock-2026-09-29:6:Frontiers': {
    syn: ['Uncharted territories', 'Untapped zones'],
    ant: ['Exhausted cores', 'Depleted centers'],
    skew: ['Textbooks', 'Bridges'],
  },
  'mock-2026-09-29:6:seized': {
    syn: ['captured', 'claimed'],
    ant: ['surrendered', 'released'],
    skew: ['cooked', 'recited'],
  },

  // === 30번 ===
  'mock-2026-09-30:0:feel licensed to': {
    syn: ['feel entitled to', 'feel permitted to'],
    ant: ['feel forbidden to', 'feel reluctant to'],
    skew: ['feel frozen to', 'feel allergic to'],
  },
  'mock-2026-09-30:0:account': {
    syn: ['regard', 'view'],
    ant: ['reject', 'dismiss'],
    skew: ['cook', 'fold'],
  },
  'mock-2026-09-30:1:Moral licensing': {
    syn: ['Ethical self-permission', 'Virtue crediting'],
    ant: ['Moral restraint', 'Ethical strictness'],
    skew: ['Weather forecasting', 'Urban gardening'],
  },
  'mock-2026-09-30:2:are reminded of': {
    syn: ['are prompted to recall', 'are made aware of'],
    ant: ['forget about', 'are shielded from'],
    skew: ['are sculpted from', 'are delivered to'],
  },
  'mock-2026-09-30:3:compensate for': {
    syn: ['make up for', 'offset'],
    ant: ['worsen', 'aggravate'],
    skew: ['photograph', 'pronounce'],
  },
  'mock-2026-09-30:3:restore balance': {
    syn: ['regain equilibrium', 'even the scales'],
    ant: ['deepen the imbalance', 'upset stability'],
    skew: ['boil water', 'tune guitars'],
  },
  'mock-2026-09-30:4:are inclined to': {
    syn: ['tend to', 'are disposed to'],
    ant: ['are reluctant to', 'refuse to'],
    skew: ['are scheduled to', 'are allergic to'],
  },
  'mock-2026-09-30:4:quick-fixes': {
    syn: ['easy remedies', 'short-term patches'],
    ant: ['long-term reforms', 'fundamental overhauls'],
    skew: ['train tickets', 'raincoats'],
  },
  'mock-2026-09-30:5:inconsistencies': {
    syn: ['contradictions', 'mismatches'],
    ant: ['consistencies', 'harmonies'],
    skew: ['groceries', 'staircases'],
  },
  'mock-2026-09-30:5:evaluation': {
    syn: ['assessment', 'judgment'],
    ant: ['neglect', 'disregard'],
    skew: ['luggage', 'altitude'],
  },
  'mock-2026-09-30:6:petition': {
    syn: ['formal appeal', 'public request'],
    ant: ['boycott', 'refusal'],
    skew: ['sandwich', 'blanket'],
  },
  'mock-2026-09-30:6:addressing': {
    syn: ['tackling', 'dealing with'],
    ant: ['ignoring', 'overlooking'],
    skew: ['painting', 'baking'],
  },

  // === 31번 ===
  'mock-2026-09-31:0:Human geography': {
    syn: ['Population mapping', 'Human settlement patterns'],
    ant: ['Planetary astronomy', 'Pure arithmetic'],
    skew: ['Classical ballet', 'Dental hygiene'],
  },
  'mock-2026-09-31:1:phase shift': {
    syn: ['state transition', 'structural transformation'],
    ant: ['permanent freeze', 'static freeze'],
    skew: ['lunch break', 'guitar solo'],
  },
  'mock-2026-09-31:1:molecules': {
    syn: ['tiny particles', 'chemical units'],
    ant: ['solid continents', 'immovable monuments'],
    skew: ['postcards', 'umbrellas'],
  },
  'mock-2026-09-31:2:velocity': {
    syn: ['speed', 'rate of motion'],
    ant: ['stillness', 'immobility'],
    skew: ['flavor', 'budget'],
  },
  'mock-2026-09-31:2:in flux': {
    syn: ['constantly shifting', 'in continuous motion'],
    ant: ['fixed in place', 'unchanging'],
    skew: ['on sale', 'in alphabetical order'],
  },
  'mock-2026-09-31:3:stability': {
    syn: ['steadiness', 'permanence'],
    ant: ['instability', 'turbulence'],
    skew: ['humidity', 'flavor'],
  },
  'mock-2026-09-31:4:settle permanently': {
    syn: ['put down lasting roots', 'stay for good'],
    ant: ['relocate constantly', 'drift endlessly'],
    skew: ['whisper softly', 'cook rapidly'],
  },
  'mock-2026-09-31:5:migratory': {
    syn: ['roaming', 'mobile'],
    ant: ['settled', 'sedentary'],
    skew: ['metallic', 'fragile'],
  },
  'mock-2026-09-31:5:demographic': {
    syn: ['population group', 'social segment'],
    ant: ['isolated individual', 'empty wilderness'],
    skew: ['appliance', 'recipe'],
  },

  // === 32번 ===
  'mock-2026-09-32:0:cognitive motivations': {
    syn: ['mental drives', 'thinking impulses'],
    ant: ['mindless reflexes', 'cognitive apathy'],
    skew: ['kitchen utensils', 'traffic signals'],
  },
  'mock-2026-09-32:0:fundamental': {
    syn: ['basic', 'core'],
    ant: ['trivial', 'secondary'],
    skew: ['wooden', 'coastal'],
  },
  'mock-2026-09-32:1:shared with': {
    syn: ['held in common with', 'understood by'],
    ant: ['hidden from', 'kept apart from'],
    skew: ['mailed to', 'carved from'],
  },
  'mock-2026-09-32:2:offers of admission': {
    syn: ['acceptance letters', 'enrollment offers'],
    ant: ['rejection notices', 'expulsion orders'],
    skew: ['weather reports', 'parking tickets'],
  },
  'mock-2026-09-32:2:end up': {
    syn: ['wind up', 'eventually find themselves'],
    ant: ['avoid', 'refuse'],
    skew: ['whisper', 'pretend'],
  },
  'mock-2026-09-32:3:for one thing': {
    syn: ['to begin with', 'for instance'],
    ant: ['nevertheless', 'on the contrary'],
    skew: ['in the rain', 'at midnight'],
  },
  'mock-2026-09-32:5:After all': {
    syn: ['Besides', 'In fact'],
    ant: ['Even so', 'Regardless'],
    skew: ['Meanwhile', 'Downstairs'],
  },
  'mock-2026-09-32:6:residents': {
    syn: ['occupants', 'dwellers'],
    ant: ['outsiders', 'strangers'],
    skew: ['instruments', 'passengers'],
  },
  'mock-2026-09-32:6:social niche': {
    syn: ['sense of belonging', 'community place'],
    ant: ['social isolation', 'alienation'],
    skew: ['bicycle lane', 'coffee mug'],
  },
  'mock-2026-09-32:7:uncertainty': {
    syn: ['unpredictability', 'doubt'],
    ant: ['certainty', 'clarity'],
    skew: ['furniture', 'altitude'],
  },
  'mock-2026-09-32:8:lack': {
    syn: ['are without', 'miss'],
    ant: ['possess', 'enjoy'],
    skew: ['paint', 'bake'],
  },

  // === 33번 ===
  'mock-2026-09-33:0:grieving': {
    syn: ['mourning', 'lamenting'],
    ant: ['celebrating', 'ignoring'],
    skew: ['calculating', 'ironing'],
  },
  'mock-2026-09-33:0:collective': {
    syn: ['shared', 'communal'],
    ant: ['solitary', 'individual'],
    skew: ['metallic', 'edible'],
  },
  'mock-2026-09-33:1:consciousness': {
    syn: ['awareness', 'inner wakefulness'],
    ant: ['numbness', 'unconsciousness'],
    skew: ['plumbing', 'luggage'],
  },
  'mock-2026-09-33:2:vulnerability': {
    syn: ['fragility', 'openness to hurt'],
    ant: ['invulnerability', 'armor'],
    skew: ['electricity', 'furniture'],
  },
  'mock-2026-09-33:2:transience': {
    syn: ['impermanence', 'fleeting nature'],
    ant: ['permanence', 'eternity'],
    skew: ['temperature', 'geography'],
  },
  'mock-2026-09-33:2:mortality': {
    syn: ['finitude', 'inevitability of death'],
    ant: ['immortality', 'endless life'],
    skew: ['humidity', 'architecture'],
  },
  'mock-2026-09-33:3:diminishment': {
    syn: ['reduction', 'shrinking'],
    ant: ['expansion', 'enlargement'],
    skew: ['punctuation', 'refrigeration'],
  },
  'mock-2026-09-33:3:self-transformation': {
    syn: ['personal renewal', 'inner growth'],
    ant: ['stagnation', 'self-destruction'],
    skew: ['traffic congestion', 'weather erosion'],
  },
  'mock-2026-09-33:4:devotion': {
    syn: ['dedication', 'deep care'],
    ant: ['indifference', 'apathy'],
    skew: ['geography', 'carpentry'],
  },
  'mock-2026-09-33:4:compassion': {
    syn: ['empathy', 'tender mercy'],
    ant: ['cruelty', 'coldness'],
    skew: ['gravity', 'machinery'],
  },
  'mock-2026-09-33:5:clears the way': {
    syn: ['paves the path', 'opens the door'],
    ant: ['blocks the path', 'closes the door'],
    skew: ['sets the table', 'paints the fence'],
  },
  'mock-2026-09-33:5:commitment': {
    syn: ['dedication', 'devotion'],
    ant: ['indifference', 'neglect'],
    skew: ['altitude', 'luggage'],
  },
  'mock-2026-09-33:6:compensating for': {
    syn: ['making up for', 'redressing'],
    ant: ['worsening', 'neglecting'],
    skew: ['photographing', 'translating'],
  },
  'mock-2026-09-33:7:motivated to': {
    syn: ['driven to', 'inspired to'],
    ant: ['reluctant to', 'unwilling to'],
    skew: ['allergic to', 'unrelated to'],
  },

  // === 34번 ===
  'mock-2026-09-34:0:accumulate': {
    syn: ['build up', 'gather'],
    ant: ['fade away', 'vanish'],
    skew: ['whisper', 'commute'],
  },
  'mock-2026-09-34:0:apparent': {
    syn: ['obvious', 'evident'],
    ant: ['hidden', 'invisible'],
    skew: ['salty', 'portable'],
  },
  'mock-2026-09-34:1:subtle': {
    syn: ['delicate', 'understated'],
    ant: ['blatant', 'glaring'],
    skew: ['hollow', 'frozen'],
  },
  'mock-2026-09-34:3:revolutionized': {
    syn: ['transformed', 'radically changed'],
    ant: ['preserved', 'kept unchanged'],
    skew: ['photographed', 'decorated'],
  },
  'mock-2026-09-34:4:the better part of': {
    syn: ['most of', 'the greater share of'],
    ant: ['barely a fraction of', 'almost none of'],
    skew: ['the northern edge of', 'the wooden handle of'],
  },
  'mock-2026-09-34:5:liberating': {
    syn: ['freeing', 'emancipating'],
    ant: ['confining', 'burdensome'],
    skew: ['magnetic', 'waterproof'],
  },
  'mock-2026-09-34:6:implications': {
    syn: ['consequences', 'effects'],
    ant: ['causes', 'origins'],
    skew: ['ingredients', 'umbrellas'],
  },
  'mock-2026-09-34:6:overlook': {
    syn: ['miss', 'fail to notice'],
    ant: ['recognize', 'spot'],
    skew: ['cook', 'borrow'],
  },
  'mock-2026-09-34:8:luxury': {
    syn: ['rarity', 'special treat'],
    ant: ['daily routine', 'commonplace'],
    skew: ['corridor', 'mineral'],
  },
  'mock-2026-09-34:9:anticipated': {
    syn: ['expected', 'predicted'],
    ant: ['unforeseen', 'unexpected'],
    skew: ['refrigerated', 'recycled'],
  },
  'mock-2026-09-34:9:foresee': {
    syn: ['predict', 'envision'],
    ant: ['overlook', 'forget'],
    skew: ['pronounce', 'repair'],
  },

  // === 35번 ===
  'mock-2026-09-35:0:replicas': {
    syn: ['duplicates', 'virtual copies'],
    ant: ['unrelated originals', 'contrasts'],
    skew: ['recipes', 'umbrellas'],
  },
  'mock-2026-09-35:0:assets': {
    syn: ['equipment', 'physical resources'],
    ant: ['liabilities', 'waste'],
    skew: ['melodies', 'postcards'],
  },
  'mock-2026-09-35:1:renderings': {
    syn: ['visualizations', 'models'],
    ant: ['blank voids', 'erasures'],
    skew: ['sandwiches', 'blankets'],
  },
  'mock-2026-09-35:2:availability': {
    syn: ['accessibility', 'ready supply'],
    ant: ['scarcity', 'absence'],
    skew: ['altitude', 'humidity'],
  },
  'mock-2026-09-35:2:representations': {
    syn: ['models', 'depictions'],
    ant: ['distortions', 'omissions'],
    skew: ['groceries', 'sidewalks'],
  },
  'mock-2026-09-35:3:continuously': {
    syn: ['constantly', 'without interruption'],
    ant: ['rarely', 'hardly ever'],
    skew: ['politely', 'softly'],
  },
  'mock-2026-09-35:4:properties': {
    syn: ['characteristics', 'attributes'],
    ant: ['defects', 'absences'],
    skew: ['souvenirs', 'passengers'],
  },
  'mock-2026-09-35:5:downtime': {
    syn: ['outages', 'halted operation'],
    ant: ['continuous uptime', 'full operation'],
    skew: ['sunlight', 'applause'],
  },
  'mock-2026-09-35:5:costly': {
    syn: ['expensive', 'financially damaging'],
    ant: ['inexpensive', 'cheap'],
    skew: ['spicy', 'transparent'],
  },

  // === 36번 ===
  'mock-2026-09-36:0:foraging': {
    syn: ['food gathering', 'hunting for food'],
    ant: ['starving', 'fasting'],
    skew: ['typing', 'swimming'],
  },
  'mock-2026-09-36:0:determinants': {
    syn: ['deciding factors', 'key drivers'],
    ant: ['trivial side effects', 'irrelevant details'],
    skew: ['envelopes', 'staircases'],
  },
  'mock-2026-09-36:0:offspring': {
    syn: ['young', 'progeny'],
    ant: ['ancestors', 'predators'],
    skew: ['furniture', 'gravel'],
  },
  'mock-2026-09-36:1:necessities': {
    syn: ['essentials', 'vital needs'],
    ant: ['luxuries', 'nonessentials'],
    skew: ['postcards', 'curtains'],
  },
  'mock-2026-09-36:1:anticipate': {
    syn: ['foresee', 'predict'],
    ant: ['ignore', 'misjudge'],
    skew: ['decorate', 'translate'],
  },
  'mock-2026-09-36:2:territories': {
    syn: ['nesting areas', 'domains'],
    ant: ['no-entry zones', 'exiles'],
    skew: ['recipes', 'bicycles'],
  },
  'mock-2026-09-36:2:preferentially': {
    syn: ['favorably', 'as a first choice'],
    ant: ['reluctantly', 'as a last resort'],
    skew: ['loudly', 'vertically'],
  },
  'mock-2026-09-36:3:nourishment': {
    syn: ['food', 'sustenance'],
    ant: ['starvation', 'poison'],
    skew: ['luggage', 'pavement'],
  },
  'mock-2026-09-36:3:pickings': {
    syn: ['food supply', 'harvest'],
    ant: ['shortage', 'barrenness'],
    skew: ['umbrellas', 'postage'],
  },
  'mock-2026-09-36:4:suit': {
    syn: ['fit', 'match'],
    ant: ['clash with', 'harm'],
    skew: ['boil', 'spell'],
  },

  // === 37번 ===
  'mock-2026-09-37:0:manifestation': {
    syn: ['reflection', 'display'],
    ant: ['concealment', 'denial'],
    skew: ['beverage', 'shipment'],
  },
  'mock-2026-09-37:1:language acquisition': {
    syn: ['language learning', 'speech development'],
    ant: ['language loss', 'speech forgetting'],
    skew: ['weather tracking', 'mineral mining'],
  },
  'mock-2026-09-37:1:per se': {
    syn: ['by itself', 'in isolation'],
    ant: ['within society', 'in social context'],
    skew: ['by bicycle', 'at dawn'],
  },
  'mock-2026-09-37:1:competent': {
    syn: ['capable', 'skilled'],
    ant: ['incompetent', 'inept'],
    skew: ['transparent', 'salty'],
  },
  'mock-2026-09-37:2:explicit': {
    syn: ['clear-cut', 'plainly stated'],
    ant: ['implicit', 'veiled'],
    skew: ['wooden', 'portable'],
  },
  'mock-2026-09-37:2:implicit': {
    syn: ['implied', 'unspoken'],
    ant: ['explicit', 'outspoken'],
    skew: ['magnetic', 'frozen'],
  },
  'mock-2026-09-37:3:categorical': {
    syn: ['absolute', 'definitive'],
    ant: ['tentative', 'hesitant'],
    skew: ['cylindrical', 'edible'],
  },
  'mock-2026-09-37:4:interdependence': {
    syn: ['mutual reliance', 'connectedness'],
    ant: ['independence', 'self-isolation'],
    skew: ['temperature', 'furniture'],
  },
  'mock-2026-09-37:4:ambiguous': {
    syn: ['vague', 'open-ended'],
    ant: ['definite', 'unmistakable'],
    skew: ['waterproof', 'spicy'],
  },
  'mock-2026-09-37:5:capital letter': {
    syn: ['big letter', 'capitalized form'],
    ant: ['lowercase letter', 'small letter'],
    skew: ['wooden ruler', 'coffee bean'],
  },
  'mock-2026-09-37:6:phenomenon': {
    syn: ['pattern', 'observable fact'],
    ant: ['myth', 'illusion'],
    skew: ['luggage', 'sandwich'],
  },
  'mock-2026-09-37:7:equivalent': {
    syn: ['counterpart', 'direct match'],
    ant: ['opposite', 'mismatch'],
    skew: ['umbrella', 'volcano'],
  },
  'mock-2026-09-37:8:refer to': {
    syn: ['denote', 'indicate'],
    ant: ['hide', 'omit'],
    skew: ['bake', 'fold'],
  },
  'mock-2026-09-37:8:attributes': {
    syn: ['traits', 'characteristics'],
    ant: ['absences', 'voids'],
    skew: ['groceries', 'bicycles'],
  },

  // === 38번 ===
  'mock-2026-09-38:0:make a distinction between': {
    syn: ['distinguish between', 'differentiate between'],
    ant: ['confuse', 'treat as identical'],
    skew: ['build a bridge between', 'paint a mural between'],
  },
  'mock-2026-09-38:0:density': {
    syn: ['concentration', 'headcount per space'],
    ant: ['sparseness', 'emptiness'],
    skew: ['melody', 'flavor'],
  },
  'mock-2026-09-38:1:sensory overload': {
    syn: ['excessive stimulation', 'perceptual overwhelm'],
    ant: ['sensory calm', 'peaceful quiet'],
    skew: ['postal delay', 'battery warranty'],
  },
  'mock-2026-09-38:2:invariably': {
    syn: ['always', 'without exception'],
    ant: ['rarely', 'seldom'],
    skew: ['quietly', 'outdoors'],
  },
  'mock-2026-09-38:2:intensify': {
    syn: ['heighten', 'grow stronger'],
    ant: ['weaken', 'fade'],
    skew: ['evaporate', 'commute'],
  },
  'mock-2026-09-38:3:enhances': {
    syn: ['boosts', 'amplifies'],
    ant: ['spoils', 'diminishes'],
    skew: ['photographs', 'translates'],
  },
  'mock-2026-09-38:4:dreading': {
    syn: ['fearing', 'anxiously avoiding'],
    ant: ['looking forward to', 'welcoming'],
    skew: ['sketching', 'repairing'],
  },
  'mock-2026-09-38:5:accentuate': {
    syn: ['amplify', 'sharpen'],
    ant: ['soften', 'tone down'],
    skew: ['refrigerate', 'memorize'],
  },
  'mock-2026-09-38:5:dominant': {
    syn: ['prevailing', 'leading'],
    ant: ['minor', 'suppressed'],
    skew: ['wooden', 'coastal'],
  },
  'mock-2026-09-38:6:Conversely': {
    syn: ['On the other hand', 'In contrast'],
    ant: ['Similarly', 'Likewise'],
    skew: ['Downstairs', 'Annually'],
  },
  'mock-2026-09-38:6:defuse': {
    syn: ['ease', 'calm'],
    ant: ['escalate', 'inflame'],
    skew: ['cook', 'weigh'],
  },

  // === 39번 ===
  'mock-2026-09-39:0:Exclusion': {
    syn: ['Ostracism', 'Social rejection'],
    ant: ['Inclusion', 'Acceptance'],
    skew: ['Navigation', 'Architecture'],
  },
  'mock-2026-09-39:1:precautions': {
    syn: ['preventive measures', 'safeguards'],
    ant: ['reckless risks', 'negligence'],
    skew: ['ingredients', 'postcards'],
  },
  'mock-2026-09-39:1:regarding': {
    syn: ['concerning', 'about'],
    ant: ['unrelated to', 'excluding'],
    skew: ['underneath', 'beside'],
  },
  'mock-2026-09-39:2:strengthen': {
    syn: ['reinforce', 'bolster'],
    ant: ['weaken', 'undermine'],
    skew: ['translate', 'boil'],
  },
  'mock-2026-09-39:3:belonging': {
    syn: ['inclusion', 'connectedness'],
    ant: ['alienation', 'isolation'],
    skew: ['altitude', 'luggage'],
  },
  'mock-2026-09-39:4:likelihood': {
    syn: ['probability', 'chance'],
    ant: ['impossibility', 'unlikelihood'],
    skew: ['furniture', 'humidity'],
  },
  'mock-2026-09-39:4:adapt to': {
    syn: ['adjust to', 'embrace'],
    ant: ['reject', 'resist'],
    skew: ['cook', 'photograph'],
  },
  'mock-2026-09-39:5:be faced with': {
    syn: ['encounter', 'confront'],
    ant: ['escape', 'be spared from'],
    skew: ['be painted with', 'be weighed against'],
  },
  'mock-2026-09-39:6:contribution': {
    syn: ['input', 'value added'],
    ant: ['hindrance', 'drain'],
    skew: ['umbrella', 'recipe'],
  },
  'mock-2026-09-39:7:performance': {
    syn: ['work output', 'job effectiveness'],
    ant: ['inactivity', 'idleness'],
    skew: ['wardrobe', 'glacier'],
  },

  // === 40번 ===
  'mock-2026-09-40:0:retain': {
    syn: ['keep', 'preserve'],
    ant: ['lose', 'abandon'],
    skew: ['bake', 'fold'],
  },
  'mock-2026-09-40:0:perpetuating': {
    syn: ['continuing', 'sustaining'],
    ant: ['halting', 'ending'],
    skew: ['painting', 'ironing'],
  },
  'mock-2026-09-40:1:perceiving': {
    syn: ['viewing', 'seeing'],
    ant: ['denying', 'ignoring'],
    skew: ['baking', 'weighing'],
  },
  'mock-2026-09-40:1:accordingly': {
    syn: ['correspondingly', 'in line with that'],
    ant: ['inconsistently', 'to the contrary'],
    skew: ['outdoors', 'loudly'],
  },
  'mock-2026-09-40:2:subjects': {
    syn: ['participants', 'volunteers'],
    ant: ['observers', 'experimenters'],
    skew: ['envelopes', 'instruments'],
  },
  'mock-2026-09-40:2:charity': {
    syn: ['nonprofit group', 'relief fund'],
    ant: ['debt collector', 'for-profit monopoly'],
    skew: ['bakery', 'lighthouse'],
  },
  'mock-2026-09-40:2:recall': {
    syn: ['remember', 'recollect'],
    ant: ['forget', 'erase'],
    skew: ['repair', 'boil'],
  },
  'mock-2026-09-40:3:taken pains to': {
    syn: ['made a special effort to', 'worked hard to'],
    ant: ['refused to', 'neglected to'],
    skew: ['forgotten how to', 'pretended to'],
  },
  'mock-2026-09-40:4:appearances': {
    syn: ['outward image', 'how they looked'],
    ant: ['inner sincerity', 'true motives'],
    skew: ['groceries', 'staircases'],
  },
  'mock-2026-09-40:4:generous': {
    syn: ['charitable', 'giving'],
    ant: ['stingy', 'selfish'],
    skew: ['wooden', 'coastal'],
  },
  'mock-2026-09-40:4:for its own sake': {
    syn: ['purely for itself', 'without ulterior motive'],
    ant: ['for public applause', 'for personal gain'],
    skew: ['in the basement', 'before breakfast'],
  },

  // === 41~42번 ===
  'mock-2026-09-41-42:0:behavioral economics': {
    syn: ['decision psychology', 'behavioral finance'],
    ant: ['pure geology', 'inorganic chemistry'],
    skew: ['coastal sailing', 'classical sculpture'],
  },
  'mock-2026-09-41-42:0:highlights': {
    syn: ['underscores', 'emphasizes'],
    ant: ['downplays', 'conceals'],
    skew: ['freezes', 'bakes'],
  },
  'mock-2026-09-41-42:1:in essence': {
    syn: ['fundamentally', 'at their core'],
    ant: ['only on the surface', 'superficially'],
    skew: ['in the kitchen', 'at sunset'],
  },
  'mock-2026-09-41-42:1:sophisticated': {
    syn: ['advanced', 'highly refined'],
    ant: ['crude', 'primitive'],
    skew: ['edible', 'waterproof'],
  },
  'mock-2026-09-41-42:2:curating': {
    syn: ['selecting', 'filtering'],
    ant: ['randomly dumping', 'ignoring'],
    skew: ['knitting', 'watering'],
  },
  'mock-2026-09-41-42:2:subtly': {
    syn: ['delicately', 'gently'],
    ant: ['blatantly', 'forcefully'],
    skew: ['annually', 'vertically'],
  },
  'mock-2026-09-41-42:2:nudge': {
    syn: ['steer', 'gently guide'],
    ant: ['block', 'hold back'],
    skew: ['boil', 'sketch'],
  },
  'mock-2026-09-41-42:3:manipulation': {
    syn: ['exploitation', 'covert control'],
    ant: ['empowerment', 'honest guidance'],
    skew: ['evaporation', 'carpentry'],
  },
  'mock-2026-09-41-42:3:aligned with': {
    syn: ['in harmony with', 'consistent with'],
    ant: ['in conflict with', 'opposed to'],
    skew: ['wrapped around', 'adjacent to'],
  },
  'mock-2026-09-41-42:3:autonomy': {
    syn: ['self-determination', 'independence'],
    ant: ['dependence', 'subjugation'],
    skew: ['humidity', 'luggage'],
  },
  'mock-2026-09-41-42:4:cultivate': {
    syn: ['nurture', 'develop'],
    ant: ['neglect', 'erode'],
    skew: ['refrigerate', 'pronounce'],
  },
  'mock-2026-09-41-42:4:human agency': {
    syn: ['personal autonomy', 'free choice'],
    ant: ['blind obedience', 'helplessness'],
    skew: ['postal service', 'weather radar'],
  },
  'mock-2026-09-41-42:5:critical engagement': {
    syn: ['thoughtful scrutiny', 'active questioning'],
    ant: ['passive acceptance', 'blind compliance'],
    skew: ['wooden furniture', 'seasonal rainfall'],
  },
  'mock-2026-09-41-42:6:deliberate': {
    syn: ['intentional', 'thoughtful'],
    ant: ['impulsive', 'careless'],
    skew: ['metallic', 'edible'],
  },
  'mock-2026-09-41-42:6:go against the predicted grain': {
    syn: ['run counter to expected patterns', 'defy algorithmic defaults'],
    ant: ['follow the predicted path', 'conform to defaults'],
    skew: ['sail across the quiet lake', 'bake before sunrise'],
  },
  'mock-2026-09-41-42:7:skepticism': {
    syn: ['doubt', 'critical questioning'],
    ant: ['credulity', 'blind trust'],
    skew: ['humidity', 'furniture'],
  },
  'mock-2026-09-41-42:7:prescription': {
    syn: ['blueprint', 'fixed formula'],
    ant: ['vague guess', 'wild guess'],
    skew: ['sandwich', 'blanket'],
  },
  'mock-2026-09-41-42:7:flourishing': {
    syn: ['thriving', 'well-being'],
    ant: ['decline', 'decay'],
    skew: ['plumbing', 'commuting'],
  },
}
