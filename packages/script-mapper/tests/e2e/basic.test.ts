import { describe, it, expect, beforeEach } from 'bun:test';
import { ScriptMapper } from '../../src';

describe('Basic ScriptMapper Test', () => {
  let mapper: ScriptMapper;

  beforeEach(() => {
    mapper = new ScriptMapper();
  });

  it('should create a simple workflow', async () => {
    const script = `
      const webhook = n8n.webhook({ path: '/test' });
    `;

    try {
      const result = await mapper.mapToWorkflow(script, 'Basic test');
      console.log('Result:', result);
      expect(result).toBeDefined();
      expect(result.nodes).toBeDefined();
      expect(result.nodes).toHaveLength(1);
    } catch (error) {
      console.error('Error:', error);
      throw error;
    }
  });
});