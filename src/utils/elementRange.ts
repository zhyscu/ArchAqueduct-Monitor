/**
 * Converts a construction-stage element expression such as `1,3,8-12` into
 * validated, ascending FEM element IDs. Duplicate selections are rejected so
 * a stage has an unambiguous activation set.
 */
export function parseElementExpression(expression: string, validIds: ReadonlySet<number>): number[] {
  const tokens = expression.split(',').map(token => token.trim())

  if (!expression.trim() || tokens.some(token => !token)) {
    throw new Error('请输入激活单元编号')
  }

  const values = new Set<number>()

  for (const token of tokens) {
    const range = token.match(/^(\d+)\s*-\s*(\d+)$/)
    const single = /^\d+$/.test(token)

    if (!range && !single) {
      throw new Error(`无法识别激活单元表达式：${token}`)
    }

    const start = Number(range?.[1] ?? token)
    const end = Number(range?.[2] ?? token)

    if (start > end) {
      throw new Error('区间起始编号不能大于结束编号')
    }

    for (let id = start; id <= end; id += 1) {
      if (!validIds.has(id)) {
        throw new Error(`单元编号 ${id} 不存在于当前有限元模型`)
      }
      if (values.has(id)) {
        throw new Error(`激活单元编号重复：${id}`)
      }
      values.add(id)
    }
  }

  return [...values].sort((a, b) => a - b)
}
