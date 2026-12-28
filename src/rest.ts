// SayHand 45bf1f4 (MIT), idea only. DSH replaces tools on every program, even for retained apps.
import { win, winRowId } from './win.ts'
export const speedup = (name: string) => process.env.DEEPFALL_ALL === '1' || process.env['DEEPFALL_' + name] === '1'
export const rest = speedup('REST')
export const watch = rest ? String.raw`{
  const select = cua.getApp, clock = setTimeout, dirty = new Set()
  const plain = tree => (tree.startsWith("{") ? JSON.parse(tree).tree : tree).replace(${winRowId}, "$1").replace(/^The focused UI element is \d+ /gm, "")
  let pending, seen
  const wrap = (app, target) => {
    const { appHandle } = app, { windowId } = target, key = appHandle + ":" + windowId, read = target.getAccessibilityTree
    target.getAccessibilityTree = async options => {
      pending = undefined
      // A poll advanced the native diff cursor. Always give a fresh whole tree if it moved.
      const full = dirty.has(key) || !options?.showDiff
      const tree = await read(full && options?.showDiff ? { ...options, showDiff: false } : options)
      dirty.delete(key)
      if (!options?.includeMenus) seen = full && options?.maxElements === 400 && !options.details && !options.maxDepth ? { key, tree: plain(tree) } : undefined
      return tree
    }
    for (const name of ["invoke","performAction","setValue","selectText","typeText","paste","pressKey","sendKeyEvent","click","scroll","drag","toggleMouse","mouseMove","show","activate"]) {
      const action = target[name]
      if (action) target[name] = async (...args) => {
        pending = undefined
        const result = await action(...args)
        if (result?.dispatched) pending = { owner: tools, key, appHandle, windowId, before: seen?.key === key ? seen.tree : undefined }
        seen = undefined
        return result
      }
    }
    return target
  }
  cua.getApp = async (...args) => {
    const app = await select(...args), get = app.getWindow
    app.getWindow = async id => wrap(app, await get(id))
    return wrap(app, app)
  }
  globalThis.setTimeout = (fn, ms, ...args) => {
    const p = pending
    if (!p || p.owner !== tools || args.length || typeof fn !== "function" || String(fn) !== "function () { [native code] }") return clock(fn, ms, ...args)
    pending = undefined
    if (!(ms > 150 && ms < 3000)) return clock(fn, ms)
    const timer = clock(fn, ms), end = Date.now() + ms, later = () => clock(() => poll().catch(() => {}), 50)
    let last = p.before, changed = 0
    const poll = async () => {
      if (p.owner !== tools || Date.now() >= end) return
      // Use the logged binding directly. Never silently bind the model's old IDs to a new snapshot.
      const { tree } = await tools.cua({method:"getState", params:{appHandle:p.appHandle, ...p.windowId && {windowId:p.windowId}, showDiff:${win}, maxElements:400}})
      if (tree !== "No UIA notifications received.") {
        const next = plain(tree)
        if (next !== last) { dirty.add(p.key); if (last !== undefined) changed = Date.now(); last = next }
      }
      if (changed && Date.now() - changed >= 150) { clearTimeout(timer); fn(); return }
      if (Date.now() + 75 < end) later()
    }
    later(); return timer
  }
}` : ''
