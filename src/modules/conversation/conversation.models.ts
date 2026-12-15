export const conversationModels = [
  {
    id: 'google/gemma-3-4b-it',
    name: 'Gemma 3 4B',
    enableThinking: null,
  },
  {
    id: 'google/gemma-3-12b-it',
    name: 'Gemma 3 12B',
    enableThinking: null,
  },
  {
    id: 'nvidia/nemotron-3.5-lightning-30b-a3b',
    name: 'Nemotron Lightning',
    enableThinking: false,
  },
  {
    id: 'minimaxai/minimax-m3.1-flash',
    name: 'MiniMax Flash',
    enableThinking: null,
  },
  {
    id: 'qwen/qwen4-35b-a3b',
    name: 'Qwen4 35B',
    enableThinking: null,
  },
  {
    id: 'thinkingmachines/inkling-2-mini',
    name: 'Inkling 2 Mini',
    enableThinking: null,
  },
  {
    id: 'thinkingmachines/inkling-2-small',
    name: 'Inkling 2 Small',
    enableThinking: null,
  },
] as const;

export type ConversationModel = (typeof conversationModels)[number];

export type ConversationModelId = ConversationModel['id'];
