import type { VocabTransformMap } from './types'

/**
 * Generated vocab transforms for Mock A (2026 Sep G2 passages 18–31, 11 passages, 110 focus units).
 * Key format: `${passageId}:${sentenceIndex}:${phrase}`
 */
export const vocabTransformsMockA: VocabTransformMap = {
  // === mock-2026-09-18 (8 focus units) ===
  'mock-2026-09-18:1:promotional brochure': {
    syn: ['publicity booklet', 'promotional leaflet', 'informational pamphlet'],
    ant: ['confidential report', 'internal memo', 'classified dossier'],
    skew: ['weather forecast', 'kitchen appliance', 'botanical specimen'],
  },
  'mock-2026-09-18:2:overall': {
    syn: ['general', 'comprehensive', 'broad'],
    ant: ['partial', 'fragmented', 'isolated'],
    skew: ['coastal', 'nocturnal', 'acoustic'],
  },
  'mock-2026-09-18:3:suit our needs': {
    syn: ['meet our requirements', 'fit our purpose', 'match our expectations'],
    ant: ['fall short of our needs', 'conflict with our goals', 'fail our requirements'],
    skew: ['orbit our planet', 'boil our kettle', 'prune our orchard'],
  },
  'mock-2026-09-18:4:intend to': {
    syn: ['plan to', 'aim to', 'propose to'],
    ant: ['refuse to', 'hesitate to', 'decline to'],
    skew: ['pretend to', 'happen to', 'struggle to'],
  },
  'mock-2026-09-18:5:proceeding': {
    syn: ['moving forward', 'going ahead', 'advancing'],
    ant: ['halting', 'canceling', 'retreating'],
    skew: ['whispering', 'skating', 'hibernating'],
  },
  'mock-2026-09-18:6:budget': {
    syn: ['spending plan', 'financial plan', 'cost allocation'],
    ant: ['deficit', 'debt', 'overdraft'],
    skew: ['aquarium', 'wardrobe', 'greenhouse'],
  },
  'mock-2026-09-18:7:assistance': {
    syn: ['support', 'help', 'cooperation'],
    ant: ['interference', 'obstruction', 'hindrance'],
    skew: ['rainfall', 'sculpture', 'foliage'],
  },
  'mock-2026-09-18:8:look forward to': {
    syn: ['eagerly await', 'anticipate', 'gladly expect'],
    ant: ['dread', 'avoid', 'fear'],
    skew: ['misspell', 'refrigerate', 'translate'],
  },

  // === mock-2026-09-20 (6 focus units) ===
  'mock-2026-09-20:1:may well': {
    syn: ['might naturally', 'have good reason to', 'could reasonably'],
    ant: ['can hardly', 'would rarely', 'are unlikely to'],
    skew: ['might faintly', 'could briskly', 'would loudly'],
  },
  'mock-2026-09-20:1:look to': {
    syn: ['rely on', 'count on', 'turn to'],
    ant: ['dismiss', 'disregard', 'overlook'],
    skew: ['irrigate', 'alphabetize', 'carve'],
  },
  'mock-2026-09-20:2:critical insight': {
    syn: ['sharp judgment', 'analytical perspective', 'discerning evaluation'],
    ant: ['blind praise', 'unquestioning flattery', 'uncritical applause'],
    skew: ['mineral deposit', 'coastal breeze', 'textile pattern'],
  },
  'mock-2026-09-20:2:closeness': {
    syn: ['intimacy', 'personal warmth', 'familiarity'],
    ant: ['distance', 'detachment', 'aloofness'],
    skew: ['altitude', 'humidity', 'salinity'],
  },
  'mock-2026-09-20:3:will do': {
    syn: ['will suffice', 'is good enough', 'will work well'],
    ant: ['will fail', 'is inadequate', 'will fall short'],
    skew: ['will dissolve', 'will sprout', 'will echo'],
  },
  'mock-2026-09-20:4:admire': {
    syn: ['respect', 'look up to', 'esteem'],
    ant: ['despise', 'look down on', 'scorn'],
    skew: ['photocopy', 'fertilize', 'evacuate'],
  },

  // === mock-2026-09-21 (12 focus units) ===
  'mock-2026-09-21:0:flexible-time culture': {
    syn: ['fluid-schedule culture', 'loose-schedule culture', 'relaxed-schedule culture'],
    ant: ['rigid-time culture', 'strict-schedule culture', 'clock-bound culture'],
    skew: ['saltwater-fishing culture', 'ceramic-pottery culture', 'highland-weaving culture'],
  },
  'mock-2026-09-21:1:agenda': {
    syn: ['outline', 'itinerary', 'order of business'],
    ant: ['unplanned void', 'empty sheet', 'improvised chaos'],
    skew: ['almanac', 'archipelago', 'aqueduct'],
  },
  'mock-2026-09-21:1:circulated': {
    syn: ['distributed', 'shared around', 'disseminated'],
    ant: ['withheld', 'concealed', 'suppressed'],
    skew: ['roasted', 'excavated', 'laminated'],
  },
  'mock-2026-09-21:2:serve as': {
    syn: ['act as', 'function as', 'operate as'],
    ant: ['undermine', 'destabilize', 'dismantle'],
    skew: ['evaporate into', 'collide with', 'resemble'],
  },
  'mock-2026-09-21:3:in a linear manner': {
    syn: ['in a straight sequence', 'step by step', 'along a fixed path'],
    ant: ['in a random manner', 'in a zigzag way', 'without a set order'],
    skew: ['in a humid valley', 'in a brass kettle', 'under a wool blanket'],
  },
  'mock-2026-09-21:4:priority': {
    syn: ['top concern', 'main focus', 'primary objective'],
    ant: ['trivial matter', 'minor detail', 'secondary afterthought'],
    skew: ['beverage', 'lighthouse', 'pendulum'],
  },
  'mock-2026-09-21:4:branch off': {
    syn: ['diverge', 'spread out', 'fork outward'],
    ant: ['stay fixed', 'narrow down', 'converge tightly'],
    skew: ['freeze over', 'rust away', 'deflate'],
  },
  'mock-2026-09-21:5:sprout': {
    syn: ['emerge', 'spring up', 'crop up'],
    ant: ['wither', 'vanish', 'die out'],
    skew: ['commute', 'shiver', 'apologize'],
  },
  'mock-2026-09-21:6:timely': {
    syn: ['relevant', 'well-timed', 'pertinent'],
    ant: ['outdated', 'untimely', 'obsolete'],
    skew: ['magnetic', 'porcelain', 'arid'],
  },
  'mock-2026-09-21:7:unpredictable': {
    syn: ['unexpected', 'unforeseen', 'erratic'],
    ant: ['predictable', 'foreseeable', 'fixed'],
    skew: ['transparent', 'flammable', 'edible'],
  },
  'mock-2026-09-21:7:capitalize on': {
    syn: ['take advantage of', 'make the most of', 'leverage'],
    ant: ['squander', 'miss out on', 'forfeit'],
    skew: ['decorate', 'memorize', 'stitch'],
  },
  'mock-2026-09-21:8:Interruptions': {
    syn: ['Disruptions', 'Sudden breaks', 'Interjections'],
    ant: ['Unbroken flows', 'Continuities', 'Steady progressions'],
    skew: ['Ingredients', 'Submarines', 'Telescopes'],
  },

  // === mock-2026-09-22 (9 focus units) ===
  'mock-2026-09-22:0:ingesting': {
    syn: ['consuming', 'taking in', 'absorbing'],
    ant: ['rejecting', 'expelling', 'filtering out'],
    skew: ['polishing', 'knitting', 'varnishing'],
  },
  'mock-2026-09-22:1:overloading': {
    syn: ['overwhelming', 'burdening', 'taxing'],
    ant: ['relieving', 'easing', 'unburdening'],
    skew: ['measuring', 'sketching', 'laundering'],
  },
  'mock-2026-09-22:2:digest': {
    syn: ['process', 'assimilate', 'absorb'],
    ant: ['ignore', 'block out', 'disregard'],
    skew: ['manufacture', 'upholster', 'calibrate'],
  },
  'mock-2026-09-22:2:diverted': {
    syn: ['redirected', 'drawn away', 'deflected'],
    ant: ['focused', 'concentrated', 'channeled'],
    skew: ['harvested', 'bottled', 'engraved'],
  },
  'mock-2026-09-22:4:are skilled at': {
    syn: ['are adept at', 'excel at', 'are proficient in'],
    ant: ['are clumsy at', 'struggle with', 'are inept at'],
    skew: ['are allergic to', 'are nostalgic for', 'are skeptical of'],
  },
  'mock-2026-09-22:5:half-hearted': {
    syn: ['perfunctory', 'lukewarm', 'lackluster'],
    ant: ['wholehearted', 'devoted', 'committed'],
    skew: ['rectangular', 'portable', 'volcanic'],
  },
  'mock-2026-09-22:5:shorthand': {
    syn: ['abbreviated', 'condensed', 'curt'],
    ant: ['lengthy', 'elaborate', 'detailed'],
    skew: ['frozen', 'woven', 'tinted'],
  },
  'mock-2026-09-22:6:clarifying': {
    syn: ['explanatory', 'clearing-up', 'illuminating'],
    ant: ['confusing', 'obscuring', 'muddling'],
    skew: ['decorative', 'citrus', 'suburban'],
  },
  'mock-2026-09-22:6:indigestion': {
    syn: ['stomach upset', 'digestive trouble', 'gastric discomfort'],
    ant: ['smooth digestion', 'physical comfort', 'digestive ease'],
    skew: ['snowfall', 'architecture', 'calligraphy'],
  },

  // === mock-2026-09-23 (12 focus units) ===
  'mock-2026-09-23:0:in and of itself': {
    syn: ['by itself', 'on its own', 'intrinsically'],
    ant: ['only through outside help', 'dependently', 'only with external aid'],
    skew: ['under the staircase', 'at high altitude', 'along the riverbank'],
  },
  'mock-2026-09-23:2:tension': {
    syn: ['suspense', 'strain', 'dramatic pull'],
    ant: ['relaxation', 'calmness', 'repose'],
    skew: ['gravel', 'timber', 'linen'],
  },
  'mock-2026-09-23:2:movement': {
    syn: ['progression', 'musical flow', 'forward motion'],
    ant: ['standstill', 'halt', 'stagnation'],
    skew: ['pavement', 'porch', 'orchard'],
  },
  'mock-2026-09-23:3:arises': {
    syn: ['emerges', 'occurs', 'springs up'],
    ant: ['fades away', 'disappears', 'subsides'],
    skew: ['retires', 'ferments', 'corrodes'],
  },
  'mock-2026-09-23:4:measureless': {
    syn: ['unmeasured', 'free-flowing', 'unmetered'],
    ant: ['strictly metered', 'rigidly timed', 'regularly barred'],
    skew: ['waterproof', 'thermal', 'herbaceous'],
  },
  'mock-2026-09-23:4:prelude': {
    syn: ['introductory piece', 'opening passage', 'overture'],
    ant: ['finale', 'closing section', 'coda'],
    skew: ['casserole', 'barometer', 'cathedral'],
  },
  'mock-2026-09-23:5:ambiguity': {
    syn: ['uncertainty', 'vagueness', 'indeterminacy'],
    ant: ['clarity', 'precision', 'exactness'],
    skew: ['hospitality', 'inheritance', 'navigation'],
  },
  'mock-2026-09-23:6:fluid': {
    syn: ['flowing', 'flexible', 'supple'],
    ant: ['rigid', 'stiff', 'inflexible'],
    skew: ['metallic', 'botanical', 'lunar'],
  },
  'mock-2026-09-23:6:subsequent': {
    syn: ['following', 'ensuing', 'succeeding'],
    ant: ['preceding', 'prior', 'earlier'],
    skew: ['fragile', 'crystalline', 'alpine'],
  },
  'mock-2026-09-23:7:in turn': {
    syn: ['consequently', 'in sequence', 'subsequently'],
    ant: ['separately', 'unrelatedly', 'independently'],
    skew: ['outdoors', 'sideways', 'downstairs'],
  },
  'mock-2026-09-23:7:unambiguous': {
    syn: ['clear-cut', 'definite', 'unmistakable'],
    ant: ['vague', 'unclear', 'ambiguous'],
    skew: ['hollow', 'aromatic', 'glossy'],
  },
  'mock-2026-09-23:7:modulations': {
    syn: ['key changes', 'harmonic shifts', 'tonal transitions'],
    ant: ['unchanging pitches', 'monotony', 'static chords'],
    skew: ['glaciers', 'lanterns', 'reservoirs'],
  },

  // === mock-2026-09-24 (13 focus units) ===
  'mock-2026-09-24:0:Progressive': {
    syn: ['Forward-thinking', 'Innovative', 'Reform-minded'],
    ant: ['Conservative', 'Old-fashioned', 'Traditionalist'],
    skew: ['Vertical', 'Subterranean', 'Deciduous'],
  },
  'mock-2026-09-24:0:attention literacy': {
    syn: ['focus awareness', 'attentional competence', 'mindful media skill'],
    ant: ['mindless scrolling', 'attentional blindness', 'compulsive distraction'],
    skew: ['marine biology', 'postal delivery', 'forestry management'],
  },
  'mock-2026-09-24:1:deliberately': {
    syn: ['intentionally', 'purposefully', 'consciously'],
    ant: ['accidentally', 'unintentionally', 'inadvertently'],
    skew: ['annually', 'quietly', 'diagonally'],
  },
  'mock-2026-09-24:1:provoke': {
    syn: ['stimulate', 'stir up', 'agitate'],
    ant: ['soothe', 'calm', 'pacify'],
    skew: ['photograph', 'embalm', 'distill'],
  },
  'mock-2026-09-24:2:credibility': {
    syn: ['reliability', 'trustworthiness', 'believability'],
    ant: ['unreliability', 'falseness', 'dubiousness'],
    skew: ['temperature', 'viscosity', 'elasticity'],
  },
  'mock-2026-09-24:2:distraction': {
    syn: ['inattention', 'diversion', 'wandering focus'],
    ant: ['concentration', 'focus', 'absorption'],
    skew: ['nutrition', 'ventilation', 'embroidery'],
  },
  'mock-2026-09-24:3:be tasked with': {
    syn: ['be assigned the job of', 'be entrusted with', 'be charged with'],
    ant: ['be excused from', 'be exempted from', 'be barred from'],
    skew: ['be filmed while', 'be scolded for', 'be praised for'],
  },
  'mock-2026-09-24:3:fragmentation': {
    syn: ['splintering', 'broken focus', 'fracturing'],
    ant: ['continuity', 'unbroken focus', 'cohesion'],
    skew: ['fermentation', 'evaporation', 'sedimentation'],
  },
  'mock-2026-09-24:4:unpacking': {
    syn: ['analyzing', 'breaking down', 'deconstructing'],
    ant: ['glossing over', 'ignoring', 'skimming past'],
    skew: ['watering', 'folding', 'sandblasting'],
  },
  'mock-2026-09-24:5:infinite': {
    syn: ['endless', 'boundless', 'unending'],
    ant: ['finite', 'limited', 'bounded'],
    skew: ['circular', 'silky', 'brittle'],
  },
  'mock-2026-09-24:6:notifications': {
    syn: ['alerts', 'pop-up signals', 'pings'],
    ant: ['silences', 'blackouts', 'mutes'],
    skew: ['postcards', 'orchids', 'compasses'],
  },
  'mock-2026-09-24:7:rooted in': {
    syn: ['grounded in', 'based on', 'anchored in'],
    ant: ['detached from', 'unrelated to', 'divorced from'],
    skew: ['wrapped in', 'stored inside', 'carved into'],
  },
  'mock-2026-09-24:7:passive': {
    syn: ['uncritical', 'receptive', 'compliant'],
    ant: ['active', 'proactive', 'discerning'],
    skew: ['rusty', 'humid', 'velvety'],
  },

  // === mock-2026-09-26 (10 focus units) ===
  'mock-2026-09-26:0:landscape architecture': {
    syn: ['outdoor park design', 'scenic land design', 'environmental planning'],
    ant: ['underground mining', 'indoor plumbing', 'heavy smelting'],
    skew: ['classical opera', 'dental surgery', 'celestial cartography'],
  },
  'mock-2026-09-26:1:scenery': {
    syn: ['natural views', 'landscapes', 'vistas'],
    ant: ['concrete slums', 'bleak interiors', 'barren alleys'],
    skew: ['grammar', 'machinery', 'pottery'],
  },
  'mock-2026-09-26:2:severe': {
    syn: ['serious', 'harsh', 'grave'],
    ant: ['mild', 'minor', 'gentle'],
    skew: ['musical', 'triangular', 'spotted'],
  },
  'mock-2026-09-26:2:sumac poisoning': {
    syn: ['toxic plant reaction', 'botanical poisoning', 'poisonous rash'],
    ant: ['herbal remedy', 'medical cure', 'soothing tonic'],
    skew: ['ticket reservation', 'piano recital', 'harbor toll'],
  },
  'mock-2026-09-26:3:clerk': {
    syn: ['shop assistant', 'store assistant', 'sales attendant'],
    ant: ['chief executive', 'business owner', 'managing director'],
    skew: ['violinist', 'cartographer', 'blacksmith'],
  },
  'mock-2026-09-26:4:design competition': {
    syn: ['planning contest', 'design tournament', 'architectural contest'],
    ant: ['private appointment', 'uncontested handout', 'closed selection'],
    skew: ['cooking class', 'train schedule', 'fishing derby'],
  },
  'mock-2026-09-26:5:served as': {
    syn: ['worked as', 'acted as', 'held the post of'],
    ant: ['resigned from', 'boycotted', 'stepped down from'],
    skew: ['stared at', 'sketched', 'repaired'],
  },
  'mock-2026-09-26:6:successors': {
    syn: ['followers', 'heirs', 'inheritors'],
    ant: ['predecessors', 'ancestors', 'forerunners'],
    skew: ['neighbors', 'tourists', 'passengers'],
  },
  'mock-2026-09-26:7:designated': {
    syn: ['named', 'officially recognized', 'classified'],
    ant: ['demolished', 'revoked', 'delisted'],
    skew: ['painted', 'insulated', 'rented'],
  },
  'mock-2026-09-26:7:legacy': {
    syn: ['heritage', 'lasting impact', 'enduring contribution'],
    ant: ['oblivion', 'erasure', 'obscurity'],
    skew: ['recipe', 'itinerary', 'tariff'],
  },

  // === mock-2026-09-27 (9 focus units) ===
  'mock-2026-09-27:0:Reforestation': {
    syn: ['Woodland Restoration', 'Tree-Planting', 'Forest Renewal'],
    ant: ['Deforestation', 'Clear-Cutting', 'Timber Clearing'],
    skew: ['Refrigeration', 'Punctuation', 'Origami'],
  },
  'mock-2026-09-27:1:annual': {
    syn: ['yearly', 'once-a-year', 'recurring'],
    ant: ['one-time', 'unscheduled', 'singular'],
    skew: ['underwater', 'salty', 'diagonal'],
  },
  'mock-2026-09-27:2:seedlings': {
    syn: ['saplings', 'sprouts', 'shoots'],
    ant: ['dead stumps', 'felled logs', 'withered roots'],
    skew: ['envelopes', 'headphones', 'bracelets'],
  },
  'mock-2026-09-27:2:restore': {
    syn: ['revive', 'rebuild', 'rehabilitate'],
    ant: ['destroy', 'degrade', 'ruin'],
    skew: ['rehearse', 'auction', 'index'],
  },
  'mock-2026-09-27:4:Wilderness': {
    syn: ['Nature Reserve', 'Natural Area', 'Sanctuary'],
    ant: ['Downtown Mall', 'Industrial Zone', 'Shopping Plaza'],
    skew: ['Observatory', 'Bakery', 'Gymnasium'],
  },
  'mock-2026-09-27:6:commemorative': {
    syn: ['souvenir', 'keepsake', 'memorial'],
    ant: ['disposable', 'forgettable', 'throwaway'],
    skew: ['clockwise', 'striped', 'sour'],
  },
  'mock-2026-09-27:7:reusable': {
    syn: ['refillable', 'multi-use', 'durable'],
    ant: ['single-use', 'disposable', 'one-time'],
    skew: ['melodic', 'velvet', 'solar'],
  },
  'mock-2026-09-27:8:on-site sign-ups': {
    syn: ['in-person registrations', 'walk-in entries', 'same-day enrollments'],
    ant: ['advance-only lockouts', 'closed admissions', 'strict cutoffs'],
    skew: ['ferry schedules', 'picnic baskets', 'weather balloons'],
  },
  'mock-2026-09-27:9:shovels': {
    syn: ['spades', 'digging tools', 'trowels'],
    ant: ['empty hands', 'bare fingers', 'chainsaws'],
    skew: ['violins', 'keyboards', 'magnets'],
  },

  // === mock-2026-09-29 (10 focus units) ===
  'mock-2026-09-29:0:Capitalism': {
    syn: ['The market system', 'Free-market enterprise', 'Private enterprise'],
    ant: ['State socialism', 'Communal sharing', 'Planned collectivism'],
    skew: ['Botanical taxonomy', 'Glacial erosion', 'Classical choreography'],
  },
  'mock-2026-09-29:1:Reproducing': {
    syn: ['Sustaining', 'Maintaining', 'Renewing'],
    ant: ['Depleting', 'Destroying', 'Extinguishing'],
    skew: ['Translating', 'Sculpting', 'Orbiting'],
  },
  'mock-2026-09-29:1:cash nexus': {
    syn: ['monetary network', 'paid exchange system', 'commercial web'],
    ant: ['gift economy', 'unpaid commons', 'barter circle'],
    skew: ['coral reef', 'subway tunnel', 'marble courtyard'],
  },
  'mock-2026-09-29:2:rolled back': {
    syn: ['cut down', 'reduced', 'slashed'],
    ant: ['raised', 'increased', 'boosted'],
    skew: ['ironed out', 'framed', 'archived'],
  },
  'mock-2026-09-29:2:bring about': {
    syn: ['trigger', 'give rise to', 'spark'],
    ant: ['prevent', 'suppress', 'avert'],
    skew: ['interview', 'caramelize', 'compose'],
  },
  'mock-2026-09-29:3:dignity': {
    syn: ['self-respect', 'fair treatment', 'worth'],
    ant: ['humiliation', 'degradation', 'indignity'],
    skew: ['cinnamon', 'mahogany', 'alabaster'],
  },
  'mock-2026-09-29:4:burn through': {
    syn: ['use up', 'exhaust', 'deplete'],
    ant: ['conserve', 'replenish', 'preserve'],
    skew: ['salute', 'illustrate', 'whisper to'],
  },
  'mock-2026-09-29:5:abundantly': {
    syn: ['plentifully', 'richly', 'copiously'],
    ant: ['scarcely', 'sparsely', 'meagerly'],
    skew: ['politely', 'chronologically', 'harmoniously'],
  },
  'mock-2026-09-29:6:Frontiers': {
    syn: ['Uncharted territories', 'Untapped zones', 'New borderlands'],
    ant: ['Exhausted cores', 'Depleted centers', 'Saturated hubs'],
    skew: ['Chandeliers', 'Dictionaries', 'Escalators'],
  },
  'mock-2026-09-29:6:seized': {
    syn: ['captured', 'claimed', 'appropriated'],
    ant: ['surrendered', 'released', 'relinquished'],
    skew: ['braided', 'tuned', 'salted'],
  },

  // === mock-2026-09-30 (12 focus units) ===
  'mock-2026-09-30:0:feel licensed to': {
    syn: ['feel entitled to', 'feel permitted to', 'feel justified to'],
    ant: ['feel forbidden to', 'feel reluctant to', 'feel barred from trying to'],
    skew: ['feel dizzy trying to', 'feel hungry enough to', 'feel sleepy trying to'],
  },
  'mock-2026-09-30:0:account': {
    syn: ['regard', 'view', 'classify'],
    ant: ['reject', 'dismiss', 'condemn'],
    skew: ['weigh', 'sketch', 'roast'],
  },
  'mock-2026-09-30:1:Moral licensing': {
    syn: ['Ethical self-permission', 'Virtue crediting', 'Self-granted leeway'],
    ant: ['Moral restraint', 'Ethical strictness', 'Principled discipline'],
    skew: ['Urban plumbing', 'Alpine skiing', 'Stained-glass making'],
  },
  'mock-2026-09-30:2:are reminded of': {
    syn: ['are prompted to recall', 'are made aware of', 'are confronted with'],
    ant: ['forget about', 'are shielded from', 'remain oblivious to'],
    skew: ['are amused by', 'are startled by', 'are bored by'],
  },
  'mock-2026-09-30:3:compensate for': {
    syn: ['make up for', 'offset', 'counterbalance'],
    ant: ['worsen', 'aggravate', 'compound'],
    skew: ['applaud', 'mimic', 'unpack'],
  },
  'mock-2026-09-30:3:restore balance': {
    syn: ['regain equilibrium', 'even the scales', 'reestablish harmony'],
    ant: ['deepen the imbalance', 'upset stability', 'widen the disparity'],
    skew: ['polish silverware', 'tune violins', 'gather pinecones'],
  },
  'mock-2026-09-30:4:are inclined to': {
    syn: ['tend to', 'are disposed to', 'lean toward choosing to'],
    ant: ['are reluctant to', 'refuse to', 'are averse to trying to'],
    skew: ['are tall enough to', 'are early enough to', 'are noisy enough to'],
  },
  'mock-2026-09-30:4:quick-fixes': {
    syn: ['easy remedies', 'short-term patches', 'instant solutions'],
    ant: ['long-term reforms', 'fundamental overhauls', 'lasting transformations'],
    skew: ['windmills', 'turnstiles', 'crosswords'],
  },
  'mock-2026-09-30:5:inconsistencies': {
    syn: ['contradictions', 'mismatches', 'discrepancies'],
    ant: ['consistencies', 'harmonies', 'alignments'],
    skew: ['waterfalls', 'tangerines', 'staircases'],
  },
  'mock-2026-09-30:5:evaluation': {
    syn: ['assessment', 'judgment', 'appraisal'],
    ant: ['neglect', 'disregard', 'indifference'],
    skew: ['migration', 'circulation', 'decoration'],
  },
  'mock-2026-09-30:6:petition': {
    syn: ['formal appeal', 'public request', 'signed campaign'],
    ant: ['boycott', 'refusal', 'veto'],
    skew: ['passport', 'cookbook', 'brochure'],
  },
  'mock-2026-09-30:6:addressing': {
    syn: ['tackling', 'dealing with', 'confronting'],
    ant: ['ignoring', 'overlooking', 'neglecting'],
    skew: ['baking', 'whistling at', 'juggling'],
  },

  // === mock-2026-09-31 (9 focus units) ===
  'mock-2026-09-31:0:Human geography': {
    syn: ['Population mapping', 'Human settlement patterns', 'Demographic cartography'],
    ant: ['Planetary astronomy', 'Pure arithmetic', 'Subatomic physics'],
    skew: ['Culinary folklore', 'Ceramic glazing', 'Botanical grafting'],
  },
  'mock-2026-09-31:1:phase shift': {
    syn: ['state transition', 'structural transformation', 'fundamental metamorphosis'],
    ant: ['permanent freeze', 'static stasis', 'motionless deadlock'],
    skew: ['bus transfer', 'violin solo', 'tide pool'],
  },
  'mock-2026-09-31:1:molecules': {
    syn: ['tiny particles', 'chemical units', 'microscopic clusters'],
    ant: ['solid continents', 'immovable monuments', 'massive boulders'],
    skew: ['metronomes', 'viaducts', 'astrolabes'],
  },
  'mock-2026-09-31:2:velocity': {
    syn: ['speed', 'rate of motion', 'pace'],
    ant: ['stillness', 'immobility', 'inertia'],
    skew: ['generosity', 'acidity', 'symmetry'],
  },
  'mock-2026-09-31:2:in flux': {
    syn: ['constantly shifting', 'in continuous motion', 'ever-changing'],
    ant: ['fixed in place', 'unchanging', 'permanently settled'],
    skew: ['in bloom', 'under wraps', 'out of tune'],
  },
  'mock-2026-09-31:3:stability': {
    syn: ['steadiness', 'permanence', 'constancy'],
    ant: ['instability', 'turbulence', 'volatility'],
    skew: ['curiosity', 'fragrance', 'luminosity'],
  },
  'mock-2026-09-31:4:settle permanently': {
    syn: ['put down lasting roots', 'stay for good', 'reside indefinitely'],
    ant: ['relocate constantly', 'drift endlessly', 'migrate ceaselessly'],
    skew: ['whistle softly', 'cook dinner', 'paint murals'],
  },
  'mock-2026-09-31:5:migratory': {
    syn: ['roaming', 'mobile', 'itinerant'],
    ant: ['settled', 'sedentary', 'stationary'],
    skew: ['fragrant', 'tarnished', 'ceramic'],
  },
  'mock-2026-09-31:5:demographic': {
    syn: ['population group', 'social segment', 'cohort'],
    ant: ['isolated individual', 'empty wilderness', 'solitary hermit'],
    skew: ['orchestra', 'conservatory', 'monastery'],
  },
}
