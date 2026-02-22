import { WorkflowContext } from '../src/workflow-context';
import type { NodeOutput } from '../src/types';

describe('WorkflowContext', () => {
  let context: WorkflowContext;

  beforeEach(() => {
    context = new WorkflowContext();
  });

  describe('Node ID Generation', () => {
    it('should generate sequential node IDs', () => {
      // Test through actual node creation
      context.createNode('webhook', [{ path: 'test1' }]);
      context.createNode('webhook', [{ path: 'test2' }]);
      context.createNode('webhook', [{ path: 'test3' }]);
      
      const workflow = context.toWorkflowJSON();
      expect(workflow.nodes[0].name).toBe('Webhook1');
      expect(workflow.nodes[1].name).toBe('Webhook2');
      expect(workflow.nodes[2].name).toBe('Webhook3');
    });

    it('should handle different node types', () => {
      context.createNode('slack', [{ nodeId: 'Test1', portIndex: 0, context }, { text: 'test' }]);
      context.createNode('httpRequest', [{ nodeId: 'Test2', portIndex: 0, context }, { url: 'test' }]);
      context.createNode('slack', [{ nodeId: 'Test3', portIndex: 0, context }, { text: 'test2' }]);
      
      const workflow = context.toWorkflowJSON();
      expect(workflow.nodes[0].name).toBe('Slack1');
      expect(workflow.nodes[1].name).toBe('HttpRequest1');
      expect(workflow.nodes[2].name).toBe('Slack2');
    });

    it('should capitalize first letter', () => {
      context.createNode('webhook', [{ path: 'test' }]);
      
      const workflow = context.toWorkflowJSON();
      expect(workflow.nodes[0].name).toBe('Webhook1');
    });
  });

  describe('Node Validation', () => {
    it('should throw error for non-existent node type', () => {
      expect(() => {
        context.createNode('nonExistentNode', [null, { someParam: 'value' }]);
      }).toThrow('Node type "nonExistentNode" not found in type store');
    });

    it('should throw error for invalid node in nested path', () => {
      expect(() => {
        context.createNode('fakeNode.resource.operation', [null, { param: 'value' }]);
      }).toThrow('Node type "fakeNode" not found in type store');
    });

    it('should create node for valid node type', () => {
      // This should not throw - webhook is a valid node type
      expect(() => {
        context.createNode('webhook', [{ path: '/test' }]);
      }).not.toThrow();
    });
  });

  describe('Node Creation', () => {
    it('should create a node with basic properties', () => {
      const result = context.createNode('webhook', [{ path: '/test' }]);

      // Webhook has dynamic outputs, so it returns an array
      expect(Array.isArray(result)).toBe(true);
      expect(result).toHaveLength(99);
      expect(result[0].nodeId).toBe('Webhook1');
      expect(result[0].portIndex).toBe(0);
      
      const nodes = context.toWorkflowJSON().nodes;
      expect(nodes[0].name).toBe('Webhook1');
      expect(nodes[0].type).toBe('n8n-nodes-base.webhook');
      expect(nodes[0].parameters).toEqual({ path: '/test' });
      expect(nodes[0].position).toEqual([0, 0]);
    });

    it('should handle nested paths', () => {
      const input: NodeOutput = { nodeId: 'Webhook1', portIndex: 0, context };
      const result = context.createNode('slack.message.send', [input, {
        channel: '#test',
        text: 'Hello'
      }]);

      expect(result.nodeId).toBe('Slack1');
      
      const nodes = context.toWorkflowJSON().nodes;
      expect(nodes[0].name).toBe('Slack1');
      expect(nodes[0].type).toBe('n8n-nodes-base.slack');
      expect(nodes[0].parameters).toEqual({
        resource: 'message',
        operation: 'send',
        channel: '#test',
        text: 'Hello'
      });
    });
  });

  describe('Connection Tracking', () => {
    it('should track connections between nodes', () => {
      const webhook = context.createNode('webhook', [{ path: '/test' }]);
      // Webhook returns an array, use first element
      const webhookOutput = webhook[0];
      const slack = context.createNode('slack.message.send', [webhookOutput, { 
        channel: '#test', 
        text: 'Hello' 
      }]);

      const workflow = context.toWorkflowJSON();

      expect(workflow.connections).toEqual({
        'Webhook1': {
          main: [[{ node: 'Slack1', type: 'main', index: 0 }]]
        }
      });
    });
  });

  describe('Workflow Building', () => {
    it('should build a simple workflow', () => {
      context.createNode('webhook', [{ path: '/test' }]);
      const workflow = context.toWorkflowJSON();

      expect(workflow.nodes).toHaveLength(1);
      expect(workflow.nodes[0].name).toBe('Webhook1');
      expect(workflow.nodes[0].type).toBe('n8n-nodes-base.webhook');
      expect(workflow.nodes[0].parameters).toEqual({ path: '/test' });
      expect(workflow.connections).toEqual({});
    });

    it('should build a workflow with connections', () => {
      const webhook = context.createNode('webhook', [{ path: '/test' }]);
      // Webhook returns an array, use first element
      const webhookOutput = webhook[0];
      context.createNode('slack.message.send', [webhookOutput, { 
        channel: '#test', 
        text: 'Hello' 
      }]);

      const workflow = context.toWorkflowJSON();

      expect(workflow.nodes).toHaveLength(2);
      expect(workflow.connections).toEqual({
        'Webhook1': {
          main: [[{ node: 'Slack1', type: 'main', index: 0 }]]
        }
      });
    });
  });
});