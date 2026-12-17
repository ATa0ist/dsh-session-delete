window.__ModuleLoader__.load({
  id: '@local/dsh-session-delete',
  factory(require) {
    const React = require('react')
    const ReactDOM = require('react-dom')
    const h = React.createElement
    const NS = 'sessionDelete'

    const zh = {
      'menuLabel': '永久删除',
      'title': '永久删除这个会话？',
      'desc': '“{title}”及其已保存的历史记录将从 DSH 中移除，且无法恢复。',
      'untitled': '未命名会话',
      'close': '关闭',
      'cancel': '取消',
      'delete': '永久删除',
      'deleting': '正在删除…',
      'checking': '正在检查会话…',
      'retry': '重试',
      'done': '会话已永久删除。',
      'willDelete.log': '会话日志和投影缓存',
      'willDelete.workspace': '工作区归属、置顶和归档记录',
      'willDelete.children': '子代理子会话（{count} 个）',
      'willDelete.attachments': '不再被其他会话使用的图片和文件附件',
      'warning.live': '此会话当前在 DSH 中打开，删除前会先将其关闭。',
      'warning.active': '该会话仍在运行的工作，以及指向它的定时任务，会先被停止。',
      'storedSize': '已保存历史：{size}',
      'error.genericPreview': '无法检查会话：{message}',
      'error.genericDelete': '无法删除会话：{message}',
      'error.unknown': '未知错误',
      'error.NETWORK_ERROR': '无法连接到 DSH。请确认它仍在运行，然后重试。',
      'error.SESSION_NOT_FOUND': '该会话已不存在，可能已被删除。',
      'error.SESSION_BACKEND_UNSUPPORTED': '此会话由本插件无法安全删除的存储后端保存。',
      'error.SESSION_PATH_UNSAFE': '会话存储路径与身份不匹配，未删除任何内容。',
      'error.SESSION_LIVE': '此会话仍在运行且无法安全关闭。请重启 DSH 使其变为冷会话后再试。',
      'error.SESSION_STOP_FAILED': '无法停止该会话正在运行的工作，未删除任何内容。',
      'error.SESSION_DISPOSE_FAILED': '会话未能正常关闭，未删除任何内容。',
      'error.SESSION_DELETE_PARTIAL': '部分会话文件无法删除（{count} 个失败）。已经删除的会话无法恢复；未删除的会话见下方列表。',
      'error.FORBIDDEN': '只有本机所有者可以删除会话。',
      'error.RESULT_UNKNOWN': '与 DSH 的连接中断。删除可能仍在进行，请先刷新会话列表再决定是否重试。',
      'failedSessions': '未能删除的会话',
    }

    const en = {
      'menuLabel': 'Delete permanently',
      'title': 'Delete this session permanently?',
      'desc': '“{title}” and its stored history will be removed from DSH. This cannot be undone.',
      'untitled': 'Untitled session',
      'close': 'Close',
      'cancel': 'Cancel',
      'delete': 'Delete permanently',
      'deleting': 'Deleting…',
      'checking': 'Checking the session…',
      'retry': 'Try again',
      'done': 'Session permanently deleted.',
      'willDelete.log': 'Session log and projection cache',
      'willDelete.workspace': 'Workspace membership, pin, and archive entry',
      'willDelete.children': 'Subagent child sessions ({count})',
      'willDelete.attachments': 'Image and file attachments that no other session uses',
      'warning.live': 'This session is open in DSH. It will be closed before deletion.',
      'warning.active': 'Work still running for this session, and scheduled tasks targeting it, will be stopped first.',
      'storedSize': 'Stored history: {size}',
      'error.genericPreview': 'Could not check the session: {message}',
      'error.genericDelete': 'Could not delete the session: {message}',
      'error.unknown': 'Unknown error',
      'error.NETWORK_ERROR': 'Could not reach DSH. Check that it is still running, then try again.',
      'error.SESSION_NOT_FOUND': 'This session no longer exists. It may have been deleted already.',
      'error.SESSION_BACKEND_UNSUPPORTED': 'This session is stored by a backend this plugin cannot safely delete.',
      'error.SESSION_PATH_UNSAFE': 'The session storage path did not match its identity, so nothing was deleted.',
      'error.SESSION_LIVE': 'This session is live and could not be closed safely. Restart DSH so it becomes cold, then try again.',
      'error.SESSION_STOP_FAILED': 'Could not stop the session’s active work. Nothing was deleted.',
      'error.SESSION_DISPOSE_FAILED': 'The session did not close cleanly. Nothing was deleted.',
      'error.SESSION_DELETE_PARTIAL': 'Some session files could not be deleted ({count} failed). The sessions already removed cannot be restored; the remaining sessions are listed below.',
      'error.FORBIDDEN': 'Only the local owner can delete sessions.',
      'error.RESULT_UNKNOWN': 'The connection to DSH was interrupted. The deletion may still finish. Refresh the session list before trying again.',
      'failedSessions': 'Sessions that could not be removed',
    }

    const MENU_CSS = `
.dsh-session-delete-menu-row { position: relative; }
.dsh-session-delete-menu-item {
  display: flex; align-items: center; gap: 6px; width: 100%; min-height: 34px;
  padding: 6px 8px; border: none; border-radius: 8px; background: transparent;
  cursor: pointer; font: inherit; font-size: 13px; line-height: 20px;
  color: var(--dsw-alias-state-error-primary); text-align: left;
}
@media (hover: hover) {
  .dsh-session-delete-menu-item:hover {
    background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent);
  }
}
.dsh-session-delete-menu-item:focus-visible {
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent);
  outline: 2px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 60%, transparent);
  outline-offset: -2px;
}
.dsh-session-delete-menu-icon {
  display: inline-flex; flex: none; width: 14px; height: 14px;
  align-items: center; justify-content: center; color: inherit;
}
.dsh-session-delete-menu-label {
  flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
`

    const MODAL_CSS = `
.dsh-session-delete-root {
  pointer-events: auto; position: fixed; inset: 0; z-index: 1200;
  display: flex; align-items: center; justify-content: center; padding: 24px;
}
.dsh-session-delete-mask {
  position: absolute; inset: 0;
  background: var(--dsw-alias-bg-mask-1, rgba(0, 0, 0, 0.45));
  backdrop-filter: blur(8px);
}
.dsh-session-delete-dialog {
  box-sizing: border-box; position: relative; z-index: 1; display: flex;
  flex-direction: column; width: min(420px, 100%); max-height: 100%; overflow: auto;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px;
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary);
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.28);
  animation: dsh-session-delete-fade 120ms ease-out;
}
.dsh-session-delete-dialog:focus { outline: none; }
.dsh-session-delete-header {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 20px 24px 8px;
}
.dsh-session-delete-title {
  display: flex; align-items: center; gap: 8px; margin: 0;
  font-size: 16px; line-height: 24px; font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dsh-session-delete-title-icon { flex: none; color: var(--dsw-alias-state-warn-primary); }
.dsh-session-delete-close {
  flex: none; display: inline-flex; align-items: center; justify-content: center;
  width: 28px; height: 28px; padding: 0; border: none; border-radius: 6px;
  background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer;
}
@media (hover: hover) {
  .dsh-session-delete-close:hover {
    background: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent);
  }
}
.dsh-session-delete-close:disabled { opacity: 0.4; cursor: not-allowed; }
.dsh-session-delete-desc {
  margin: 0; padding: 0 24px; font-size: 14px; line-height: 22px;
  color: var(--dsw-alias-label-primary);
}
.dsh-session-delete-body {
  display: flex; flex-direction: column; gap: 12px; padding: 16px 24px 0;
}
.dsh-session-delete-list {
  display: flex; flex-direction: column; gap: 6px; margin: 0; padding-left: 18px;
  font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-secondary);
}
.dsh-session-delete-meta {
  margin: 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary);
}
.dsh-session-delete-warning {
  display: flex; align-items: flex-start; gap: 8px; padding: 10px 12px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent);
  color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 20px;
}
.dsh-session-delete-warning-icon {
  flex: none; margin-top: 3px; color: var(--dsw-alias-state-warn-primary);
}
.dsh-session-delete-status {
  display: flex; align-items: center; gap: 10px; padding: 4px 0;
  font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-secondary);
}
.dsh-session-delete-spinner {
  flex: none; width: 14px; height: 14px; border-radius: 50%;
  border: 2px solid color-mix(in srgb, var(--dsw-alias-label-secondary) 30%, transparent);
  border-top-color: var(--dsw-alias-brand-primary);
  animation: dsh-session-delete-spin 800ms linear infinite;
}
.dsh-session-delete-error {
  padding: 10px 12px; border-radius: 8px;
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent);
  color: var(--dsw-alias-state-error-primary);
  font-size: 13px; line-height: 20px; overflow-wrap: anywhere;
}
.dsh-session-delete-failures {
  display: flex; flex-direction: column; gap: 6px;
  font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary);
}
.dsh-session-delete-failures-title {
  font-weight: 600; color: var(--dsw-alias-label-primary);
}
.dsh-session-delete-failures-list {
  display: flex; flex-direction: column; gap: 4px; margin: 0; padding-left: 18px;
  overflow-wrap: anywhere;
}
.dsh-session-delete-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px; color: var(--dsw-alias-label-primary);
}
.dsh-session-delete-success {
  padding: 10px 12px; border-radius: 8px;
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent);
  color: var(--dsw-alias-state-success-primary);
  font-size: 13px; line-height: 20px;
}
.dsh-session-delete-footer {
  display: flex; align-items: center; justify-content: flex-end; gap: 8px;
  padding: 20px 24px 24px;
}
.dsh-session-delete-button {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  min-height: 32px; padding: 0 14px; border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 8px; background: transparent; color: var(--dsw-alias-label-primary);
  font: inherit; font-size: 13px; line-height: 20px; font-weight: 500; cursor: pointer;
}
@media (hover: hover) {
  .dsh-session-delete-button:hover:not(:disabled) {
    background: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent);
  }
}
.dsh-session-delete-button:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px;
}
.dsh-session-delete-button:disabled { opacity: 0.45; cursor: not-allowed; }
.dsh-session-delete-button-danger {
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 60%, var(--dsw-alias-border-l2));
  color: var(--dsw-alias-state-error-primary);
}
@media (hover: hover) {
  .dsh-session-delete-button-danger:hover:not(:disabled) {
    background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent);
  }
}
.dsh-session-delete-button-primary {
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 60%, var(--dsw-alias-border-l2));
  color: var(--dsw-alias-brand-primary);
}
@media (hover: hover) {
  .dsh-session-delete-button-primary:hover:not(:disabled) {
    background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent);
  }
}
@keyframes dsh-session-delete-fade {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes dsh-session-delete-spin {
  to { transform: rotate(360deg); }
}
@media (prefers-reduced-motion: reduce) {
  .dsh-session-delete-dialog { animation: none; }
  .dsh-session-delete-spinner { animation: none; }
}
`

    function TrashIcon({ size = 14, className }) {
      return h('svg', {
        viewBox: '0 0 16 16', width: size, height: size, fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round',
        strokeLinejoin: 'round', 'aria-hidden': true, className,
      },
        h('path', { d: 'M2.5 4.25h11' }),
        h('path', { d: 'M6.1 4.25V2.9c0-.5.4-.9.9-.9h2c.5 0 .9.4.9.9v1.35' }),
        h('path', { d: 'M4.1 4.25l.55 8.1c.04.62.55 1.1 1.17 1.1h4.36c.62 0 1.13-.48 1.17-1.1l.55-8.1' }),
        h('path', { d: 'M6.7 6.8v4.1M9.3 6.8v4.1' }),
      )
    }

    function WarningIcon({ size = 16, className }) {
      return h('svg', {
        viewBox: '0 0 16 16', width: size, height: size, fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round',
        strokeLinejoin: 'round', 'aria-hidden': true, className,
      },
        h('path', { d: 'M8 1.8 14.2 12.8c.4.7-.1 1.5-.9 1.5H2.7c-.8 0-1.3-.8-.9-1.5L8 1.8Z' }),
        h('path', { d: 'M8 6v3.2' }),
        h('path', { d: 'M8 11.6v.1' }),
      )
    }

    function CloseIcon({ size = 14, className }) {
      return h('svg', {
        viewBox: '0 0 16 16', width: size, height: size, fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round',
        'aria-hidden': true, className,
      },
        h('path', { d: 'M3.5 3.5l9 9M12.5 3.5l-9 9' }),
      )
    }

    function formatBytes(value) {
      if (!Number.isFinite(value) || value <= 0) return '0 B'
      const units = ['B', 'KB', 'MB', 'GB']
      let amount = value
      let index = 0
      while (amount >= 1024 && index < units.length - 1) {
        amount /= 1024
        index++
      }
      const digits = index === 0 ? 0 : amount >= 10 ? 1 : 2
      return `${amount.toFixed(digits)} ${units[index]}`
    }

    function resolveRequestUrl(logical) {
      const base = globalThis.document?.baseURI
      if (base === undefined) return logical
      try {
        const url = new URL(logical.replace(/^\/+/u, ''), base)
        return `${url.pathname}${url.search}`
      } catch {
        return logical
      }
    }

    async function callApi(path, payload, timeoutMs) {
      const controller = timeoutMs > 0 ? new AbortController() : null
      const timer = controller === null ? null : setTimeout(() => { controller.abort() }, timeoutMs)
      try {
        const response = await fetch(resolveRequestUrl(path), {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'content-type': 'application/json',
            'x-dsh-session-delete': '1',
          },
          body: JSON.stringify(payload),
          ...(controller === null ? {} : { signal: controller.signal }),
        })
        let data = null
        try { data = await response.json() } catch { data = null }
        if (data !== null && typeof data === 'object') return data
        return {
          ok: false,
          code: `HTTP_${String(response.status)}`,
          message: `Request failed with HTTP ${String(response.status)}.`,
        }
      } finally {
        if (timer !== null) clearTimeout(timer)
      }
    }

    function errorText(t, error, errorPhase) {
      const code = typeof error?.code === 'string' ? error.code : 'INTERNAL_ERROR'
      if (code === 'SESSION_DELETE_PARTIAL') {
        const failed = Array.isArray(error?.details?.failed) ? error.details.failed.length : 0
        return t('error.SESSION_DELETE_PARTIAL', { count: String(failed) })
      }
      const specific = t(`error.${code}`)
      if (specific !== `error.${code}`) return specific
      const label = typeof code === 'string' && code !== '' ? code : t('error.unknown')
      return t(errorPhase === 'preview' ? 'error.genericPreview' : 'error.genericDelete', { message: label })
    }

    return {
      inject: ['slots', 'locale', 'uiWorkspace', 'sessions', 'workspaces'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'session-delete: dictionaries')
        const t = ctx.locale.bind(NS)

        // One dialog at a time, shared by the menu row and the shell overlay.
        let dialog = null
        const listeners = new Set()
        const emit = () => {
          for (const listener of [...listeners]) listener()
        }
        const subscribe = (listener) => {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        }
        const setDialog = (next) => {
          dialog = next
          emit()
        }
        const closeDialog = () => { setDialog(null) }
        const openDialog = (sessionId, displayTitle) => {
          setDialog({
            sessionId,
            displayTitle: displayTitle || '',
            seq: Date.now() + Math.random(),
            phase: 'loading',
            preview: null,
            error: null,
            errorPhase: undefined,
          })
        }
        const retryPreview = () => {
          if (dialog === null) return
          setDialog({
            ...dialog,
            seq: dialog.seq + 1,
            phase: 'loading',
            preview: null,
            error: null,
            errorPhase: undefined,
          })
        }

        const startDelete = () => {
          const current = dialog
          if (current === null || current.phase === 'deleting') return
          const seq = current.seq
          const retained = ctx.sessions.list.getSnapshot().byId[current.sessionId]?.retainedBy
          const wasMainView = (retained?.mainView ?? 0) > 0
          const workspaceId = ctx.workspaces.list.getSnapshot().items
            .find(item => item.sessionIds.includes(current.sessionId))?.workspaceId
          const leaveIfDeleted = (result) => {
            if (!wasMainView) return
            const targetDeleted = result?.ok === true
              || (result?.code === 'SESSION_DELETE_PARTIAL'
                && Array.isArray(result?.details?.deletedSessionIds)
                && result.details.deletedSessionIds.includes(current.sessionId))
            if (!targetDeleted) return
            try {
              const workspaceStillExists = workspaceId !== undefined
                && ctx.workspaces.list.getSnapshot().items.some(item => item.workspaceId === workspaceId)
              if (workspaceStillExists) ctx.uiWorkspace.startSession(workspaceId)
              else ctx.uiWorkspace.startSession()
            } catch (error) {
              console.warn('session-delete: navigation after deletion failed', error)
            }
          }
          setDialog({ ...current, phase: 'deleting', error: null, errorPhase: undefined })
          // Deletion runs to completion once it starts on the Host. A client
          // timeout would only turn a finished deletion into a misleading
          // "unknown" failure, so this request intentionally has no timeout.
          callApi('/dsh-session-delete/api/delete', { sessionId: current.sessionId }, 0)
            .then((result) => {
              if (dialog === null || dialog.seq !== seq) return
              if (result?.ok === true) {
                leaveIfDeleted(result)
                setDialog({ ...dialog, phase: 'done', result })
              } else {
                leaveIfDeleted(result)
                setDialog({
                  ...dialog,
                  phase: 'error',
                  error: result ?? { ok: false, code: 'INTERNAL_ERROR', message: 'Unknown error' },
                  errorPhase: 'delete',
                })
              }
            })
            .catch((error) => {
              if (dialog === null || dialog.seq !== seq) return
              setDialog({
                ...dialog,
                phase: 'error',
                error: { ok: false, code: 'RESULT_UNKNOWN', message: error?.message ?? String(error) },
                errorPhase: 'delete',
              })
            })
        }

        function SessionDeleteMenuItem({ sessionId, displayTitle, useMenuOpenState }) {
          const [, setMenuOpen] = useMenuOpenState()
          return h(React.Fragment, null,
            h('style', null, MENU_CSS),
            h('div', { className: 'dsh-session-delete-menu-row' },
              h('button', {
                type: 'button',
                role: 'menuitem',
                className: 'dsh-session-delete-menu-item',
                onClick: () => {
                  setMenuOpen(false)
                  openDialog(sessionId, displayTitle)
                },
              },
                h('span', { className: 'dsh-session-delete-menu-icon', 'aria-hidden': true },
                  h(TrashIcon, { size: 14 }),
                ),
                h('span', { className: 'dsh-session-delete-menu-label' }, t('menuLabel')),
              ),
            ),
          )
        }

        function DialogOverlay() {
          const [state, setState] = React.useState(() => dialog)
          const stateRef = React.useRef(state)
          stateRef.current = state
          const dialogRef = React.useRef(null)

          React.useEffect(() => {
            const unsubscribe = subscribe(() => { setState(dialog) })
            setState(dialog)
            return unsubscribe
          }, [])

          const open = state !== null
          const phase = state?.phase
          const seq = state?.seq

          React.useEffect(() => {
            if (!open) return undefined
            const previous = document.activeElement
            const onKeyDown = (event) => {
              const current = stateRef.current
              if (current === null) return
              if (event.key === 'Escape') {
                event.preventDefault()
                event.stopPropagation()
                if (current.phase !== 'deleting') closeDialog()
                return
              }
              if (event.key !== 'Tab') return
              const root = dialogRef.current
              if (root === null) return
              const focusables = [...root.querySelectorAll(
                'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
              )].filter(element => element.offsetParent !== null)
              if (focusables.length === 0) {
                event.preventDefault()
                root.focus()
                return
              }
              const first = focusables[0]
              const last = focusables[focusables.length - 1]
              if (!root.contains(document.activeElement)) {
                event.preventDefault()
                first.focus()
                return
              }
              if (event.shiftKey && (document.activeElement === first || document.activeElement === root)) {
                event.preventDefault()
                last.focus()
              } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault()
                first.focus()
              }
            }
            document.addEventListener('keydown', onKeyDown, true)
            return () => {
              document.removeEventListener('keydown', onKeyDown, true)
              if (previous !== null && typeof previous.focus === 'function') {
                try { previous.focus() } catch { /* focus target may have unmounted */ }
              }
            }
          }, [open])

          React.useEffect(() => {
            if (state === null) return
            const root = dialogRef.current
            if (root === null) return
            const target = root.querySelector('[data-sd-autofocus]') ?? root
            if (typeof target.focus === 'function') target.focus()
          }, [phase, seq])

          // Preview the session as soon as the dialog opens or is retried.
          React.useEffect(() => {
            if (state === null || state.phase !== 'loading') return undefined
            const currentSeq = state.seq
            let cancelled = false
            callApi('/dsh-session-delete/api/preview', { sessionId: state.sessionId }, 30000)
              .then((result) => {
                if (cancelled || dialog === null || dialog.seq !== currentSeq) return
                if (result?.ok === true) {
                  setDialog({ ...dialog, phase: 'ready', preview: result, error: null, errorPhase: undefined })
                } else {
                  setDialog({
                    ...dialog,
                    phase: 'error',
                    preview: null,
                    error: result ?? { ok: false, code: 'INTERNAL_ERROR', message: 'Unknown error' },
                    errorPhase: 'preview',
                  })
                }
              })
              .catch((error) => {
                if (cancelled || dialog === null || dialog.seq !== currentSeq) return
                setDialog({
                  ...dialog,
                  phase: 'error',
                  preview: null,
                  error: { ok: false, code: 'NETWORK_ERROR', message: error?.message ?? String(error) },
                  errorPhase: 'preview',
                })
              })
            return () => { cancelled = true }
          }, [seq, phase])

          if (state === null) return h('style', null, MODAL_CSS)

          const preview = state.preview
          const rawTitle = state.displayTitle.trim()
          const title = rawTitle !== ''
            ? rawTitle
            : (typeof preview?.title === 'string' && preview.title !== '' ? preview.title : t('untitled'))
          const busy = state.phase === 'deleting'
          const close = () => {
            const current = stateRef.current
            if (current === null || current.phase === 'deleting') return
            closeDialog()
          }
          const activeCount = Array.isArray(preview?.activity)
            ? preview.activity.reduce((sum, entry) => sum + (Array.isArray(entry.items) ? Math.max(entry.items.length, 1) : 1), 0)
            : 0
          const failed = state.error?.code === 'SESSION_DELETE_PARTIAL' && Array.isArray(state.error?.details?.failed)
            ? state.error.details.failed
            : []

          let body = null
          if (state.phase === 'loading') {
            body = h('div', { className: 'dsh-session-delete-body' },
              h('div', { className: 'dsh-session-delete-status', role: 'status' },
                h('span', { className: 'dsh-session-delete-spinner', 'aria-hidden': true }),
                h('span', null, t('checking')),
              ),
            )
          } else if (state.phase === 'ready' && preview !== null) {
            body = h('div', { className: 'dsh-session-delete-body' },
              h('ul', { className: 'dsh-session-delete-list' },
                h('li', null, t('willDelete.log')),
                h('li', null, t('willDelete.workspace')),
                preview.childCount > 0
                  ? h('li', null, t('willDelete.children', { count: String(preview.childCount) }))
                  : null,
                h('li', null, t('willDelete.attachments')),
              ),
              preview.sizeBytes > 0
                ? h('p', { className: 'dsh-session-delete-meta' },
                  t('storedSize', { size: formatBytes(preview.sizeBytes) }))
                : null,
              preview.live
                ? h('div', { className: 'dsh-session-delete-warning' },
                  h(WarningIcon, { size: 16, className: 'dsh-session-delete-warning-icon' }),
                  h('span', null, t('warning.live')),
                )
                : null,
              activeCount > 0
                ? h('div', { className: 'dsh-session-delete-warning' },
                  h(WarningIcon, { size: 16, className: 'dsh-session-delete-warning-icon' }),
                  h('span', null, t('warning.active')),
                )
                : null,
            )
          } else if (state.phase === 'deleting') {
            body = h('div', { className: 'dsh-session-delete-body' },
              h('div', { className: 'dsh-session-delete-status', role: 'status' },
                h('span', { className: 'dsh-session-delete-spinner', 'aria-hidden': true }),
                h('span', null, t('deleting')),
              ),
            )
          } else if (state.phase === 'error') {
            body = h('div', { className: 'dsh-session-delete-body' },
              h('div', { className: 'dsh-session-delete-error', role: 'alert' },
                errorText(t, state.error, state.errorPhase)),
              failed.length > 0
                ? h('div', { className: 'dsh-session-delete-failures' },
                  h('div', { className: 'dsh-session-delete-failures-title' }, t('failedSessions')),
                  h('ul', { className: 'dsh-session-delete-failures-list' },
                    ...failed.map((item, index) => h('li', { key: item?.sessionId ?? String(index) },
                      h('code', { className: 'dsh-session-delete-code' }, String(item?.sessionId ?? '')),
                      h('span', null, item?.message ? ` — ${String(item.message)}` : ''),
                    )),
                  ),
                )
                : null,
            )
          } else if (state.phase === 'done') {
            body = h('div', { className: 'dsh-session-delete-body' },
              h('div', { className: 'dsh-session-delete-success', role: 'status' }, t('done')),
            )
          }

          const errorCode = state.error?.code
          const retryable = ![
            'SESSION_LIVE',
            'SESSION_BACKEND_UNSUPPORTED',
            'SESSION_PATH_UNSAFE',
            'SESSION_NOT_FOUND',
            'SESSION_DELETE_PARTIAL',
            'RESULT_UNKNOWN',
            'FORBIDDEN',
          ].includes(errorCode)

          let footer = null
          if (state.phase === 'loading') {
            footer = h('div', { className: 'dsh-session-delete-footer' },
              h('button', {
                type: 'button',
                className: 'dsh-session-delete-button',
                'data-sd-autofocus': '',
                onClick: close,
              }, t('cancel')),
            )
          } else if (state.phase === 'ready') {
            footer = h('div', { className: 'dsh-session-delete-footer' },
              h('button', {
                type: 'button',
                className: 'dsh-session-delete-button',
                'data-sd-autofocus': '',
                onClick: close,
              }, t('cancel')),
              h('button', {
                type: 'button',
                className: 'dsh-session-delete-button dsh-session-delete-button-danger',
                onClick: startDelete,
              }, t('delete')),
            )
          } else if (state.phase === 'deleting') {
            footer = h('div', { className: 'dsh-session-delete-footer' },
              h('button', {
                type: 'button',
                className: 'dsh-session-delete-button',
                disabled: true,
                onClick: close,
              }, t('cancel')),
              h('button', {
                type: 'button',
                className: 'dsh-session-delete-button dsh-session-delete-button-danger',
                disabled: true,
              }, t('deleting')),
            )
          } else if (state.phase === 'error') {
            footer = h('div', { className: 'dsh-session-delete-footer' },
              h('button', {
                type: 'button',
                className: 'dsh-session-delete-button',
                'data-sd-autofocus': '',
                onClick: close,
              }, t('close')),
              retryable
                ? h('button', {
                  type: 'button',
                  className: state.errorPhase === 'delete'
                    ? 'dsh-session-delete-button dsh-session-delete-button-danger'
                    : 'dsh-session-delete-button dsh-session-delete-button-primary',
                  onClick: state.errorPhase === 'preview' ? retryPreview : startDelete,
                }, t('retry'))
                : null,
            )
          } else if (state.phase === 'done') {
            footer = h('div', { className: 'dsh-session-delete-footer' },
              h('button', {
                type: 'button',
                className: 'dsh-session-delete-button',
                'data-sd-autofocus': '',
                onClick: close,
              }, t('close')),
            )
          }

          const modal = h('div', { className: 'dsh-session-delete-root' },
            h('div', {
              className: 'dsh-session-delete-mask',
              'aria-hidden': true,
              onClick: close,
            }),
            h('div', {
              ref: dialogRef,
              className: 'dsh-session-delete-dialog',
              role: 'dialog',
              'aria-modal': 'true',
              'aria-label': t('title'),
              tabIndex: -1,
              onMouseDown: (event) => {
                const target = event.target
                if (target instanceof Element && target.closest('button, a, input, select, textarea, [tabindex]')) return
                event.preventDefault()
              },
            },
              h('div', { className: 'dsh-session-delete-header' },
                h('h2', { className: 'dsh-session-delete-title' },
                  h(WarningIcon, { size: 18, className: 'dsh-session-delete-title-icon' }),
                  h('span', null, t('title')),
                ),
                h('button', {
                  type: 'button',
                  className: 'dsh-session-delete-close',
                  'aria-label': t('close'),
                  disabled: busy,
                  onClick: close,
                }, h(CloseIcon, { size: 14 })),
              ),
              h('p', { className: 'dsh-session-delete-desc' }, t('desc', { title })),
              body,
              footer,
            ),
          )

          return h(React.Fragment, null,
            h('style', null, MODAL_CSS),
            ReactDOM.createPortal(modal, document.body),
          )
        }

        ctx.slots.inject('sidebar.workspaces.session.menu.item', () => ctx.slots.register({
          name: 'sidebar.workspaces.session.menu.item',
          id: 'dsh-session-delete',
          order: 550,
          locale: NS,
        }, SessionDeleteMenuItem))

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'dsh-session-delete',
          order: 50,
          locale: NS,
        }, DialogOverlay))
      },
    }
  },
})
