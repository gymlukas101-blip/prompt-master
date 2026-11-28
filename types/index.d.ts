export type Phase = 'idle' | 'working' | 'asking' | 'armed' | 'typing' | 'review'

/** A rewrite held in the band, and the caught draft it came from, if any. */
export type Review = { text: string; draft: string | null }

declare module 'claude-code' {
  interface PluginState {
    'prompt-master': {
      phase: Phase
      original: string | null
      note: string
      isPlain: boolean
      frame: number
      review: Review | null
    }
  }
}
