import Film from './film.js?worker'
import Paper from './paper.js?worker'

const labels = {ready: '就绪', develop: '显影', expose: '相纸入盘', turn: '翻动', done: '到时', wash: '流水冲洗'}
function show(target, {cue, seconds}) {
  target.textContent = `${labels[cue.slice(2, -2)]} · ${seconds}s`
}
function dial(name, clock, seconds) {
  const screen = document.getElementById(name + 'Time')
  show(screen, {cue: '[[ready]]', seconds})
  clock.onmessage = event => show(screen, event.data)
  document.getElementById(name).onclick = () => clock.postMessage(seconds)
}
dial('film', new Film(), 180)
dial('paper', new Paper(), 60)
document.getElementById('wash').onclick = async () => {
  const {rinse} = await import('./rinse.js')
  show(document.getElementById('hint'), rinse())
}
