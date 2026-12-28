// Rule-based English letter-to-sound, in the style of the NRL rules (Elovitz, Johnson, McHugh and
// Shore, 1976). Used for words the dictionary does not know: names, invented words, typos.
//
// A rule is "left[match]right=phonemes". It fires when the letters in [match] sit at the current
// position and the letters around them fit the left and right context. The first rule that fires
// for the current letter wins. Empty phonemes mean the letters are silent.
//
// Context symbols:
//   _  word boundary          #  one or more vowels (A E I O U Y)     :  zero or more consonants
//   ^  one consonant          .  one voiced consonant (B D V G J L M N R W Z)
//   +  one of E I Y           @  T S R D L Z N J TH CH SH             &  a sibilant (S C G Z X J CH SH)
//   %  a word-final suffix (E ES ED ER ERS ING ELY)
// Output uses the phoneme alphabet of pronounce.js, with AH for every schwa.

const CONSONANTS = "BCDFGHJKLMNPQRSTVWXZ";
const CONTEXT_CLASSES = {
  "#": "[AEIOUY]+",
  ":": `[${CONSONANTS}]*`,
  "^": `[${CONSONANTS}]`,
  ".": "[BDVGJLMNRWZ]",
  "+": "[EIY]",
  "@": "(?:TH|CH|SH|[TSRDLZNJ])",
  "&": "(?:CH|SH|[SCGZXJ])",
  "$": "(?:CH|SH|TH|[PKFSXC])",
  "%": "(?:ELY|ERS?|ES|ED|ING|E)(?=_)",
  _: "_",
};
const WORD_BOUNDARY = "_";
const RULE_SYNTAX = /^(.*)\[(.+)\](.*)=(.*)$/;
const VOWEL_PHONEMES = new Set(["AA", "AE", "AH", "AO", "AW", "AX", "AY", "EH", "ER", "EY", "IH", "IY", "OW", "OY", "UH", "UW"]);
const REDUCIBLE_VOWELS = new Set(["AE", "EH", "AA", "AO"]); // full vowels that become AH when unstressed

