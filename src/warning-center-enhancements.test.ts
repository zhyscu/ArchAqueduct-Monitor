import { describe, expect, test } from 'vitest'
import { setTextContentIfChanged } from './warning-center-enhancements'

class TextTarget {
  private value: string | null
  writes = 0

  constructor(value: string | null) {
    this.value = value
  }

  get textContent(): string | null {
    return this.value
  }

  set textContent(value: string | null) {
    this.writes += 1
    this.value = value
  }
}

describe('warning center DOM synchronization', () => {
  test('does not rewrite unchanged text content', () => {
    const target = new TextTarget('3')

    expect(setTextContentIfChanged(target, '3')).toBe(false)
    expect(target.textContent).toBe('3')
    expect(target.writes).toBe(0)
  })

  test('writes changed text content exactly once', () => {
    const target = new TextTarget('3')

    expect(setTextContentIfChanged(target, '2')).toBe(true)
    expect(target.textContent).toBe('2')
    expect(target.writes).toBe(1)
  })
})
