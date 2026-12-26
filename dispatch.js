import store from './worker.js'
export function handle({request, env}) {
  return store.fetch(request,env)
}
