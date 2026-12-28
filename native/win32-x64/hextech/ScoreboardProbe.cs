using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

namespace Akari.Hextech {
    // Follow the game scoreboard even if Tab is rebound or Windows withholds its state.
    // Only the small central header is sampled. Never retain the frame or read player text.
    internal sealed class ScoreboardProbe {
        const int Width = 120, Height = 128;
        bool visible;
        int next;
        Rectangle area;

        internal static Rectangle Header(Rectangle game) {
            int half = (int)Math.Round(game.Height / 18.0);
            return new Rectangle(game.Left + game.Width / 2 - half,
                game.Top + (int)Math.Round(game.Height * .222),
                2 * half, (int)Math.Round(game.Height * Height / 1080.0));
        }

        static bool Gold(byte[] pixels, int x, int y) {
            int i = (y * Width + x) * 4;
            int b = pixels[i], g = pixels[i+1], r = pixels[i+2];
            return r > 88 && r-b > 24 && g > 60 && g-b > 9;
        }

        // Two gold rails above the team columns, a dark blue band immediately above
        // and a small gold chevron below the middle. Search vertically for HUD scaling.
        static bool Divider(byte[] pixels, int y) {
            int left = 0, right = 0;
            for (int x = 0; x < 43; x++) {
                if (Gold(pixels,x,y)) left++;
                if (Gold(pixels,Width-1-x,y)) right++;
            }
            if (left < 31 || right < 31) return false;

            int band = 0;
            for (int row = y-13; row < y-4; row++) {
                for (int i = row * Width * 4; i < (row+1) * Width * 4; i += 4) {
                    int b = pixels[i], g = pixels[i+1], r = pixels[i+2];
                    if (r < 48 && b > r+9 && b < 85 && g > r+4) band++;
                }
            }
            if (band < 800) return false;

            int middle = 0, sides = 0;
            for (int row = y+7; row < y+16; row++) {
                for (int x = 54; x < 66; x++) if (Gold(pixels,x,row)) middle++;
                for (int x = 0; x < 40; x++) {
                    if (Gold(pixels,x,row)) sides++;
                    if (Gold(pixels,Width-1-x,row)) sides++;
                }
            }
            return middle >= 22 && sides < 86;
        }

        internal static bool IsVisible(Bitmap header) {
            using (var small = new Bitmap(Width,Height,PixelFormat.Format32bppArgb)) {
                using (var graphics = Graphics.FromImage(small)) {
                    graphics.InterpolationMode = InterpolationMode.Bilinear;
                    graphics.PixelOffsetMode = PixelOffsetMode.Half;
                    graphics.DrawImage(header,new Rectangle(0,0,Width,Height),0,0,header.Width,header.Height,GraphicsUnit.Pixel);
                }
                var data = small.LockBits(new Rectangle(0,0,Width,Height), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
                var pixels = new byte[Width*Height*4];
                try { Marshal.Copy(data.Scan0,pixels,0,pixels.Length); }
                finally { small.UnlockBits(data); }

                for (int row = 13; row < Height-16; row++) {
                    if (Divider(pixels,row)) return true;
                }
                return false;
            }
        }

        internal bool Check(Rectangle bounds, bool enabled, Func<bool> stillFocused) {
            if (!enabled || bounds.IsEmpty) {
                area = Rectangle.Empty;
                visible = false;
                return false;
            }
            int now = Environment.TickCount;
            if (area == bounds && unchecked(now - next) < 0) return visible;
            area = bounds;
            var rect = Header(bounds);
            try {
                using (var image = new Bitmap(rect.Width,rect.Height,PixelFormat.Format32bppArgb)) {
                    if (!stillFocused()) return visible = false;
                    using (var graphics = Graphics.FromImage(image)) {
                        graphics.CopyFromScreen(rect.Location,Point.Empty,rect.Size,CopyPixelOperation.SourceCopy);
                    }
                    visible = stillFocused() && IsVisible(image);
                }
            } catch (ExternalException) {
                visible = false;
            }
            next = unchecked(now + (visible ? 48 : 110));
            return visible;
        }
    }
}
