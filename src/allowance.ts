import { monthlyAllowance } from './offers.ts'
export const period = (now: number) => {
  const date = new Date(now)
  return new Date(date.getFullYear(), date.getMonth() + 1, 1).getTime()
}
export type Usage = { reset: number; used: number; repeats: Record<string, number> }
export function currentUsage(previous: Usage | undefined, now: number): Usage {
  const reset = period(now)
  const repeats = Object.fromEntries(
    Object.entries(previous?.repeats ?? {}).filter(([, end]) => end > now),
  )
  return { reset, used: previous?.reset === reset ? previous.used : 0, repeats }
}
export function decision(state: Usage, id: string) {
  if (Object.hasOwn(state.repeats, id)) return 'repeat'
  return state.used < monthlyAllowance ? 'free' : 'checkout'
}
export function spend(state: Usage, id: string, now: number) {
  if (decision(state, id) !== 'free') throw Error('Invalid allowance')
  return { ...state, used: state.used + 1, repeats: { ...state.repeats, [id]: now + 86400000 } }
}
