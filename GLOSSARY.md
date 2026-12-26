# Hermes plugins

The words the plugins in this repository share with their users. So far they are those of the Companions page, which gives each Hermes profile a 3D presence.

## Language

**Companion**:
One Hermes profile's avatar configuration: its **Avatar**, **Clips**, voice, backdrop and options. A profile has one at most, keyed by the profile's name.
_Avoid_: Character, persona, bot

**Default companion**:
The **Companion** of every profile that has no configuration of its own.
_Avoid_: Fallback, placeholder

**Avatar**:
The 3D model of a **Companion**, a VRM file.
_Avoid_: Character, figure

**Clip**:
One body animation, a `.vrma` file.
_Avoid_: Motion, animation

**State**:
What the **Stage** is doing: `idle`, `listening`, `thinking` or `talking`. Each loops a **Clip**.
_Avoid_: Mode, status

**Gesture**:
A named **Clip** played once over the current **State**, such as a nod.
_Avoid_: Action, emote

**Emotion**:
A face expression held while a sentence is spoken.
_Avoid_: Mood, expression

**Marker**:
An inline token in the agent's reply that names an **Emotion** or a **Gesture**.
_Avoid_: Tag, cue

**Current session**:
The ordinary Hermes session a profile's **Companion** resumes. A profile has one at most, and a new conversation replaces it.
_Avoid_: Active session, chat, thread

**Transcript**:
What the user and the agent said in the **Current session**, with the tools the agent called.
_Avoid_: History, log

**Stage**:
The 3D view and everything drawn in it.
_Avoid_: Scene, viewport

**Secondary motion**:
The simulated movement of an **Avatar**'s hair, cloth and accessories.
_Avoid_: Physics
