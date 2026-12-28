# Searvex 1.7.0 — release notes

**Understand Search. Fix What Matters.** This release compares what a site says about itself, and removes two sources of
false alarms. 94 sourced core rules; report schema 1.3 (additive).

## Highlights

- **Contacts that lead elsewhere** (`links.contact-mismatch`): a phone or e-mail link whose target is not the number or
  address it shows.
- **Prices that differ between languages** (`content.price-differs`): two language versions of one page disagree on an
  amount in the same currency.
- **Search readiness** on the report overview: structured data, content pages and crawler access, apart from the score.

## Security

- Very deep or very wide pages no longer crash or stall an audit. Update if you audit sites you do not control.

## Changes to watch

- `lang.locale-adaptive` no longer reports a start URL that only redirects visitors to the URL of their language.
- `perf.slow-ttfb` measures up to eight slow pages three times and uses the fastest answer. A run on a slow site makes up
  to 16 more requests.

Both rules were sharpened after runs on twelve real sites. The two new rules found nothing there; their proof is the test
suite.

## Upgrade

```bash
npm install -g searvex-seo@1.7.0
```

Claude Code: `/plugin update searvex@searvex`. GitHub Action: `uses: cihantopac/searvex@v1.7.0`.
