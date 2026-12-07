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

interface DeclaratorVisitor {
  VariableDeclarator: (node: Declarator) => void
}

interface CallVisitor {
  CallExpression: (node: Call) => void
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
