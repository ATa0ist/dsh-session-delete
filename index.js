/**
 * Host half of Delete sessions.
 *
 * DSH's session persistence seam has no deletion API: stored logs are
 * append-only and retention is out-of-band maintenance. This plugin performs
 * that maintenance for the shipped JSONL backend, after closing any live Agent
 * through DSH's own agent-loop lifecycle effect and removing the session's
 * workspace/archive/pin bookkeeping. It refuses backends and paths it cannot
 * identify safely.
 */
import { promises as fs } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { homedir } from 'node:os'

export const name = 'session-delete'
export const inject = ['webServer', 'sessionPersistence', 'sessions', 'agents', 'workspaceRegistry']

const API_BASE = '/dsh-session-delete/api'
const MAX_BODY_BYTES = 64 * 1024
const READ_BATCH = 500
const DISPOSE_TIMEOUT_MS = 30_000
const ATTACHMENT_SCAN_BUDGET_MS = 60_000
const SAFE_KEY_RE = /^[a-zA-Z0-9_-]+$/
const ATTACHMENT_ID_RE = /^sha256:[a-f0-9]{64}$/
const EFFECT_SYMBOL = Symbol.for('cordis.effect')

/** A failure the client can classify without parsing a display message. */
export class SessionDeleteError extends Error {
  /**
   * @param {string} code - stable classification.
   * @param {string} message - actionable description.
   * @param {unknown} [details] - optional structured detail.
   * @param {number} [httpStatus] - transport status; business failures default to 200.
   */
  constructor(code, message, details = undefined, httpStatus = 200) {
    super(message)
    this.name = 'SessionDeleteError'
    this.code = code
    this.details = details
    this.httpStatus = httpStatus
  }
}

function messageOf(error) {
  return error instanceof Error ? error.message : String(error)
}

function resolveDshHome() {
  const configured = process.env.DSH_HOME?.trim()
  return configured ? resolve(configured) : join(homedir(), '.dsh')
}

function encodeSegment(raw) {
  if (typeof raw !== 'string' || raw.length === 0) throw new Error('cannot encode an empty path segment')
  if (raw === '.') return '~002E'
  if (raw === '..') return '~002E~002E'
  let out = ''
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i)
    const ch = String.fromCharCode(code)
    if (ch !== '~' && /^[A-Za-z0-9._-]$/.test(ch)) out += ch
    else out += '~' + code.toString(16).toUpperCase().padStart(4, '0')
  }
  return out
}

function isLive(ctx, id) {
  return ctx.sessions.get(id) !== undefined || ctx.agents.get(id) !== undefined
}

function backendIsJsonl(ctx, snapshots) {
  const name = String(ctx.sessionPersistence?.constructor?.name ?? '').toLowerCase()
  if (name.includes('jsonl')) return true
  if (name.includes('sqlite')) return false
  if (snapshots.some(snapshot => snapshot.location?.kind === 'jsonl')) return true
  if (snapshots.some(snapshot => snapshot.location && snapshot.location.kind !== 'jsonl')) return false
  return false
}

/**
 * Return the directory owned by one stored JSONL session, or undefined when
 * the session has not been materialized. The directory must be named by the
 * session's own path-safe encoded id before anything may remove it.
 */
function sessionDirectoryOf(snapshot) {
  const id = snapshot.header.id
  const location = snapshot.location
  if (location === undefined) return undefined
  if (location.kind !== 'jsonl') {
    throw new SessionDeleteError(
      'SESSION_BACKEND_UNSUPPORTED',
      `session "${id}" is stored by the "${String(location.kind)}" backend; only JSONL session logs can be deleted safely`,
    )
  }
  if (typeof location.path !== 'string' || location.path === '') {
    throw new SessionDeleteError('SESSION_PATH_UNSAFE', `session "${id}" has no stored log path`)
  }
  const directory = dirname(location.path)
  if (basename(directory) !== encodeSegment(id)) {
    throw new SessionDeleteError(
      'SESSION_PATH_UNSAFE',
      `session "${id}" has an unexpected storage directory; nothing was deleted`,
    )
  }
  return directory
}

