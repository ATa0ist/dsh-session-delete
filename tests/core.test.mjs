import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { deleteSession, previewSession, SessionDeleteError } from '../index.js'

const home = await fs.mkdtemp(join(tmpdir(), 'dsh-session-delete-test-'))
process.env.DSH_HOME = home

function encodeSegment(raw) {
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

const attachmentA = 'sha256:' + 'a'.repeat(64)
const attachmentB = 'sha256:' + 'b'.repeat(64)
const attachmentAHex = 'a'.repeat(64)
const attachmentBHex = 'b'.repeat(64)

function makeSnapshot(id, cwd, extra = {}) {
  const dir = join(home, 'sessions', '--project--', encodeSegment(id))
  const path = join(dir, 'session.v4.jsonl.zstd')
  return {
    header: {
      id,
      cwd,
      isSeeded: false,
      createdAt: 1,
      ...(extra.header ?? {}),
    },
    location: extra.location === null ? undefined : (extra.location ?? { kind: 'jsonl', path }),
    sizeBytes: extra.sizeBytes ?? 100,
    eventCount: 0,
    _dir: dir,
    _file: path,
  }
}

async function createLog(snapshot) {
  if (snapshot._dir === undefined) return
  await fs.mkdir(snapshot._dir, { recursive: true })
  await fs.writeFile(snapshot._file, 'test-log')
}

async function createCache(id) {
  const dir = join(home, 'storages', 'session_projcache', 'sessions')
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(join(dir, `${id}.json`), '{}')
}

async function createAttachmentObject(hex) {
  const dir = join(home, 'attachments', 'v1', 'objects', hex.slice(0, 2))
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(join(dir, hex), 'image')
}

function makeCtx(snapshots, events, options = {}) {
  const liveSessions = new Map()
  const liveAgents = new Map()
  const emitted = []
  const stopCalls = []
  const activityById = options.activityById ?? {}
  const archived = new Set(options.archived ?? [])
  const pinned = new Set(options.pinned ?? [])
  const memberships = new Map(options.memberships ?? [])
  const workspaces = options.workspaces ?? [{ id: 'ws-1', path: 'C:\\work', sessionIds: [...memberships.keys()] }]

  const effectSymbol = Symbol.for('cordis.effect')
  const disposables = []
  const addLifecycle = (id) => {
    const dispose = async () => {
      liveSessions.delete(id)
      liveAgents.delete(id)
    }
    dispose[effectSymbol] = { label: `agentLoop.lifecycle(${id})` }
    disposables.push(dispose)
  }
  for (const id of options.live ?? []) {
    liveSessions.set(id, { id, snapshotEvents: () => events.get(id) ?? [] })
    liveAgents.set(id, { id })
    if (options.disposeLive !== false) addLifecycle(id)
  }

  const persistence = {
    async list() { return snapshots.map(snapshot => ({ ...snapshot })) },
    async open(id, access) {
      assert.equal(access, 'read')
      if (options.failOpenIds?.includes(id)) throw new Error(`cannot open ${id}`)
      return {
        async read(offset = 0, length = Infinity) {
          const all = events.get(id) ?? []
          return { eventState: 'detached', events: all.slice(offset, offset + length) }
        },
        async close() {},
      }
    },
  }

  const workspaceList = workspaces.map(workspace => ({
    id: workspace.id,
    path: workspace.path,
    get sessionIds() {
      return workspace.sessionIds.filter(id => memberships.has(id) || options.showAllMembership === true)
    },
    async detachSession(id) {
      if (memberships.has(id)) memberships.delete(id)
    },
  }))

  const ctx = {
    sessionPersistence: persistence,
    sessions: { get: id => liveSessions.get(id) },
    agents: { get: id => liveAgents.get(id) },
    workspaceRegistry: {
      get archivedSessionIds() { return [...archived] },
      get pinnedSessionIds() { return [...pinned] },
      list: () => workspaceList,
      async unarchiveSession(id) { archived.delete(id) },
      async unpinSession(id) { pinned.delete(id) },
    },
    registry: { values: () => [{ fibers: [{ _disposables: disposables }] }] },
    async waterfall(event, payload, next) {
      assert.equal(event, 'workspace/session-activity')
      return activityById[payload.sessionId] ?? await next()
    },
    async parallel(event, payload) {
      assert.equal(event, 'workspace/session-stop')
      stopCalls.push(payload.sessionId)
    },
    emit(event, payload) { emitted.push([event, payload]) },
    get() { return undefined },
    logger: { warn() {} },
  }
  return { ctx, emitted, stopCalls, archived, pinned, memberships, liveSessions, liveAgents }
}

async function testColdDelete() {
  const idA = 'session-cold-a'
  const idB = 'session-subagent-b'
  const idC = 'session-fork-c'
  const idD = 'session-other-d'
  const snapshots = [
    makeSnapshot(idA, 'C:\\work'),
    makeSnapshot(idB, 'C:\\work', { header: { parentSession: idA, origin: 'subagent' } }),
    makeSnapshot(idC, 'C:\\work', { header: { parentSession: idA } }),
    makeSnapshot(idD, 'C:\\work'),
  ]
  for (const snapshot of snapshots) await createLog(snapshot)
  await createCache(idA)
  await createCache(idB)
  await createCache(idC)
  await createAttachmentObject(attachmentAHex)
  await createAttachmentObject(attachmentBHex)

  const events = new Map([
    [idA, [
      { type: 'user/message', data: { content: [{ type: 'image', attachment: { attachmentId: attachmentA } }, { type: 'image', attachment: { attachmentId: attachmentB } }] } },
    ]],
    [idB, [
      { type: 'user/message', data: { content: [{ type: 'image', attachment: { attachmentId: attachmentA } }] } },
    ]],
    [idC, []],
    [idD, [
      { type: 'user/message', data: { content: [{ type: 'image', attachment: { attachmentId: attachmentB } }] } },
    ]],
  ])
  const memberships = new Map([[idA, 'ws-1'], [idB, 'ws-1'], [idC, 'ws-1'], [idD, 'ws-1']])
  const { ctx, emitted, archived, pinned, memberships: liveMemberships } = makeCtx(snapshots, events, {
    archived: [idA],
    pinned: [idB],
    memberships,
  })

  const preview = await previewSession(ctx, idA)
  assert.equal(preview.ok, true)
  assert.equal(preview.archived, true)
  assert.equal(preview.childCount, 1)
  assert.deepEqual(preview.childSessionIds, [idB])
  assert.equal(preview.live, false)

  const result = await deleteSession(ctx, idA)
  assert.equal(result.ok, true)
  assert.deepEqual(result.deletedSessionIds, [idA, idB])
  assert.deepEqual(result.deletedAttachmentIds, [attachmentA])
  assert.equal(await fs.stat(snapshots[0]._dir).then(() => true, () => false), false, 'A log dir removed')
  assert.equal(await fs.stat(snapshots[1]._dir).then(() => true, () => false), false, 'B log dir removed')
  assert.equal(await fs.stat(snapshots[2]._dir).then(() => true, () => false), true, 'fork C kept')
  assert.equal(await fs.stat(snapshots[3]._dir).then(() => true, () => false), true, 'D kept')
  assert.equal(await fs.stat(join(home, 'storages', 'session_projcache', 'sessions', `${idA}.json`)).then(() => true, () => false), false)
  assert.equal(await fs.stat(join(home, 'storages', 'session_projcache', 'sessions', `${idB}.json`)).then(() => true, () => false), false)
  assert.equal(await fs.stat(join(home, 'storages', 'session_projcache', 'sessions', `${idC}.json`)).then(() => true, () => false), true)
  assert.equal(await fs.stat(join(home, 'attachments', 'v1', 'objects', 'aa', attachmentAHex)).then(() => true, () => false), false, 'orphaned attachment removed')
  assert.equal(await fs.stat(join(home, 'attachments', 'v1', 'objects', 'bb', attachmentBHex)).then(() => true, () => false), true, 'shared attachment kept')
  assert.equal(archived.has(idA), false)
  assert.equal(pinned.has(idB), false)
  assert.equal(liveMemberships.has(idA), false)
  assert.equal(liveMemberships.has(idB), false)
  assert.equal(liveMemberships.has(idC), true)
  assert.deepEqual(emitted.map(([event, id]) => [event, id]), [['api-session/removed', idA], ['api-session/removed', idB]])
  console.log('cold delete: ok')
}

async function testLiveDelete() {
  const id = 'session-live-l'
  const snapshots = [makeSnapshot(id, 'C:\\work')]
  await createLog(snapshots[0])
  const events = new Map([[id, []]])
  const { ctx, emitted, stopCalls, liveSessions, liveAgents } = makeCtx(snapshots, events, {
    live: [id],
    activityById: { [id]: [{ kind: 'turn', items: [{ id, label: 'running turn' }] }] },
    memberships: new Map([[id, 'ws-1']]),
  })
  const preview = await previewSession(ctx, id)
  assert.equal(preview.live, true)
  assert.equal(preview.activity.length, 1)
  const result = await deleteSession(ctx, id)
  assert.equal(result.ok, true)
  assert.deepEqual(result.disposedLiveSessionIds, [id])
  assert.equal(result.stoppedActivity.length, 1)
  assert.deepEqual(stopCalls, [id])
  assert.equal(liveSessions.has(id), false)
  assert.equal(liveAgents.has(id), false)
  assert.equal(await fs.stat(snapshots[0]._dir).then(() => true, () => false), false)
  assert.deepEqual(emitted.map(([event, target]) => [event, target]), [['api-session/removed', id]])
  console.log('live delete: ok')
}

async function testLiveWithoutDisposer() {
  const id = 'session-live-m'
  const snapshots = [makeSnapshot(id, 'C:\\work')]
  await createLog(snapshots[0])
  const { ctx } = makeCtx(snapshots, new Map([[id, []]]), { live: [id], disposeLive: false })
  await assert.rejects(
    () => deleteSession(ctx, id),
    error => error instanceof SessionDeleteError && error.code === 'SESSION_LIVE',
  )
  assert.equal(await fs.stat(snapshots[0]._dir).then(() => true, () => false), true)
  console.log('live refusal: ok')
}

async function testUnsupportedBackend() {
  const id = 'session-sqlite-x'
  const snapshots = [makeSnapshot(id, 'C:\\work', { location: { kind: 'sqlite', path: 'C:\\db' } })]
  const { ctx } = makeCtx(snapshots, new Map([[id, []]]))
  await assert.rejects(
    () => deleteSession(ctx, id),
    error => error instanceof SessionDeleteError && error.code === 'SESSION_BACKEND_UNSUPPORTED',
  )
  console.log('backend refusal: ok')
}

async function testUnsafePath() {
  const id = 'session-unsafe-y'
  const snapshots = [makeSnapshot(id, 'C:\\work', { location: { kind: 'jsonl', path: 'C:\\somewhere\\not-the-session\\session.v4.jsonl.zstd' } })]
  const { ctx } = makeCtx(snapshots, new Map([[id, []]]))
  await assert.rejects(
    () => previewSession(ctx, id),
    error => error instanceof SessionDeleteError && error.code === 'SESSION_PATH_UNSAFE',
  )
  console.log('path refusal: ok')
}

async function testNotFound() {
  const { ctx } = makeCtx([], new Map())
  await assert.rejects(
    () => deleteSession(ctx, 'session-missing'),
    error => error instanceof SessionDeleteError && error.code === 'SESSION_NOT_FOUND',
  )
  console.log('not found: ok')
}

async function testAbortedSignal() {
  const id = 'session-aborted-z'
  const snapshots = [makeSnapshot(id, 'C:\\work')]
  await createLog(snapshots[0])
  const { ctx, memberships } = makeCtx(snapshots, new Map([[id, []]]), {
    memberships: new Map([[id, 'ws-1']]),
  })
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(
    () => deleteSession(ctx, id, { signal: controller.signal }),
    error => error?.name === 'AbortError',
  )
  assert.equal(await fs.stat(snapshots[0]._dir).then(() => true, () => false), true)
  assert.equal(memberships.has(id), true)
  console.log('abort before mutation: ok')
}

try {
  await testColdDelete()
  await testLiveDelete()
  await testLiveWithoutDisposer()
  await testUnsupportedBackend()
  await testUnsafePath()
  await testNotFound()
  await testAbortedSignal()
  console.log('all core tests passed')
} finally {
  await fs.rm(home, { recursive: true, force: true })
}
