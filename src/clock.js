export function tick(seconds, phase) {
  if (seconds <= 0) return {cue: '[[done]]', seconds: 0}
  if (seconds % 15 === 0) return {cue: '[[turn]]', seconds}
  return {cue: phase, seconds}
}

export function timer(phase) {
  let interval
  return ({data}) => {
    clearInterval(interval)
    const end = Date.now() + data * 1000
    self.postMessage({cue: phase, seconds: data})
    interval = setInterval(() => {
      const seconds = Math.ceil((end - Date.now()) / 1000)
      self.postMessage(tick(seconds, phase))
      if (seconds <= 0) clearInterval(interval)
    }, 1000)
  }
}
