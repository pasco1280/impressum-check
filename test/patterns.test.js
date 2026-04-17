import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkImpressum, detectLegalForm, htmlToText } from '../index.js';

const CLEAN_GMBH = `
<h1>Impressum</h1>
<p>Mustermann GmbH<br>
Gesch\u00e4ftsf\u00fchrer: Max Mustermann<br>
Musterstra\u00dfe 12<br>
10115 Berlin<br>
Deutschland</p>
<p>Telefon: +49 30 1234567<br>
E-Mail: info@mustermann.de</p>
<p>Handelsregister: HRB 123456<br>
Registergericht: Amtsgericht Berlin-Charlottenburg</p>
<p>Umsatzsteuer-Identifikationsnummer: DE123456789</p>
<p>Wir sind nicht bereit, an einem Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.</p>
<p><a href="/datenschutz">Datenschutzerkl\u00e4rung</a></p>
`;

test('clean GmbH imprint passes with no errors', () => {
  const r = checkImpressum(CLEAN_GMBH);
  assert.equal(r.errors.length, 0, `unexpected errors: ${JSON.stringify(r.errors)}`);
  assert.equal(r.compliant, true);
  assert.equal(r.detected.legalForm, 'GmbH');
  assert.equal(r.detected.hasPhone, true);
  assert.ok(r.detected.emails.includes('info@mustermann.de'));
  assert.ok(r.detected.registerNumbers.some(n => /HRB/.test(n)));
});

test('missing street address → error', () => {
  const r = checkImpressum('Max Mustermann, 10115 Berlin, mail@x.de');
  assert.ok(r.errors.some(e => e.code === 'missing_street_address'));
});

test('Postfach-only is rejected', () => {
  const r = checkImpressum('Max Mustermann, Postfach 1234, 10115 Berlin, mail@x.de');
  assert.ok(r.errors.some(e => e.code === 'postfach_not_allowed'));
});

test('GmbH without Geschäftsführer → missing_vertretung', () => {
  const r = checkImpressum('Mustermann GmbH, Musterstraße 1, 10115 Berlin, mail@x.de, HRB 42, Amtsgericht Berlin');
  assert.ok(r.errors.some(e => e.code === 'missing_vertretung'));
});

test('registerpflichtige Rechtsform ohne HRB → error', () => {
  const r = checkImpressum('Mustermann GmbH, vertreten durch Max Mustermann, Musterstraße 1, 10115 Berlin, mail@x.de');
  assert.ok(r.errors.some(e => e.code === 'missing_handelsregister'));
});

test('keine E-Mail → error', () => {
  const r = checkImpressum('Max Mustermann, Musterstraße 1, 10115 Berlin');
  assert.ok(r.errors.some(e => e.code === 'missing_email'));
});

test('veralteter EU-ODR-Link wird geflaggt', () => {
  const html = CLEAN_GMBH + '<p>Online-Streitbeilegung: <a href="https://ec.europa.eu/consumers/odr">Plattform</a></p>';
  const r = checkImpressum(html);
  assert.ok(r.errors.some(e => e.code === 'stale_odr_link'),
    'must flag stale EU-ODR link (platform shut down 2025-07-20)');
});

test('nur E-Mail ohne 2. Kanal → Warnung (nicht Fehler)', () => {
  const r = checkImpressum('Max Mustermann, Musterstraße 1, 10115 Berlin, mail@x.de');
  assert.ok(r.warnings.some(w => w.code === 'single_contact_channel'));
  assert.ok(!r.errors.some(e => e.code === 'single_contact_channel'));
});

test('journalistisches Angebot ohne V.i.S.d.P. → error', () => {
  const r = checkImpressum(CLEAN_GMBH, { isJournalistic: true });
  assert.ok(r.errors.some(e => e.code === 'missing_visdp'));
});

test('reglementierter Beruf ohne Kammer → error', () => {
  const r = checkImpressum(CLEAN_GMBH, { isReglementiert: true });
  assert.ok(r.errors.some(e => e.code === 'missing_kammer'));
});

test('e-commerce ohne VSBG-Hinweis → Warnung', () => {
  const textNoVsbg = CLEAN_GMBH.replace(/Wir sind nicht bereit.*?teilzunehmen\./s, '');
  const r = checkImpressum(textNoVsbg, { isEcommerce: true });
  assert.ok(r.warnings.some(w => w.code === 'missing_vsbg_statement'));
});

test('detectLegalForm erkennt GmbH & Co. KG als längste Form', () => {
  const form = detectLegalForm('Mustermann GmbH & Co. KG mit Sitz in Berlin');
  assert.match(form, /GmbH.*Co.*KG/);
});

test('detectLegalForm erkennt e.V.', () => {
  const form = detectLegalForm('Förderverein Beispiel e.V.');
  assert.equal(form, 'e.V.');
});

test('htmlToText strippt Script/Style und erhält Text', () => {
  const html = '<style>x{}</style><script>evil()</script><p>Hello <b>world</b></p>';
  const text = htmlToText(html);
  assert.ok(text.includes('Hello'));
  assert.ok(text.includes('world'));
  assert.ok(!text.includes('evil'));
  assert.ok(!text.includes('<'));
});

test('USt-IdNr. ohne Label → Warnung', () => {
  const r = checkImpressum(
    'Mustermann GmbH, vertreten durch Max, Musterstraße 1, 10115 Berlin, ' +
    'mail@x.de, +49 30 1, HRB 42, Amtsgericht Berlin. DE123456789'
  );
  assert.ok(r.warnings.some(w => w.code === 'ustid_no_label'));
});

test('HTML-Input wird automatisch erkannt und geparst', () => {
  const r = checkImpressum('<p>Max Mustermann</p><p>Musterstraße 1, 10115 Berlin</p><p>mail@x.de</p>');
  assert.ok(r.detected.emails.includes('mail@x.de'));
  assert.ok(r.detected.address.streets.length > 0);
});

test('Einzelunternehmer (kein juristische Person) → kein missing_vertretung', () => {
  const r = checkImpressum(
    'Max Mustermann, Musterstraße 1, 10115 Berlin, Telefon: +49 30 1, mail@x.de'
  );
  assert.ok(!r.errors.some(e => e.code === 'missing_vertretung'));
});
