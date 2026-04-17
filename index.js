// impressum-check — audits German Impressum against § 5 DDG + § 18 MStV + § 36 VSBG.
// MIT © Pascal Jäger / WRLZ.AI — https://wrlz.ai
//
// Legal basis (verified against gesetze-im-internet.de, current 2026):
//   § 5 DDG (Digitale-Dienste-Gesetz, in force since 2024-05-14, successor to § 5 TMG)
//   § 18 Abs. 2 MStV (journalistisch-redaktionelle Angebote, V.i.S.d.P.)
//   § 36 VSBG (Verbraucherstreitbeilegungsgesetz, Unternehmer >10 MA)
//   Art. 14 ODR-VO (EU) 524/2013 — ODR-PLATTFORM WURDE ZUM 2025-07-20 EINGESTELLT;
//   ein weiterhin verwendeter ODR-Link ist jetzt irreführend / abmahnfähig.
//
// This is a BACKSTOP, not a legal opinion. Lawyers still beat regex.

// ─── Regex patterns ─────────────────────────────────────────────────────────

const LEGAL_FORMS = [
  'GmbH & Co. KG', 'GmbH', 'UG (haftungsbeschränkt)', 'UG', 'AG', 'KGaA',
  'e.K.', 'eK', 'e.Kfm.', 'e.Kfr.',
  'OHG', 'KG', 'GbR', 'PartG', 'PartGmbB',
  'e.V.', 'eV', 'e.G.', 'eG',
  'Limited', 'Ltd.', 'Ltd',
  'SE', 'GmbH i.L.', 'AG i.L.',
];

// Word-boundary substitute: allow trailing dots (e.g. "e.V.") by using lookaround
// that treats punctuation/EOS as a boundary — plain \b fails for patterns ending in ".".
const LEGAL_FORM_REGEX = new RegExp(
  '(?<![\\w-])(?:' + LEGAL_FORMS.map(f =>
    f.replace(/[.()]/g, m => '\\' + m)
     .replace(/\s+/g, '\\s+')
  ).join('|') + ')(?![\\w-])',
  'g',
);

