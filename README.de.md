# impressum-check

> Prüft ein deutsches Impressum gegen **§ 5 DDG** (früher § 5 TMG), **§ 18 MStV**, **§ 36 VSBG** und die **Art. 14 ODR-VO**-Folgen. Flaggt fehlende Pflichtangaben, Postfach-Adressen und **veraltete EU-ODR-Links** (Plattform zum 20.07.2025 eingestellt). Pure Regex + Heuristiken, keine Runtime-Dependencies.

[![Lizenz: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D18-brightgreen)](https://nodejs.org)
[🇬🇧 English](README.md)

---

## Wofür

Jede Woche bekommt ein deutscher Kleinunternehmer eine Abmahnung — typischerweise **1.000–3.000 €** Anwaltsgebühren plus eine Unterlassungserklärung mit **Vertragsstrafe ab 5.000 €** pro weiterem Verstoß — weil im Impressum eine Pflichtangabe fehlt. Die häufigsten Ursachen 2026:

1. **Veralteter EU-ODR-Link.** Die EU-Streitbeilegungs-Plattform wurde zum **20.07.2025 eingestellt**, aber tausende Impressen verlinken noch darauf. Dieser Link ist jetzt irreführend → abmahnfähig.
2. **Nur Postfach-Adresse.** § 5 DDG verlangt eine *ladungsfähige Anschrift*. Ein Postfach reicht nicht.
3. **GmbH/UG ohne Geschäftsführer oder Handelsregister.** Einer der Klassiker.
4. **Kein 2. schneller Kommunikationsweg** neben der E-Mail (EuGH C-298/07).
5. **Fehlender VSBG-Hinweis** bei Verbraucher-Geschäften.

Diese Library läuft eine URL (oder Roh-HTML) gegen ein Regelwerk durch, das direkt aus **Gesetze-im-Internet** abgeleitet ist, und gibt strukturierte Fehler/Warnungen zurück. Ersetzt **keinen Anwalt** — fängt aber 80 % der dummen vermeidbaren Fehler ab, bevor der Anwalt des Mitbewerbers sie findet.

## Installation

```bash
npm install impressum-check
```

Node 18+. ESM only. TypeScript-Types inklusive.

## Benutzung

```javascript
import { fetchAndCheck } from 'impressum-check';

const result = await fetchAndCheck('https://example.de/impressum', {
  isEcommerce: true,          // default true — aktiviert VSBG + ODR-Check
  isJournalistic: false,      // aktiviert § 18 MStV V.i.S.d.P.-Check
  isReglementiert: false,     // aktiviert Kammer + Berufsbezeichnungs-Check
  isZulassungspflichtig: false, // aktiviert Aufsichtsbehörden-Check
});

if (!result.compliant) {
  for (const err of result.errors) {
    console.error(`[${err.code}] ${err.message} (${err.basis})`);
  }
}
```

### Oder Roh-HTML

```javascript
import { checkImpressum } from 'impressum-check';

const html = fs.readFileSync('imprint.html', 'utf8');
const result = checkImpressum(html, { isEcommerce: true });
```

## CLI

```bash
node examples/cli-demo.js https://example.de/impressum
```

Exit-Codes: `0` konform · `2` Fehler · `1` Fetch-Fehler. Gut für CI / nächtliche Client-Portfolio-Audits.

Flags: `--journalistic`, `--reglementiert`, `--zulassungspflichtig`.

## n8n nächtlicher Audit

Siehe [examples/n8n-code-node.js](examples/n8n-code-node.js) — Code-Node nach einem Supabase/Airtable-Trigger, der URLs aller Kunden-Websites liefert. Route Items mit `status_for_alert === 'alert'` zu Telegram/Slack. Ein Workflow prüft dutzende Kunden-Impressen pro Nacht in 30 Sekunden.

## Was geprüft wird (und was nicht)

### ✅ Gecheckt
| Regel | Grundlage | Bedingung |
|---|---|---|
| ladungsfähige Anschrift | § 5 Abs. 1 Nr. 1 DDG | immer |
| PLZ + Ort | § 5 Abs. 1 Nr. 1 DDG | immer |
| Postfach-only → Fehler | § 5 Abs. 1 Nr. 1 DDG | immer |
| Vertretungsberechtigte | § 5 Abs. 1 Nr. 1 DDG | wenn Rechtsform erkannt |
| E-Mail | § 5 Abs. 1 Nr. 2 DDG | immer |
| 2. schneller Kontakt | EuGH C-298/07 | Warnung wenn nur E-Mail |
| Handelsregister + Gericht | § 5 Abs. 1 Nr. 4 DDG | wenn registerpflichtig |
| USt-IdNr. Label | § 5 Abs. 1 Nr. 6 DDG | Warnung wenn Nummer ohne Label |
| V.i.S.d.P. | § 18 MStV | wenn `isJournalistic` |
| Kammer | § 5 Abs. 1 Nr. 5 DDG | wenn `isReglementiert` |
| Aufsichtsbehörde | § 5 Abs. 1 Nr. 3 DDG | wenn `isZulassungspflichtig` |
| VSBG-Hinweis | § 36 VSBG | Warnung wenn e-commerce |
| **veralteter EU-ODR-Link** | Art. 14 ODR-VO (Plattform eingestellt 2025-07-20) | immer |

### ⚠ Bekannte blinde Flecken

- Kann nicht selbstständig erkennen, ob ein Unternehmen reglementiert, journalistisch oder >10 MA ist — dafür gibt's Flags.
- Regex-basierte Adressen-Erkennung kann seltene Formen verfehlen ("Im Winkel 3", nicht-"straße"-Endungen jenseits der Standardliste).
- Prüft nicht, ob eine USt-IdNr. gültig ist — nur, ob eine vorhanden und formal korrekt geschrieben ist.
- Crawlt die Seite nicht auf der Suche nach dem Impressum — übergib die URL direkt oder nutz deinen eigenen Crawler.
- AGB, Widerrufsbelehrung, DSGVO Art. 13 Datenschutzhinweise sind außerhalb des Scopes.

## Herkunft

Die Regeln sind direkt aus der Primärquelle (**gesetze-im-internet.de/ddg/__5.html**, Stand April 2026) und relevanter Rechtsprechung abgeleitet. Gebaut von **WRLZ.AI** — einer Automations-Agentur, die Impressum-Audits für ihre Kunden als Teil ihrer Compliance-Automation-Praxis macht. Mehr auf: [wrlz.ai](https://wrlz.ai).

## Tests

```bash
npm test
```

17 Unit-Tests, Node-Built-in-Test-Runner, keine Dev-Dependencies.

## Lizenz

[MIT](LICENSE) — mit explizitem Haftungsausschluss. Regex schlägt keinen Anwalt.

---

Gebaut von [Pascal Jäger](https://wrlz.ai) · [pascal@wrlz.ai](mailto:pascal@wrlz.ai) · Heidelberg
