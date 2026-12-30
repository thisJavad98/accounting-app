# Spending assistant assets

The WebP atlas contains eight transparent poses each for Katayoun and Eskandar. ImageGen produced the original artwork for Dakhl. The first row per cat contains a closed mouth, two open mouth shapes and a blink. The next row contains the goodbye, crouch, jump and wave poses.

The Persian dialogue lives in `src/lib/cat-dialogue.ts`. Each cue has two complete readings. The first uses the cat name and cue key, and the alternate adds `-2` before the extension. The app alternates per cat and cue within the tab. The app plays the clips locally. Update the service worker cache version and list when replacing or adding lines.

Katayoun uses the Parisa Persian voice. [Powered by tiny-ava (Mehdi Allahyari / OncillaAI)](https://huggingface.co/mehdi-hf/tiny-ava), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The readings use custom phonemes, timing and pitch contours. Two clips include a voiced meow.

Eskandar uses [Piper Ganji](https://huggingface.co/rhasspy/piper-voices/tree/main/fa/fa_IR/ganji/medium). His dialogue has been edited for pauses, emphasis and intonation.

Both voices were rendered offline and normalized for playback. No speech models ship with the app.
