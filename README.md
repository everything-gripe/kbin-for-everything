# Mbin for Everything

[![License](https://img.shields.io/badge/license-ISC-blue.svg)](LICENSE.md)

Mbin adapter for the [Everything SDK](https://github.com/everything-gripe/everything-sdk) `IService` interface. This package lives in the historical `kbin-for-everything` repository and replaces the old Lemmy-shim that targeted defunct **kbin.social**.

npm package name: **`mbin-for-everything`**. Default export is `MbinService` (alias `KbinService` for drop-in imports).

## Features

- Reddit-shaped **reads**: `getPosts`, `getPost`, `getNestedComments`, `getGroup`, `getUser`, `getUserDetails`, `search`, `autocomplete`
- Talks to the **Mbin REST API** (`/api/entry*`, `/api/magazine*`, `/api/users*`, `/api/search`)
- Everything **`host:entity`** ids (also accepts `name@host` / `@user@host` on input)
- Writes left on `BaseService` / `Unimplemented` for now

## Configuration

| Env | Default | Meaning |
| --- | --- | --- |
| `MBIN_API_BASE` | _(unset)_ | Full API origin, e.g. `https://kbin.earth` (overrides host construction) |
| `MBIN_DEFAULT_INSTANCE` | `kbin.earth` | Hostname used when a group/user omits a host |
| `MBIN_SERVICE_DOMAIN` | `mbin.z.gripe` | Public Everything domain used in self-post urls |

Legacy aliases `KBIN_DEFAULT_INSTANCE` / `KBIN_SERVICE_DOMAIN` are also read.

## Usage

```js
import MbinService from 'mbin-for-everything'

const service = new MbinService().init()
const listing = await service.getPosts({ group: 'random', limit: 25, sort: 'hot' })
```

Federated magazine example: `lemmy.world:technology` (Everything) ↔ `technology@lemmy.world` (Mbin).

## everything-vercel wiring

Register the class next to Lemmy (keeps `kbin` as an alias):

```js
import LemmyService from 'lemmy-for-everything'
import MbinService from 'mbin-for-everything'

const DEFAULT_SERVICES = {
  lemmy: LemmyService,
  mbin: MbinService,
  kbin: MbinService,
}
```

Then call middleware with `?everything-service=mbin` (or host `mbin.*.gripe`), and set `MBIN_DEFAULT_INSTANCE` / `MBIN_API_BASE` in the Vercel project env.

Vendor like Lemmy:

```bash
# from everything-vercel
npm run vendor:refresh   # after extending scripts/refresh-vendor.mjs for mbin
# or temporarily:
# "mbin-for-everything": "file:../kbin-for-everything"
```

## Scripts

```bash
npm install
npm run build
npm test          # unit tests for URI helpers
npm run smoke     # live read against MBIN_API_BASE / kbin.earth
```

## License

ISC — see [LICENSE.md](LICENSE.md).
