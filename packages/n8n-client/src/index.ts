import axios, { AxiosInstance } from 'axios';

export * from './client';

export interface N8nClientOptions {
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

export class N8nClient {
  private axiosInstance: AxiosInstance;

  constructor(options: N8nClientOptions) {
    this.axiosInstance = axios.create({
      baseURL: options.baseUrl,
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
        ...(options.apiKey && { 'X-N8N-API-KEY': options.apiKey })
      }
    });
  }

  async getWorkflows(limit = 100, cursor?: string): Promise<WorkflowListResponse> {
    try {
      const params = new URLSearchParams();
      params.append('limit', limit.toString());
      if (cursor) params.append('cursor', cursor);
      
      const response = await this.axiosInstance.get('/api/v1/workflows', { params });
      return response.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new Error(`Failed to fetch workflows: ${error.response?.data?.message || error.message}`);
      }
      throw error;
    }
  }

  async getWorkflow(id: string): Promise<Workflow> {
    try {
      const response = await this.axiosInstance.get(`/api/v1/workflows/${id}`);
      return response.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new Error(`Failed to fetch workflow: ${error.response?.data?.message || error.message}`);
      }
      throw error;
    }
  }

  async createWorkflow(workflow: CreateWorkflowData): Promise<Workflow> {
    try {
      const response = await this.axiosInstance.post('/api/v1/workflows', workflow);
      return response.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new Error(`Failed to create workflow: ${error.response?.data?.message || error.message}`);
      }
      throw error;
    }
  }

  async updateWorkflow(id: string, workflow: UpdateWorkflowData): Promise<Workflow> {
    try {
      // First fetch the original workflow
      const originalResponse = await this.axiosInstance.get(`/api/v1/workflows/${id}`);
      const original = originalResponse.data;
      
      // Merge the updates with the original, excluding read-only and problematic fields
      const { 
        id: _id, 
        createdAt, 
        updatedAt, 
        versionId,
        active,
        tags,
        pinData,
        sharedWithProjects,
        homeProject,
        usedCredentials,
        shared,
        isArchived,
        triggerCount,
        meta,
        ...editableOriginal 
      } = original;
      
      const merged = {
        ...editableOriginal,
        ...workflow
      };
      
      
      const response = await this.axiosInstance.put(`/api/v1/workflows/${id}`, merged);
      return response.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new Error(`Failed to update workflow: ${error.response?.data?.message || error.message}`);
      }
      throw error;
    }
  }

  async executeWorkflow(_id: string, _data?: any): Promise<any> {
    // Execute workflow
    throw new Error('Not implemented');
  }
}