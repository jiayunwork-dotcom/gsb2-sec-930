import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {list} from './list.mjs'

const language = process.argv[2]
if (!['en', 'fr'].includes(language)) throw Error('Choose en or fr')
const {lines, recorded} = JSON.parse(readFileSync(`voices/${language}.json`, 'utf8'))
const orders = []
for (const use of list()) {
  const text = lines[use.key]
  if (!text) throw Error(`No translation: ${use.key}`)
  if (!recorded.includes(text)) orders.push({text, uses: [use]})
}
mkdirSync('orders', {recursive: true})
writeFileSync(`orders/${language}.json`, JSON.stringify(orders, null, 2) + '\n')
console.log(orders.length)
