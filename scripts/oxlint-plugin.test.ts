/** Lints probe lines against .oxlintrc.json, so each rule of `oxlint-plugin.ts` reports what CODING_STANDARDS.md asks. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { reportedLines } from './lint-probe.ts'

const linkAsButtonRule = 'dryfit(link-styled-as-button)'
const buttonLines = [
  'void (<Button render={<Link to="/" />} />)',
  'void (<Button render={<a href="/" />} />)',
  'void (<Button render={props => <Link {...props} to="/" />} />)',
  'void (<Button {...props} render={<span />} />)',
  'void (<Button render={<span />} />)',
  'void (<BreadcrumbLink render={<Link to="/" />} />)',
  'void (<Link to="/" className={buttonVariants()} />)'
]

test('a link styled as a button is a Link with buttonVariants, not a Button rendering a link', () => {
  assert.deepEqual(reportedLines('src/components/probe.tsx', linkAsButtonRule, buttonLines), buttonLines.slice(0, 3))
  // shadcn's own components may render a link through a Button.
  assert.deepEqual(reportedLines('src/components/ui/probe.tsx', linkAsButtonRule, buttonLines), [])
})

const booleanPrefixRule = 'dryfit(boolean-prefix)'
const booleanLines = [
  'const typed: boolean = f()',
  'const returned = (): boolean => f()',
  "const compared = path.at(-2) === 'rooms'",
  'const contained = key in record',
  'const negated = !f()',
  "const mayHoldStair = path.at(-2) === 'fixtures' || path.at(-2) === 'rooms'",
  'const nested = a < b && (!c || d instanceof E)',
  'const wrapped = (a === b)',
  "const isCompared = path.at(-2) === 'rooms'",
  'const { held } = { held: a === b }',
  'const sum = a + b',
  'const opposite = -a',
  'const fallback = a === b || c',
  'const defaulted = a ?? b === c'
]

test('a name for a boolean, annotated or evident from its value, starts with a boolean prefix', () => {
  assert.deepEqual(reportedLines('src/lib/probe.ts', booleanPrefixRule, booleanLines), booleanLines.slice(0, 8))
})

const destructuredBooleanLines = [
  'const [wasIn, isOut] = [a >= 0, b < 0]',
  'const [, held] = [x, !y]',
  'const [isFirst, isSecond] = [a < b, !c]',
  'const [first, second] = [a + b, c]',
  'const [kept] = flags',
  'const [x, shifted] = [...xs, a < b]'
]

test('a name taken from an array of booleans written out starts with a boolean prefix', () => {
  assert.deepEqual(
    reportedLines('src/lib/probe.ts', booleanPrefixRule, destructuredBooleanLines),
    destructuredBooleanLines.slice(0, 2)
  )
})

const stateBooleanLines = [
  'const shown = false',
  'const [open, setOpen] = useState(false)',
  'const [openMobile, setOpenMobile] = React.useState(true)',
  'const isHidden = true',
  'const [isExpanded, setExpanded] = useState(false)',
  'const [count, setCount] = useState(0)',
  'const [visible, setVisible] = useState(defaultVisible)'
]

test('a boolean literal, also as the state useState starts from, is named with a boolean prefix', () => {
  // The setter keeps the `set` its hook gives it.
  assert.deepEqual(
    reportedLines('src/components/ui/probe.tsx', booleanPrefixRule, stateBooleanLines),
    stateBooleanLines.slice(0, 3)
  )
})

const booleanPropertyRule = 'dryfit(boolean-property-prefix)'
const propertyLines = [
  'interface Props { vertical?: boolean }',
  'interface Props { readonly openMobile: boolean }',
  'interface Props { isVertical?: boolean }',
  'interface Props { label: string }',
  'interface Props { onOpenChange: (open: boolean) => void }'
]

test('a boolean property of an interface starts with a boolean prefix, outside the props shadcn components keep', () => {
  assert.deepEqual(
    reportedLines('src/components/probe.tsx', booleanPropertyRule, propertyLines),
    propertyLines.slice(0, 2)
  )
  // Generated components keep the names of the props their primitives take, such as `defaultOpen`.
  assert.deepEqual(reportedLines('src/components/ui/probe.tsx', booleanPropertyRule, propertyLines), [])
})

const namedObjectTypeRule = 'dryfit(named-object-type)'
const objectTypeLines = [
  'const annotated: { width: number } = f()',
  'const column = customType<{ data: Uint8Array }>(f())',
  'const toRow = (row: Omit<Row, "model"> & { hasModel: boolean }): Row => row',
  'interface Nested { span: { line: number } }',
  'interface Named { span: Span }',
  'const record: Record<string, Span> = f()',
  'const mapped: Readonly<Span> = f()'
]

test('every object shape has a name, also inside a generic argument or another shape', () => {
  assert.deepEqual(reportedLines('src/lib/probe.ts', namedObjectTypeRule, objectTypeLines), objectTypeLines.slice(0, 4))
})

const colocatedRule = 'dryfit(colocated-import)'
const colocatedLines = [
  "import './-same-level.tsx'",
  "import '../-level-above.tsx'",
  "import './-folder/file.tsx'",
  "import '@/routes/a/-level-above.tsx'",
  "import './c/-level-below.tsx'",
  "import './c/-folder/file.tsx'",
  "import '../../d/-elsewhere.tsx'",
  "import '@/routes/d/-elsewhere.tsx'",
  "export * from './c/-level-below.tsx'",
  "export { x } from '../../d/-elsewhere.tsx'",
  "void import('./c/-level-below.tsx')",
  "export * from './-same-level.tsx'",
  "void import('../-level-above.tsx')",
  "import '@/components/link-list.tsx'",
  "import 'react'"
]

test('a file whose name starts with - is imported only from its own directory or below it', () => {
  assert.deepEqual(
    reportedLines('src/routes/a/b/probe.tsx', colocatedRule, colocatedLines),
    colocatedLines.slice(4, 11)
  )
})

const customIssueRule = 'dryfit(custom-issue-from-criteria)'
const customIssueLines = [
  "context.addIssue('someKey')",
  "context.addIssue({ code: 'custom', path: [], message: 'someKey' })",
  "context.addIssue({ path: [], message: 'someKey' })",
  'schema.refine(isValid)',
  'z.custom(isValid)',
  'context.addIssue({ ...issue })',
  "context.addIssue({ code: 'too_small', origin: 'number', minimum: 0, input: -1 })",
  'z.custom()'
]

/** The lines of `customIssueLines` that raise a custom issue in a file at `path`. */
const customIssuesAt = (path: string): string[] => reportedLines(path, customIssueRule, customIssueLines)

