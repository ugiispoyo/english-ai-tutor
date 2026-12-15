import OpenAI from 'openai';
import { env } from '../config/env.js';

export const nvidiaClient = new OpenAI({
  apiKey: env.NVIDIA_API_KEY,
  baseURL: env.NVIDIA_BASE_URL,
  timeout: env.NVIDIA_TIMEOUT_MS,
  maxRetries: 0,
});