// Rules per letter, most specific first. Written as data on purpose: edit the table, not the matcher.
const RULES = {
  A: [
    "_[A]_=AH", "_[ARE]_=AA R", "_[AR]O=AH R", "[AR]#=EH R", "_^[AS]#=EY S", "[A]WA=AH", "[AW]=AO",
    "_:[ANY]=EH N IY", "[A]^+#=EY", "#:[ALLY]=AH L IY", "_[AL]#=AH L", "[AGAIN]=AH G EH N", "#:[AG]E=IH JH",
    "[A]^%=EY", "_:[A]^+_=EY", "[A]^+:#=AE", "_[ARR]=AH R", "^[ARR]=AE R", "_:[AR]_=AA R", "[AR]_=ER",
    "[AR]=AA R", "[AIR]=EH R", "[AI]=EY", "[AY]=EY", "[AU]=AO", "#:[AL]_=AH L", "#:[ALS]_=AH L Z",
    "[ALK]=AO K", "[AL]^=AO L", "_:[ABLE]=EY B AH L", "[ABLE]=AH B AH L", "[ANG]+=EY N JH", "_[A]^#=AH", "^[A]_=AH", "[A]=AE",
  ],
  B: ["B[B]=", "M[B]_=", "[B]=B"],
  C: [
    "_[CH]^=K", "^E[CH]=K", "[CH]=CH", "_S[CI]#=S AY", "[CI]A=SH", "[CI]O=SH", "[CI]EN=SH", "[C]+=S",
    "[CK]=K", "[CC]+=K S", "C[C]=", "[COM]%=K AH M", "[C]=K",
  ],
  D: ["$E[D]_=T", "D[D]=", "[D]G+=", "[D]=D"],
  E: [
    "T[E]D_=IH", "D[E]D_=IH", "#:[E]_=", "_:[E]_=IY", "[EV]ER=EH V", "[E]^%=IY", "[ERI]#=IY R IY", "[ERI]=EH R IH",
    "#:[ER]#=ER", "[ER]#=EH R", "[ER]=ER", "_:[EVEN]=IY V EH N", "#:[E]W=", "@[EW]=UW", "[EW]=Y UW", "[E]O=IY",
    "#:&[ES]_=IH Z", "#:[E]S_=", "#:[E]D_=", "#:[ELY]_=L IY", "#:[EMENT]=M EH N T", "[EFUL]=F UH L", "[EE]=IY",
    "[EARN]=ER N", "_[EAR]^=ER", "[EAD]=EH D", "#:[EA]_=IY AH", "[EA]SU=EH", "[EA]=IY", "[EIGH]=EY", "[EI]=IY",
    "_[EYE]=AY", "[EY]=IY", "[EU]=Y UW", "[E]=EH",
  ],
  F: ["[FUL]=F UH L", "F[F]=", "[F]=F"],
  G: [
    "[GIV]=G IH V", "_[G]I^=G", "[GE]T=G EH", "SU[GGES]=G JH EH S", "[GG]=G", "_B#[G]=G", "[G]+=JH", "[GREAT]=G R EY T",
    "_[GH]=G", "#[GH]=", "[GH]=G", "[G]=G",
  ],
  H: ["[HAV]=HH AE V", "_[HERE]=HH IY R", "_[HOUR]=AW ER", "[HOW]=HH AW", "[H]#=HH", "[H]="],
  I: [
    "_[IN]=IH N", "_[I]_=AY", "[I]_=IY", "[IN]D=AY N", "[IER]=IY ER", "#:R[IED]_=IY D", "[IED]_=AY D", "[IEN]=IY EH N",
    "[IE]T=AY EH", "_:[I]%=AY", "[I]%=IY", "[IE]=IY", "[I]#=IY", "[I]^+:#=IH", "[IR]#=AY R", "[IZ]%=AY Z", "[IS]%=AY Z",
    "I^[I]^#=IH", "+^[I]^+=IH", "[I]T%=AY", "[I]^+=AY", "[IR]=ER", "[IGH]=AY", "[ILD]=AY L D",
    "[IGN]_=AY N", "[IGN]^=AY N", "[IGN]%=AY N", "[IQUE]=IY K", "[I]=IH",
  ],
  J: ["[J]=JH"],
  K: ["_[K]N=", "K[K]=", "[K]=K"],
  L: ["[LO]C#=L OW", "L[L]=", "#^:[L]%=AH L", "[LEAD]=L IY D", "[L]=L"],
  M: ["[MOV]=M UW V", "M[M]=", "[M]=M"],
  N: [
    "E[NG]+=N JH", "[NG]R=NG G", "[NG]#=NG G", "[NGL]%=NG G AH L", "[NG]=NG", "[NK]=NG K", "_[NOW]_=N AW", "N[N]=",
    "[N]=N",
  ],
  O: [
    "[OF]_=AH V", "[OROUGH]=ER OW", "#:[OR]_=ER", "#:[ORS]_=ER Z", "[OR]=AO R", "_[ONE]=W AH N", "[OW]=OW",
    "_[OVER]=OW V ER", "[OV]=AH V", "[O]^%=OW", "[O]^EN=OW", "[O]^I#=OW", "[OL]D=OW L", "[OUGHT]=AO T",
    "[OUGH]=AH F", "_[OU]=AW", "H[OU]S#=AW", "[OUS]=AH S", "[OUR]=AO R", "[OULD]=UH D", "^[OU]^L=AH", "[OUP]=UW P",
    "[OU]=AW", "[OY]=OY", "[OING]=OW IH NG", "[OI]=OY", "[OOR]=AO R", "[OOK]=UH K", "[OOD]=UH D", "[OO]=UW",
    "[O]E=OW", "[O]_=OW", "[OA]=OW", "_[ONLY]=OW N L IY", "_[ONCE]=W AH N S", "C[O]N=AA", "[O]NG=AO",
    "_:^[O]N=AH", "I[ON]=AH N", "#:[ON]_=AH N", "#^[ON]=AH N", "[O]ST_=OW", "[OF]^=AO F", "[OTHER]=AH DH ER",
    "[OSS]_=AO S", "#:^[OM]=AH M", "[O]=AA",
  ],
  P: ["[PH]=F", "[PEOP]=P IY P", "[POW]=P AW", "[PUT]_=P UH T", "P[P]=", "[P]=P"],
  Q: ["[QUAR]=K W AO R", "[QU]=K W", "[Q]=K"],
  R: ["_[RE]^#=R IY", "R[R]=", "[R]=R"],
  S: [
    "[SH]=SH", "#[SION]=ZH AH N", "[SOME]=S AH M", "#[SUR]#=ZH ER", "[SURE]=SH UH R", "#[SU]#=ZH UW", "#[SSU]#=SH UW",
    "#[SED]_=Z D", "#[S]#=Z", "[SAID]=S EH D", "^[SION]=SH AH N", "[S]S=", ".[S]_=Z", "#:.E[S]_=Z", "#:^#[S]_=S",
    "U[S]_=S", "_:#[S]_=Z", "_[SCH]=S K", "[S]C+=", "#[SM]=Z M", "[S]=S",
  ],
  T: [
    "_[THE]_=DH AH", "[TO]_=T UW", "[THAT]_=DH AE T", "_[THIS]_=DH IH S", "_[THEY]=DH EY", "_[THERE]=DH EH R",
    "[THER]=DH ER", "[THEIR]=DH EH R", "_[THAN]_=DH AE N", "_[THEM]_=DH EH M", "[THESE]_=DH IY Z", "_[THEN]=DH EH N",
    "[THROUGH]=TH R UW", "[THOSE]=DH OW Z", "[THOUGH]_=DH OW", "[THUS]=DH AH S", "[TH]=TH", "#:[TED]_=T IH D",
    "S[TI]#N=CH", "[TI]O=SH", "[TI]A=SH", "[TIEN]=SH AH N", "[TUR]#=CH ER", "[TU]A=CH UW", "_[TWO]=T UW",
    "[TCH]=CH", "T[T]=", "[T]=T",
  ],
  U: [
    "_[UN]I=Y UW N", "_[UN]=AH N", "_[UPON]=AH P AO N", "@[UR]#=UH R", "[UR]#=Y UH R", "[UR]=ER", "[U]^_=AH", "[U]^^=AH",
    "[UY]=AY", "[UE]=UW", "_G[U]#=", "G[U]%=", "G[U]#=W", "#N[U]=Y UW", "@[U]=UW", "[U]=Y UW",
  ],
  V: ["[VIEW]=V Y UW", "V[V]=", "[V]=V"],
  W: [
    "_[WERE]=W ER", "[WA]S=W AA", "[WA]T=W AA", "[WHERE]=W EH R", "[WHAT]=W AA T", "[WHOL]=HH OW L", "[WHO]=HH UW",
    "[WH]=W", "[WAR]=W AO R", "[WOR]^=W ER", "[WR]=R", "[W]=W",
  ],
  X: ["_[X]=Z", "[X]=K S"],
  Y: [
    "_[YOUNG]=Y AH NG", "_[YOU]=Y UW", "_[YES]=Y EH S", "_[Y]=Y", "#^:[Y]_=IY", "#^:[Y]I=IY", "_:[Y]_=AY", "_:[Y]#=AY",
    "_:[Y]^+:#=IH", "_:[Y]^#=AY", "[Y]=IH",
  ],
  Z: ["Z[Z]=", "[Z]=Z"],
};

