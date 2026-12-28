using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Reflection;

namespace Akari.Hextech {
    // Recognition mask supplied by the personal-use guide pack. It is never drawn in the UI.
    internal static class FestivalBadge {
        const int W=104, H=25;
        static readonly Point[] strokes = LoadMask();

        static Point[] LoadMask() {
            var points=new List<Point>();
            using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("festival-badge.png")) {
                if(stream==null)return points.ToArray();
                using(var mask=new Bitmap(stream)) {
                    for(int y=0;y<H;y++)for(int x=0;x<W;x++) {
                        if(mask.GetPixel(x,y).R>128)points.Add(new Point(x,y));
                    }
                }
            }
            return points.ToArray();
        }

        static bool AboveCard(Bitmap source) {
            // Compare local contrast, ignoring the varying background and lighting of the map.
            var input=new double[H,W];
            using(var scaled=new Bitmap(W,H)) {
                using(var g=Graphics.FromImage(scaled)) {
                    g.InterpolationMode=InterpolationMode.HighQualityBicubic;
                    g.DrawImage(source,new Rectangle(0,0,W,H));
                }
                for(int y=0;y<H;y++)for(int x=0;x<W;x++){
                    Color c=scaled.GetPixel(x,y);
                    input[y,x]=c.R-.65*c.G-.12*c.B;
                }
            }
            var contrast=new double[H,W];
            double energy=0;
            for(int y=0;y<H;y++)for(int x=0;x<W;x++){
                double diff=input[y,x]-(input[y,Math.Max(0,x-2)]+input[y,Math.Min(W-1,x+2)]+
                    input[Math.Max(0,y-2),x]+input[Math.Min(H-1,y+2),x])*.25;
                contrast[y,x]=diff;
                energy+=diff*diff;
            }
            if(energy<W*H*4 || strokes.Length==0)return false;
            double threshold=.49*Math.Sqrt(energy*strokes.Length);
            for(int dy=-2;dy<=2;dy++)for(int dx=-3;dx<=3;dx++){
                double sum=0;
                foreach(Point p in strokes){
                    int x=p.X+dx,y=p.Y+dy;
                    if(x>=0 && x<W && y>=0 && y<H)sum+=contrast[y,x];
                }
                if(sum>threshold)return true;
            }
            return false;
        }

        internal static bool Detected(Rectangle[] cards,Func<Rectangle,Bitmap> capture) {
            if(cards.Length!=3)return false;
            int found=0;
            for(int i=0;i<cards.Length;i++){
                Rectangle r=cards[i];
                var badge=new Rectangle(r.X+(int)Math.Round(r.Width*.172),r.Y-(int)Math.Round(r.Height*.111),
                    (int)Math.Round(r.Width*.656),(int)Math.Round(r.Height*.097));
                using(var image=capture(badge)){
                    if(AboveCard(image))found++;
                }
                if(found>=2)return true;
                if(found==0 && i==1)return false;
            }
            return false;
        }
    }
}
