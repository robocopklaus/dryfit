/** Oxlint rules for the coding standards no built-in rule covers. */
import { dirname, join, relative, sep } from 'node:path'
import { definePlugin, type Context, type ESTree, type Visitor } from '@oxlint/plugins'

const isBoolean = (annotation: ESTree.TSTypeAnnotation | null | undefined): boolean =>
  annotation?.typeAnnotation.type === 'TSBooleanKeyword'

const comparisons = new Set(['===', '!==', '==', '!=', '<', '>', '<=', '>=', 'in', 'instanceof'])

/**
 * Whether an initializer is a boolean without type information: `true` or `false`, a comparison, a negation, or a
 * logical expression between two such booleans.
 */
const isEvidentlyBoolean = (node: ESTree.Argument | null | undefined): boolean => {
  if (node?.type === 'Literal') return typeof node.value === 'boolean'
  if (node?.type === 'LogicalExpression') return isEvidentlyBoolean(node.left) && isEvidentlyBoolean(node.right)
  if (node?.type === 'UnaryExpression') return node.operator === '!'
  return node?.type === 'BinaryExpression' && comparisons.has(node.operator)
}

/** The name of the property a member expression reads, such as `refine` in `a.refine`. */
const propertyName = (node: ESTree.Expression): string | undefined =>
  node.type === 'MemberExpression' && node.property.type === 'Identifier' ? node.property.name : undefined

/**
 * Whether the call raises a custom issue: `.refine(…)`, `z.custom(predicate)`, `.addIssue('key')`, or `.addIssue({…})`
 * with the code `custom` or, unless it spreads an issue that brings its own, with no code, which Zod reads as custom.
 */
const isCustomIssue = ({ callee, arguments: [first] }: ESTree.CallExpression): boolean => {
  const name = propertyName(callee)
  if (name === 'refine' || (name === 'custom' && first)) return true
  if (name !== 'addIssue' || !first) return false
  if (first.type === 'Literal' && typeof first.value === 'string') return true
  if (first.type !== 'ObjectExpression') return false
  const code = first.properties.find(
    property => property.type === 'Property' && property.key.type === 'Identifier' && property.key.name === 'code'
  )
  if (code?.type === 'Property') return code.value.type === 'Literal' && code.value.value === 'custom'
  return !first.properties.some(({ type }) => type === 'SpreadElement')
}

const nonStringSchemas = new Set([
  'bigint',
  'boolean',
  'date',
  'float32',
  'float64',
  'int',
  'int32',
  'number',
  'uint32'
])

/**
 * Whether the call makes a Zod schema that accepts no string: `z.literal` of another value, such as `true` or `-1`,
 * `z.number()` and the like.
 */
const isNonStringSchema = ({ callee, arguments: [first] }: ESTree.CallExpression): boolean => {
  if (callee.type !== 'MemberExpression' || callee.object.type !== 'Identifier' || callee.object.name !== 'z')
    return false
  const name = propertyName(callee) ?? ''
  if (name !== 'literal') return nonStringSchemas.has(name)
  return first?.type === 'UnaryExpression' || (first?.type === 'Literal' && typeof first.value !== 'string')
}

/** Each node Oxlint visits as an `Identifier`. */
type VisitedIdentifier = Parameters<NonNullable<Visitor['Identifier']>>[0]

/** Whether the identifier names a value, not a property, as `on` does in `{ on: f }` or `a.on`. */
const isReference = ({ parent, range: [start] }: VisitedIdentifier): boolean =>
  ('shorthand' in parent && parent.shorthand) ||
  ('computed' in parent && parent.computed) ||
  !(('property' in parent && parent.property.range[0] === start) || ('key' in parent && parent.key.range[0] === start))

const isWithin = ({ range: [start, end] }: ESTree.Span, { range: [outerStart, outerEnd] }: ESTree.Span): boolean =>
  outerStart <= start && end <= outerEnd

/** The tag of the element an attribute's expression gives, directly or as what an arrow function returns. */
const renderedTag = (node: ESTree.Node): string | undefined => {
  if (node.type === 'ArrowFunctionExpression') return renderedTag(node.body)
  const name = node.type === 'JSXElement' ? node.openingElement.name : undefined
  return name?.type === 'JSXIdentifier' ? name.name : undefined
}

