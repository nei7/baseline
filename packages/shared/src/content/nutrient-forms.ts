/**
 * What vitamins, minerals and amino acids are called where they are added to food: the forms the
 * law allows, from annexes I and II to regulation (EC) No 1925/2006 (CELEX 02006R1925-20251126) and
 * the annex to regulation (EU) No 609/2013 on food for babies and patients (02013R0609-20250901),
 * in Polish. Read on the date below at publications.europa.eu.
 *
 * Many of these salts are additives as well (additives.ts). Which of the two is meant tells the
 * label, not the name: it has to say what an additive is there for.
 */
export const NUTRIENT_FORMS_VERIFIED_ON = '2026-12-22'

/** Besides whatever is called "witamina". */
export const VITAMIN_FORMS: readonly string[] = [
  'retinol', 'octan retinylu', 'palmitynian retinylu', 'beta-karoten',
  'cholekalcyferol', 'ergokalcyferol',
  'D-alfa-tokoferol', 'octan D-alfa-tokoferylu', 'bursztynian D-alfa-tokoferylu',
  'filochinon', 'fitomenadion', 'menachinon',
  'tiamina', 'chlorowodorek tiaminy', 'monoazotan tiaminy',
  'ryboflawina', "ryboflawiny 5'-fosforan sodowy",
  'niacyna', 'kwas nikotynowy', 'amid kwasu nikotynowego', 'nikotynamid', 'chlorek rybozydu nikotynamidu',
  'kwas pantotenowy', 'D-pantotenian wapnia', 'D-pantotenian sodu', 'dekspantenol',
  'chlorowodorek pirydoksyny', "5'-fosforan pirydoksyny", 'dipalmitynian pirydoksyny',
  'folian', 'kwas foliowy', 'kwas pteroilomonoglutaminowy', 'L-metylofolian wapnia', 'monosodowa sól kwasu L-5-metylotetrahydrofoliowego',
  'cyjanokobalamina', 'hydroksykobalamina',
  'biotyna', 'D-biotyna',
  'kwas L-askorbinowy', 'L-askorbinian sodu', 'L-askorbinian wapnia', 'L-askorbinian potasu', '6-palmitynian L-askorbylu'
]

/** Each mineral as the lists name it alone, and what else may stand for it. */
export const MINERAL_FORMS: readonly string[] = [
  'wapń', 'magnez', 'żelazo', 'miedź', 'jod', 'cynk', 'mangan', 'sód', 'potas', 'selen', 'chrom', 'molibden', 'fluorek', 'chlorek', 'fosfor', 'bor',
  'żelazo elementarne', 'cytrynian amonu-żelaza', 'difosforan sodu-żelaza', 'cytrynian magnezu-potasu', 'kompleks miedź-lizyna', 'drożdże wzbogacone w selen', 'kwas borowy'
]

/** The salts of each: "siarczan" and "glukonian" of "żelaza". Those the law calls "sole wapniowe kwasu cytrynowego" labels call "cytrynian wapnia". */
export const MINERAL_SALTS: Readonly<Record<string, readonly string[]>> = {
  wapnia: ['węglan', 'chlorek', 'cytrynian', 'cytrynian i jabłczan', 'glukonian', 'glicerofosforan', 'mleczan', 'fosforan', 'wodorotlenek', 'jabłczan', 'tlenek', 'siarczan', 'diglicynian', 'pidolan'],
  magnezu: ['octan', 'węglan', 'chlorek', 'cytrynian', 'glukonian', 'glicerofosforan', 'fosforan', 'mleczan', 'wodorotlenek', 'tlenek', 'siarczan', 'asparaginian', 'diglicynian', 'pidolan'],
  żelaza: ['diglicynian', 'węglan', 'cytrynian', 'glukonian', 'fumaran', 'mleczan', 'siarczan', 'difosforan', 'pirofosforan', 'cukrzan', 'pidolan', 'kazeinian'],
  miedzi: ['węglan', 'cytrynian', 'glukonian', 'siarczan'],
  cynku: ['octan', 'diglicynian', 'chlorek', 'cytrynian', 'glukonian', 'mleczan', 'tlenek', 'węglan', 'siarczan'],
  manganu: ['węglan', 'chlorek', 'cytrynian', 'glukonian', 'glicerofosforan', 'siarczan'],
  sodu: ['diwęglan', 'wodorowęglan', 'węglan', 'chlorek', 'cytrynian', 'glukonian', 'mleczan', 'wodorotlenek', 'fosforan', 'jodek', 'jodan', 'selenian', 'wodoroselenian', 'fluorek', 'molibdenian', 'boran', 'borek'],
  potasu: ['diwęglan', 'wodorowęglan', 'węglan', 'chlorek', 'cytrynian', 'glukonian', 'glicerofosforan', 'mleczan', 'wodorotlenek', 'fosforan', 'jodek', 'jodan', 'fluorek'],
  chromu: ['chlorek', 'siarczan', 'pikolinian', 'mleczan'],
  amonu: ['molibdenian']
}

export const AMINO_ACIDS: readonly string[] = [
  'L-alanina', 'L-arginina', 'kwas L-asparaginowy', 'L-cytrulina', 'L-cysteina', 'L-cystyna', 'L-histydyna', 'kwas L-glutaminowy', 'L-glutamina', 'glicyna',
  'L-izoleucyna', 'L-leucyna', 'L-lizyna', 'octan L-lizyny', 'L-metionina', 'L-ornityna', 'L-fenyloalanina', 'L-prolina', 'L-treonina', 'L-tryptofan', 'L-tyrozyna', 'L-walina', 'L-seryna',
  'L-asparaginian L-argininy', 'L-asparaginian L-lizyny', 'L-glutaminian L-lizyny', 'N-acetylo-L-cysteina', 'N-acetylo-L-metionina'
]
