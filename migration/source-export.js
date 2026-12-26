// Temporary source Worker helper. Remove after migration.
// Call only at /private-export, before the old Worker's fallback route.
export async function exportStore(request, env) {
  const secret = env.MIGRATION_KEY
  if (!secret || secret.length < 32 || request.method !== 'POST' ||
      request.headers.get('Authorization') !== 'Bearer '+secret) {
    return new Response(null, {status: 404})
  }
  const objects = {}
  let cursor
  do {
    const result = await env.BUCKET.list({cursor})
    for (const {key} of result.objects) {
      if (!/^(catalog|orders|settings|sales|profile\/[0-9-]+)$/.test(key))
        throw Error('Unexpected storage key. Review before migration.')
      objects[key] = await (await env.BUCKET.get(key)).json()
    }
    cursor = result.truncated ? result.cursor : undefined
  } while (cursor)
  return Response.json({version:1,objects}, {headers:{'Cache-Control':'private, no-store'}})
}