function collectTargets(snapshots, targetId) {
  const byId = new Map(snapshots.map(snapshot => [snapshot.header.id, snapshot]))
  const target = byId.get(targetId)
  if (target === undefined) return null
  const children = new Map()
  for (const snapshot of snapshots) {
    const header = snapshot.header
    if (header.origin !== 'subagent' || typeof header.parentSession !== 'string') continue
    const list = children.get(header.parentSession)
    if (list === undefined) children.set(header.parentSession, [snapshot])
    else list.push(snapshot)
  }
  const ordered = []
  const queue = [target]
  const seen = new Set()
  while (queue.length > 0) {
    const snapshot = queue.shift()
    const id = snapshot.header.id
    if (seen.has(id)) continue
    seen.add(id)
    ordered.push(snapshot)
    for (const child of children.get(id) ?? []) queue.push(child)
  }
  return ordered
}

/**
 * Find the Cordis effect that owns one live Agent's lifecycle. DSH exposes no
 * per-agent disposer through `ctx.agents`, but the agent-loop registers a
 * labeled lifecycle effect on its owner fiber. Calling that effect performs the
 * same teardown as the AgentHandle disposer. If the effect cannot be found the
 * caller refuses to delete rather than removing files under a live writer.
 */
function findAgentLifecycleDisposers(ctx, sessionId) {
  const exactLabel = `agentLoop.lifecycle(${sessionId})`
  const exact = []
  const loose = []
  const seen = new Set()
  const registry = ctx.registry
  if (registry === undefined || typeof registry.values !== 'function') return []
  for (const runtime of registry.values()) {
    const fibers = runtime?.fibers
    if (fibers === undefined || typeof fibers[Symbol.iterator] !== 'function') continue
    for (const fiber of fibers) {
      const disposables = fiber?._disposables
      if (disposables === undefined || typeof disposables[Symbol.iterator] !== 'function') continue
      for (const dispose of disposables) {
        if (typeof dispose !== 'function' || seen.has(dispose)) continue
        seen.add(dispose)
        const label = dispose[EFFECT_SYMBOL]?.label
        if (typeof label !== 'string') continue
        if (label === exactLabel) exact.push(dispose)
        else if (label.endsWith(`(${sessionId})`) && label.includes('lifecycle')) loose.push(dispose)
      }
    }
  }
  return exact.length > 0 ? exact : loose
}

function prepareTargets(ctx, snapshots, targets) {
  if (!backendIsJsonl(ctx, snapshots)) {
    throw new SessionDeleteError(
      'SESSION_BACKEND_UNSUPPORTED',
      'this session is stored by a backend this plugin cannot delete safely; only the JSONL session store is supported',
    )
  }
  const liveDisposers = new Map()
  for (const snapshot of targets) {
    sessionDirectoryOf(snapshot)
    const id = snapshot.header.id
    if (!isLive(ctx, id)) continue
    const disposers = findAgentLifecycleDisposers(ctx, id)
    if (disposers.length === 0) {
      throw new SessionDeleteError(
        'SESSION_LIVE',
        `session "${id}" is live and this DSH version exposes no safe way to close it; nothing was deleted`,
        { sessionId: id },
      )
    }
    liveDisposers.set(id, disposers)
  }
  return liveDisposers
}

async function activityFor(ctx, sessionId) {
  if (typeof ctx.waterfall !== 'function') return []
  return await ctx.waterfall('workspace/session-activity', { sessionId }, () => Promise.resolve([]))
}

async function titleOf(ctx, sessionId) {
  try {
    const query = ctx.get('sessionQuery')
    if (query === undefined || typeof query.readTitle !== 'function') return undefined
    const snapshot = await query.readTitle(sessionId)
    return typeof snapshot?.title === 'string' ? snapshot.title : undefined
  } catch {
    return undefined
  }
}

async function readAllEvents(ctx, id) {
  const live = ctx.sessions.get(id)
  if (live !== undefined) return live.snapshotEvents()
  const handle = await ctx.sessionPersistence.open(id, 'read')
  try {
    const events = []
    let offset = 0
    for (;;) {
      const page = await handle.read(offset, READ_BATCH)
      const batch = page?.events
      if (!Array.isArray(batch) || batch.length === 0) break
      events.push(...batch)
      offset += batch.length
    }
    return events
  } finally {
    await handle.close()
  }
}

function collectAttachmentIdsFromValue(value, out, depth = 0) {
  if (depth > 32) return
  if (typeof value === 'string') {
    if (ATTACHMENT_ID_RE.test(value)) out.add(value)
    return
  }
  if (Array.isArray(value)) {
    for (const item of value) collectAttachmentIdsFromValue(item, out, depth + 1)
    return
  }
  if (value === null || typeof value !== 'object') return
  for (const [key, item] of Object.entries(value)) {
    if (key === 'attachmentId' && typeof item === 'string' && ATTACHMENT_ID_RE.test(item)) {
      out.add(item)
      continue
    }
    collectAttachmentIdsFromValue(item, out, depth + 1)
  }
}

