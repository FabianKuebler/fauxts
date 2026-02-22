import { describe, it, expect, beforeEach } from 'bun:test';
import { ScriptMapper } from '../../src';

describe('ScriptMapper - Parameter Types', () => {
  let mapper: ScriptMapper;

  beforeEach(() => {
    mapper = new ScriptMapper();
  });
  describe('2.1 String Parameters', () => {
    it('should handle static string parameters', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/slack' });
        const sent = n8n.slack.message.send(webhook, { 
          channel: '#general',
          text: 'Hello World'
        });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test string parameters');

      const slackNode = result.nodes.find(n => n.type === 'n8n-nodes-base.slack');
      expect(slackNode?.parameters).toMatchObject({
        channel: '#general',
        text: 'Hello World'
      });
    });

    it('should handle expression string parameters', async () => {
      const script = `
        const webhook = n8n.webhook({ path: '/notify' });
        const sent = n8n.slack.message.send(webhook, { 
          channel: n8n.Expression('{{$json.channel}}'),
          text: n8n.Expression('New order from {{$json.customer_name}}')
        });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test expression strings');

      const slackNode = result.nodes.find(n => n.type === 'n8n-nodes-base.slack');
      expect(slackNode?.parameters).toMatchObject({
        channel: '={{$json.channel}}',
        text: '=New order from {{$json.customer_name}}'
      });
    });
  });

  describe('2.2 Numeric Parameters', () => {
    it('should handle integer and float parameters', async () => {
      const script = `
        const data = n8n.webhook({ path: '/batch' });
        const [batches, done] = n8n.splitInBatches(data, { 
          batchSize: 100,
          options: {}
        });
        const delayed = n8n.wait(batches, {
          unit: 'seconds',
          amount: 2.5
        });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test numeric parameters');

      const splitNode = result.nodes.find(n => n.type === 'n8n-nodes-base.splitInBatches');
      expect(splitNode?.parameters.batchSize).toBe(100);

      const waitNode = result.nodes.find(n => n.type === 'n8n-nodes-base.wait');
      expect(waitNode?.parameters.amount).toBe(2.5);
    });
  });

  describe('2.3 Boolean Parameters', () => {
    it('should handle boolean parameters', async () => {
      const script = `
        const webhook = n8n.webhook({ 
          path: '/api',
          httpMethod: 'POST',
          responseMode: 'onReceived',
          options: {
            rawBody: true,
            includeResponseHeaders: false
          }
        });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test boolean parameters');

      const webhookNode = result.nodes.find(n => n.type === 'n8n-nodes-base.webhook');
      expect(webhookNode?.parameters.options).toMatchObject({
        rawBody: true,
        includeResponseHeaders: false
      });
    });
  });

  describe('2.4 Options (Enums)', () => {
    it('should handle enum/option parameters', async () => {
      const script = `
        const data = n8n.webhook({ path: '/request' });
        const response = n8n.httpRequest(data, { 
          url: 'https://api.example.com',
          method: 'POST',
          authentication: 'predefinedCredentialType',
          nodeCredentialType: 'httpBasicAuth'
        });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test enum parameters');

      const httpNode = result.nodes.find(n => n.type === 'n8n-nodes-base.httpRequest');
      expect(httpNode?.parameters.method).toBe('POST');
      expect(httpNode?.parameters.authentication).toBe('predefinedCredentialType');
    });
  });

  describe('2.5 MultiOptions (Array of Enums)', () => {
    it('should handle multi-option parameters', async () => {
      const script = `
        const data = n8n.webhook({ path: '/data' });
        const filtered = n8n.itemLists.removeDuplicates(data, {
          compare: 'allFieldsExcept',
          fieldsToExclude: ['timestamp', 'id', 'uuid'],
          options: {
            removeOtherFields: false,
            disableDotNotation: true
          }
        });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test multi-options');

      const node = result.nodes.find(n => n.type === 'n8n-nodes-base.itemLists');
      expect(node?.parameters.fieldsToExclude).toEqual(['timestamp', 'id', 'uuid']);
    });
  });

  describe('2.6 Collection (Nested Objects)', () => {
    it('should handle nested object parameters', async () => {
      const script = `
        const data = n8n.webhook({ path: '/auth' });
        const response = n8n.httpRequest(data, {
          url: 'https://api.example.com',
          authentication: 'genericCredentialType',
          genericAuthType: 'httpHeaderAuth',
          sendHeaders: true,
          headerParameters: {
            parameters: [
              { name: 'X-API-Key', value: 'secret123' },
              { name: 'X-Client-ID', value: 'client456' }
            ]
          }
        });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test collection parameters');

      const httpNode = result.nodes.find(n => n.type === 'n8n-nodes-base.httpRequest');
      expect(httpNode?.parameters.headerParameters).toMatchObject({
        parameters: [
          { name: 'X-API-Key', value: 'secret123' },
          { name: 'X-Client-ID', value: 'client456' }
        ]
      });
    });
  });

  describe('2.7 FixedCollection', () => {
    it('should handle fixed collection parameters', async () => {
      const script = `
        const data = n8n.webhook({ path: '/query' });
        const results = n8n.postgres.database.select(data, {
          table: 'users',
          returnAll: false,
          limit: 50,
          options: {
            queryBatching: 'transaction',
            detailedOutput: true
          },
          where: {
            conditions: [
              {
                column: 'status',
                operator: 'equal',
                value: 'active'
              },
              {
                column: 'created_at',
                operator: 'moreThan',
                value: '2024-01-01'
              }
            ]
          }
        });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test fixed collection');

      const dbNode = result.nodes.find(n => n.type === 'n8n-nodes-base.postgres');
      expect(dbNode?.parameters.where.conditions).toHaveLength(2);
      expect(dbNode?.parameters.where.conditions[0]).toMatchObject({
        column: 'status',
        operator: 'equal',
        value: 'active'
      });
    });
  });

  describe('2.8 AssignmentCollection', () => {
    it('should handle assignment collection parameters', async () => {
      const script = `
        const data = n8n.webhook({ path: '/transform' });
        const transformed = n8n.set(data, {
          assignments: {
            assignments: [
              { id: '1', name: 'status', value: 'processed', type: 'string' },
              { id: '2', name: 'count', value: 42, type: 'number' },
              { id: '3', name: 'isActive', value: true, type: 'boolean' },
              { id: '4', name: 'metadata', value: { source: 'api', version: 2 }, type: 'object' }
            ]
          },
          options: {
            dotNotation: false
          }
        });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test assignment collection');

      const setNode = result.nodes.find(n => n.type === 'n8n-nodes-base.set');
      expect(setNode?.parameters.assignments.assignments).toHaveLength(4);
      expect(setNode?.parameters.assignments.assignments[0]).toMatchObject({
        name: 'status',
        value: 'processed',
        type: 'string'
      });
      expect(setNode?.parameters.assignments.assignments[1]).toMatchObject({
        name: 'count',
        value: 42,
        type: 'number'
      });
    });
  });

  describe('2.9 Filter Type', () => {
    it('should handle filter type parameters', async () => {
      const script = `
        const data = n8n.webhook({ path: '/filter' });
        const filtered = n8n.filter(data, {
          conditions: {
            conditions: [
              {
                leftValue: '={{$json.age}}',
                rightValue: 18,
                operator: {
                  type: 'number',
                  operation: 'gte',
                  singleValue: true
                }
              },
              {
                leftValue: '={{$json.country}}',
                rightValue: 'US',
                operator: {
                  type: 'string',
                  operation: 'equals',
                  singleValue: true
                }
              }
            ],
            combinator: 'and'
          },
          options: {}
        });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test filter type');

      const filterNode = result.nodes.find(n => n.type === 'n8n-nodes-base.filter');
      expect(filterNode?.parameters.conditions.conditions).toHaveLength(2);
      expect(filterNode?.parameters.conditions.combinator).toBe('and');
      expect(filterNode?.parameters.conditions.conditions[0]).toMatchObject({
        leftValue: '={{$json.age}}',
        rightValue: 18,
        operator: {
          type: 'number',
          operation: 'gte',
          singleValue: true
        }
      });
    });
  });

  describe('Complex nested parameters', () => {
    it('should handle deeply nested parameters with expressions', async () => {
      const script = `
        const data = n8n.webhook({ path: '/complex' });
        const result = n8n.httpRequest(data, {
          url: n8n.Expression('https://{{$json.domain}}/api/v{{$json.version}}'),
          method: 'POST',
          sendBody: true,
          contentType: 'json',
          body: {
            user: {
              id: n8n.Expression('{{$json.userId}}'),
              profile: {
                name: n8n.Expression('{{$json.firstName}} {{$json.lastName}}'),
                preferences: {
                  notifications: true,
                  language: 'en'
                }
              }
            },
            metadata: {
              timestamp: n8n.Expression('{{$now}}'),
              source: 'api'
            }
          }
        });
      `;

      const result = await mapper.mapToWorkflow(script, 'Test deeply nested parameters');

      const httpNode = result.nodes.find(n => n.type === 'n8n-nodes-base.httpRequest');
      expect(httpNode?.parameters.url).toBe('=https://{{$json.domain}}/api/v{{$json.version}}');
      expect(httpNode?.parameters.body).toMatchObject({
        user: {
          id: '={{$json.userId}}',
          profile: {
            name: '={{$json.firstName}} {{$json.lastName}}',
            preferences: {
              notifications: true,
              language: 'en'
            }
          }
        },
        metadata: {
          timestamp: '={{$now}}',
          source: 'api'
        }
      });
    });
  });
});