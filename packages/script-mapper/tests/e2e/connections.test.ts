import { describe, it, expect, beforeEach } from 'bun:test';
import { ScriptMapper } from '../../src';

describe('ScriptMapper - Connection Patterns', () => {
  let mapper: ScriptMapper;

  beforeEach(() => {
    mapper = new ScriptMapper();
  });
  describe('4.1 Linear Pipeline', () => {
    it('should create linear connections between nodes', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/order' });
        const enriched = n8n.postgres.database.select(webhook, { 
          table: 'customers',
          returnAll: false,
          limit: 1,
          where: {
            conditions: [{
              column: 'email',
              operator: 'equal',
              value: '={{$json.email}}'
            }]
          },
          options: {}
        });
        const sent = n8n.emailSend(enriched, { 
          to: '={{$json.email}}',
          subject: 'Order Confirmation',
          text: 'Thank you for your order!'
        });
      `;

      // Mapper initialized in beforeEach
      const result = await mapper.mapToWorkflow(script, 'Test linear pipeline');

      // Check connections form a linear chain
      expect(result.connections.Webhook1.main[0][0]).toEqual({
        node: 'Postgres1',
        type: 'main',
        index: 0
      });
      expect(result.connections.Postgres1.main[0][0]).toEqual({
        node: 'EmailSend1',
        type: 'main',
        index: 0
      });
    });

    it('should handle long linear pipelines', async () => {
      const script = `
        const trigger = n8n.webhook({ path: '/process' });
        const step1 = n8n.httpRequest(trigger, { url: 'https://step1.com' });
        const step2 = n8n.set(step1, { 
          assignments: { 
            assignments: [{ id: '1', name: 'step', value: 2, type: 'number' }] 
          } 
        });
        const step3 = n8n.code(step2, { 
          code: 'return items.map(item => ({ ...item.json, processed: true }))' 
        });
        const step4 = n8n.httpRequest(step3, { url: 'https://step4.com' });
        const step5 = n8n.postgres.database.insert(step4, { table: 'results' });
      `;

      // Mapper initialized in beforeEach
      const result = await mapper.mapToWorkflow(script, 'Test long pipeline');

      expect(result.nodes).toHaveLength(6);
      
      // Verify the chain
      const connectionChain = [
        { from: 'Webhook1', to: 'HttpRequest1' },
        { from: 'HttpRequest1', to: 'Set1' },
        { from: 'Set1', to: 'Code1' },
        { from: 'Code1', to: 'HttpRequest2' },
        { from: 'HttpRequest2', to: 'Postgres1' }
      ];

      connectionChain.forEach(({ from, to }) => {
        expect(result.connections[from].main[0][0].node).toBe(to);
      });
    });
  });

  describe('4.2 Branching', () => {
    it('should handle IF node branching', async () => {
      const script = `
        const order = n8n.webhook({ path: '/order' });
        const [highValue, normalValue] = n8n.if(order, { 
          conditions: {
            conditions: [{
              leftValue: '={{$json.amount}}',
              rightValue: 100,
              operator: { type: 'number', operation: 'gt', singleValue: true }
            }]
          }
        });
        const vipNotified = n8n.slack.message.send(highValue, { 
          channel: '#vip-orders',
          text: 'High value order received!'
        });
        const standardProcessed = n8n.postgres.database.insert(normalValue, { 
          table: 'standard_orders'
        });
      `;

      // Mapper initialized in beforeEach
      const result = await mapper.mapToWorkflow(script, 'Test IF branching');

      // Check IF node has two output branches
      expect(result.connections.If1.main).toHaveLength(2);
      expect(result.connections.If1.main[0][0].node).toBe('Slack1');
      expect(result.connections.If1.main[1][0].node).toBe('Postgres1');
    });

    it('should handle SWITCH node with multiple branches', async () => {
      const script = `
        const input = n8n.webhook({ path: '/status' });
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
        // Access outputs by index
        const pendingEmail = n8n.emailSend(outputs[0], { to: 'pending@example.com', subject: 'Pending' });
        const approvedSlack = n8n.slack.message.send(outputs[1], { channel: '#approved', text: 'Approved!' });
        const rejectedDb = n8n.postgres.database.insert(outputs[2], { table: 'rejected_items' });
        const defaultLog = n8n.code(outputs[3], { code: 'console.log("Unknown status")' });
      `;

      // Mapper initialized in beforeEach
      const result = await mapper.mapToWorkflow(script, 'Test SWITCH branching');

      // Check SWITCH node has 4 output branches
      expect(result.connections.Switch1.main).toHaveLength(4);
      expect(result.connections.Switch1.main[0][0].node).toBe('EmailSend1');
      expect(result.connections.Switch1.main[1][0].node).toBe('Slack1');
      expect(result.connections.Switch1.main[2][0].node).toBe('Postgres1');
      expect(result.connections.Switch1.main[3][0].node).toBe('Code1');
    });
  });

  describe('4.3 Merging Multiple Paths', () => {
    it('should handle merge with multiple inputs', async () => {
      const script = `
        const data = n8n.webhook({ path: '/notify' });
        const email = n8n.emailSend(data, { 
          to: 'admin@example.com',
          subject: 'New Event',
          text: 'A new event occurred'
        });
        const slack = n8n.slack.message.send(data, { 
          channel: '#alerts',
          text: 'New event alert'
        });
        const logged = n8n.postgres.database.insert(data, { 
          table: 'event_logs'
        });
        const completed = n8n.merge([email, slack, logged]);
      `;

      // Mapper initialized in beforeEach
      const result = await mapper.mapToWorkflow(script, 'Test merge multiple paths');

      // Check all three nodes connect to merge
      const connectionsToMerge = [
        { conn: result.connections.EmailSend1, expectedIndex: 0 },
        { conn: result.connections.Slack1, expectedIndex: 1 },
        { conn: result.connections.Postgres1, expectedIndex: 2 }
      ];

      connectionsToMerge.forEach(({ conn, expectedIndex }) => {
        expect(conn.main[0][0]).toEqual({
          node: 'Merge1',
          type: 'main',
          index: expectedIndex
        });
      });
    });

    it('should handle merge with different modes', async () => {
      const script = `
        const trigger = n8n.webhook({ path: '/compare' });
        const dataset1 = n8n.httpRequest(trigger, { url: 'https://api1.com/data' });
        const dataset2 = n8n.httpRequest(trigger, { url: 'https://api2.com/data' });
        
        const mergedByPosition = n8n.merge([dataset1, dataset2], {
          mode: 'mergeByPosition'
        });
        
        const mergedByKey = n8n.merge([dataset1, dataset2], {
          mode: 'mergeByKey',
          mergeByKey: {
            key1: 'id',
            key2: 'id'
          }
        });
        
        const appended = n8n.merge([dataset1, dataset2], {
          mode: 'append'
        });
      `;

      // Mapper initialized in beforeEach
      const result = await mapper.mapToWorkflow(script, 'Test different merge modes');

      const mergeNodes = result.nodes.filter(n => n.type === 'n8n-nodes-base.merge');
      expect(mergeNodes).toHaveLength(3);
      expect(mergeNodes[0].parameters.mode).toBe('mergeByPosition');
      expect(mergeNodes[1].parameters.mode).toBe('mergeByKey');
      expect(mergeNodes[2].parameters.mode).toBe('append');
    });
  });

  describe('4.4 Complex DAG', () => {
    it('should handle complex directed acyclic graph', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/process' });
        const [valid, invalid] = n8n.if(webhook, { 
          conditions: {
            conditions: [{
              leftValue: '={{$json.isValid}}',
              rightValue: true,
              operator: { type: 'boolean', operation: 'equal', singleValue: true }
            }]
          }
        });
        
        const enriched = n8n.httpRequest(valid, { url: 'https://api.example.com/enrich' });
        const [high, low] = n8n.if(enriched, { 
          conditions: {
            conditions: [{
              leftValue: '={{$json.priority}}',
              rightValue: 'high',
              operator: { type: 'string', operation: 'equals', singleValue: true }
            }]
          }
        });
        
        const vip = n8n.slack.message.send(high, { channel: '#vip', text: 'VIP request' });
        const normal = n8n.emailSend(low, { to: 'support@example.com', subject: 'Normal request' });
        
        const errorLogged = n8n.postgres.database.insert(invalid, { table: 'errors' });
        const final = n8n.merge([vip, normal, errorLogged]);
      `;

      // Mapper initialized in beforeEach
      const result = await mapper.mapToWorkflow(script, 'Test complex DAG');

      // Verify the complex structure
      expect(result.nodes).toHaveLength(8);
      
      // Check first IF splits to valid/invalid
      expect(result.connections.If1.main[0][0].node).toBe('HttpRequest1');
      expect(result.connections.If1.main[1][0].node).toBe('Postgres1');
      
      // Check second IF splits to high/low
      expect(result.connections.If2.main[0][0].node).toBe('Slack1');
      expect(result.connections.If2.main[1][0].node).toBe('EmailSend1');
      
      // Check all paths merge
      expect(result.connections.Slack1.main[0][0].node).toBe('Merge1');
      expect(result.connections.EmailSend1.main[0][0].node).toBe('Merge1');
      expect(result.connections.Postgres1.main[0][0].node).toBe('Merge1');
    });
  });

  describe('Variable Reuse', () => {
    it('should handle same input used multiple times', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/data' });
        const path1 = n8n.httpRequest(webhook, { url: 'https://api.example.com/v1' });
        const path2 = n8n.httpRequest(webhook, { url: 'https://api.example.com/v2' });
        const path3 = n8n.httpRequest(webhook, { url: 'https://api.example.com/v3' });
        const merged = n8n.merge([path1, path2, path3]);
      `;

      // Mapper initialized in beforeEach
      const result = await mapper.mapToWorkflow(script, 'Test variable reuse');

      // Check webhook connects to all three HTTP requests
      expect(result.connections.Webhook1.main[0]).toHaveLength(3);
      expect(result.connections.Webhook1.main[0][0].node).toBe('HttpRequest1');
      expect(result.connections.Webhook1.main[0][1].node).toBe('HttpRequest2');
      expect(result.connections.Webhook1.main[0][2].node).toBe('HttpRequest3');
    });

    it('should handle fan-out and fan-in pattern', async () => {
      const script = `
        const trigger = n8n.webhook({ path: '/fanout' });
        
        // Fan out to multiple operations
        const enriched = n8n.httpRequest(trigger, { url: 'https://api.example.com/enrich' });
        const validated = n8n.code(trigger, { code: 'return items.filter(item => item.json.isValid)' });
        const logged = n8n.postgres.database.insert(trigger, { table: 'all_requests' });
        
        // Further processing on enriched data
        const analyzed = n8n.code(enriched, { code: 'return items.map(item => ({ ...item.json, analyzed: true }))' });
        const stored = n8n.postgres.database.insert(analyzed, { table: 'enriched_data' });
        
        // Fan in - merge all results
        const allDone = n8n.merge([stored, validated, logged]);
      `;

      // Mapper initialized in beforeEach
      const result = await mapper.mapToWorkflow(script, 'Test fan-out fan-in');

      // Check webhook fans out to 3 nodes
      expect(result.connections.Webhook1.main[0]).toHaveLength(3);
      
      // Check the processing chain
      expect(result.connections.HttpRequest1.main[0][0].node).toBe('Code2');
      expect(result.connections.Code2.main[0][0].node).toBe('Postgres2');
      
      // Check all paths merge
      expect(result.connections.Postgres2.main[0][0].node).toBe('Merge1');
      expect(result.connections.Code1.main[0][0].node).toBe('Merge1');
      expect(result.connections.Postgres1.main[0][0].node).toBe('Merge1');
    });
  });

  describe('Node output index handling', () => {
    it('should correctly handle output indices for multi-output nodes', async () => {
      const script = `
        const data = n8n.webhook({ path: '/split' });
        const [batch, done] = n8n.splitInBatches(data, { batchSize: 10 });
        
        const processed = n8n.httpRequest(batch, { url: 'https://api.example.com/process' });
        const summary = n8n.emailSend(done, { to: 'admin@example.com', subject: 'Batch complete' });
      `;

      // Mapper initialized in beforeEach
      const result = await mapper.mapToWorkflow(script, 'Test output indices');

      // Check splitInBatches has two outputs with correct indices
      expect(result.connections.SplitInBatches1.main).toHaveLength(2);
      expect(result.connections.SplitInBatches1.main[0][0]).toEqual({
        node: 'HttpRequest1',
        type: 'main',
        index: 0
      });
      expect(result.connections.SplitInBatches1.main[1][0]).toEqual({
        node: 'EmailSend1',
        type: 'main',
        index: 0
      });
    });
  });
});