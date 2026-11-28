# Prompt Master

A Claude Code mod that adds a **Prompt Master** button in the row above the prompt box. Type a rough prompt, press the button, and the draft in the box is replaced with a clearer version for you to read before you send it. Nothing is ever rewritten on its way out.

- When a draft leaves out something only you know (who it is for, tone, length), it asks up to three quick questions first. Dismiss a question and it rewrites with what it has.
- While it works, your draft is shown struck through where the app supports it.
- **Undo** puts your original draft back; **Cancel** stops a rewrite in flight.
- `/prompt-master <rough prompt>` does the same rewrite where the button cannot read the box.
- Slash commands and drafts over 6,000 characters are left alone.
- Each press is one or two small model calls (Sonnet by default; Haiku or Opus in the mod's settings).
- Settings: **Ask before rewriting** (on by default) and **Rewrite layout** (`natural` sentences, or `structured` Task / Context / Format parts).

## Install

At the prompt of a terminal session:

```
/plugin install prompt-master --marketplace gymlukas101-blip/prompt-master
```

Answer `y` to add the marketplace, then choose a scope (user, to have it everywhere).

From a shell:

```
claude plugin install prompt-master --marketplace gymlukas101-blip/prompt-master
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `gymlukas101-blip/prompt-master`, then Add plugin.
