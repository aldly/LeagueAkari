using System;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Windows.Forms;

namespace Akari.Hextech {
    // Track only the playbook controls. Never translate raw input to text.
    internal sealed class PlaybookKeys {
        int raw, polled, confirmed, low, released;

        internal static int Control(int vk, int scan, int flags) {
            if (vk == 255) return 0;
            if ((flags & 6) == 0) {
                if (scan == 0x0f) return 1;
                if (scan == 0x29) return 2;
                if (scan == 0x01) return 4;
                if (scan == 0x2a || scan == 0x36) return 32;
            }
            if ((flags & 6) == 2) {
                if (scan == 0x4b) return 8;
                if (scan == 0x4d) return 16;
            }
            switch (vk) {
                case 9: return 1;  // Tab
                case 192: return 2;
                case 27: return 4;
                case 37: return 8;
                case 39: return 16;
                case 16: case 160: case 161: return 32;
                case 17: case 18: case 91: case 92:
                case 162: case 163: case 164: case 165: return 64;
                default: return 0;
            }
        }

        internal int Change(int bit, bool down) {
            if (down) {
                raw |= bit;
                released &= ~bit;
            } else {
                raw &= ~bit;
                polled &= ~bit;
                confirmed &= ~bit;
                low &= ~bit;
                released |= bit;
            }
            return raw | polled;
        }

        internal int Poll(int state) {
            // A break takes precedence over a stale async reading. Repair a missed break
            // only after polling also saw the press and then reported two releases.
            released &= state;
            polled = state & ~released;
            confirmed |= polled & raw;
            int absent = confirmed & ~polled;
            raw &= ~(low & absent);
            confirmed &= raw;
            low = absent & raw;
            return raw | polled;
        }

        internal void Reset() { raw = polled = confirmed = low = released = 0; }
    }

    // Reserve only the two Shift paging combinations while an eligible panel
    // is visible. Tab and unmodified arrow keys always belong to the game.
    internal sealed class PagingHotkeys {
        const int Left = 0x414b, Right = 0x414c;
        const uint ShiftNoRepeat = 0x4004;
        [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr handle, int id, uint modifiers, uint key);
        [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr handle, int id);
        IntPtr target;
        internal bool Active { get; private set; }
        internal bool Conflict { get { return target != IntPtr.Zero && !Active; } }

        internal void SetTarget(IntPtr handle) {
            if (target == handle) return;
            if (Active) {
                UnregisterHotKey(target,Left);
                UnregisterHotKey(target,Right);
                Active = false;
            }
            target = handle;
            if (handle == IntPtr.Zero || !RegisterHotKey(handle,Left,ShiftNoRepeat,37)) return;
            if (RegisterHotKey(handle,Right,ShiftNoRepeat,39)) Active = true;
            else UnregisterHotKey(handle,Left);
        }

        internal int Direction(IntPtr id) {
            if (!Active) return 0;
            return id.ToInt64() == Left ? -1 : id.ToInt64() == Right ? 1 : 0;
        }
    }

    // A message-only window lets us receive short press/release pairs between polls.
    // Register only while the foreground game is active, independently of OCR latency.
    internal sealed class GameInput : NativeWindow {
        [StructLayout(LayoutKind.Sequential)]
        struct Device {
            public ushort page, usage;
            public uint flags;
            public IntPtr target;
        }

        [StructLayout(LayoutKind.Sequential)]
        struct Header {
            public uint kind, length;
            public IntPtr device, param;
        }

        // Some devices include a trailer after RAWKEYBOARD. Accept a bounded
        // payload and verify both reported lengths before using the prefix.
        [StructLayout(LayoutKind.Sequential, Size=104)]
        struct Packet {
            public Header header;
            public ushort scan, flags, reserved, vk;
            public uint message, extra;
        }

