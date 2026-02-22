import * as dagre from 'dagre';
import type { NodeInfo, Connection } from './types';

export interface Position {
  x: number;
  y: number;
}

export class LayoutEngine {
  private readonly NODE_WIDTH = 150;
  private readonly NODE_HEIGHT = 50;
  private readonly AGENT_NODE_WIDTH = 375; // 2.5x normal node width

  autoLayout(
    nodes: Map<string, NodeInfo>, 
    connections: Map<string, Connection[]>
  ): void {
    // Create a new directed graph
    const g = new dagre.graphlib.Graph();

    // Set graph properties for left-to-right layout
    g.setGraph({
      rankdir: 'LR',      // Left to right layout
      ranksep: 150,       // Horizontal spacing between ranks
      nodesep: 80,        // Vertical spacing between nodes
      marginx: 50,        // Graph margin x
      marginy: 50         // Graph margin y
    });

    // Default to assigning a new object as a label for each new edge
    g.setDefaultEdgeLabel(() => ({}));

    // Add all nodes to the graph
    nodes.forEach((node, nodeId) => {
      // Use wider width for agent nodes
      const isAgent = node.type.includes('agent');
      const width = isAgent ? this.AGENT_NODE_WIDTH : this.NODE_WIDTH;
      
      g.setNode(nodeId, {
        width: width,
        height: this.NODE_HEIGHT
      });
    });

    // Add all edges to the graph (excluding ai_* connections)
    connections.forEach((conns, fromNode) => {
      conns.forEach(conn => {
        // Skip AI connections - they'll be handled separately
        if (conn.outputType.startsWith('ai_')) {
          return;
        }
        
        // Create a unique edge ID to handle multiple outputs from same node
        const edgeId = `${fromNode}-${conn.outputPort}-${conn.targetNode}-${conn.targetPort}`;
        g.setEdge(fromNode, conn.targetNode, { id: edgeId });
      });
    });

    // Run the layout algorithm
    dagre.layout(g);

    // Update node positions based on the layout
    nodes.forEach((node, nodeId) => {
      const layoutNode = g.node(nodeId);
      if (layoutNode) {
        // dagre provides center coordinates, convert to top-left
        const isAgent = node.type.includes('agent');
        const width = isAgent ? this.AGENT_NODE_WIDTH : this.NODE_WIDTH;
        
        node.position = [
          Math.round(layoutNode.x - width / 2),
          Math.round(layoutNode.y - this.NODE_HEIGHT / 2)
        ];
      }
    });
    
    // Position AI-connected nodes below their agents
    this.positionAINodes(nodes, connections);
  }
  
  private positionAINodes(
    nodes: Map<string, NodeInfo>,
    connections: Map<string, Connection[]>
  ): void {
    const AI_VERTICAL_SPACING = 150;
    const AI_HORIZONTAL_SPACING = 50;
    
    // Find all agent nodes and their AI connections
    const agentAIConnections = new Map<string, string[]>();
    
    connections.forEach((conns, fromNode) => {
      conns.forEach(conn => {
        if (conn.outputType.startsWith('ai_')) {
          // This is an AI connection
          const targetNode = nodes.get(conn.targetNode);
          if (targetNode && targetNode.type.includes('agent')) {
            // The target is an agent node
            if (!agentAIConnections.has(conn.targetNode)) {
              agentAIConnections.set(conn.targetNode, []);
            }
            agentAIConnections.get(conn.targetNode)!.push(fromNode);
          }
        }
      });
    });
    
    // Position AI nodes below their respective agents
    agentAIConnections.forEach((aiNodeIds, agentId) => {
      const agentNode = nodes.get(agentId);
      if (!agentNode) return;
      
      const agentX = agentNode.position[0];
      const agentY = agentNode.position[1];
      
      // Remove duplicates and sort for consistent ordering
      const uniqueAINodeIds = [...new Set(aiNodeIds)].sort();
      
      // Calculate starting X position to center the group below the agent
      const totalWidth = uniqueAINodeIds.length * this.NODE_WIDTH + 
                        (uniqueAINodeIds.length - 1) * AI_HORIZONTAL_SPACING;
      const startX = agentX + this.AGENT_NODE_WIDTH / 2 - totalWidth / 2;
      
      // Position each AI node
      uniqueAINodeIds.forEach((nodeId, index) => {
        const aiNode = nodes.get(nodeId);
        if (aiNode) {
          aiNode.position = [
            Math.round(startX + index * (this.NODE_WIDTH + AI_HORIZONTAL_SPACING)),
            Math.round(agentY + this.NODE_HEIGHT + AI_VERTICAL_SPACING)
          ];
        }
      });
    });
  }
}