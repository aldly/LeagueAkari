using System;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Threading;

namespace Akari.Hextech {
    // A game can keep mouse capture even when the controls window is under the cursor.
    // Observe one primary-button edge without capturing, forwarding or injecting input.
    internal sealed class ControlPointer {
        [StructLayout(LayoutKind.Sequential)]
        struct Box { public int left, top, right, bottom; }
        [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
        [DllImport("user32.dll")] static extern int GetSystemMetrics(int index);
        [DllImport("user32.dll")] static extern bool GetCursorPos(out Point point);
        [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point point);
        [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr window, uint flags);
        [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
        [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr window, out Box box);
        [DllImport("user32.dll")] static extern bool ScreenToClient(IntPtr window, ref Point point);

        long handle;
        IntPtr previous;
        bool held;

        internal void SetTarget(long value) {
            Interlocked.Exchange(ref handle, value);
        }

        internal bool Pressed(IntPtr target, bool down) {
            // A button already held on entry or focus recovery belongs to the game.
            bool pressed = target != IntPtr.Zero && target == previous && down && !held;
            previous = target;
            held = down;
            return pressed;
        }

        internal static bool Hit(IntPtr target, Point point, out double x, out double y) {
            x = y = 0;
            Box size;
            if (target == IntPtr.Zero || !IsWindowVisible(target) ||
                GetAncestor(WindowFromPoint(point), 2) != target ||
                !ScreenToClient(target, ref point) || !GetClientRect(target, out size) ||
                point.X < 0 || point.Y < 0 || point.X >= size.right || point.Y >= size.bottom)
                return false;
            x = (point.X + 0.5) / size.right;
            y = (point.Y + 0.5) / size.bottom;
            return true;
        }

        internal void Sample(bool active, Action<long, double, double, long> send) {
            long value = active ? Interlocked.Read(ref handle) : 0;
            IntPtr target = new IntPtr(value);
            // GetAsyncKeyState uses physical buttons, including on left-handed systems.
            bool down = value != 0 && (GetAsyncKeyState(GetSystemMetrics(23) != 0 ? 2 : 1) & 0x8000) != 0;
            if (!Pressed(target, down)) return;
            Point point;
            double x, y;
            long at = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            if (GetCursorPos(out point) && Hit(target, point, out x, out y))
                send(value, x, y, at);
        }
    }
}
