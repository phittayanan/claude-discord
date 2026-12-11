export type SendStatus = { kind: 'idle' | 'sending' | 'sent' | 'error' | 'warn'; text: string }

declare module 'claude-code' {
  interface PluginState {
    'discord-draft': { draft: Shaped<string>; basis: Shaped<string>; status: Shaped<SendStatus> }
  }
}
