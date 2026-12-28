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

**Backdrop**:
The image behind an **Avatar** on the **Stage**. A **Companion** without one shows the page's own background.
_Avoid_: Background, wallpaper, scene

**Clip**:
One body animation: a `.vrma` file, or an `.fbx` downloaded from Mixamo, which is fitted to the **Avatar** that plays it.
_Avoid_: Motion, animation

**Arm offset**:
How much further out an **Avatar**'s upper arms turn in every **Clip**, so that they clear its body. Sized from its torso, and zero when they are clear already.
_Avoid_: Arm spread, push-out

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

**Voice**:
What a **Companion** says its replies aloud with: the voice the user chose for it, of the speech provider its profile's Hermes config names, or else the one that config names.
_Avoid_: Speaker, TTS

**Spoken style**:
A **Companion**'s option that asks its profile for replies written to be said aloud. It rides in a section the plugin adds to the system prompt of a session the page creates, and holds for that conversation from its start.

**Subtitle**:
The sentence of a reply that is being heard, shown over the **Stage**.
_Avoid_: Caption

**Lip sync**:
The movement of an **Avatar**'s mouth with the sound of its **Voice**.
_Avoid_: Visemes, mouth animation

**Stage**:
The 3D view and everything drawn in it.
_Avoid_: Scene, viewport

**Secondary motion**:
The simulated movement of an **Avatar**'s hair, cloth and accessories.
_Avoid_: Physics

**Vitals**:
What an **Avatar** does by itself over any **Clip**: it blinks, breathes, shifts its weight and looks towards the camera.
_Avoid_: Idle motion, idle animation

**Wind**:
The light, varying push of air that keeps **Secondary motion** going when the body is still.
_Avoid_: Breeze, external force
