# Prompt Master

A Claude Code mod that adds a **✦ Prompt Master** button in the row above the prompt box. Press it and your rough prompt is read, you are asked what only you know, and a clearer version is put in the prompt box for you to read before you send it. Nothing is ever rewritten on its way out.

- **The button.** An orange pill, as in the video it is modelled on. In a local desktop session and in the terminal the mod draws it itself: a glint crosses the label, the star twinkles, it lifts under the pointer, flashes on a click and shimmers while it works. A cloud session's page runs none of a mod's drawing code, so there it is the app's own button with an orange label inside an orange outline, and the glint is drawn frame by frame: one sweep after a press and now and then at rest, and without pause while a rewrite is in flight.
- **Reading your draft.** In a local session and the terminal the prompt box is read directly: type, press the button, and the rewrite replaces your draft. A cloud session does not let a mod read the prompt box, so there the button arms for one draft: press it, then press Enter on your rough prompt. The draft is caught before it is sent, rewritten, and put back in the box for you to check. If the rewrite fails or you cancel, your draft goes back. It stands down by itself after two minutes, and you can type the rough prompt into a field of the mod's own instead.
- **When the app will not take the rewrite.** An app can refuse a write to a prompt box that already holds a draft. The rewrite then appears on a card above the box with **Send it**, **Put it in the box**, **Copy** and **Discard**. Nothing is sent until you press Send.
- **Questions.** When a draft leaves out something only you know (who it is for, tone, length), it asks up to three quick questions first. Dismiss a question and it rewrites with what it has.
- **Undo** puts your original draft back; **Cancel** stops a rewrite in flight.
- `/prompt-master <rough prompt>` does the same rewrite from the keyboard.
- Slash commands and drafts over 6,000 characters are left alone.
- Each press is one or two small model calls (Sonnet by default; Haiku or Opus in the mod's settings).

## Sounds

Four short sounds (press, question, done, error) live in `sounds/`. They were synthesized for this mod with ffmpeg from plain sine tones; nothing is sampled or licensed from anyone. Claude Code plays them on the machine it runs on, which today means macOS; a cloud session is silent. In the desktop app the mod also sets one synthesized cue for the moment a question appears, which the app plays once you turn on the speaker in the session's title bar; that uses the session's one theme slot. Switch all of it off with the **Sound effects** setting.

## Settings

- **Rewriting model**: `haiku`, `sonnet` (default) or `opus`.
- **Ask before rewriting**: on by default.
- **Rewrite layout**: `natural` sentences (default), or `structured` Task / Context / Format parts.
- **Sound effects**: on by default.
- **Animation**: on by default.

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

In the desktop app: start a **Local** session in the Code tab, then type the `/plugin install` line above into the prompt box. Once the marketplace is added, the plugin also shows under **+** next to the prompt box, in **Add plugins**. Plugins installed on your computer do not load in cloud sessions.
