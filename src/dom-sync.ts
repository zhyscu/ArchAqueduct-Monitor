export interface TextContentTarget {
  textContent: string | null
}

export function setTextContentIfChanged(
  target: TextContentTarget | null | undefined,
  value: string,
): boolean {
  if (!target || target.textContent === value) return false
  target.textContent = value
  return true
}