const PATTERNS = Object.freeze({
  // Kontakt
  email:            /[\w.+-]+@[\w-]+\.[\w.-]+/g,
  phone:            /(?:tel\.?|telefon|fon|phone)[\s:]{0,4}(?:\+?\d[\d\s\-\/().]{5,20})|(?:\+49|0)[\d\s\-\/().]{6,20}/gi,

  // Adresse
  streetWithNumber: /\b[A-ZÄÖÜ][a-zäöüß\-.]*(?:straße|str\.?|weg|platz|allee|ring|gasse|ufer|damm|chaussee|hof)\s+\d+[a-z]?\b/g,
  plzOrt:           /\b\d{5}\s+[A-ZÄÖÜ][A-Za-zÄÖÜäöüß\-]+(?:\s+[A-ZÄÖÜ][A-Za-zÄÖÜäöüß\-]+)?/g,
  postfachOnly:     /\bPostfach\s*\d+\b/i,

  // Register
  handelsregister:  /\b(?:HRB|HRA|GnR|VR|PR)\s?\d+/gi,
  registergericht:  /\b(?:Amtsgericht|Registergericht)\b/gi,

  // Steuer
  ustid:            /\bDE\s?\d{9}\b/,
  ustidLabel:       /\b(?:Umsatzsteuer[-\s]?Identifikationsnummer|USt[-\s]?ID(?:\.?\s?Nr\.?)?|§\s*27a\s*UStG)\b/i,
  wirtschaftsid:    /\bDE\d{11}\b/,

  // Vertretung
  vertretung:       /\b(?:Gesch[äa]ftsf[üu]hrer(?:in)?|Vorstand|Inhaber(?:in)?|Vorst[äa]ndin|Vertretungsberechtigt(?:e[rn]?)?|vertreten durch|Prokurist(?:in)?)\b/gi,

  // MStV — V.i.S.d.P.
  visdp:            /\bV\.i\.S\.d\.P\.|Verantwortlich(?:e[rn]?)?\s+im\s+Sinne\s+des\s+(?:§\s*18|MStV|Presserechts)/i,

  // Kammer / Berufsbezeichnung (reglementierte Berufe)
  kammer:           /\b(?:Rechtsanwaltskammer|[ÄA]rztekammer|Zahn[äa]rztekammer|Steuerberaterkammer|Architektenkammer|Apothekerkammer|Handwerkskammer|Tier[äa]rztekammer|Ingenieurkammer)\b/gi,

  // VSBG
  vsbgNichtBereit:  /\bnicht\s+(?:bereit|verpflichtet)\b.{0,80}\b(?:Verbraucherschlichtungsstelle|Verbraucherstreitbeilegung|VSBG)\b/i,
  vsbgBereit:       /\bbereit(?:\s+und\s+verpflichtet)?\b.{0,80}\b(?:Verbraucherschlichtungsstelle|Verbraucherstreitbeilegung|VSBG)\b/i,
  vsbgAnyMention:   /\b(?:Verbraucherstreitbeilegung|Verbraucherschlichtungsstelle|§\s*36\s*VSBG|VSBG)\b/i,

  // ODR — EINGESTELLT SEIT 2025-07-20
  odrLink:          /https?:\/\/(?:ec\.europa\.eu|webgate\.ec\.europa\.eu)\/consumers\/odr/i,

  // Datenschutz
  datenschutzLink:  /\b(?:href\s*=\s*["'][^"']*(?:datenschutz|privacy)[^"']*["']|Datenschutzerkl[äa]rung)\b/i,

  // Aufsichtsbehörde
  aufsicht:         /\b(?:Aufsichtsbeh[öo]rde|Zulassungsbeh[öo]rde|Approbationsbeh[öo]rde)\b/gi,

  // Kleinunternehmer — NICHT DDG-Pflicht, aber Best Practice
  kleinunternehmer: /\b(?:Kleinunternehmer(?:regelung)?|§\s*19\s*UStG)\b/i,
});

// ─── HTML → Text ────────────────────────────────────────────────────────────

function htmlToText(html) {
  if (typeof html !== 'string') return '';
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    // preserve link targets: replace the whole opening <a …href="URL"…> with
    // a text token containing the URL, so URL-sniffing regex (ODR-link etc.)
    // still sees the target after tag-stripping.
    .replace(/<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/gi, ' $1 ')
    .replace(/<\/?(?:br|p|div|li|tr|h[1-6]|section|article|footer|header)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&auml;/g, 'ä').replace(/&ouml;/g, 'ö').replace(/&uuml;/g, 'ü')
    .replace(/&Auml;/g, 'Ä').replace(/&Ouml;/g, 'Ö').replace(/&Uuml;/g, 'Ü')
    .replace(/&szlig;/g, 'ß').replace(/&sect;/g, '§')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ─── Check helpers ──────────────────────────────────────────────────────────

function match(text, re) {
  re.lastIndex = 0;
  return text.match(re) || [];
}

function has(text, re) {
  return match(text, re).length > 0;
}

function detectLegalForm(text) {
  LEGAL_FORM_REGEX.lastIndex = 0;
  const m = text.match(LEGAL_FORM_REGEX);
  if (!m) return null;
  // Prefer the longest (e.g. "GmbH & Co. KG" over "GmbH")
  return m.sort((a, b) => b.length - a.length)[0].replace(/\s+/g, ' ').trim();
}

// ─── Main check ─────────────────────────────────────────────────────────────

/**
 * Audit an Impressum.
 *
 * @param {string} input — HTML or plain text of the imprint page.
 * @param {object} [options]
 * @param {boolean} [options.isEcommerce=true]        Shop selling to consumers? Adds VSBG + ODR checks.
 * @param {boolean} [options.isJournalistic=false]    Journalistic-redaktionelles Angebot? Adds § 18 MStV V.i.S.d.P. check.
 * @param {boolean} [options.isReglementiert=false]   Reglementierter Beruf (Anwalt, Arzt, …)? Adds Kammer + Berufsbez. check.
 * @param {boolean} [options.isZulassungspflichtig=false] Zulassungspflichtige Tätigkeit? Adds Aufsichtsbehörde check.
 * @returns {{
 *   compliant: boolean,
 *   errors: Array<{code: string, message: string, basis: string}>,
 *   warnings: Array<{code: string, message: string, basis: string}>,
 *   info: Array<{code: string, message: string}>,
 *   detected: object
 * }}
 */
export function checkImpressum(input, options = {}) {
  const opts = {
    isEcommerce: options.isEcommerce ?? true,
    isJournalistic: options.isJournalistic ?? false,
    isReglementiert: options.isReglementiert ?? false,
    isZulassungspflichtig: options.isZulassungspflichtig ?? false,
  };

  const text = /<\w+[^>]*>/.test(input) ? htmlToText(input) : String(input || '');
  const errors = [];
  const warnings = [];
  const info = [];

  // ─── Detected facts ───
  const legalForm = detectLegalForm(text);
  const emails = match(text, PATTERNS.email);
  const hasPhone = has(text, PATTERNS.phone);
  const streets = match(text, PATTERNS.streetWithNumber);
  const plzs = match(text, PATTERNS.plzOrt);
  const hrb = match(text, PATTERNS.handelsregister);
  const ust = match(text, PATTERNS.ustid);
  const vert = has(text, PATTERNS.vertretung);

  const detected = {
    legalForm,
    emails,
    hasPhone,
    address: { streets, plzs },
    registerNumbers: hrb,
    ustid: ust[0] || null,
    hasVertretung: vert,
  };

  // ─── Nr. 1: Name + Anschrift + Vertretung ───
  if (streets.length === 0) {
    errors.push({
      code: 'missing_street_address',
      message: 'Keine ladungsfähige Anschrift erkennbar (Straße + Hausnummer fehlt).',
      basis: '§ 5 Abs. 1 Nr. 1 DDG',
    });
  }
  if (plzs.length === 0) {
    errors.push({
      code: 'missing_plz_ort',
      message: 'PLZ + Ort fehlen.',
      basis: '§ 5 Abs. 1 Nr. 1 DDG',
    });
  }
  if (has(text, PATTERNS.postfachOnly) && streets.length === 0) {
    errors.push({
      code: 'postfach_not_allowed',
      message: 'Nur Postfach-Adresse angegeben — § 5 DDG verlangt eine ladungsfähige Anschrift.',
      basis: '§ 5 Abs. 1 Nr. 1 DDG',
    });
  }
  if (legalForm && !vert) {
    errors.push({
      code: 'missing_vertretung',
      message: `Rechtsform "${legalForm}" erkannt — Vertretungsberechtigte Person fehlt.`,
      basis: '§ 5 Abs. 1 Nr. 1 DDG',
    });
  }

  // ─── Nr. 2: Schnelle elektronische Kontaktaufnahme ───
  if (emails.length === 0) {
    errors.push({
      code: 'missing_email',
      message: 'Keine E-Mail-Adresse erkennbar.',
      basis: '§ 5 Abs. 1 Nr. 2 DDG',
    });
  }
  // Telefon ist nicht ausdrücklich Pflicht (EuGH C-298/07), aber ein zweiter
  // schneller Kommunikationsweg wird erwartet.
  if (emails.length > 0 && !hasPhone) {
    warnings.push({
      code: 'single_contact_channel',
      message: 'Nur E-Mail als schneller Kontakt — EuGH C-298/07 verlangt einen zweiten schnellen Weg (Telefon, Kontaktformular mit Antwort <60 min).',
      basis: '§ 5 Abs. 1 Nr. 2 DDG + EuGH C-298/07',
    });
  }

  // ─── Nr. 4: Handelsregister ───
  const registerPflicht = legalForm && /\b(?:GmbH|UG|AG|KGaA|OHG|KG|e\.K\.|eK|e\.G\.|eG|e\.V\.|eV|SE|PartG)\b/.test(legalForm);
  if (registerPflicht && hrb.length === 0) {
    errors.push({
      code: 'missing_handelsregister',
      message: `Rechtsform "${legalForm}" ist registerpflichtig — Handelsregister-Nummer (HRA/HRB/VR/GnR) fehlt.`,
      basis: '§ 5 Abs. 1 Nr. 4 DDG',
    });
  }
  if (hrb.length > 0 && !has(text, PATTERNS.registergericht)) {
    warnings.push({
      code: 'missing_registergericht',
      message: 'Handelsregister-Nummer vorhanden, aber kein Registergericht genannt.',
      basis: '§ 5 Abs. 1 Nr. 4 DDG',
    });
  }

  // ─── Nr. 6: USt-IdNr. ───
  if (ust.length > 0 && !has(text, PATTERNS.ustidLabel)) {
    warnings.push({
      code: 'ustid_no_label',
      message: 'USt-IdNr. gefunden, aber ohne erklärendes Label ("Umsatzsteuer-Identifikationsnummer" oder "§ 27a UStG").',
      basis: '§ 5 Abs. 1 Nr. 6 DDG',
    });
  }

  // ─── § 18 Abs. 2 MStV ───
  if (opts.isJournalistic && !has(text, PATTERNS.visdp)) {
    errors.push({
      code: 'missing_visdp',
      message: 'Journalistisch-redaktionelles Angebot, aber kein V.i.S.d.P. / Verantwortlicher nach § 18 MStV genannt.',
      basis: '§ 18 Abs. 2 MStV',
    });
  }

  // ─── Nr. 5: Reglementierter Beruf ───
  if (opts.isReglementiert && !has(text, PATTERNS.kammer)) {
    errors.push({
      code: 'missing_kammer',
      message: 'Reglementierter Beruf angegeben, aber keine Kammer genannt.',
      basis: '§ 5 Abs. 1 Nr. 5 DDG',
    });
  }

  // ─── Nr. 3: Aufsichtsbehörde ───
  if (opts.isZulassungspflichtig && !has(text, PATTERNS.aufsicht)) {
    errors.push({
      code: 'missing_aufsicht',
      message: 'Zulassungspflichtige Tätigkeit, aber keine Aufsichtsbehörde genannt.',
      basis: '§ 5 Abs. 1 Nr. 3 DDG',
    });
  }

  // ─── § 36 VSBG ───
  if (opts.isEcommerce && !has(text, PATTERNS.vsbgAnyMention)) {
    warnings.push({
      code: 'missing_vsbg_statement',
      message: 'E-Commerce-Betrieb — kein Hinweis zur Verbraucherstreitbeilegung (§ 36 VSBG) gefunden. Pflicht ab 11 Mitarbeitern; empfohlen auch für kleinere Shops.',
      basis: '§ 36 VSBG',
    });
  }

  // ─── Art. 14 ODR-VO — VERALTET SEIT 2025-07-20 ───
  if (has(text, PATTERNS.odrLink)) {
    errors.push({
      code: 'stale_odr_link',
      message: 'Link auf EU-Online-Streitbeilegungs-Plattform gefunden — die Plattform wurde zum 2025-07-20 eingestellt. Link sollte entfernt werden, sonst ist der Impressum irreführend.',
      basis: 'Art. 14 ODR-VO (EU) 524/2013 — Plattform eingestellt',
    });
  }

  // ─── Info / Best Practices ───
  if (!has(text, PATTERNS.datenschutzLink)) {
    info.push({
      code: 'no_privacy_link_in_imprint',
      message: 'Kein Link auf Datenschutzerklärung im Impressum — kein § 5 DDG-Pflicht, aber best practice.',
    });
  }

  return {
    compliant: errors.length === 0,
    errors,
    warnings,
    info,
    detected,
  };
}

// ─── Convenience: Fetch + check ─────────────────────────────────────────────

/**
 * Fetch a URL and run checkImpressum on its body.
 * Requires Node 18+ (uses global fetch).
 */
export async function fetchAndCheck(url, options = {}) {
  const resp = await fetch(url, {
    headers: { 'User-Agent': 'impressum-check/0.1 (+https://github.com/pasco1280/impressum-check)' },
    redirect: 'follow',
  });
  if (!resp.ok) {
    throw new Error(`Fetch ${url} failed: HTTP ${resp.status}`);
  }
  const html = await resp.text();
  return { url, status: resp.status, ...checkImpressum(html, options) };
}

export { PATTERNS, detectLegalForm, htmlToText };

export default { checkImpressum, fetchAndCheck, PATTERNS, detectLegalForm, htmlToText };