/**
 * Pure function. Turns one side of a rule context into a regular expression source.
 *
 * @param {string} context - Context symbols and letters, e.g. "#:"
 * @returns {string}
 *
 * @example contextPattern("^+") // "[BCDFGHJKLMNPQRSTVWXZ][EIY]"
 * @example contextPattern("EL") // "EL"
 */
export function contextPattern(context) {
  return [...context].map((c) => CONTEXT_CLASSES[c] ?? c).join("");
}

/**
 * Pure function. Compiles a rule string into a matcher record.
 *
 * @param {string} text - e.g. "#:[ED]_=D"
 * @returns {{match: string, left: RegExp, right: RegExp, phonemes: string[]}}
 *
 * @example compileRule("#:[E]D_=").match // "E"
 * @example compileRule("[PH]=F").phonemes // ["F"]
 */
export function compileRule(text) {
  const parts = RULE_SYNTAX.exec(text);
  if (!parts) throw new Error(`Bad letter-to-sound rule: "${text}"`);
  const [, left, match, right, output] = parts;
  return {
    match,
    left: new RegExp(`(?:${contextPattern(left)})$`),
    right: new RegExp(`^(?:${contextPattern(right)})`),
    phonemes: output.split(" ").filter(Boolean),
  };
}

/**
 * Pure function. Compiles the rules of one letter; throws if a rule does not start with that letter.
 *
 * @param {string} letter - Table key, e.g. "A"
 * @param {string[]} rules - Rule strings of that letter
 * @returns {object[]}
 *
 * @example compileLetterRules("P", ["[PH]=F"]).length // 1
 */
