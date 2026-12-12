import {test, before, after, describe} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {
  cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync
} from 'node:fs'
import {join, resolve} from 'node:path'

const root = resolve(import.meta.dirname, '..')
const dist = join(root, 'dist')
const studio = join(root, 'studio')
const orders = join(root, 'orders')
const voices = join(root, 'voices')

function run(args) {
  return spawnSync(process.execPath, args, {cwd: root, encoding: 'utf8'})
}
function build() {
  const r = run(['node_modules/vite/bin/vite.js', 'build'])
  assert.equal(r.status, 0, r.stderr)
}
function cues() {
  return run(['scripts/cues.mjs'])
}
function booth(language) {
  return run(['scripts/booth.mjs', language])
}
function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'))
}
function scripts() {
  return readdirSync(join(dist, 'assets')).filter(name => name.endsWith('.js')).sort()
}

before(build)

after(() => {
  build()
  rmSync(orders, {recursive: true, force: true})
})

describe('发布目录 dist 干净可整份上线', () => {
  test('dist 里没有映射文件、sourceMappingURL、源码全文或录音资料', () => {
    const all = readdirSync(dist, {recursive: true, withFileTypes: true})
      .filter(entry => entry.isFile())
      .map(entry => join(entry.parentPath ?? entry.path, entry.name))
    assert.ok(!all.some(file => file.endsWith('.map')), 'dist 不应含 .map')
    for (const file of all) {
      const content = readFileSync(file, 'utf8')
      assert.ok(!content.includes('sourceMappingURL'), `${file} 不应有映射链接`)
      assert.ok(!content.includes('sourcesContent'), `${file} 不应含源码全文`)
    }
  })

  test('首页、两个 Worker 和按需水洗脚本都在，soak 没有打进去', () => {
    const names = scripts()
    assert.equal(names.length, 4)
    assert.ok(names.some(name => name.startsWith('film-')))
    assert.ok(names.some(name => name.startsWith('paper-')))
    assert.ok(names.some(name => name.startsWith('rinse-')))
    assert.ok(names.some(name => name.startsWith('index-')))
    const rinse = names.find(name => name.startsWith('rinse-'))
    assert.ok(!readFileSync(join(dist, 'assets', rinse), 'utf8').includes('soak'))
    assert.ok(existsSync(join(studio, 'manifest.json')))
    assert.equal(readdirSync(join(studio, 'maps', 'assets')).length, 4)
  })

  test('调试 --sourcemap 构建同样不污染 dist', () => {
    const r = run(['node_modules/vite/bin/vite.js', 'build', '--', '--sourcemap'])
    assert.equal(r.status, 0, r.stderr)
    const hasMap = readdirSync(dist, {recursive: true, withFileTypes: true})
      .some(entry => entry.isFile() && entry.name.endsWith('.map'))
    assert.ok(!hasMap)
  })
})

describe('npm run cues 列出提示码、脚本和源码行', () => {
  test('八处提示全部带 src 文件和从 1 数的行号', () => {
    const r = cues()
    assert.equal(r.status, 0, r.stderr)
    const rows = JSON.parse(r.stdout)
    assert.equal(rows.length, 8)
    for (const row of rows) {
      assert.match(row.key, /^[a-z0-9-]+$/)
      assert.ok(row.script.startsWith('assets/') && row.script.endsWith('.js'))
      assert.ok(row.source?.startsWith('src/'), `source 应指向 src: ${JSON.stringify(row)}`)
      assert.ok(Number.isInteger(row.line) && row.line >= 1)
    }
  })

  test('turn 在两个 Worker 里各有一处且都指向共享的 clock.js 第 3 行', () => {
    const rows = JSON.parse(cues().stdout).filter(row => row.key === 'turn')
    assert.equal(rows.length, 2)
    const workerScripts = new Set(scripts()
      .filter(n => n.startsWith('film-') || n.startsWith('paper-'))
      .map(n => `assets/${n}`))
    for (const row of rows) {
      assert.ok(workerScripts.has(row.script))
      assert.equal(row.source, 'src/clock.js')
      assert.equal(row.line, 3)
    }
  })

  test('worker 入口提示指向各自入口，水洗指向 rinse，首页指向 desk', () => {
    const rows = JSON.parse(cues().stdout)
    const find = key => rows.filter(row => row.key === key)
    assert.deepEqual(find('develop').map(r => [r.source, r.line]), [['src/film.js', 2]])
    assert.deepEqual(find('expose').map(r => [r.source, r.line]), [['src/paper.js', 2]])
    assert.deepEqual(find('wash').map(r => [r.source, r.line]), [['src/rinse.js', 1]])
    assert.deepEqual(find('ready').map(r => [r.source, r.line]), [['src/desk.js', 10]])
    assert.equal(find('soak').length, 0)
  })
})

describe('改源码后重建前后的提示定位', () => {
  test('未重建仍报上线版位置，重建后第三处 turn 指向胶卷入口', () => {
    const filmSrc = join(root, 'src/film.js')
    const original = readFileSync(filmSrc, 'utf8')
    try {
      writeFileSync(filmSrc, original.replace('[[develop]]', '[[turn]]'))
      const stale = JSON.parse(cues().stdout)
      assert.equal(stale.filter(r => r.key === 'turn').length, 2)
      assert.ok(!stale.some(r => r.source === 'src/film.js' && r.key === 'turn'))

      build()
      const fresh = JSON.parse(cues().stdout)
      const turns = fresh.filter(r => r.key === 'turn')
      assert.equal(turns.length, 3)
      assert.equal(turns.filter(r => r.source === 'src/clock.js' && r.line === 3).length, 2)
      assert.deepEqual(
        turns.filter(r => r.source === 'src/film.js').map(r => [r.script, r.line]),
        [[turns.find(r => r.source === 'src/film.js').script, 2]]
      )
      assert.ok(!fresh.some(r => r.key === 'develop'))
    } finally {
      writeFileSync(filmSrc, original)
      build()
    }
  })
})

