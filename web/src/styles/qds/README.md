# Quantum Design System tokens

`colors.css`, `typography.css`, `spacing.css` and `effects.css` are byte-for-byte
copies of the Quantum Design System's token files, taken from `tokens/` in
`QDev-Inc/qdev-home` (the quantumdev.io site), which copies them from the Claude
Design project "Quantum Design System". Do not edit them here. To update, copy
the four files again.

`fonts.css` differs from the system's only in its `url()` paths: it declares the
self-hosted fonts in `web/src/fonts/` (SIL Open Font License, see `OFL.txt`
there), as the system's readme instructs.

The files are imported unlayered by `src/app/globals.css`, so where a token
shares a name with a Tailwind theme variable the system's value wins. That is
deliberate: `text-sm`, `rounded-lg`, `leading-tight`, `max-w-md` and the like
carry the system's scale. `globals.css` lists the names involved.
