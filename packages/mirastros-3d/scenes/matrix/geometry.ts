export type Node = {
  key: string;
  inputs?: string[];
  x: number | null;
  y: number | null;
};
export function plotted(n: Node): n is Node & { x: number; y: number } {
  return Number.isFinite(n.x) && Number.isFinite(n.y);
}
// Stop at the nearest plotted inputs. Never invent locations for derived topics.
export function anchors(nodes: Node[], selected: string) {
  const visited = new Set([selected]);
  const result: string[] = [];
  function visit(key: string) {
    if (visited.has(key)) return;
    visited.add(key);
    const node = nodes.find((n) => n.key === key);
    if (!node) return;
    if (plotted(node)) result.push(key);
    else node.inputs?.forEach(visit);
  }
  nodes.find((n) => n.key === selected)?.inputs?.forEach(visit);
  return result;
}
