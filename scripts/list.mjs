import {existsSync, readFileSync, readdirSync} from 'node:fs'
import {resolve, relative, dirname} from 'node:path'
import {TraceMap, originalPositionFor} from '@jridgewell/trace-mapping'

export function list() {
  const rows = []
  for (const script of readdirSync('dist', {recursive: true}).filter(name => name.endsWith('.js')).sort()) {
    const file = resolve('dist', script)
    const code = readFileSync(file, 'utf8')
    const map = existsSync(file + '.map') ? new TraceMap(readFileSync(file + '.map', 'utf8')) : null
    for (const match of code.matchAll(/\[\[([a-z0-9-]+)\]\]/g)) {
      const prefix = code.slice(0, match.index).split('\n')
      const point = map && originalPositionFor(map, {line: prefix.length, column: prefix.at(-1).length})
      const source = point?.source ? relative('.', resolve(dirname(file), point.source)) : null
      rows.push({key: match[1], script, source, line: point?.line ?? null})
    }
  }
  return rows
}
