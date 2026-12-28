# Design notes

The app answers one question: how much to charge for a portion. That figure leads the recipe, stays pinned while editing, and is the only large coloured number.

## Decisions

- **Colour.** Neutral grays carry the interface. A muted wine (`#6B3F48` light, `#C2A7AB` dark) marks the main action, the selection and the key figure. No gradients, glows or coloured shadows. Dark mode is charcoal, not black.
- **Contrast.** `src/ui/theme.test.ts` checks 4.5:1 for text and 3:1 for controls in both themes, and limits saturation.
- **Theme.** Claro, Oscuro or Sistema, first in Ajustes. The splash uses the same colour in both themes and stays until the saved choice is loaded, so the wrong theme is never shown.
- **Type.** Figtree, bundled, in two weights and four main sizes. Tab labels are 12 pt.
- **Actions.** One primary action per screen. Duplicate, share and delete live in a menu. Touch targets are 48 dp; filter chips are 40 dp with extended touch area.
- **Safety.** Leaving with unsaved edits asks first. Something in use cannot be deleted, and the message names the recipes. Importing states what will be replaced.

## Architecture

`app/` routes → `src/features` → `src/ui`. `src/state` owns the database and is the only way to read or change recipes, ingredients and settings. Screens call the device adapters in `src/data` (photos, files, draft) directly, and show the message of a `RuleError`. `src/domain` holds every calculation, has no framework imports (enforced by ESLint) and is tested with plain Node. Repository tests run on a real SQLite engine.

A few choices that are easy to miss:

- **Draft file.** The recipe being edited is written to disk before the camera opens, because Android may close the app meanwhile. It is restored at the next start.
- **Rescue copy.** If the database cannot be opened, the raw files can be shared as a ZIP. Android backup is off, so the phone holds the only copy.
- **Numbers.** Fields group thousands as you type. A typed dot is the decimal mark, and a hint explains it when the result could be mistaken for thousands.

## Credits

Design guidance: [mobile-app-ui-design](https://github.com/ceorkm/mobile-app-ui-design), [expo-native-ui](https://github.com/expo/skills) and [ux-heuristics](https://github.com/wondelai/skills).
