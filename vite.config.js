import {mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs'
import {dirname, join, relative, resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
const distDir = join(root, 'dist')
const studioDir = join(root, 'studio')
const mapsDir = join(studioDir, 'maps')
const manifestFile = join(studioDir, 'manifest.json')

let prepared = false

// 生产构建始终在内部生成 sourcemap（供 cues/booth 定位源码行），
// 但映射一律移出 dist：发布目录里只有可直接上线的脚本，看不到源码全文、
// 映射正文、sourceMappingURL 链接或任何录音资料。
// --sourcemap 调试构建同样如此，映射留在 studio/maps 供工作台使用。
export default {
  plugins: [{
    name: 'externalize-sourcemaps',
    apply: 'build',
    config() {
      return {build: {sourcemap: true}}
    },
    buildStart() {
      if (prepared) return
      prepared = true
      rmSync(studioDir, {recursive: true, force: true})
      mkdirSync(mapsDir, {recursive: true})
    },
    generateBundle(_options, bundle) {
      for (const [fileName, item] of Object.entries(bundle)) {
        if (item.type === 'asset' && fileName.endsWith('.map')) {
          const map = JSON.parse(item.source.toString('utf8'))
          const mapDir = resolve(distDir, dirname(fileName))
          map.sources = (map.sources ?? []).map(source =>
            source ? relative(root, resolve(mapDir, source)) : source)
          delete map.sourcesContent
          const out = join(mapsDir, fileName)
          mkdirSync(dirname(out), {recursive: true})
          writeFileSync(out, JSON.stringify(map))
          delete bundle[fileName]
          continue
        }
        if (item.type === 'chunk' && item.map) {
          item.map = null
          item.code = item.code.replace(/\n?\/\/# sourceMappingURL=[^\r\n]*/g, '')
        } else if (item.type === 'asset' && fileName.endsWith('.js') && typeof item.source === 'string') {
          item.source = item.source.replace(/\n?\/\/# sourceMappingURL=[^\r\n]*/g, '')
        }
      }
    },
    closeBundle() {
      const walk = dir => readdirSync(dir, {recursive: true, withFileTypes: true})
        .filter(entry => entry.isFile())
        .map(entry => join(entry.parentPath ?? entry.path, entry.name))
      // 清掉上一轮残留、本轮已不再需要的映射。
      const expectedMaps = new Set(walk(distDir)
        .filter(file => file.endsWith('.js'))
        .map(file => join(mapsDir, relative(distDir, file) + '.map')))
      for (const file of walk(mapsDir)) {
        if (file.endsWith('.map') && !expectedMaps.has(file)) rmSync(file, {force: true})
      }
      const scripts = walk(distDir)
        .filter(file => file.endsWith('.js'))
        .map(file => relative(root, file))
        .sort()
      const manifest = {
        scripts: scripts.map(script => {
          const code = readFileSync(join(root, script), 'utf8')
          return {
            script,
            hash: createHash('sha256').update(code).digest('hex'),
            map: relative(root, join(mapsDir, relative(distDir, join(root, script)) + '.map'))
          }
        })
      }
      writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + '\n')
    }
  }]
}
