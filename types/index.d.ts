export type Phase = 'idle' | 'working' | 'typing'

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
