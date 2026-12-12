---
name: browse-artwork
description: List the source artwork available to GenshinWallGen.
---

# Browse Artwork

MCP: `genshinwallgen_list_source_images` returns filenames; read metadata with
`resources/read` on `genshinwallgen://source/{encoded-name}`.

CLI: `npm run cli -- new design.gwg --character furina` resolves built-in art.
Artwork is selected by filename in MCP task payloads via `image_id`.
