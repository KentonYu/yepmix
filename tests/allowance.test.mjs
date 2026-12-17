import { currentUsage, decision, spend } from '../src/allowance.ts'
import { toolSlugs, toolFor } from '../src/offers.ts'
import assert from 'node:assert/strict'
import test from 'node:test'

test('all tools have distinct billing identities', () => {
  assert.equal(new Set(Object.values(toolSlugs)).size, Object.keys(toolSlugs).length)
  for (const [id, slug] of Object.entries(toolSlugs)) assert.equal(toolFor(slug), id)
})
test('third new batch exhausts credits, repeats expire after exactly 24 hours', () => {
  const now = new Date(2026, 1, 9, 8).getTime()
  let state = currentUsage(undefined, now)
  for (const id of ['a', 'b', 'c']) state = spend(state, id, now)
  assert.equal(decision(state, 'd'), 'checkout')
  assert.throws(() => spend(state, 'a', now))
  assert.equal(decision(currentUsage(state, now + 86399999), 'a'), 'repeat')
  assert.equal(decision(currentUsage(state, now + 86400000), 'a'), 'checkout')
})
test('allowance resets at local midnight on first of month and keeps valid repeats', () => {
  const start = new Date(2026, 11, 31, 23, 59).getTime()
  const state = spend(currentUsage(undefined, start), 'a', start)
  assert.equal(state.reset, new Date(2027, 0, 1).getTime())
  assert.equal(currentUsage(state, state.reset - 1).used, 1)
  const next = currentUsage(state, state.reset)
  assert.equal(next.used, 0)
  assert.equal(decision(next, 'a'), 'repeat')
  assert.equal(decision(next, 'b'), 'free')
})
