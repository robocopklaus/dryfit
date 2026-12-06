/** Oxlint rules for the coding standards no built-in rule covers. */

interface TypeAnnotation {
  typeAnnotation: { type: string }
}

interface Declarator {
  id: { type: string; name?: string; typeAnnotation?: TypeAnnotation | null }
  init?: { type: string; returnType?: TypeAnnotation | null } | null
}

interface Report {
  node: Declarator['id']
  message: string
}

interface RuleContext {
  report: (report: Report) => void
}

interface Visitor {
  VariableDeclarator: (node: Declarator) => void
}

const isBoolean = (annotation: TypeAnnotation | null | undefined): boolean =>
  annotation?.typeAnnotation.type === 'TSBooleanKeyword'

const hasBooleanPrefix = (name: string): boolean => /^(?:is|has|should|can|will|did)[A-Z]/.test(name)

export default {
  meta: { name: 'dryfit' },
  rules: {
    'boolean-prefix': {
      create: (context: RuleContext): Visitor => ({
        VariableDeclarator: ({ id, init }) => {
          const isBooleanFunction = init?.type.endsWith('FunctionExpression') && isBoolean(init.returnType)
          if (id.name && (isBoolean(id.typeAnnotation) || isBooleanFunction) && !hasBooleanPrefix(id.name))
            context.report({
              node: id,
              message: `Boolean '${id.name}' must start with is, has, should, can, will or did (CODING_STANDARDS.md).`
            })
        }
      })
    }
  }
}
