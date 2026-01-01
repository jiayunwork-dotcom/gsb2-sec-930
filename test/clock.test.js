import {test} from 'node:test'
import assert from 'node:assert/strict'
import {tick} from '../src/clock.js'
import {rinse, soak} from '../src/rinse.js'

test('每十五秒翻动，到零优先报时，延迟唤醒不报负数', () => {
  assert.deepEqual(tick(15, 'film'), {cue: '[[turn]]', seconds: 15})
  assert.equal(tick(14, 'paper').cue, 'paper')
  assert.deepEqual(tick(-1, 'film'), {cue: '[[done]]', seconds: 0})
  assert.equal(tick(0, 'film').cue, '[[done]]')
})
test('流水冲洗和浸泡时长', () => {
  assert.equal(rinse().seconds, 120)
  assert.equal(soak().seconds, 30)
})
