# The interface uses Solid and ui-sdk; playing does not

Menus, settings, the sheet panel and the rest of the interface are HTML/CSS built with Solid 2 and ui-sdk. Solid updates only what changed and was chosen over React, which V1 used. ui-sdk supplies the hard behaviours we would otherwise write, such as a panel that can be dragged and resized by mouse, touch or keyboard.

Note input, audio and 3D drawing are plain TypeScript outside both. No note ever waits for an interface update.

## Consequences

- ui-sdk is in beta and first appeared in November 2026, and the Vite plugin for Solid 2 is still a pre-release. We pin exact versions and accept some breakage, because only the interface depends on them.
- Piano keys are handled by our own input code, not ui-sdk's shortcut registry.
