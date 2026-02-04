// Repository definition from repos.yaml
export interface Repository {
  name: string;
  repo: string;
  branch: string;
  docs_path: string;
  extractors: ('markdown' | 'typedoc' | 'openapi')[];
  internalDomains?: string[];
  /** Categories to mark as optional (excluded from llms-full.txt) */
  optionalCategories?: string[];
  metadata?: {
    description?: string;
    website?: string;
  };
}

// repos.yaml root structure
export interface ReposConfig {
  version: '1';
  repositories: Repository[];
}

// Environment variable configuration
export interface EnvConfig {
  LLMS_MODEL: string;
  LLMS_CONCURRENCY: number;
  LLMS_MAX_SIZE: number;
  LLMS_CACHE_DIR: string;
  LLMS_OUTPUT_DIR: string;
  LLMS_TOKEN_BUDGET: number;
  LLMS_SKIP_LLM: boolean;
  // LLM client config
  LLMS_API_KEY?: string;
  LLMS_MAX_RETRIES: number;
  LLMS_TIMEOUT_MS: number;
}
