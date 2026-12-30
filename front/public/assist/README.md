# Spending assistant assets

The WebP atlas contains eight transparent poses each for Katayoun and Eskandar. ImageGen produced the original artwork for Dakhl. The first row per cat contains a closed mouth, two open mouth shapes and a blink. The next row contains the goodbye, crouch, jump and wave poses.

The Persian dialogue lives in `src/lib/cat-dialogue.ts`. Each cue has two complete readings. The first uses the cat name and cue key, and the alternate adds `-2` before the extension. The app alternates per cat and cue within the tab. The app plays the clips locally. Update the service worker cache version and list when replacing or adding lines.

The clips use offline Piper synthesis with manual Persian pronunciation, natural pitch, pitch-preserving tempo adjustments for each line, short pauses between phrases, quiet lead-ins and tails, and loudness normalization. Katayoun uses [Mana](https://huggingface.co/MahtaFetrat/Mana-Persian-Piper) by Mahta Fetrat et al. Eskandar uses [Ganji](https://huggingface.co/rhasspy/piper-voices/tree/main/fa/fa_IR/ganji/medium). The speech models are not included in the app.

For the Mana model see [Fetrat, Navabi, Dehghanian, Abolghasemi and Rabiee (2025), arXiv 2512.08006](https://arxiv.org/abs/2512.08006).
