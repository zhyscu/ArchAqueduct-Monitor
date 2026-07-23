import { describe, expect, it } from 'vitest'
import { parseElementExpression } from './elementRange'

describe('parseElementExpression', () => {
  const validIds = new Set([1, 2, 3, 8, 9, 10, 11, 12])

  it('expands comma-separated IDs and inclusive ranges in ascending order', () => {
    expect(parseElementExpression('3, 1-2, 8-10', validIds)).toEqual([1, 2, 3, 8, 9, 10])
  })

  it('rejects malformed tokens', () => {
    expect(() => parseElementExpression('1, 2--3', validIds)).toThrow('无法识别激活单元表达式：2--3')
  })

  it('rejects descending ranges', () => {
    expect(() => parseElementExpression('8-3', validIds)).toThrow('区间起始编号不能大于结束编号')
  })

  it('rejects duplicate IDs after range normalization', () => {
    expect(() => parseElementExpression('1, 1-3', validIds)).toThrow('激活单元编号重复：1')
  })

  it('rejects IDs that do not belong to the selected FEM model', () => {
    expect(() => parseElementExpression('1, 99', validIds)).toThrow('单元编号 99 不存在于当前有限元模型')
  })
})
