/** Oxlint rules for the coding standards no built-in rule covers. */
import { dirname, join, relative, sep } from 'node:path'

interface Node {
  type: string
}

interface TypeAnnotation {
  typeAnnotation: Node
}

/**
 * An initializer: a function carries its return type, a unary, binary or logical expression its operator, and a logical
 * expression its two sides.
 */
interface Initializer extends Node {
  returnType?: TypeAnnotation | null
  operator?: string
  left?: Initializer
  right?: Initializer
  /** An array expression's elements, null for a hole. */
  elements?: (Initializer | null)[]
}

/** A declared name, with its type annotation where it has one, or an array pattern of them, null for a hole. */
interface DeclaredId extends Node {
  name?: string
  typeAnnotation?: TypeAnnotation | null
  elements?: (DeclaredId | null)[]
}

interface Declarator {
  id: DeclaredId
  init?: Initializer | null
}

/** A literal carries a value, an object expression its properties. */
interface Expression extends Node {
  value?: unknown
  properties?: Property[]
}

interface Identifier {
  name?: string
}

/** A property or a spread element, which has neither key nor value. */
interface Property extends Node {
  key?: Identifier
  value?: Expression
}

/** A member expression names its property. */
interface Callee extends Node {
  property?: Identifier
}

interface Call extends Node {
  callee: Callee
  arguments: Expression[]
}

interface Report {
  node: Node
  message: string
}

interface RuleContext {
  report: (report: Report) => void
}

/** A rule's context also names the file it lints, by its absolute path. */
interface FileRuleContext extends RuleContext {
  filename: string
}

/**
 * An import or export declaration, or a dynamic `import()`, which names a module by a literal as its source, by any
 * other expression, or, for an export of local names, not at all.
 */
interface ModuleReference extends Node {
  source?: Expression | null
}

/**
 * An expression in a JSX attribute: an element names its tag on its opening element, and an arrow function, such as
 * `render={props => <Link {...props} />}`, carries the element it returns as its body.
 */
interface JsxExpression extends Node {
  openingElement?: JsxOpeningElement
  body?: JsxExpression
}

/** An attribute's value; an expression container holds the expression between its braces. */
interface JsxAttributeValue extends Node {
  expression?: JsxExpression
}

/** An attribute, or a spread of attributes, which has no name. */
interface JsxAttribute extends Node {
  name?: Identifier
  value?: JsxAttributeValue | null
}

interface JsxOpeningElement extends Node {
  name: Identifier
  attributes: JsxAttribute[]
}

interface DeclaratorVisitor {
  VariableDeclarator: (node: Declarator) => void
}

interface TypeLiteralVisitor {
  TSTypeLiteral: (node: Node) => void
}

interface CallVisitor {
  CallExpression: (node: Call) => void
}

interface ModuleReferenceVisitor {
  ImportDeclaration: (node: ModuleReference) => void
  ImportExpression: (node: ModuleReference) => void
  ExportNamedDeclaration: (node: ModuleReference) => void
  ExportAllDeclaration: (node: ModuleReference) => void
}

interface JsxOpeningElementVisitor {
  JSXOpeningElement: (node: JsxOpeningElement) => void
}

const isBoolean = (annotation: TypeAnnotation | null | undefined): boolean =>
  annotation?.typeAnnotation.type === 'TSBooleanKeyword'

const comparisons = new Set(['===', '!==', '==', '!=', '<', '>', '<=', '>=', 'in', 'instanceof'])

/**
 * Whether an initializer is a boolean without type information: a comparison, a negation, or a logical expression
 * between two such booleans.
 */
const isEvidentlyBoolean = (node: Initializer | null | undefined): boolean => {
  if (node?.type === 'LogicalExpression') return isEvidentlyBoolean(node.left) && isEvidentlyBoolean(node.right)
  if (node?.type === 'UnaryExpression') return node.operator === '!'
  return node?.type === 'BinaryExpression' && comparisons.has(node.operator ?? '')
}

/**
 * Whether the call raises a custom issue: `.refine(…)`, `z.custom(predicate)`, `.addIssue('key')`, or `.addIssue({…})`
 * with the code `custom` or, unless it spreads an issue that brings its own, with no code, which Zod reads as custom.
 */
const isCustomIssue = ({ callee, arguments: [first] }: Call): boolean => {
  const name = callee.type === 'MemberExpression' ? callee.property?.name : undefined
  if (name === 'refine' || (name === 'custom' && first)) return true
  if (name !== 'addIssue' || !first) return false
  if (typeof first.value === 'string') return true
  if (first.type !== 'ObjectExpression') return false
  const code = first.properties?.find(({ key }) => key?.name === 'code')
  return code ? code.value?.value === 'custom' : !first.properties?.some(({ type }) => type === 'SpreadElement')
}