async function collectAttachmentIds(ctx, targets) {
  const ids = new Set()
  for (const snapshot of targets) {
    const events = await readAllEvents(ctx, snapshot.header.id)
    for (const event of events) collectAttachmentIdsFromValue(event?.data, ids)
  }
  return ids
}

async function scanRemainingAttachmentIds(ctx, remainingSnapshots, candidates) {
  const found = new Set()
  const deadline = Date.now() + ATTACHMENT_SCAN_BUDGET_MS
  for (const snapshot of remainingSnapshots) {
    if (found.size >= candidates.size) break
    if (Date.now() > deadline) {
      throw new Error('attachment reference scan exceeded its time budget')
    }
    const events = await readAllEvents(ctx, snapshot.header.id)
    for (const event of events) {
      const eventIds = new Set()
      collectAttachmentIdsFromValue(event?.data, eventIds)
      for (const id of eventIds) {
        if (candidates.has(id)) found.add(id)
      }
      if (found.size >= candidates.size) break
    }
  }
  return found
}

function attachmentPathsFor(id) {
  const match = /^sha256:([a-f0-9]{64})$/.exec(id)
  if (match === null) return []
  const sha = match[1]
  const root = join(resolveDshHome(), 'attachments', 'v1')
  return [
    join(root, 'objects', sha.slice(0, 2), sha),
    join(root, 'file-objects', sha.slice(0, 2), sha),
    join(root, 'files', sha.slice(0, 2), sha),
  ]
}

async function pathExists(path) {
  try {
    await fs.access(path)
    return true
  } catch {
    return false
  }
}

async function waitFor(predicate, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    if (await predicate()) return true
    if (Date.now() >= deadline) return false
    await new Promise(resolvePromise => setTimeout(resolvePromise, 50))
  }
}

function projectionCachePathFor(id) {
  if (!SAFE_KEY_RE.test(id)) return undefined
  return join(resolveDshHome(), 'storages', 'session_projcache', 'sessions', `${id}.json`)
}

/**
 * Remove one session's projection-cache record. The cache service owns an
 * in-memory table and a per-domain write chain; closing a live Session queues
 * a final checkpoint asynchronously. Deleting through that table drains the
 * queued checkpoint first and removes the record from memory and the medium,
 * instead of racing a raw file delete against it.
 */
async function removeProjectionCache(ctx, id) {
  const cachePath = projectionCachePathFor(id)
  const hadCacheFile = cachePath !== undefined && await pathExists(cachePath)
  let removedRecord = false
  const storageDomain = typeof ctx.get === 'function' ? ctx.get('storageDomain') : undefined
  const domain = typeof storageDomain?.get === 'function'
    ? storageDomain.get('session_projcache')
    : undefined
  if (domain !== undefined) {
    removedRecord = await domain.table('sessions').delete(id)
  }
  if (cachePath !== undefined) {
    await fs.rm(cachePath, { force: true, maxRetries: 5, retryDelay: 100 })
    if (await pathExists(cachePath)) throw new Error(`projection cache still exists: ${cachePath}`)
  }
  return hadCacheFile || removedRecord ? cachePath : undefined
}

async function cleanupWorkspace(ctx, ids, warnings) {
  for (const id of ids) {
    try {
      await ctx.workspaceRegistry.unarchiveSession(id)
    } catch (error) {
      warnings.push(`archive entry cleanup failed for ${id}: ${messageOf(error)}`)
    }
    try {
      await ctx.workspaceRegistry.unpinSession(id)
    } catch (error) {
      warnings.push(`pin cleanup failed for ${id}: ${messageOf(error)}`)
    }
    for (const workspace of ctx.workspaceRegistry.list()) {
      try {
        await workspace.detachSession(id)
      } catch (error) {
        warnings.push(`workspace membership cleanup failed for ${id}: ${messageOf(error)}`)
      }
    }
  }
}

/**
 * Read-only deletion preview for one session and its subagent descendants.
 * @param {import('@deepseek-ai/cordis').Context} ctx - Host context.
 * @param {string} sessionId - Session to inspect.
 */
