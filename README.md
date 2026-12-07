# Bedrock First Person Preview Fix

A Blockbench plugin that shows Minecraft: Bedrock Edition attachables in first person the way the game renders them.

This plugin adds Item 1st Person (Accurate) to the same Bedrock Animation Mode dropdown.

## Install

1. Download `bedrock_first_person_fix.js` from the [latest release](https://github.com/Kaim-Ru/bedrock-first-person-fix/releases/latest).
2. In Blockbench, open `File > Plugins`, then click `Load Plugin from File` and pick the file.

## Usage

1. Open a Bedrock model (an attachable) and switch to the Animate tab.
2. In the Bedrock Animation Mode dropdown, choose Item 1st Person (Accurate).
3. Pick any other mode to go back.

## Development

```sh
npm install
npm run check
npm run format
```

## Credits

Based on [Alien-Edds/blockbench-fp](https://github.com/Alien-Edds/blockbench-fp) (MIT License, Copyright (c) 2026 First Person Workbench contributors). The first-person player bone transforms and camera values come from that project. This version rewrites the plugin around Blockbench's own dropdown and removes the extra panel and animation tools.

## License

[MIT](LICENSE)