describe('npm run booth 只开未录且在用的台词单', () => {
  test('相同原文合并一次并列全 uses，已录台词不开单', () => {
    const r = booth('en')
    assert.equal(r.status, 0, r.stderr)
    const order = readJson(join(orders, 'en.json'))
    assert.deepEqual(order.map(item => item.text), ['Stop', 'Turn', 'Start', 'Rinse'])
    const start = order.find(item => item.text === 'Start')
    assert.deepEqual(start.uses.map(use => use.key), ['develop', 'expose'])
    assert.ok(!order.some(item => item.text === 'Ready'))
    const cueRows = JSON.parse(cues().stdout)
    for (const item of order) {
      for (const use of item.uses) assert.ok(cueRows.some(row =>
        row.key === use.key && row.script === use.script && row.source === use.source && row.line === use.line))
    }
  })

  test('法语独立成单，已录的 Rincer/Retourner 不再出现', () => {
    const r = booth('fr')
    assert.equal(r.status, 0, r.stderr)
    const order = readJson(join(orders, 'fr.json'))
    const texts = order.map(item => item.text)
    assert.ok(!texts.includes('Rincer'))
    assert.ok(!texts.includes('Retourner'))
    assert.deepEqual(texts, ['Arrêter', 'Développer', 'Prêt', 'Commencer'])
  })

  test('改台词或登记已录后不用重建，下次开单即生效', () => {
    const voicePath = join(voices, 'en.json')
    const backup = readFileSync(voicePath, 'utf8')
    try {
      const voice = JSON.parse(backup)
      voice.recorded.push('Rinse')
      writeFileSync(voicePath, JSON.stringify(voice, null, 2))
      const r = booth('en')
      assert.equal(r.status, 0, r.stderr)
      assert.deepEqual(readJson(join(orders, 'en.json')).map(i => i.text), ['Stop', 'Turn', 'Start'])
    } finally {
      writeFileSync(voicePath, backup)
      booth('en')
    }
  })

  test('缺在用提示台词时失败且保留旧单，不影响另一语种', () => {
    const enPath = join(voices, 'en.json')
    const backup = readFileSync(enPath, 'utf8')
    booth('en')
    const oldOrder = readFileSync(join(orders, 'en.json'), 'utf8')
    const frBefore = readFileSync(join(orders, 'fr.json'), 'utf8')
    try {
      const voice = JSON.parse(backup)
      delete voice.lines.turn
      writeFileSync(enPath, JSON.stringify(voice))
      const r = booth('en')
      assert.notEqual(r.status, 0)
      assert.equal(readFileSync(join(orders, 'en.json'), 'utf8'), oldOrder)
      assert.equal(booth('fr').status, 0)
      assert.equal(readFileSync(join(orders, 'fr.json'), 'utf8'), frBefore)
    } finally {
      writeFileSync(enPath, backup)
    }
  })
})

describe('上线脚本缺失或被改动时查提示和开单都失败', () => {
  const asset = () => join(dist, 'assets', scripts().find(name => name.startsWith('rinse-')))

  test('改动一个字节后 cues 和 booth 非零退出，补回原件即可恢复', () => {
    const file = asset()
    const backup = readFileSync(file)
    try {
      writeFileSync(file, backup + ' ')
      assert.notEqual(cues().status, 0)
      assert.notEqual(booth('en').status, 0)
    } finally {
      writeFileSync(file, backup)
    }
    assert.equal(cues().status, 0)
    assert.equal(booth('en').status, 0)
  })

  test('少一个脚本时非零退出且不重写旧单', () => {
    const file = asset()
    const hold = join(root, 'rinse-hold.js')
    const oldOrder = readFileSync(join(orders, 'en.json'), 'utf8')
    try {
      cpSync(file, hold)
      rmSync(file)
      assert.notEqual(cues().status, 0)
      assert.notEqual(booth('en').status, 0)
      assert.equal(readFileSync(join(orders, 'en.json'), 'utf8'), oldOrder)
    } finally {
      cpSync(hold, file)
      rmSync(hold)
    }
    assert.equal(cues().status, 0)
  })

  test('dist 不存在时非零退出', () => {
    const hold = join(root, 'dist-hold')
    try {
      cpSync(dist, hold, {recursive: true})
      rmSync(dist, {recursive: true, force: true})
      assert.notEqual(cues().status, 0)
      assert.notEqual(booth('en').status, 0)
    } finally {
      rmSync(dist, {recursive: true, force: true})
      cpSync(hold, dist, {recursive: true})
      rmSync(hold, {recursive: true, force: true})
    }
  })
})

test('构建在自带样例上快速完成', () => {
  rmSync(dist, {recursive: true, force: true})
  rmSync(studio, {recursive: true, force: true})
  const start = Date.now()
  build()
  assert.ok(Date.now() - start < 3000, 'build should finish within 3s')
})