export async function previewSession(ctx, sessionId) {
  const snapshots = await ctx.sessionPersistence.list()
  const targets = collectTargets(snapshots, sessionId)
  if (targets === null) {
    throw new SessionDeleteError('SESSION_NOT_FOUND', `session "${sessionId}" was not found`, { sessionId })
  }
  prepareTargets(ctx, snapshots, targets)
  const ids = targets.map(snapshot => snapshot.header.id)
  const activity = []
  for (const id of ids) {
    const found = await activityFor(ctx, id)
    for (const entry of found ?? []) {
      activity.push({
        sessionId: id,
        kind: entry.kind,
        items: Array.isArray(entry.items) ? entry.items : [],
      })
    }
  }
  const liveSessionIds = ids.filter(id => isLive(ctx, id))
  return {
    ok: true,
    sessionId,
    title: await titleOf(ctx, sessionId),
    cwd: targets[0].header.cwd,
    live: liveSessionIds.length > 0,
    liveSessionIds,
    archived: ctx.workspaceRegistry.archivedSessionIds.includes(sessionId),
    childSessionIds: ids.slice(1),
    childCount: ids.length - 1,
    sizeBytes: targets.reduce((sum, snapshot) => sum + (typeof snapshot.sizeBytes === 'number' ? snapshot.sizeBytes : 0), 0),
    activity,
  }
}

/**
 * Permanently delete one session, its subagent descendants, and their
 * out-of-log bookkeeping. Forked conversations are independent and are kept.
 * @param {import('@deepseek-ai/cordis').Context} ctx - Host context.
 * @param {string} sessionId - Session to delete.
 */
