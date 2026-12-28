# League Akari Native Packages

Native packages live under platform-architecture directories, for example `native/win32-x64`.

Each directory is an independent workspace package for one native target.

The Windows x64 [Hextech observer](win32-x64/hextech/) runs as a separate process.
On Windows, electron-vite calls the [build script](../scripts/build-hextech-observer.cjs)
with the system .NET Framework compiler and Windows Runtime metadata. Package
`out/main/hextech-observer.exe` outside ASAR. Simplified Chinese OCR uses the local
Windows language component. The process receives feature flags on standard input,
reports observations on standard output and exits when the pipe closes.
While the game is in the foreground, a message-only window observes the playbook
shortcuts with Windows Raw Input and polling. Flag 16 checks the scoreboard header
independently of OCR and physical Tab. Keep it active while the scoreboard is visible.
Flag 32 enables Shift + Left/Right registration while a build switch is available.
Successful registration delivers one page command per press and suppresses duplicate
switches from the key bitmask. A conflict releases both shortcuts and preserves normal
key detection. Focus loss clears the key state and unregisters both input sources.

The optional `controls=<HWND>` input line identifies Akari's live controls window.
Zero disables pointer observation. The existing input timer checks the primary button
while the game is in front and the scoreboard is closed. A new press only produces
an event if the window under the cursor belongs to that exact handle. Report normalized
client coordinates so DPI scaling does not change the target. Holding a button across
a focus or window change must never trigger a control.
