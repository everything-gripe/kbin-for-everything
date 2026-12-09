# Contributing to Mbin for Everything

Thank you for considering contributing!

## Development

```bash
npm install
npm run build
npm test
npm run smoke   # optional live check against MBIN_API_BASE / kbin.earth
```

The GitHub repository remains `everything-gripe/kbin-for-everything`; the npm package name is `mbin-for-everything`.

## Pull requests

1. Branch from `master`
2. Keep writes on `BaseService` unless you are intentionally adding authenticated Mbin mutations
3. Prefer URI helpers in `src/uri.ts` for `host:entity` ↔ `name@host` conversions
4. Run `npm test` before opening a PR

## License

Contributions are licensed under the ISC License.
