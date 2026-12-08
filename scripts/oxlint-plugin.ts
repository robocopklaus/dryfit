/** Oxlint rules for the coding standards no built-in rule covers. */

interface TypeAnnotation {
  typeAnnotation: { type: string }
}

interface Declarator {
  id: { type: string; name?: string; typeAnnotation?: TypeAnnotation | null }
  init?: { type: string; returnType?: TypeAnnotation | null } | null
}

interface Node {
  type: string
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

interface CallVisitor {
  CallExpression: (node: Call) => void
}

interface JsxOpeningElementVisitor {
  JSXOpeningElement: (node: JsxOpeningElement) => void
}

const isBoolean = (annotation: TypeAnnotation | null | undefined): boolean =>
  annotation?.typeAnnotation.type === 'TSBooleanKeyword'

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

const hasBooleanPrefix = (name: string): boolean => /^(?:is|has|should|can|will|did)[A-Z]/.test(name)

export default {
  meta: { name: 'dryfit' },
  rules: {
    'boolean-prefix': {
      create: (context: RuleContext): DeclaratorVisitor => ({
        VariableDeclarator: ({ id, init }) => {
          const isBooleanFunction = init?.type.endsWith('FunctionExpression') && isBoolean(init.returnType)
          if (id.name && (isBoolean(id.typeAnnotation) || isBooleanFunction) && !hasBooleanPrefix(id.name))
            context.report({
              node: id,
              message: `Boolean '${id.name}' must start with is, has, should, can, will or did (CODING_STANDARDS.md).`
            })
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
    'custom-issue-from-criteria': {
      create: (context: RuleContext): CallVisitor => ({
        CallExpression: node => {
          if (isCustomIssue(node))
            context.report({
              node,
              message:
                "Report a custom issue only through checkCriteria in src/domain/room.ts; a shape issue keeps Zod's own code (CODING_STANDARDS.md, Validation)."
            })
        }
      })
    }
  }
}
