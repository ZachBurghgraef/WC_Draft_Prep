import type { paths } from "./api-schema";

// Every route the API has, as "GET /seasons/{season_id}", with what each takes and answers. Read
// from api-schema.d.ts, which `npm run api-types` writes from the API's own description.

type Method = "get" | "put" | "post" | "delete";

export type Route = {
  [P in keyof paths]: {
    [M in Method]: paths[P][M] extends { responses: unknown } ? `${Uppercase<M>} ${P}` : never;
  }[Method];
}[keyof paths];

type Operation<R extends Route> = R extends `${infer M} ${infer P extends keyof paths}`
  ? paths[P][Lowercase<M> & Method]
  : never;

type Json<T> = T extends { content: { "application/json": infer B } } ? B : undefined;

/** What a route answers when it works. undefined: nothing. */
export type Answer<R extends Route> =
  Operation<R> extends { responses: infer A } ? Json<A[keyof A & (200 | 201 | 202 | 204)]> : never;

/** What a route has to be given: the values in its address, its query and its body. */
export type ApiRequest<R extends Route> = (Operation<R> extends {
  parameters: { path: infer P extends object };
}
  ? { path: P }
  : { path?: undefined }) &
  (Operation<R> extends { parameters: { query?: infer Q extends object } }
    ? { query?: Q }
    : unknown) &
  (Operation<R> extends { requestBody: infer B } ? { body: Json<B> } : { body?: undefined });

/** The method and address of a request, with its values filled in and escaped. */
export function fillIn(
  route: Route,
  request: { path?: object; query?: object },
): { method: string; address: string } {
  const [method = "", template = ""] = route.split(" ");
  const values = new Map<string, unknown>(Object.entries(request.path ?? {}));
  const path = template.replace(/\{(\w+)\}/g, (_, name: string) =>
    encodeURIComponent(String(values.get(name))),
  );
  const query = new URLSearchParams(
    Object.entries(request.query ?? {}).flatMap(([name, value]) =>
      value === undefined || value === null ? [] : [[name, String(value)]],
    ),
  ).toString();
  return { method, address: query ? `${path}?${query}` : path };
}
