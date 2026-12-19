/** The parts of Oxlint's AST and rule API that the rules of `oxlint-plugin.ts` read. */

export interface Node {
  type: string
  /** Where it starts and ends in the source. */
  range: [number, number]
}

export interface TypeAnnotation {
  typeAnnotation: Node
}

/**
 * An initializer: a function carries its return type, a unary, binary or logical expression its operator, a logical
 * expression its two sides, a literal its value and a call what it calls with which arguments.
 */
export interface Initializer extends Node {
  returnType?: TypeAnnotation | null
  value?: unknown
  callee?: Callee
  arguments?: Initializer[]
  operator?: string
  left?: Initializer
  right?: Initializer
  /** An array expression's elements, null for a hole. */
  elements?: (Initializer | null)[]
}

/** A declared name, with its type annotation where it has one, or an array pattern of them, null for a hole. */
export interface DeclaredId extends Node {
  name?: string
  typeAnnotation?: TypeAnnotation | null
  elements?: (DeclaredId | null)[]
}

export interface Declarator {
  id: DeclaredId
  init?: Initializer | null
}

/** A literal carries a value, an object expression its properties, an identifier its name. */
export interface Expression extends Node, Identifier {
  value?: unknown
  properties?: Property[]
}

export interface Identifier {
  name?: string
}

/** A property or a spread element, which has neither key nor value. */
export interface Property extends Node {
  key?: Identifier
  value?: Expression
}

/** An identifier carries its name, a member expression the object it reads and the property it names. */
export interface Callee extends Node, Identifier {
  object?: Callee
  property?: Identifier
}

export interface Call extends Node {
  callee: Callee
  arguments: Expression[]
}

export interface Report {
  node: Node
  message: string
}

export interface RuleContext {
  report: (report: Report) => void
}

/** A rule's context also names the file it lints, by its absolute path. */
export interface FileRuleContext extends RuleContext {
  filename: string
}

/**
 * An import or export declaration, or a dynamic `import()`, which names a module by a literal as its source, by any
 * other expression, or, for an export of local names, not at all.
 */
export interface ModuleReference extends Node {
  source?: Expression | null
}

/**
 * An expression in a JSX attribute: an element names its tag on its opening element, and an arrow function, such as
 * `render={props => <Link {...props} />}`, carries the element it returns as its body.
 */
export interface JsxExpression extends Node {
  openingElement?: JsxOpeningElement
  body?: JsxExpression
}

/** An attribute's value; an expression container holds the expression between its braces. */
export interface JsxAttributeValue extends Node {
  expression?: JsxExpression
}

/** An attribute, or a spread of attributes, which has no name. */
export interface JsxAttribute extends Node {
  name?: Identifier
  value?: JsxAttributeValue | null
}

export interface JsxOpeningElement extends Node {
  name: Identifier
  attributes: JsxAttribute[]
}

export interface DeclaratorVisitor {
  VariableDeclarator: (node: Declarator) => void
}

/** A property of an interface or a type literal, such as `isOpen?: boolean`. */
export interface PropertySignature extends Node {
  key: Identifier & Node
  typeAnnotation?: TypeAnnotation | null
}

export interface PropertySignatureVisitor {
  TSPropertySignature: (node: PropertySignature) => void
}

export interface TypeLiteralVisitor {
  TSTypeLiteral: (node: Node) => void
}

export interface CallVisitor {
  CallExpression: (node: Call) => void
}

/** What holds an identifier: a member expression or a property may hold it as the name of a property, not a value. */
export interface IdentifierParent extends Node {
  property?: Node
  key?: Node
  computed?: boolean
  shorthand?: boolean
}

/** An identifier, with what holds it. */
export interface IdentifierNode extends Node, Identifier {
  parent: IdentifierParent
}

export interface SearchSchemaVisitor extends DeclaratorVisitor, CallVisitor {
  Property: (node: Property) => void
  Identifier: (node: IdentifierNode) => void
  'Program:exit': () => void
}

export interface ModuleReferenceVisitor {
  ImportDeclaration: (node: ModuleReference) => void
  ImportExpression: (node: ModuleReference) => void
  ExportNamedDeclaration: (node: ModuleReference) => void
  ExportAllDeclaration: (node: ModuleReference) => void
}

export interface JsxOpeningElementVisitor {
  JSXOpeningElement: (node: JsxOpeningElement) => void
}
