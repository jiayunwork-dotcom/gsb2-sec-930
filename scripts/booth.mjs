import {mkdirSync, readFileSync, renameSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {list} from './list.mjs'

const language = process.argv[2]
if (!['en', 'fr'].includes(language)) throw Error('Choose en or fr')

// 先把清单和台词全部读全、校验完，任何一项不过就直接抛错非零退出，
// 不动任何旧工单。
const uses = list()
const voicePath = `voices/${language}.json`
const voice = JSON.parse(readFileSync(voicePath, 'utf8'))
const {lines, recorded} = voice
if (!lines || typeof lines !== 'object' || Array.isArray(lines)) {
  throw Error(`${voicePath} 缺少 lines 对象`)
}
if (!Array.isArray(recorded)) throw Error(`${voicePath} 缺少 recorded 数组`)

// 该语种只要有一个在用提示缺台词就失败，不给残缺工单。
for (const use of uses) {
  if (typeof lines[use.key] !== 'string') throw Error(`No translation: ${use.key}`)
}

// 原文完全相同的只录一次：按 text 归并，uses 列全每一处使用。
const orders = []
const byText = new Map()
for (const use of uses) {
  const text = lines[use.key]
  if (recorded.includes(text)) continue
  let order = byText.get(text)
  if (!order) {
    order = {text, uses: []}
    byText.set(text, order)
    orders.push(order)
  }
  order.uses.push(use)
}

// 原子落盘：先写临时文件再改名，失败时旧单保持原样。只动当前语种的工单。
mkdirSync('orders', {recursive: true})
const target = join('orders', `${language}.json`)
const tmp = `${target}.tmp-${process.pid}`
writeFileSync(tmp, JSON.stringify(orders, null, 2) + '\n')
renameSync(tmp, target)
console.log(orders.length)
