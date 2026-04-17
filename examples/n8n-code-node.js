// ─── n8n Code Node · Impressum-Check ────────────────────────────────────────
// Runs a nightly audit across a list of your client websites' imprints.
// Feeds results into a Telegram/Slack alert if anything turns non-compliant.
//
// Pipeline shape expected:
//   { url: string, ecommerce?: bool, journalistic?: bool, reglementiert?: bool }
//
// Pipeline shape emitted:
//   { url, compliant, errors, warnings, info, detected, status_for_alert }
//
// Self-hosted n8n: `npm i impressum-check` in the container,
//                  then `NODE_FUNCTION_ALLOW_EXTERNAL=impressum-check`.

const { fetchAndCheck } = require('impressum-check');

const items = [];
for (const item of $input.all()) {
  const { url, ecommerce, journalistic, reglementiert, zulassungspflichtig } = item.json;
  try {
    const result = await fetchAndCheck(url, {
      isEcommerce: ecommerce !== false,
      isJournalistic: !!journalistic,
      isReglementiert: !!reglementiert,
      isZulassungspflichtig: !!zulassungspflichtig,
    });
    items.push({
      json: {
        ...result,
        status_for_alert: result.errors.length > 0 ? 'alert'
                        : result.warnings.length > 0 ? 'warn'
                        : 'ok',
      },
    });
  } catch (err) {
    items.push({ json: { url, error: err.message, status_for_alert: 'fetch_failed' } });
  }
}
return items;