export function compileLetterRules(letter, rules) {
  return rules.map((text) => {
    const rule = compileRule(text);
    if (rule.match[0] !== letter) throw new Error(`Rule "${text}" is filed under ${letter}`);
    return rule;
  });
}

const COMPILED = Object.fromEntries(Object.entries(RULES).map(([letter, rules]) => [letter, compileLetterRules(letter, rules)]));

/**
 * Pure function. Folds a word to bare A-Z letters (accents removed, everything else dropped).
 *
 * @param {string} word
 * @returns {string}
 *
 * @example foldLetters("Caf\u00e9's") // "CAFES"
 */
export function foldLetters(word) {
  return word.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase().replace(/[^A-Z]/g, "");
}


/**
 * Pure function. Guesses the stressed vowel as the first vowel that is not already a schwa, and
 * turns the other full vowels that reduce in speech (AE EH AA AO) into AH.
 *
 * @param {string[]} phonemes
 * @returns {string[]}
 *
 * @example reduceUnstressed("AE B AE N D AA N".split(" ")).join(" ") // "AE B AH N D AH N"
 * @example reduceUnstressed("K AE T".split(" ")).join(" ") // "K AE T"
 */
export function reduceUnstressed(phonemes) {
  const stressed = phonemes.findIndex((p) => VOWEL_PHONEMES.has(p) && p !== "AH");
  return phonemes.map((p, i) => (i !== stressed && REDUCIBLE_VOWELS.has(p) ? "AH" : p));
}

/**
 * Pure function. Runs the rules over a padded A-Z word.
 *
 * @param {string} letters - Upper-case letters with a boundary mark at both ends, e.g. "_FLOE_"
 * @returns {string[]}
 *
 * @example applyRules("_FLOE_").join(" ") // "F L OW"
 */
export function applyRules(letters) {
  const out = [];
  let i = 1;
  while (i < letters.length - 1) {
    const rule = COMPILED[letters[i]].find(
      (r) => letters.startsWith(r.match, i) && r.left.test(letters.slice(0, i)) && r.right.test(letters.slice(i + r.match.length)),
    );
    if (!rule) throw new Error(`No letter-to-sound rule for "${letters[i]}" in "${letters}"`);
    out.push(...rule.phonemes);
    i += rule.match.length;
  }
  return out;
}

/**
 * Pure function. Letter-to-sound for an English word the dictionary does not know. Never fails: a
 * word with no letters gives an empty list. Quality is "plausible", not exact: the rules know no
 * stress, so a guess decides which vowels reduce to AH.
 *
 * @param {string} word - Any spelling; case, accents and punctuation are ignored
 * @returns {string[]} Phonemes from the alphabet of pronounce.js
 *
 * @example letterToSound("penguin").join(" ") // "P EH NG G W IH N"
 * @example letterToSound("floe").join(" ") // "F L OW"
 * @example letterToSound("zorble").join(" ") // "Z AO R B AH L"
 * @example letterToSound("1234").length // 0
 */
export function letterToSound(word) {
  return reduceUnstressed(applyRules(WORD_BOUNDARY + foldLetters(word) + WORD_BOUNDARY));
}
