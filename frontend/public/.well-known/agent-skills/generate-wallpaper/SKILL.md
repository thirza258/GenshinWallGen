---
name: generate-wallpaper
description: Generate a wallpaper from daily/weekly tasks through the GenshinWallGen MCP endpoint.
---

# Generate Wallpaper

Endpoint: `POST https://genshinwallpaper.nevatal.id/mcp` (JSON-RPC 2.0).

1. Call `initialize`.
2. Call `tools/call` with `name: "genshinwallgen_create_generation"` and
   `arguments.tasks` containing `daily`, `weekly`, `notes`, `resolution` and
   `image_id`. Use `genshinwallgen_list_source_images` first if the image is unknown.
3. Poll `genshinwallgen_get_generation` with the returned job id until
   `status` is `completed`, `failed` or `cancelled`.
4. Use `result.path` from the completed job.

Call `genshinwallgen_cancel_generation` to cancel. Tools never execute shell
commands or arbitrary filesystem paths.
