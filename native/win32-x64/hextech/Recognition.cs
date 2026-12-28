using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading;
using Windows.Globalization;
using Windows.Graphics.Imaging;
using Windows.Media.Ocr;
using Windows.Storage.Streams;

namespace Akari.Hextech {
    // Only title strips and the opening announcement area are passed to WinRT.
    internal sealed class Recognition {
        private readonly OcrEngine engine;
        internal bool Available { get { return engine != null; } }

        internal Recognition() {
            try { engine = OcrEngine.TryCreateFromLanguage(new Language("zh-Hans-CN")); }
            catch (Exception) { engine = null; }
        }

        internal string Read(Bitmap input, Rectangle source, int height, bool title) {
            if (!Available || source.Width <= 0 || source.Height <= 0) return "";
            int width = Math.Min(2600, (int)Math.Round(source.Width * (double)height / source.Height));
            using (var image = new Bitmap(width + 28, height + 16, PixelFormat.Format32bppArgb)) {
                using (var g = Graphics.FromImage(image)) {
                    g.Clear(Color.Black);
                    g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                    g.DrawImage(input, new Rectangle(14, 8, width, height), source, GraphicsUnit.Pixel);
                }
                var data = image.LockBits(new Rectangle(0, 0, image.Width, image.Height), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
                var pixels = new byte[image.Width * image.Height * 4];
                Marshal.Copy(data.Scan0, pixels, 0, pixels.Length);
                image.UnlockBits(data);
                if (title) {
                    // Ivory text on an almost black background. Give the recognizer dark ink.
                    for (int i = 0; i < pixels.Length; i += 4) {
                        byte gray = (byte)Math.Max(0, Math.Min(255, 440 - 3 * pixels[i+1]));
                        pixels[i] = pixels[i+1] = pixels[i+2] = gray;
                    }
                }
                using (var writer = new DataWriter()) {
                    writer.WriteBytes(pixels);
                    using (var frame = SoftwareBitmap.CreateCopyFromBuffer(writer.DetachBuffer(), BitmapPixelFormat.Bgra8, image.Width, image.Height, BitmapAlphaMode.Ignore))
                    using (var done = new ManualResetEvent(false)) {
                        var job = engine.RecognizeAsync(frame);
                        job.Completed = (o,status) => { try { done.Set(); } catch(ObjectDisposedException) {} };
                        if (!done.WaitOne(1500)) { job.Cancel(); return ""; }
                        var lines = job.GetResults().Lines.Select(line => line.Text);
                        return String.Join(title ? "" : "|", lines);
                    }
                }
            }
        }
    }
}