test('the domain layer raises a custom issue only where it checks the criteria of a Room, a Storey or a Home', () => {
  assert.deepEqual(customIssuesAt('src/domain/probe.ts'), customIssueLines.slice(0, 5))
  for (const path of ['src/domain/room.ts', 'src/domain/storey.ts', 'src/domain/home.ts'])
    assert.deepEqual(customIssuesAt(path), [])
  assert.deepEqual(customIssuesAt('src/lib/probe.ts'), [])
})

const stringSearchParamRule = 'dryfit(string-search-param)'
const searchParamLines = [
  'const flag = z.literal(true).optional()',
  'const base = z.object({ on: z.boolean() })',
  'const count = z.number()',
  'const searchSchema = base.extend({',
  '  flag,',
  '  count: z.string(),',
  '  page: z.number(),',
  '  whole: z.int().catch(undefined),',
  '  back: z.literal(-1),',
  "  view: z.literal('plan').optional(),",
  '  coerced: z.coerce.number()',
  '})',
  'const otherSchema = z.object({ on: z.boolean() })',
  "export const Route = createFileRoute('/probe')({ validateSearch: searchSchema })",
  'const inline = { validateSearch: z.object({ page: z.int() }) }'
]

test('a schema in validateSearch, and each schema it names, accepts a string, as src/router.tsx parses every search param as one', () => {
  assert.deepEqual(
    reportedLines('src/routes/probe.tsx', stringSearchParamRule, searchParamLines),
    [0, 1, 6, 7, 8, 14].map(i => searchParamLines[i])
  )
})