        [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
        [DllImport("user32.dll")] static extern bool RegisterRawInputDevices(ref Device device, uint count, uint size);
        [DllImport("user32.dll")] static extern uint GetRawInputData(IntPtr handle, uint command,
            out Packet data, ref uint size, uint headerSize);

        readonly Func<IntPtr, Rectangle> locate;
        readonly Action<IntPtr, Rectangle, int> send;
        readonly Func<bool> allowPaging;
        readonly Action<int> page;
        internal readonly PagingHotkeys Paging = new PagingHotkeys();
        readonly PlaybookKeys keys = new PlaybookKeys();
        readonly uint headerSize = (uint)Marshal.SizeOf(typeof(Header));
        readonly uint packetSize = (uint)Marshal.SizeOf(typeof(Packet));
        IntPtr game;
        bool registered;
        Rectangle bounds;

        internal GameInput(Func<IntPtr, Rectangle> locate, Action<IntPtr, Rectangle, int> send,
            Func<bool> allowPaging, Action<int> page) {
            this.locate = locate;
            this.send = send;
            this.allowPaging = allowPaging;
            this.page = page;
        }

        bool Subscribe(bool enabled) {
            var dev = new Device {
                page = 1, usage = 6, flags = enabled ? 0x100u : 1u,
                target = enabled ? Handle : IntPtr.Zero
            };
            return RegisterRawInputDevices(ref dev, 1, (uint)Marshal.SizeOf(typeof(Device)));
        }

        static bool Down(int key) { return (GetAsyncKeyState(key) & 0x8000) != 0; }

        static int ReadControls() {
            return (Down(9) ? 1 : 0) | (Down(192) ? 2 : 0) | (Down(27) ? 4 : 0) |
                (Down(37) ? 8 : 0) | (Down(39) ? 16 : 0) | (Down(16) ? 32 : 0) |
                (Down(17) || Down(18) || Down(91) || Down(92) ? 64 : 0);
        }

        void Refresh() {
            IntPtr foreground = GetForegroundWindow();
            bounds = locate(foreground);
            var owner = bounds.IsEmpty ? IntPtr.Zero : foreground;
            if (game != owner) {
                keys.Reset();
                Paging.SetTarget(IntPtr.Zero);
                game = owner;
                if (registered && Subscribe(false)) registered = false;
                if (game != IntPtr.Zero && Handle != IntPtr.Zero) registered = Subscribe(true);
            }
            Paging.SetTarget(game != IntPtr.Zero && allowPaging() ? Handle : IntPtr.Zero);
            send(game, bounds, game == IntPtr.Zero ? 0 : keys.Poll(ReadControls()));
        }

        protected override void WndProc(ref Message message) {
            if (message.Msg == 0x0312 && game != IntPtr.Zero && game == GetForegroundWindow() && allowPaging()) {
                int direction = Paging.Direction(message.WParam);
                if (direction != 0) page(direction);
            } else if (message.Msg == 0x00FF && registered && game != IntPtr.Zero && game == GetForegroundWindow()) {
                uint size = packetSize;
                Packet data;
                uint bytes = GetRawInputData(message.LParam, 0x10000003, out data, ref size, headerSize);
                if (bytes >= headerSize + 16 && bytes <= packetSize &&
                    data.header.kind == 1 && data.header.length == bytes) {
                    int bit = PlaybookKeys.Control(data.vk, data.scan, data.flags);
                    if (bit != 0) send(game, bounds, keys.Change(bit, (data.flags & 1) == 0));
                }
            }
            base.WndProc(ref message);
        }

        internal void Run() {
            try {
                CreateHandle(new CreateParams { Parent = new IntPtr(-3) });
                using (var timer = new Timer { Interval = 12 }) {
                    timer.Tick += delegate { Refresh(); };
                    Refresh();
                    timer.Start();
                    Application.Run();
                }
            } finally {
                Paging.SetTarget(IntPtr.Zero);
                if (registered) Subscribe(false);
                if (Handle != IntPtr.Zero) DestroyHandle();
            }
        }

        internal void PollOnly() {
            keys.Reset();
            game = IntPtr.Zero;
            registered = false;
            while (true) {
                Refresh();
                System.Threading.Thread.Sleep(bounds.IsEmpty ? 100 : 12);
            }
        }
    }
}
