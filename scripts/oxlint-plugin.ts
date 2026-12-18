/** Oxlint rules for the coding standards no built-in rule covers. */
import { dirname, join, relative, sep } from 'node:path'
import type {
  Node,
  TypeAnnotation,
  Initializer,
  Declarator,
  Expression,
  Call,
  RuleContext,
  FileRuleContext,
  ModuleReference,
  JsxExpression,
  JsxAttribute,
  JsxOpeningElement,
  DeclaratorVisitor,
  TypeLiteralVisitor,
  CallVisitor,
  SearchSchemaVisitor,
  ModuleReferenceVisitor,
  JsxOpeningElementVisitor
} from './oxlint-ast.ts'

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

const nonStringSchemas = new Set(['bigint', 'boolean', 'date', 'int', 'int32', 'number', 'uint32'])

/** Whether the call makes a Zod schema that accepts no string: `z.literal` of another value, `z.number()` and the like. */
const isNonStringSchema = ({ callee, arguments: [first] }: Call): boolean => {
  if (callee.object?.name !== 'z') return false
  const name = callee.property?.name ?? ''
  return name === 'literal' ? first?.type === 'Literal' && typeof first.value !== 'string' : nonStringSchemas.has(name)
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
    'string-search-param': {
      create: (context: RuleContext): SearchSchemaVisitor => {
        const declared = new Map<string, Node>()
        const schemas: Expression[] = []
        const calls: Call[] = []
        return {
          VariableDeclarator: ({ id, init }) => {
            if (id.name && init) declared.set(id.name, init)
          },
          Property: ({ key, value }) => {
            if (key?.name === 'validateSearch' && value) schemas.push(value)
          },
          CallExpression: node => {
            if (isNonStringSchema(node)) calls.push(node)
          },
          // A schema is often declared before the route that passes it to validateSearch by name.
          'Program:exit': () => {
            const ranges = schemas.flatMap(schema => {
              const node = schema.type === 'Identifier' ? declared.get(schema.name ?? '') : schema
              return node ? [node.range] : []
            })
            for (const node of calls)
              if (ranges.some(([start, end]) => start <= node.range[0] && node.range[1] <= end))
                context.report({
                  node,
                  message:
                    "src/router.tsx parses every search param as a string, so a schema in validateSearch must accept one, such as z.literal('true') for a flag."
                })
          }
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
