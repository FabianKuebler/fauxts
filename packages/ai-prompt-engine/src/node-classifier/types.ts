export interface NodeInfo {
  name: string;
  displayName: string;
  description: string;
}

export interface ClassificationResult {
  selectedNodes: string[];
  reasoning?: string;
}