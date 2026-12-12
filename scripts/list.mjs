import {existsSync, readFileSync, readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve, relative, join} from 'node:path'
import {TraceMap, originalPositionFor} from '@jridgewell/trace-mapping'

const root = process.cwd()
const distDir = resolve(root, 'dist')
const manifestFile = resolve(root, 'studio/manifest.json')

// 读上线脚本并逐项列出提示码。任何一处对不上（没构建、缺脚本、字节被改动、
// 缺映射）都直接抛错，让 cues/booth 非零退出，绝不给出残缺结果。
export function list() {
  if (!existsSync(distDir)) throw Error('dist 不存在，请先 npm run build')
  if (!existsSync(manifestFile)) throw Error('studio/manifest.json 不存在，请重新 npm run build')
  const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'))
  if (!Array.isArray(manifest.scripts) || manifest.scripts.length === 0) {
    throw Error('构建清单为空，请重新 npm run build')
  }

  const onDisk = new Set(readdirSync(distDir, {recursive: true, withFileTypes: true})
    .filter(entry => entry.isFile() && entry.name.endsWith('.js'))
    .map(entry => join(entry.parentPath ?? entry.path, entry.name).slice(distDir.length + 1))
    .map(name => name.replaceAll('\\', '/')))
  const listed = new Set()
  const rows = []

  for (const entry of manifest.scripts) {
    const script = entry?.script
    if (typeof script !== 'string' || !script.endsWith('.js')) {
      throw Error(`构建清单条目非法: ${JSON.stringify(entry)}`)
    }
    const rel = relative('dist', script).replaceAll('\\', '/')
    listed.add(rel)
    const file = resolve(root, script)
    if (!existsSync(file)) throw Error(`上线脚本缺失: ${script}`)
    const code = readFileSync(file, 'utf8')
    const hash = createHash('sha256').update(code).digest('hex')
    if (hash !== entry.hash) throw Error(`上线脚本已被改动: ${script}`)
    const mapFile = resolve(root, entry.map)
    if (!existsSync(mapFile)) throw Error(`缺少源码映射: ${entry.map}，请重新 npm run build`)
    const map = new TraceMap(JSON.parse(readFileSync(mapFile, 'utf8')))

    for (const match of code.matchAll(/\[\[([a-z0-9-]+)\]\]/g)) {
      const prefix = code.slice(0, match.index).split('\n')
      const point = originalPositionFor(map, {line: prefix.length, column: prefix.at(-1).length})
      // 映射里的 source 在构建时已统一成相对仓库根的 src/... 路径。
      const source = point?.source ? point.source.replaceAll('\\', '/') : null
      rows.push({key: match[1], script: rel, source, line: point?.line ?? null})
    }
  }

  for (const script of onDisk) {
    if (!listed.has(script)) {
      throw Error(`上线脚本未登记在构建清单中: dist/${script}，请重新 npm run build`)
    }
  }
  return rows
}