/** The tag of the element an attribute's expression gives, directly or as what an arrow function returns. */
const renderedTag = (expression: JsxExpression | undefined): string | undefined =>
  expression?.openingElement?.name.name ?? (expression?.body && renderedTag(expression.body))

/** The `render` attribute of a shadcn `Button` that renders a link, which Base UI then marks as a button. */
const renderOfButtonAsLink = ({ name, attributes }: JsxOpeningElement): JsxAttribute | undefined =>
  name.name === 'Button'
    ? attributes.find(
        ({ name: attribute, value }) =>
          attribute?.name === 'render' && ['Link', 'a'].includes(renderedTag(value?.expression) ?? '')
      )
    : undefined

/**
 * The directory that holds the deepest file or folder named with a leading `-` on the imported path, which only code
 * in that directory or below it may import; undefined for a package or a path without such a name. `@/` stands for
 * the `src/` directory the importing file lies in.
 */
const importableWithin = (specifier: string, filename: string): string | undefined => {
  const src = filename.lastIndexOf(`${sep}src${sep}`)
  const path = specifier.startsWith('@/')
    ? src >= 0 && join(filename.slice(0, src), 'src', specifier.slice(2))
    : specifier.startsWith('.') && join(dirname(filename), specifier)
  const segments = path ? path.split(sep) : []
  const index = segments.findLastIndex(segment => segment.startsWith('-'))
  return index > 0 ? segments.slice(0, index).join(sep) : undefined
}

/** Reports a reference to a `-` file from outside the directory that holds it. */
const checkColocated =
  (context: FileRuleContext) =>
  ({ source }: ModuleReference): void => {
    const specifier = source?.value
    const scope = typeof specifier === 'string' ? importableWithin(specifier, context.filename) : undefined
    if (source && scope && relative(scope, context.filename).startsWith(`..${sep}`))
      context.report({
        node: source,
        message:
          'A file whose name starts with - serves only its own directory: move it up to where all its users meet (CODING_STANDARDS.md, Colocation).'
      })
  }

const hasBooleanPrefix = (name: string): boolean => /^(?:is|has|should|can|will|did)[A-Z]/.test(name)

export default {
  meta: { name: 'dryfit' },
  rules: {
    'boolean-prefix': {
      create: (context: RuleContext): DeclaratorVisitor => ({
        VariableDeclarator: ({ id, init }) => {
          // An array pattern taken from an array written out pairs each name with its element, unless a spread
          // shifts them.
          const isPairing =
            id.type === 'ArrayPattern' &&
            init?.type === 'ArrayExpression' &&
            !init.elements?.some(element => element?.type === 'SpreadElement')
          const declarators: Declarator[] = isPairing
            ? (id.elements ?? []).flatMap((element, i) => (element ? [{ id: element, init: init.elements?.[i] }] : []))
            : [{ id, init }]
          for (const { id: declared, init: value } of declarators) {
            const isBooleanFunction = value?.type.endsWith('FunctionExpression') && isBoolean(value.returnType)
            const isBooleanValue = isBoolean(declared.typeAnnotation) || isBooleanFunction || isEvidentlyBoolean(value)
            if (declared.name && isBooleanValue && !hasBooleanPrefix(declared.name))
              context.report({
                node: declared,
                message: `Boolean '${declared.name}' must start with is, has, should, can, will or did (CODING_STANDARDS.md).`
              })
          }
        }
      })
    },
    'link-styled-as-button': {
      create: (context: RuleContext): JsxOpeningElementVisitor => ({
        JSXOpeningElement: node => {
          const render = renderOfButtonAsLink(node)
          if (render)
            context.report({
              node: render,
              message:
                'A Button rendering a link gives it role="button", so it reads as a button: style the Link with buttonVariants instead.'
            })
        }
      })
    },
    'named-object-type': {
      create: (context: RuleContext): TypeLiteralVisitor => ({
        TSTypeLiteral: node => {
          context.report({
            node,
            message:
              'Give every object shape a name: declare an interface and reference it, also in a generic argument or another shape (CODING_STANDARDS.md).'
          })
        }
      })
    },
    'colocated-import': {
      create: (context: FileRuleContext): ModuleReferenceVisitor => {
        const check = checkColocated(context)
        return {
          ImportDeclaration: check,
          ImportExpression: check,
          ExportNamedDeclaration: check,
          ExportAllDeclaration: check
        }
      }
    },
    'custom-issue-from-criteria': {
      create: (context: RuleContext): CallVisitor => ({
        CallExpression: node => {
          if (isCustomIssue(node))
            context.report({
              node,
              message:
                "Report a custom issue only through checkCriteria in src/domain/room.ts or the checks of a Home and its Storeys in src/domain/home.ts and src/domain/storey.ts; a shape issue keeps Zod's own code (CODING_STANDARDS.md, Validation)."
            })
        }
      })
    }
  }
}