export async function deleteSession(ctx, sessionId, options = {}) {
  const signal = options?.signal
  signal?.throwIfAborted?.()
  const snapshots = await ctx.sessionPersistence.list()
  const targets = collectTargets(snapshots, sessionId)
  if (targets === null) {
    throw new SessionDeleteError('SESSION_NOT_FOUND', `session "${sessionId}" was not found`, { sessionId })
  }
  const liveDisposers = prepareTargets(ctx, snapshots, targets)
  // Deletion becomes a sequence of mutations below. Cancellation is honored
  // only before that boundary; once work has been stopped and an Agent closed,
  // finishing the deletion is safer than leaving half-removed bookkeeping.
  signal?.throwIfAborted?.()
  const ids = targets.map(snapshot => snapshot.header.id)
  const warnings = []
  const stoppedActivity = []

  // Stop work that would otherwise wake or re-reference the session after its
  // files disappear. Agent turns are cancelled here and fully disposed below.
  for (const id of ids) {
    const activity = await activityFor(ctx, id)
    if (activity.length === 0) continue
    try {
      await ctx.parallel('workspace/session-stop', { sessionId: id })
    } catch (error) {
      throw new SessionDeleteError(
        'SESSION_STOP_FAILED',
        `could not stop active work for session "${id}": ${messageOf(error)}`,
        { sessionId: id },
      )
    }
    stoppedActivity.push({
      sessionId: id,
      activity: activity.map(entry => ({
        kind: entry.kind,
        items: Array.isArray(entry.items) ? entry.items : [],
      })),
    })
  }

  // Read attachment references while live Sessions still expose their full log.
  let attachmentIds = new Set()
  try {
    attachmentIds = await collectAttachmentIds(ctx, targets)
  } catch (error) {
    warnings.push(`attachment reference read failed; attachments were not cleaned: ${messageOf(error)}`)
    attachmentIds = new Set()
  }

  // Close live Agents through the same teardown their AgentHandle disposer uses.
  const disposedLiveSessionIds = []
  for (const [id, disposers] of liveDisposers) {
    for (const dispose of disposers) {
      try {
        await Promise.resolve(dispose())
      } catch (error) {
        throw new SessionDeleteError(
          'SESSION_DISPOSE_FAILED',
          `session "${id}" did not close cleanly: ${messageOf(error)}`,
          { sessionId: id },
        )
      }
    }
    const gone = await waitFor(() => !isLive(ctx, id), DISPOSE_TIMEOUT_MS)
    if (!gone) {
      throw new SessionDeleteError(
        'SESSION_DISPOSE_FAILED',
        `session "${id}" remained live after its lifecycle was disposed`,
        { sessionId: id },
      )
    }
    disposedLiveSessionIds.push(id)
  }

  // Re-list after disposal: closing a live Agent can materialize or finalize
  // its log, so the pre-disposal snapshot is not the deletion target.
  const finalSnapshots = await ctx.sessionPersistence.list()
  const finalById = new Map(finalSnapshots.map(snapshot => [snapshot.header.id, snapshot]))
  const deletedSessionIds = []
  const failed = []
  const deletedLogDirectories = []
  const deletedCacheFiles = []
  let logDeletionFailed = false

  for (const id of ids) {
    const snapshot = finalById.get(id)
    if (snapshot !== undefined) {
      try {
        const directory = sessionDirectoryOf(snapshot)
        if (directory !== undefined) {
          await fs.rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
          if (await pathExists(directory)) throw new Error(`session directory still exists: ${directory}`)
          deletedLogDirectories.push(directory)
        }
      } catch (error) {
        logDeletionFailed = true
        failed.push({ sessionId: id, message: messageOf(error) })
        continue
      }
    }
    // The stored log is gone (or the session was never materialized), so the
    // session itself is deleted. Keep clearing its bookkeeping even when cache
    // cleanup fails; otherwise a cache failure would also leave a stale
    // archive, pin, or workspace membership behind.
    deletedSessionIds.push(id)
    try {
      const cachePath = await removeProjectionCache(ctx, id)
      if (cachePath !== undefined) deletedCacheFiles.push(cachePath)
    } catch (error) {
      failed.push({ sessionId: id, message: `session deleted, but projection cache cleanup failed: ${messageOf(error)}` })
    }
  }

  await cleanupWorkspace(ctx, deletedSessionIds, warnings)

  // Attachments are content-addressed and may be shared with another Session
  // or a fork. Remove only objects no remaining Session references.
  let deletedAttachmentIds = []
  if (attachmentIds.size > 0 && !logDeletionFailed) {
    try {
      const remainingSnapshots = (await ctx.sessionPersistence.list())
        .filter(snapshot => !deletedSessionIds.includes(snapshot.header.id))
      const referenced = await scanRemainingAttachmentIds(ctx, remainingSnapshots, attachmentIds)
      const orphaned = [...attachmentIds].filter(id => !referenced.has(id))
      for (const id of orphaned) {
        for (const path of attachmentPathsFor(id)) {
          await fs.rm(path, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 })
        }
        deletedAttachmentIds.push(id)
      }
    } catch (error) {
      warnings.push(`attachment cleanup skipped: ${messageOf(error)}`)
      deletedAttachmentIds = []
    }
  } else if (attachmentIds.size > 0) {
    warnings.push('attachment cleanup skipped because some session files could not be deleted')
  }

  // Cold sessions have no Agent disposal to announce their departure.
  for (const id of deletedSessionIds) {
    try {
      ctx.emit('api-session/removed', id)
    } catch {
      // A listener failure must not turn a completed deletion into a failure.
    }
  }

  if (failed.length > 0) {
    throw new SessionDeleteError(
      'SESSION_DELETE_PARTIAL',
      `deleted ${deletedSessionIds.length} session(s), but ${failed.length} could not be removed`,
      {
        sessionId,
        deletedSessionIds,
        failed,
        deletedLogDirectories,
        deletedCacheFiles,
        deletedAttachmentIds,
        disposedLiveSessionIds,
        warnings,
      },
    )
  }

  return {
    ok: true,
    sessionId,
    deletedSessionIds,
    deletedLogDirectories,
    deletedCacheFiles,
    deletedAttachmentIds,
    stoppedActivity,
    disposedLiveSessionIds,
    warnings,
  }
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
    ...extraHeaders,
  })
  res.end(body)
}

function sameOrigin(req) {
  const origin = req.headers.origin
  if (origin === undefined) return true
  const host = req.headers.host
  if (typeof host !== 'string' || host === '') return false
  try {
    const parsed = new URL(origin)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false
    const expected = new URL(`${parsed.protocol}//${host}`)
    return parsed.host.toLowerCase() === expected.host.toLowerCase()
  } catch {
    return false
  }
}

async function readJsonBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) {
      throw new SessionDeleteError('BODY_TOO_LARGE', 'request body is too large', undefined, 413)
    }
    chunks.push(chunk)
  }
  const text = Buffer.concat(chunks).toString('utf8')
  if (text.trim() === '') return {}
  try {
    return JSON.parse(text)
  } catch {
    throw new SessionDeleteError('INVALID_JSON', 'request body is not valid JSON', undefined, 400)
  }
}

