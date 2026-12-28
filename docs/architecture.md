# Application architecture

## Process boundaries

- [Main](../src/main/main.ts) owns Electron lifecycle, native access, client connections and
  persistent state. [Bootstrap](../src/main/bootstrap/index.ts) registers the main shards.
  [League Client](../src/main/shards/league-client/) maintains the LCU REST and WebSocket connection.
- [Preload](../src/preload/index.ts) exposes the Electron bridge and window identity.
  Renderers access privileged operations through renderer shards and IPC.
- [Renderer shared](../src/renderer-shared/) contains reusable components, composables, themes and
  renderer shards. Keep window-specific features under the window’s own source directory.
- [Shared](../src/shared/) contains cross-process types, HTTP clients, data adapters, data sources,
  localization and the [shard framework](../src/shared/akari-shard/).

## Renderer windows

Each window has a separate HTML entry, Vue app, Pinia instance and shard manager. A shard registered
in one window is unavailable in the others unless they also register it.

| Window          | Responsibilities                                              | Entry                                                   | Shard registration                                             |
| --------------- | ------------------------------------------------------------- | ------------------------------------------------------- | -------------------------------------------------------------- |
| Main            | Player lookup, match analysis, automation, tools and settings | [main.ts](../src/renderer/src-main-window/main.ts)      | [shards](../src/renderer/src-main-window/shards/index.ts)      |
| Secondary       | Activity, matchmaking and champion select controls            | [main.ts](../src/renderer/src-secondary-window/main.ts) | [shards](../src/renderer/src-secondary-window/shards/index.ts) |
| Hextech overlay | In-game cards, scoreboard, shop and handbook on Windows       | [main.ts](../src/renderer/src-hextech-overlay/main.ts)  | [shards](../src/renderer/src-hextech-overlay/shards/index.ts)  |

The [Hextech shard](../src/main/shards/hextech/) owns the live match, personal builds and data refresh.
Its [overlay](../src/main/shards/window-manager/hextech-overlay/window.ts) uses two non-activating
windows with the same entry and partition. The surface draws passive content and plays cues.
The controls renderer publishes normalized hit regions for its visible buttons and panels.
The main process converts these to a native window shape. Hide that window when no controls
are present because an empty shape would restore a full rectangular window. Both windows
follow the foreground game and close together at the end of the match.
The controls window activates enabled buttons on primary press, since the game can take
the release. The observer can also report a press on that exact window. Main checks the
match generation, window and hit region before sending `control-press` to that renderer.
The renderer pairs the two reports once and resolves the target against its current DOM.
The main window preview and live overlay use the same [scene](../src/renderer-shared/components/hextech/OverlayScene.vue)
and [guide rules](../src/shared/shards/hextech/). Preview commands only change the simulated match.

A new window needs an HTML entry and app in [src/renderer](../src/renderer/), an input and aliases in
[electron.vite.config.ts](../electron.vite.config.ts), matching paths in [tsconfig.web.json](../tsconfig.web.json)
and lifecycle management in [window-manager](../src/main/shards/window-manager/).
For navigation that crosses lazy views or dialogs, see [Akari Navigation](../specs/akari-navigation.md).

## State and IPC

Main shards own observable MobX state. Persist settings through `SettingFactoryMain` backed by
[TypeORM and SQLite](../src/main/shards/storage/). Expose selected fields with
`MobxUtilsMain.propSync`. Renderer shards subscribe with `PiniaMobxUtilsRenderer.sync` using the
same namespace and state ID. Keep view-local state in Vue or Pinia.

For commands, [AkariIpcRenderer.call](../src/renderer-shared/shards/ipc/call-service.ts) invokes a
handler registered with [AkariIpcMain.onCall](../src/main/shards/ipc/index.ts). Return the actual
operation result from the handler. The router creates the transport envelope and the renderer
unwraps the result or throws. Use camelCase for calls and kebab-case for `sendEvent` events.

Keep domain payloads in [shared types](../src/shared/types/). When changing the IPC transport,
check both the [main](../src/main/shards/ipc/types.ts) and [renderer](../src/renderer-shared/shards/ipc/types.ts) types.
