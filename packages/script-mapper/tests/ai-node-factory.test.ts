import { AiNodeFactory } from '../src/ai-node-factory';
import type { NodeInfo } from '../src/types';

describe('AiNodeFactory', () => {
  let factory: AiNodeFactory;

  beforeEach(() => {
    factory = new AiNodeFactory();
  });

  describe('Node Creation', () => {
    it('should create agent node with correct properties', () => {
      const params = {
        promptType: 'define',
        text: 'You are a helpful assistant',
        options: {}
      };

      const node = factory.createNode('@n8n/n8n-nodes-langchain.agent', params);

      expect(node.id).toBe('Agent1');
      expect(node.type).toBe('@n8n/n8n-nodes-langchain.agent');
      expect(node.position).toEqual([0, 0]);
      expect(node.parameters).toEqual(params);
      expect(node.typeInfo.node).toBe('@n8n/n8n-nodes-langchain.agent');
      expect((node as any).typeVersion).toBe(2);
    });

    it('should create LLM node with correct properties', () => {
      const params = {
        model: {
          __rl: true,
          mode: 'list',
          value: 'gpt-4-1106-preview'
        }
      };

      const node = factory.createNode('@n8n/n8n-nodes-langchain.lmChatOpenAi', params);

      expect(node.id).toBe('LmChatOpenAi1');
      expect(node.type).toBe('@n8n/n8n-nodes-langchain.lmChatOpenAi');
      expect(node.parameters).toEqual(params);
    });

    it('should create memory node with correct properties', () => {
      const params = {
        sessionIdType: 'customKey',
        sessionKey: '={{ $json.chatId }}',
        contextWindowLength: 10
      };

      const node = factory.createNode('@n8n/n8n-nodes-langchain.memoryBufferWindow', params);

      expect(node.id).toBe('MemoryBufferWindow1');
      expect(node.type).toBe('@n8n/n8n-nodes-langchain.memoryBufferWindow');
      expect(node.parameters).toEqual(params);
    });

    it('should create chat trigger node', () => {
      const params = {
        webhookId: 'test-webhook-id',
        public: true,
        chatId: 'test-chat-id',
        isPublic: true
      };

      const node = factory.createNode('@n8n/n8n-nodes-langchain.chatTrigger', params, true);

      expect(node.id).toBe('ChatTrigger1');
      expect(node.type).toBe('@n8n/n8n-nodes-langchain.chatTrigger');
      expect(node.parameters).toEqual(params);
    });

    it('should create tool workflow node', () => {
      const params = {
        source: 'parameter',
        workflowJson: '{"nodes":[],"connections":{}}',
        name: 'My Tool',
        description: 'A tool that does something'
      };

      const node = factory.createNode('@n8n/n8n-nodes-langchain.toolWorkflow', params);

      expect(node.id).toBe('ToolWorkflow1');
      expect(node.type).toBe('@n8n/n8n-nodes-langchain.toolWorkflow');
      expect(node.parameters).toEqual(params);
    });
  });

  describe('ID Generation', () => {
    it('should generate sequential IDs for same node type', () => {
      const node1 = factory.createNode('@n8n/n8n-nodes-langchain.agent', {});
      const node2 = factory.createNode('@n8n/n8n-nodes-langchain.agent', {});
      const node3 = factory.createNode('@n8n/n8n-nodes-langchain.agent', {});

      expect(node1.id).toBe('Agent1');
      expect(node2.id).toBe('Agent2');
      expect(node3.id).toBe('Agent3');
    });

    it('should maintain separate counters for different node types', () => {
      const agent = factory.createNode('@n8n/n8n-nodes-langchain.agent', {});
      const llm = factory.createNode('@n8n/n8n-nodes-langchain.lmChatOpenAi', {});
      const memory = factory.createNode('@n8n/n8n-nodes-langchain.memoryBufferWindow', {});
      const agent2 = factory.createNode('@n8n/n8n-nodes-langchain.agent', {});

      expect(agent.id).toBe('Agent1');
      expect(llm.id).toBe('LmChatOpenAi1');
      expect(memory.id).toBe('MemoryBufferWindow1');
      expect(agent2.id).toBe('Agent2');
    });
  });

  describe('Expression Conversion', () => {
    it('should convert Expression objects to n8n expression strings', () => {
      const params = {
        text: { __n8nExpression: true, value: '{{$json.message}}' },
        normalParam: 'static text'
      };

      const node = factory.createNode('@n8n/n8n-nodes-langchain.agent', params);

      expect(node.parameters.text).toBe('={{$json.message}}');
      expect(node.parameters.normalParam).toBe('static text');
    });

    it('should handle nested Expression objects', () => {
      const params = {
        config: {
          field1: { __n8nExpression: true, value: '{{$json.value1}}' },
          nested: {
            field2: { __n8nExpression: true, value: '{{$json.value2}}' }
          }
        }
      };

      const node = factory.createNode('@n8n/n8n-nodes-langchain.agent', params);

      expect(node.parameters.config.field1).toBe('={{$json.value1}}');
      expect(node.parameters.config.nested.field2).toBe('={{$json.value2}}');
    });

    it('should handle arrays with Expression objects', () => {
      const params = {
        values: [
          { __n8nExpression: true, value: '{{$json.item1}}' },
          'static value',
          { __n8nExpression: true, value: '{{$json.item2}}' }
        ]
      };

      const node = factory.createNode('@n8n/n8n-nodes-langchain.agent', params);

      expect(node.parameters.values[0]).toBe('={{$json.item1}}');
      expect(node.parameters.values[1]).toBe('static value');
      expect(node.parameters.values[2]).toBe('={{$json.item2}}');
    });
  });

  describe('Type Version', () => {
    it('should set typeVersion 2 for agent nodes', () => {
      const node = factory.createNode('@n8n/n8n-nodes-langchain.agent', {});
      expect((node as any).typeVersion).toBe(2);
    });

    it('should not set typeVersion for other nodes', () => {
      const llm = factory.createNode('@n8n/n8n-nodes-langchain.lmChatOpenAi', {});
      const memory = factory.createNode('@n8n/n8n-nodes-langchain.memoryBufferWindow', {});
      
      expect((llm as any).typeVersion).toBeUndefined();
      expect((memory as any).typeVersion).toBeUndefined();
    });
  });
});