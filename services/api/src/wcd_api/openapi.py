"""Prints the API's description of itself (OpenAPI), for the site's types: `npm run api-types` in
`apps/web` turns it into `src/lib/access/api-schema.d.ts`."""

from __future__ import annotations

import json

from wcd_api.main import app

if __name__ == "__main__":
    print(json.dumps(app.openapi()))
