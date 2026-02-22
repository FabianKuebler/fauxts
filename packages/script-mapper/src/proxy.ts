import type { Expression, Tool, NodeOutput } from './types';
import type { WorkflowContext } from './workflow-context';

export function createN8nProxy(context: WorkflowContext): any {
  const createProxyHandler = (path: string = ''): ProxyHandler<any> => ({
    get(_target, prop: string) {
      if (prop === 'Expression') {
        return (value: string): Expression => ({
          __n8nExpression: true,
          value
        });
      }

      if (prop === 'newTool') {
        return (params) => context.createTool(params);
      }

      if (prop === 'agent') {
        return (input, params) => context.createAgent(input, params);
      }

      if (prop === 'chatAgent') {
        return (params) => context.createChatAgent(params);
      }

      const newPath = path ? `${path}.${prop}` : prop;

      return new Proxy(() => { }, {
        get: createProxyHandler(newPath).get,
        apply: (_target, _thisArg, args) => {
          const activeContext = args?.[0]?.context ?? context
          return activeContext.createNode(newPath, args);
        }
      });
    }
  });

  return new Proxy({}, createProxyHandler());
}