async function handleRoute(ctx, req, res, peer, mode) {
  try {
    if (req.method !== 'POST') {
      sendJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED', message: 'use POST' }, { allow: 'POST' })
      return
    }
    if (peer?.principal?.kind !== 'owner') {
      sendJson(res, 403, { ok: false, code: 'FORBIDDEN', message: 'only the local owner can delete sessions' })
      return
    }
    if (!sameOrigin(req)) {
      sendJson(res, 403, { ok: false, code: 'FORBIDDEN', message: 'cross-origin requests are not allowed' })
      return
    }
    if (req.headers['x-dsh-session-delete'] !== '1') {
      sendJson(res, 403, { ok: false, code: 'FORBIDDEN', message: 'missing plugin request header' })
      return
    }
    const body = await readJsonBody(req)
    const sessionId = body?.sessionId
    if (typeof sessionId !== 'string' || sessionId.trim() === '' || sessionId.length > 512) {
      throw new SessionDeleteError('INVALID_ARGS', 'sessionId must be a non-empty string', undefined, 400)
    }
    const payload = mode === 'preview' ? await previewSession(ctx, sessionId) : await deleteSession(ctx, sessionId)
    sendJson(res, 200, payload)
  } catch (error) {
    if (error instanceof SessionDeleteError) {
      sendJson(res, error.httpStatus ?? 200, {
        ok: false,
        code: error.code,
        message: error.message,
        ...(error.details === undefined ? {} : { details: error.details }),
      })
      return
    }
    try {
      ctx.logger?.warn?.('session-delete: request failed', error)
    } catch {
      // Logging must not hide the request failure.
    }
    sendJson(res, 500, { ok: false, code: 'INTERNAL_ERROR', message: messageOf(error) })
  }
}

/**
 * Register the owner-only HTTP actions used by the Client menu.
 * @param {import('@deepseek-ai/cordis').Context} ctx - Host context.
 */
export function apply(ctx) {
  for (const mode of ['preview', 'delete']) {
    ctx.effect(() => ctx.webServer.register({
      kind: 'exact',
      path: `${API_BASE}/${mode}`,
      auth: 'required',
      handler: (req, res, peer) => {
        handleRoute(ctx, req, res, peer, mode).catch((error) => {
          try {
            if (res.headersSent) res.destroy()
            else sendJson(res, 500, { ok: false, code: 'INTERNAL_ERROR', message: messageOf(error) })
          } catch {
            // The response is already unusable.
          }
        })
      },
    }), `session-delete: ${mode} route`)
  }

  // The same Host operation is available to an Agent, but only when the user
  // explicitly asks for a deletion. The calling Session cannot delete itself.
  ctx.inject(['tools'], (toolsCtx) => {
    toolsCtx.effect(() => toolsCtx.tools.register({
      name: 'delete_session',
      host: 'independent',
      description: 'Permanently delete another session and its stored history. Use only when the user explicitly asks to delete a session; deletion cannot be undone. The calling session cannot delete itself.',
      parameters: {
        type: 'object',
        properties: {
          session_id: {
            type: 'string',
            description: 'The session ID to delete permanently.',
          },
        },
        required: ['session_id'],
        additionalProperties: false,
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: {
            deleted_session_ids: { type: 'array', items: { type: 'string' } },
            deleted_attachment_count: { type: 'number' },
            disposed_live_session_ids: { type: 'array', items: { type: 'string' } },
            warnings: { type: 'array', items: { type: 'string' } },
          },
          required: ['deleted_session_ids', 'deleted_attachment_count', 'disposed_live_session_ids', 'warnings'],
        },
        render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
      },
      async execute(args, exec) {
        const id = args?.session_id
        if (typeof id !== 'string' || id.trim() === '') {
          throw new Error('session_id must be a non-empty string')
        }
        if (exec.agent?.id === id) {
          throw new Error('a session cannot delete itself; use the sidebar Delete permanently action instead')
        }
        exec.signal?.throwIfAborted?.()
        const result = await deleteSession(ctx, id, { signal: exec.signal })
        return {
          deleted_session_ids: result.deletedSessionIds,
          deleted_attachment_count: result.deletedAttachmentIds.length,
          disposed_live_session_ids: result.disposedLiveSessionIds,
          warnings: result.warnings,
        }
      },
    }), 'session-delete: agent tool')
  })
}
