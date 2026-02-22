import axios, { AxiosInstance } from 'axios';

export interface ClientConfig {
  baseUrl: string;
  apiKey?: string;
}

export interface Workflow {
  id: string;
  name: string;
  active: boolean;
  nodes: any[];
  connections: any;
  settings?: any;
  staticData?: any;
  tags?: string[];
  createdAt: string;
  updatedAt: string;
  versionId?: string;
  meta?: any;
}

export interface WorkflowListResponse {
  data: Workflow[];
  nextCursor?: string;
}

export interface CreateWorkflowData {
  name: string;
  nodes: any[];
  connections: any;
  settings?: any;
  staticData?: any;
  tags?: string[];
}

export interface UpdateWorkflowData extends Partial<CreateWorkflowData> {
  versionId?: string;
}

export function createClient(config: ClientConfig) {
  const axiosInstance: AxiosInstance = axios.create({
    baseURL: config.baseUrl,
    headers: {
      'Accept': 'application/json',
      'Content-Type': 'application/json',
      ...(config.apiKey && { 'X-N8N-API-KEY': config.apiKey })
    }
  });

  return {
    workflows: {
      list: async (limit = 100, cursor?: string): Promise<WorkflowListResponse> => {
        try {
          const params = new URLSearchParams();
          params.append('limit', limit.toString());
          if (cursor) params.append('cursor', cursor);
          
          const response = await axiosInstance.get('/api/v1/workflows', { params });
          return response.data;
        } catch (error) {
          if (axios.isAxiosError(error)) {
            throw new Error(`Failed to fetch workflows: ${error.response?.data?.message || error.message}`);
          }
          throw error;
        }
      },
      get: async (id: string): Promise<Workflow> => {
        try {
          const response = await axiosInstance.get(`/api/v1/workflows/${id}`);
          return response.data;
        } catch (error) {
          if (axios.isAxiosError(error)) {
            throw new Error(`Failed to fetch workflow: ${error.response?.data?.message || error.message}`);
          }
          throw error;
        }
      },
      create: async (workflow: CreateWorkflowData): Promise<Workflow> => {
        try {
          const response = await axiosInstance.post('/api/v1/workflows', workflow);
          return response.data;
        } catch (error) {
          if (axios.isAxiosError(error)) {
            throw new Error(`Failed to create workflow: ${error.response?.data?.message || error.message}`);
          }
          throw error;
        }
      },
      update: async (id: string, workflow: UpdateWorkflowData): Promise<Workflow> => {
        try {
          // First fetch the original workflow
          const originalResponse = await axiosInstance.get(`/api/v1/workflows/${id}`);
          const original = originalResponse.data;
          
          // Only merge the fields that can be updated
          const merged = {
            name: workflow.name || original.name,
            nodes: workflow.nodes || original.nodes,
            connections: workflow.connections || original.connections,
            settings: workflow.settings || original.settings,
            staticData: workflow.staticData || original.staticData,
          };
          
          const response = await axiosInstance.put(`/api/v1/workflows/${id}`, merged);
          return response.data;
        } catch (error) {
          if (axios.isAxiosError(error)) {
            throw new Error(`Failed to update workflow: ${error.response?.data?.message || error.message}`);
          }
          throw error;
        }
      },
      delete: async (id: string): Promise<void> => {
        try {
          await axiosInstance.delete(`/api/v1/workflows/${id}`);
        } catch (error) {
          if (axios.isAxiosError(error)) {
            throw new Error(`Failed to delete workflow: ${error.response?.data?.message || error.message}`);
          }
          throw error;
        }
      },
      execute: async (_id: string, _data?: any) => null
    }
  };
}