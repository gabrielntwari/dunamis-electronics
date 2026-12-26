export function storeKey(env) {
  return typeof env.STORE_KEY === 'string' ? env.STORE_KEY.trim() : ''
}

export function isAdmin(request,env) {
  const secret = storeKey(env)
  return secret.length > 0 && request.headers.get('Authorization') === 'Bearer '+secret
}
