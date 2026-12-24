// Finding things in a drawn page the way a person does: by the words on them.
type Node = { type: unknown; props: Record<string, any>; findAll: (f: (n: Node) => boolean) => Node[] };

/** The first thing that can be tapped and carries this name: a button, a dock button, or a row (by its title or its word). */
export function control(r: { root: any }, name: string): Node | undefined {
  return (r.root as Node).findAll((n) => typeof n.props.onPress === "function" && [n.props.label, n.props.word, n.props.title, n.props.accessibilityLabel].includes(name))[0];
}

/** Everything the page says, in order. */
export function words(tree: unknown): string {
  if (tree === null || tree === undefined || typeof tree === "boolean") return "";
  if (typeof tree === "string" || typeof tree === "number") return String(tree);
  if (Array.isArray(tree)) return tree.map(words).join(" ");
  const { props = {}, children } = tree as { props?: Record<string, unknown>; children?: unknown };
  return [...["title", "sub", "body", "label", "price", "detail", "code"].map((k) => props[k]).filter((v) => typeof v === "string"), words(children)].join(" ");
}
