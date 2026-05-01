declare module 'graphlib' {
  export interface GraphOptions {
    directed?: boolean;
    multigraph?: boolean;
    compound?: boolean;
  }

  export class Graph {
    constructor(opts?: GraphOptions);
    setNode(id: string, label?: unknown): void;
    node(id: string): unknown;
    setEdge(fromId: string, toId: string, label?: unknown): void;
    nodes(): string[];
    edges(): Array<{ v: string; w: string }>;
    nodeCount(): number;
    edgeCount(): number;
  }
}

