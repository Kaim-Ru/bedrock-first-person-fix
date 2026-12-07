# Bedrock First Person Preview Fix

A Blockbench plugin that shows Minecraft: Bedrock Edition attachables in first person the way the game renders them.

Blockbench's built-in **Item 1st Person** preview places the model with one approximate transform. This plugin adds **Item 1st Person (Accurate)** to the same **Bedrock Animation Mode** dropdown, which uses:

- the player's render scale and eye height
- the first-person hand FOV
- per-bone placement based on each root bone's `binding`

Nothing is written into your model or animations. Exported geometry is unaffected.

## Install

1. Download `bedrock_first_person_fix.js` from the [latest release](https://github.com/Kaim-Ru/bedrock-first-person-fix/releases/latest).
2. In Blockbench, open **File > Plugins**, then click **Load Plugin from File** and pick the file.

## Usage

1. Open a Bedrock model (an attachable) and switch to the **Animate** tab.
2. In the **Bedrock Animation Mode** dropdown, choose **Item 1st Person (Accurate)**.
3. Pick any other mode to go back.

The camera is locked to the player's view while this mode is active.

## Limitations

- Projects linked to a player rig (multi-file attachables) are not supported.
- Root bindings are resolved for `q.item_slot_to_bone_name(c.item_slot)` and literal bone names such as `'rightitem'`. Other Molang expressions are left in place unmoved.

## Development

```sh
npm install
npm run check
npm run format
```

`blockbench-types` is installed for editor autocompletion of Blockbench globals.

## Credits

Based on [Alien-Edds/blockbench-fp](https://github.com/Alien-Edds/blockbench-fp) (MIT License, Copyright (c) 2026 First Person Workbench contributors). The first-person player bone transforms and camera values come from that project. This version rewrites the plugin around Blockbench's own dropdown and removes the extra panel and animation tools.

## License

[MIT](LICENSE)
