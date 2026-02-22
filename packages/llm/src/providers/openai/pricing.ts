import { ModelPricing } from '../../types.js';

// OpenAI pricing as of current knowledge (prices per million tokens in USD)
export const OPENAI_PRICING: Record<string, ModelPricing> = {
  'gpt-5-nano': {
    inputTokensPerMillion: 0.05,
    outputTokensPerMillion: 0.4
  },
  'gpt-5-mini': {
    inputTokensPerMillion: 0.25,
    outputTokensPerMillion: 2
  },
  'gpt-5': {
    inputTokensPerMillion: 1.25,
    outputTokensPerMillion: 10
  },
  'gpt-5.2': {
    inputTokensPerMillion: 2.50,
    outputTokensPerMillion: 10
  },
};

export function getOpenAIPricing(model: string): ModelPricing {
  // Convert full model name with date to simplified name
  const simplifiedModelName = simplifyOpenAIModelName(model);
  
  const pricing = OPENAI_PRICING[simplifiedModelName];
  if (pricing) {
    return pricing;
  } else {
    throw new Error(`No OpenAI pricing found for model: ${model}`);
  }
}

function simplifyOpenAIModelName(fullModelName: string): string {
  // Map full model names to simplified versions
  const modelMappings: Record<string, string> = {
    // GPT-4 models
    'gpt-4-0613': 'gpt-4',
    'gpt-4-0314': 'gpt-4',
    'gpt-4-1106-preview': 'gpt-4-turbo-preview',
    'gpt-4-0125-preview': 'gpt-4-turbo-preview',
    'gpt-4-turbo-2024-04-09': 'gpt-4-turbo',
    'gpt-4o-2024-05-13': 'gpt-4o',
    'gpt-4o-2024-08-06': 'gpt-4o',
    'gpt-4o-mini-2024-07-18': 'gpt-4o-mini',
    
    // GPT-3.5 models
    'gpt-3.5-turbo-0613': 'gpt-3.5-turbo',
    'gpt-3.5-turbo-0301': 'gpt-3.5-turbo',
    'gpt-3.5-turbo-1106': 'gpt-3.5-turbo',
    'gpt-3.5-turbo-16k': 'gpt-3.5-turbo',
    'gpt-3.5-turbo-16k-0613': 'gpt-3.5-turbo',
    
    // O1 models
    'o1-2024-12-17': 'o1',
    'o1-mini-2024-09-12': 'o1-mini',
    'o1-preview-2024-09-12': 'o1-preview',
    
    // Direct mappings for simplified names
    'gpt-4': 'gpt-4',
    'gpt-4o': 'gpt-4o',
    'gpt-4o-mini': 'gpt-4o-mini',
    'gpt-4-turbo': 'gpt-4-turbo',
    'gpt-4-turbo-preview': 'gpt-4-turbo-preview',
    'gpt-3.5-turbo': 'gpt-3.5-turbo',
    'gpt-3.5-turbo-0125': 'gpt-3.5-turbo-0125',
    'o1': 'o1',
    'o1-mini': 'o1-mini',
    'o1-preview': 'o1-preview',
    'gpt-5.2': 'gpt-5.2'
  };

  const name = modelMappings[fullModelName];
  if (name) {
    return name;
  } else {
    // If no mapping found, try to use the model name as-is
    // This allows for new models that we haven't added mappings for yet
    if (OPENAI_PRICING[fullModelName]) {
      return fullModelName;
    }
    throw new Error(`Unknown OpenAI model name: ${fullModelName}`);
  }
}