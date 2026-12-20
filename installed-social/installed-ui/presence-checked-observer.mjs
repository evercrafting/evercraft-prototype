// Browser port of the reviewed #138 checked observer; no token or frame logging.
const proofId = /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/
const exact = (obj, keys) => !!obj && typeof obj === 'object' && !Array.isArray(obj) &&
  Object.keys(obj).length === keys.length && keys.every(k => Object.hasOwn(obj, k))
const live = n => Number.isSafeInteger(n) && n >= 0
const maxAge = 20_000

export function acceptCheckedRows(body) {
  if (!exact(body, ['rows','snapshot']) || !Array.isArray(body.rows) || body.rows.length > 1000 ||
      typeof body.snapshot !== 'string' || !proofId.test(body.snapshot)) throw Error('checked projection unavailable or invalid')
  return body
}

export function createCheckedObserver({ now, nonce }) {
  let connection, revision, snapshot, until, pending, lastProofAt, stamp, proofCount = 0, beatCount = 0
  const resetView = () => { snapshot = null; until = null; pending = null; lastProofAt = null }
  return {
    open(id) { connection = id; revision = null; stamp = 0; resetView() },
    close(id) { if (id === connection) { connection = null; resetView() } },
    begin(id, frame) {
      if (id !== connection || !exact(frame,['kind','revision']) || !live(frame.revision) ||
          (frame.kind === 'ready' ? revision !== null || frame.revision !== 0 :
           frame.kind !== 'changed' || revision === null || frame.revision <= revision)) return null
      revision = frame.revision
      resetView()
      return Object.freeze({id, revision, stamp: ++stamp, started: now()})
    },
    install(read, body) {
      const {snapshot: value,rows} = acceptCheckedRows(body)
      if (read?.id !== connection || read.stamp !== stamp || read.revision !== revision ||
          !live(read.started) || now() < read.started || now() >= read.started + maxAge) {
        throw Error('checked projection is no longer current')
      }
      snapshot = value; until = read.started + maxAge
      return rows
    },
    beat(id) {
      if (id !== connection || revision === null) return null
      pending = null
      if (!snapshot || until <= now()) return {t:'beat'}
      const value = nonce()
      if (typeof value !== 'string' || !proofId.test(value)) throw Error('bad proof nonce')
      pending = {nonce:value, snapshot, revision, started:now(), stamp}
      beatCount++
      return {t:'beat', proof:{nonce:value,snapshot,revision}}
    },
    receive(id, frame) {
      if (id !== connection || frame?.kind !== 'projection-current') return false
      if (!exact(frame,['kind','revision','nonce','snapshot','maxAgeMs']) ||
          !live(frame.maxAgeMs) || frame.maxAgeMs < 1 || frame.maxAgeMs > maxAge || !pending ||
          pending.stamp !== stamp || until <= now() || pending.started + frame.maxAgeMs <= now() ||
          frame.revision !== revision || pending.snapshot !== snapshot || frame.snapshot !== snapshot ||
          frame.nonce !== pending.nonce) return false
      until = pending.started + frame.maxAgeMs
      pending = null
      lastProofAt = now(); proofCount++
      return true
    },
    evidence() {
      return {fresh: !!snapshot && until > now(), until, proofAt:lastProofAt, proofs:proofCount, offered:beatCount}
    }
  }
}

