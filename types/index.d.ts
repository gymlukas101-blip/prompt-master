export type Phase = 'idle' | 'working' | 'asking' | 'armed' | 'typing'

declare module 'claude-code' {
  interface PluginState {
    'prompt-master': {
      phase: Phase
      original: string | null
      note: string
      isPlain: boolean
    }
  }
}
