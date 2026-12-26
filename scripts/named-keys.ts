interface NamedKey {
  keyCode: number
  /** The text the key types, if any. */
  text?: string
}

/** The keys a hand check has pressed whose name is no character they type, by their name. */
export const namedKeys: Record<string, NamedKey> = {
  Tab: { keyCode: 9 },
  Enter: { keyCode: 13, text: '\r' },
  Escape: { keyCode: 27 },
  End: { keyCode: 35 },
  Home: { keyCode: 36 },
  ArrowUp: { keyCode: 38 },
  ArrowDown: { keyCode: 40 }
}
