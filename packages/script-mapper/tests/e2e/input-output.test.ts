import { describe, it, expect, beforeEach } from 'bun:test';
import { ScriptMapper } from '../../src';
import type { WorkflowJSON } from '../../src/types';

describe('ScriptMapper - Input/Output Configurations', () => {
  let mapper: ScriptMapper;

  beforeEach(() => {
    mapper = new ScriptMapper();
  });
  describe('1.1 No Inputs (Triggers)', () => {
    it('should handle webhook trigger with no input parameter', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/test', method: 'POST' });
        const processed = n8n.httpRequest(webhook, { url: 'https://api.example.com' });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test webhook trigger');

      expect(result.nodes).toHaveLength(2);
      
      const webhookNode = result.nodes.find(n => n.type === 'n8n-nodes-base.webhook');
      expect(webhookNode).toBeDefined();
      expect(webhookNode?.parameters).toEqual({ path: '/test', method: 'POST' });
      
      // Webhook should not have any incoming connections
      expect(Object.keys(result.connections)).toContain('Webhook1');
      const incomingConnections = Object.entries(result.connections)
        .filter(([_, targets]) => 
          targets.main?.[0]?.some(t => t.node === 'Webhook1')
        );
      expect(incomingConnections).toHaveLength(0);
    });

    it('should handle schedule trigger', async () => {
      const script = `
        const scheduled = n8n.scheduleTrigger({ rule: { interval: [{ field: 'hours', hoursInterval: 1 }] } });
        const logged = n8n.postgres.database.insert(scheduled, { table: 'scheduled_runs' });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test schedule trigger');

      expect(result.nodes).toHaveLength(2);
      
      const scheduleNode = result.nodes.find(n => n.type === 'n8n-nodes-base.scheduleTrigger');
      expect(scheduleNode).toBeDefined();
    });
  });

  describe('1.2 Single Input', () => {
    it('should handle standard nodes with single input', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/data' });
        const response = n8n.httpRequest(webhook, { 
          url: 'https://api.example.com/process',
          method: 'POST'
        });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test single input');

      expect(result.connections.Webhook1).toBeDefined();
      expect(result.connections.Webhook1.main[0][0]).toEqual({
        node: 'HttpRequest1',
        type: 'main',
        index: 0
      });
    });
  });

  describe('1.3 Fixed Multiple Inputs', () => {
    it('should handle compareDatasets with fixed tuple inputs', async () => {
      const script = `
        const dataset1 = n8n.httpRequest({ url: 'https://api.example.com/data1' });
        const dataset2 = n8n.httpRequest({ url: 'https://api.example.com/data2' });
        const [inBoth, inFirstOnly, inSecondOnly, allDifferent] = n8n.compareDatasets([dataset1, dataset2], { 
          fieldsToMatch: ['id'],
          options: { multipleMatches: 'first' }
          });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test fixed multiple inputs');

      const compareNode = result.nodes.find(n => n.type === 'n8n-nodes-base.compareDatasets');
      expect(compareNode).toBeDefined();

      // Check both inputs are connected
      const connectionsToCompare = Object.entries(result.connections)
        .filter(([_, targets]) => 
          targets.main?.[0]?.some(t => t.node === 'CompareDatasets1')
        );
      expect(connectionsToCompare).toHaveLength(2);
    });
  });

  describe('1.4 Dynamic Inputs', () => {
    it('should handle merge node with dynamic array inputs', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/order' });
        const email = n8n.emailSend(webhook, { to: 'admin@example.com', subject: 'New Order' });
        const slack = n8n.slack.message.send(webhook, { channel: '#orders', text: 'New order received' });
        const logged = n8n.postgres.database.insert(webhook, { table: 'order_logs' });
        const completed = n8n.merge([email, slack, logged]);
      `;

      const result = await mapper.mapToWorkflow(script, 'Test dynamic inputs');

      const mergeNode = result.nodes.find(n => n.type === 'n8n-nodes-base.merge');
      expect(mergeNode).toBeDefined();

      // Check all three inputs are connected to merge
      const connectionsToMerge = Object.entries(result.connections)
        .filter(([_, targets]) => 
          targets.main?.[0]?.some(t => t.node === 'Merge1')
        );
      expect(connectionsToMerge).toHaveLength(3);
    });
  });

  describe('1.5 Single Output', () => {
    it('should handle nodes returning single NodeOutput', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/user' });
        const enriched = n8n.httpRequest(webhook, { url: 'https://api.example.com/enrich' });
        const saved = n8n.postgres.database.insert(enriched, { table: 'enriched_users' });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test single output');

      // Each node should connect to exactly one other node
      expect(result.connections.Webhook1.main[0]).toHaveLength(1);
      expect(result.connections.HttpRequest1.main[0]).toHaveLength(1);
    });
  });

  describe('1.6 Fixed Tuple Outputs', () => {
    it('should handle IF node with fixed true/false branches', async () => {
      const script = `
        const data = n8n.webhook({ path: '/check' });
        const [trueBranch, falseBranch] = n8n.if(data, {
          conditions: {
            conditions: [{
              leftValue: '={{$json.amount}}',
              rightValue: 100,
              operator: { type: 'number', operation: 'gt', singleValue: true }
            }]
          }
        });
        const high = n8n.slack.message.send(trueBranch, { channel: '#high-value', text: 'High value!' });
        const normal = n8n.emailSend(falseBranch, { to: 'normal@example.com', subject: 'Normal order' });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test fixed tuple outputs');

      const ifNode = result.nodes.find(n => n.type === 'n8n-nodes-base.if');
      expect(ifNode).toBeDefined();

      // IF node should have connections to both branches
      expect(result.connections.If1.main).toHaveLength(2);
      expect(result.connections.If1.main[0][0].node).toBe('Slack1');
      expect(result.connections.If1.main[1][0].node).toBe('EmailSend1');
    });
  });

  describe('1.7 Dynamic Outputs', () => {
    it('should handle switch node with dynamic outputs', async () => {
      const script = `
        const input = n8n.webhook({ path: '/route' });
        const outputs = n8n.switch(input, {
          mode: 'expression',
          output: 'all',
          rules: {
            rules: [
              { output: 0, outputKey: 'pending', expression: { value1: '={{$json.status}}', value2: 'pending' } },
              { output: 1, outputKey: 'approved', expression: { value1: '={{$json.status}}', value2: 'approved' } },
              { output: 2, outputKey: 'rejected', expression: { value1: '={{$json.status}}', value2: 'rejected' } }
            ],
            fallbackOutput: 3
          }
        });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test dynamic outputs');

      const switchNode = result.nodes.find(n => n.type === 'n8n-nodes-base.switch');
      expect(switchNode).toBeDefined();
      expect(switchNode?.parameters.rules.rules).toHaveLength(3);
    });

    it('should handle splitInBatches with fixed outputs', async () => {
      const script = `
        const data = n8n.webhook({ path: '/batch' });
        const [batches, done] = n8n.splitInBatches(data, { 
          batchSize: 10,
          options: {}
        });
        const processed = n8n.httpRequest(batches, { url: 'https://api.example.com/process' });
        const summary = n8n.emailSend(done, { to: 'admin@example.com', subject: 'Batch complete' });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test splitInBatches outputs');

      const splitNode = result.nodes.find(n => n.type === 'n8n-nodes-base.splitInBatches');
      expect(splitNode).toBeDefined();

      // SplitInBatches should have 2 output connections
      expect(result.connections.SplitInBatches1.main).toHaveLength(2);
    });
  });
});