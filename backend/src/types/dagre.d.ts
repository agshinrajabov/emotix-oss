declare module 'dagre' {
  export interface GraphLabel {
    width?: number;
    height?: number;
    rankdir?: 'TB' | 'BT' | 'LR' | 'RL';
    align?: 'UL' | 'UR' | 'DL' | 'DR';
    nodesep?: number;
    edgesep?: number;
    ranksep?: number;
    marginx?: number;
    marginy?: number;
  }

  export interface Node {
    x: number;
    y: number;
    width: number;
    height: number;
    label?: string;
    type?: string;
    description?: string;
  }

  export interface NodeData {
    width: number;
    height: number;
    label: string;
    type?: string;
    description?: string;
  }

  export interface EdgeData {
    label?: string;
    condition?: string;
  }

  export namespace graphlib {
    export class Graph {
      constructor(opts?: { multigraph?: boolean; compound?: boolean });
      setGraph(opts: GraphLabel): void;
      setDefaultEdgeLabel(callback: () => unknown): void;
      setNode(id: string, label?: NodeData | unknown): void;
      node(id: string): Node | undefined;
      setEdge(fromId: string, toId: string, label?: EdgeData | unknown, name?: string): void;
      edge(fromId: string, toId: string, name?: string): EdgeData | undefined;
      nodes(): string[];
      edges(): Array<{ v: string; w: string; name?: string }>;
      nodeCount(): number;
      edgeCount(): number;
    }
  }

  export function layout(graph: graphlib.Graph): void;
}
