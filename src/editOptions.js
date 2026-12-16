export const numberTests = [
  'Number equals',
  'Number differs',
  'Greater than',
  'Less than',
  'At least',
  'At most',
]
export const dateTests = ['Before', 'After', 'Before relative', 'After relative']
export const listTests = ['Contains any', 'Contains none', 'In list', 'Not in list']
export const noValue = ['Is empty', 'Is not empty', 'Invalid email']
export const tests = [
  'Contains',
  'Does not contain',
  'Equals',
  'Not equal',
  'Starts with',
  'Ends with',
  ...listTests,
  ...noValue,
  'Regular expression',
  ...numberTests,
  ...dateTests,
]
export const units = ['Hours', 'Days', 'Months', 'Years']
export const math = ['Add', 'Subtract', 'Multiply', 'Divide']
export const casing = ['Uppercase', 'Lowercase', 'Title case', 'Capitalize first', 'Reverse case']
export const actions = [
  'Set value',
  'Math operation',
  'Truncate',
  'Add prefix',
  'Add suffix',
  'Remove symbols',
  'Clean spaces',
  'Change case',
  'HTML to text',
  'Clear value',
]
export const condition = (col) => ({ col, test: 'Contains', value: '', fold: true })
export const group = (col) => ({ mode: 'AND', rules: [condition(col)] })
export const newFilter = (col) => ({ mode: 'AND', groups: [group(col)] })
export const isTableEdit = (step) =>
  step.textPlan === true ||
  step.op === 'Convert values' ||
  step.op === 'Bulk edit' ||
  (step.op === 'Find and replace' && !!step.columns) ||
  (step.op === 'Filter' && !!step.scope)
export const usesPattern = (scope, step) =>
  step?.regex ||
  scope?.filter?.groups?.some((g) => g.rules.some((r) => r.test === 'Regular expression'))