/** The `render` attribute of a shadcn `Button` that renders a link, which Base UI then marks as a button. */
const renderOfButtonAsLink = ({ name, attributes }: ESTree.JSXOpeningElement): ESTree.JSXAttributeItem | undefined =>
  name.type === 'JSXIdentifier' && name.name === 'Button'
    ? attributes.find(
        attribute =>
          attribute.type === 'JSXAttribute' &&
          attribute.name.name === 'render' &&
          attribute.value?.type === 'JSXExpressionContainer' &&
          ['Link', 'a'].includes(renderedTag(attribute.value.expression) ?? '')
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

/** An import or export declaration, or a dynamic `import()`, which may name a module. */
type ModuleReference =
  ESTree.ImportDeclaration | ESTree.ImportExpression | ESTree.ExportNamedDeclaration | ESTree.ExportAllDeclaration

/** Reports a reference to a `-` file from outside the directory that holds it. */
const checkColocated =
  (context: Context) =>
  ({ source }: ModuleReference): void => {
    if (source?.type !== 'Literal' || typeof source.value !== 'string') return
    const scope = importableWithin(source.value, context.filename)
    if (scope && relative(scope, context.filename).startsWith(`..${sep}`))
      context.report({
        node: source,
        message:
          'A file whose name starts with - serves only its own directory: move it up to where all its users meet (CODING_STANDARDS.md, Colocation).'
      })
  }

const hasBooleanPrefix = (name: string): boolean => /^(?:is|has|should|can|will|did)[A-Z]/.test(name)

/** Reports a boolean's name that lacks a boolean prefix. */
const reportUnprefixed = (context: Context, node: ESTree.Node): void => {
  if (node.type === 'Identifier' && !hasBooleanPrefix(node.name))
    context.report({
      node,
      message: `Boolean '${node.name}' must start with is, has, should, can, will or did (CODING_STANDARDS.md).`
    })
}

/** A name a declarator declares, or a pattern of names, with the value it takes. */
interface Declared {
  id: ESTree.BindingPattern | ESTree.BindingRestElement
  init: ESTree.Argument | null | undefined
}

/**
 * Each name a declarator declares, with the value it takes. An array pattern taken from an array written out pairs each
 * name with its element, unless a spread shifts them; one taken from `useState` names its state first, starting from the
 * call's first argument, and its setter keeps its `set`.
 */
const declaredOf = ({ id, init }: ESTree.VariableDeclarator): Declared[] => {
  if (id.type !== 'ArrayPattern') return [{ id, init }]
  if (init?.type === 'ArrayExpression' && !init.elements.some(element => element?.type === 'SpreadElement'))
    return id.elements.flatMap((element, i) => (element ? [{ id: element, init: init.elements[i] }] : []))
  if (init?.type !== 'CallExpression') return [{ id, init }]
  const name = init.callee.type === 'Identifier' ? init.callee.name : propertyName(init.callee)
  const [state] = id.elements
  if (name === 'useState') return state ? [{ id: state, init: init.arguments[0] }] : []
  return [{ id, init }]
}

export default definePlugin({
  meta: { name: 'dryfit' },
  rules: {
    'boolean-prefix': {
      create: context => ({
        VariableDeclarator: declarator => {
          for (const { id: declared, init: value } of declaredOf(declarator)) {
            const isFunction = value?.type === 'ArrowFunctionExpression' || value?.type === 'FunctionExpression'
            const isBooleanFunction = isFunction && isBoolean(value.returnType)
            if (isBoolean(declared.typeAnnotation) || isBooleanFunction || isEvidentlyBoolean(value))
              reportUnprefixed(context, declared)
          }
        }
      })
    },
    'boolean-property-prefix': {
      create: context => ({
        TSPropertySignature: ({ key, typeAnnotation }) => {
          if (isBoolean(typeAnnotation)) reportUnprefixed(context, key)
        }
      })
    },
    'link-styled-as-button': {
      create: context => ({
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
      create: context => ({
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
      create: context => {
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
      create: context => {
        const declared = new Map<string, ESTree.Node>()
        const validateSearchValues: ESTree.Node[] = []
        const references: VisitedIdentifier[] = []
        const nonStringSchemaCalls: ESTree.CallExpression[] = []
        return {
          VariableDeclarator: ({ id, init }) => {
            if (id.type === 'Identifier' && init) declared.set(id.name, init)
          },
          Property: ({ key, value }) => {
            if (key.type === 'Identifier' && key.name === 'validateSearch') validateSearchValues.push(value)
          },
          Identifier: node => {
            if (isReference(node)) references.push(node)
          },
          CallExpression: node => {
            if (isNonStringSchema(node)) nonStringSchemaCalls.push(node)
          },
          // A schema, or a part of it, is often declared before what uses it by name: each name inside the value passed
          // to validateSearch adds what it is declared as, which can name more in turn. A schema imported from another
          // file stays unchecked.
          'Program:exit': () => {
            const parts = [...validateSearchValues]
            for (const part of parts)
              for (const reference of references) {
                const declaration = isWithin(reference, part) ? declared.get(reference.name) : undefined
                if (declaration && !parts.includes(declaration)) parts.push(declaration)
              }
            for (const node of nonStringSchemaCalls)
              if (parts.some(part => isWithin(node, part)))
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
      create: context => ({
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
})
