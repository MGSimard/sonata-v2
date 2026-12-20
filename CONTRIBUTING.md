# Contributing

Thanks for helping improve Sonata. The easiest way to contribute is to report a problem, suggest an improvement, or share a keyboard sheet.

## Report a bug or suggest a change

[Open a GitHub issue](https://github.com/MGSimard/sonata-v2/issues/new). Search existing issues first so related reports can stay together. Say which of these it is, and include enough detail for someone else to understand or reproduce it:

- **Bug**: what you expected, what happened, and steps to reproduce it. Include your browser, device, and console errors when relevant.
- **Feature**: the situation you want to improve and what outcome you are looking for.
- **Performance**: what feels slow or stutters, where it happens, and your device/browser. Measurements or a short recording help.
- **Sheet**: a song arrangement for Sonata's computer-keyboard layout. Include the sheet text, title, composer, source/arranger credit, and any useful playability notes.

These are kinds of report, not required title prefixes. A maintainer may add triage labels after review. Please don't add maintainer triage labels yourself unless asked.

Issues that do not say what kind of report they are, or that lack the detail to act on, may be closed after maintainers ask for clarification. If you can, edit the issue or reply with the missing details so it can be reconsidered.

## Share a sheet

For a new arrangement or a correction to an existing one, open a **Sheet** issue first and paste the proposed content there. This gives maintainers a chance to check formatting, attribution, and whether it fits the collection. A maintainer may invite you to submit a pull request once the contribution is clear. Do not include sheet music or arrangements unless you have the right to share them; credit the composer and arrangement source.

## Propose a Scene

Use the brief in [Build a new Scene](docs/scenes/README.md) in your feature issue. Start with why someone would choose to play there. A written idea is enough to start the discussion.

If you're exploring the look of a Scene, the [reference sheet template and generation prompt](docs/scenes/guides/references.md#reference-sheet-template) work without access to earlier artwork.

## Pull requests

Pull requests are welcome for changes discussed in an issue or for a small, self-contained fix. Link the relevant issue, explain what changed, and include screenshots or steps to review visible changes. Keep the diff focused. For code changes, run the relevant checks from the README when practical.

## Labels and project tracking

The issue tracker uses labels to route work. New reports start in maintainer triage; maintainers use `needs-info`, `ready-for-agent`, `ready-for-human`, and `wontfix` as the report moves forward. See [the label map](docs/agents/triage-labels.md) and [issue-tracker notes](docs/agents/issue-tracker.md) for the mapping and maintainer workflow.
