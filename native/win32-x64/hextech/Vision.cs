using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

namespace Akari.Hextech {
    internal sealed class Pixels {
        readonly byte[] rgb;
        readonly int stride;
        readonly Rectangle region;

        internal Pixels(Bitmap image, Rectangle region) {
            this.region = region;
            var data = image.LockBits(new Rectangle(0,0,image.Width,image.Height), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
            stride = data.Stride;
            rgb = new byte[stride * image.Height];
            Marshal.Copy(data.Scan0, rgb, 0, rgb.Length);
            image.UnlockBits(data);
        }

        int At(int x, int y) {
            return region.Contains(x,y) ? (y-region.Top) * stride + (x-region.Left) * 4 : -1;
        }

        internal bool Edge(int x, int y) {
            int i=At(x,y);
            if (i<0) return false;
            int b=rgb[i], g=rgb[i+1], r=rgb[i+2];
            return (r>135 && g>95 && b>45 && r>=g && r>b+20) ||
                (r>97 && g>80 && b>78 && Math.Max(r,Math.Max(g,b))-Math.Min(r,Math.Min(g,b))<90);
        }

        internal bool Dark(int x,int y) {
            int i=At(x,y);
            return i>=0 && rgb[i]<82 && rgb[i+1]<74 && rgb[i+2]<62;
        }

        internal bool Gold(int x,int y) {
            int i=At(x,y);
            return i>=0 && rgb[i+2]-rgb[i]>26 && rgb[i+1]>=58 && rgb[i+1]<164 && rgb[i+2]>79 && rgb[i+2]<186;
        }

        internal int Green(int x, int y) {
            int i=At(x,y);
            return i<0?0:rgb[i+1];
        }
    }

    internal sealed class Vision {
        readonly int width, height;
        readonly Func<Rectangle,Bitmap> capture;
        readonly Recognition ocr;
        internal bool Bonus { get; private set; }

        internal Vision(int width,int height,Func<Rectangle,Bitmap> capture,Recognition ocr) {
            this.width=width;
            this.height=height;
            this.capture=capture;
            this.ocr=ocr;
        }

        static int Pixel(double n) { return (int)Math.Round(n); }

        // Rows above and below the icon must contain two light rails separated by a dark interior.
        bool IsCard(Pixels pixels,Rectangle r) {
            int left=0,right=0,body=0;
            for (int step=0;step<12;step++) {
                int y=r.Top+Pixel((.14+step*.025)*r.Height);
                bool a=false,b=false;
                for (int offset=1;offset<r.Width*.09;offset+=2) {
                    a|=pixels.Edge(r.Left+offset,y);
                    b|=pixels.Edge(r.Right-offset,y);
                }
                if(a)left++;
                if(b)right++;
                if(pixels.Dark(r.Left+Pixel(.17*r.Width),y))body++;
                if(pixels.Dark(r.Right-Pixel(.17*r.Width),y))body++;
            }
            return left>=9 && right>=9 && body>=13;
        }

        Rectangle[] LocateCards() {
            // Reject ordinary gameplay with a small strip at the centre of the two layouts.
            // Three cards have a left rail just off-centre, four have one at the centre gap.
            var probe = new Rectangle(width/2-Pixel(.16*height),Pixel(.235*height),Pixel(.26*height),Pixel(.17*height));
            using(var image=capture(probe)){
                var p=new Pixels(image,probe);
                int three=0,four=0;
                for(int step=0;step<12;step++){
                    int y=Pixel(height*(.178+.488*(.14+step*.025)));
                    bool left=false,right=false;
                    for(int dx=0;dx<Pixel(.027*height);dx+=2){
                        left|=p.Edge(width/2-Pixel(.149*height)+dx,y);
                        right|=p.Edge(width/2+Pixel(.0225*height)+dx,y);
                    }
                    if(left)three++;
                    if(right)four++;
                }
                if(three<7 && four<7)return new Rectangle[0];
            }
            var band = new Rectangle(0,Pixel(.236*height),width,Pixel(.158*height));
            using(var image=capture(band)) {
                var pixels=new Pixels(image,band);
                foreach(int n in new int[]{3,4}){
                    var boxes=new Rectangle[n];
                    int hits=0;
                    for(int i=0;i<n;i++){
                        double center = width*.5 + (i-(n-1)*.5)*height*.343;
                        var r=new Rectangle(Pixel(center-.149*height),Pixel(height*.178),Pixel(.298*height),Pixel(.488*height));
                        if(r.Left<0 || r.Right>width) break;
                        boxes[i]=r;
                        if(IsCard(pixels,r))hits++;
                    }
                    if(hits==n)return boxes;
                }
            }
            return new Rectangle[0];
        }

        internal object[] Cards(bool events=false) {
            var boxes=LocateCards();
            Bonus=events && FestivalBadge.Detected(boxes,capture);
            var readings=new List<object>();
            foreach(Rectangle box in boxes) {
                var title=new Rectangle(box.Left+Pixel(.075*box.Width),box.Top+Pixel(.442*box.Height),
                    Pixel(.85*box.Width),Pixel(.068*box.Height));
                string text;
                using(var strip=capture(title)){
                    text=ocr.Read(strip,new Rectangle(Point.Empty,strip.Size),68,true);
                    // WinRT often drops one-glyph names. Repeat only the central ink strip
                    // and require agreement between copies when matching the catalog.
                    if(String.IsNullOrWhiteSpace(text)) {
                        int span=Pixel(box.Width*.2);
                        using(var copies=new Bitmap(4*span,strip.Height)) {
                            using(var g=Graphics.FromImage(copies)){
                                for(int i=0;i<4;i++)g.DrawImage(strip,new Rectangle(i*span,0,span,strip.Height),
                                    new Rectangle((strip.Width-span)/2,0,span,strip.Height),GraphicsUnit.Pixel);
                            }
                            text=ocr.Read(copies,new Rectangle(Point.Empty,copies.Size),60,true);
                        }
                    }
                }
                var lower=new Rectangle(box.Left+Pixel(.11*box.Width),box.Top+Pixel(.66*box.Height),
                    Pixel(.78*box.Width),Pixel(.265*box.Height));
                int last=lower.Top;
                using(var image=capture(lower)){
                    var pixels=new Pixels(image,lower);
                    for(int y=lower.Bottom-1;y>=lower.Top;y-=2){
                        int bright=0;
                        for(int x=lower.Left;x<lower.Right;x+=2)if(pixels.Green(x,y)>125)bright++;
                        if(bright>=3){last=y;break;}
                    }
                }
                readings.Add(new { x=(double)box.Left/width, y=(double)box.Top/height,
                    w=(double)box.Width/width, h=(double)box.Height/height,
                    title=text, footer=Math.Min(.19,Math.Max(0,(box.Bottom-last)*1.0/box.Height-.085)) });
            }
            return readings.ToArray();
        }

        static bool CloseMark(Pixels p,int x,int y,int r) {
            int lit=0;
            for(int i=-r;i<=r;i++) {
                if(p.Green(x+i,y+i)>85)lit++;
                if(p.Green(x+i,y-i)>85)lit++;
            }
            int gaps=p.Green(x+r,y)+p.Green(x-r,y)+p.Green(x,y+r)+p.Green(x,y-r);
            return lit>=2.25*r && gaps<300;
        }

        internal object Shop() {
            double unit=Math.Min(height/1080.0,width/1300.0);
            // First reject frames without a continuous gold lip on dark fill.
            int middle=width/2;
            var strip=new Rectangle(middle-Pixel(16*unit),0,Pixel(32*unit),Pixel(height*.45));
            using(var image=capture(strip)){
                var p=new Pixels(image,strip);
                for(int y=0;y<strip.Bottom-10;y++) {
                    if(!p.Gold(middle,y) || !p.Dark(middle,y+Pixel(7*unit)))continue;
                    int gold=0;
                    for(int x=strip.Left;x<strip.Right;x++)if(p.Gold(x,y))gold++;
                    if(gold<strip.Width*.85)continue;
                    var match=ShopEdge(middle,y,unit);
                    if(match!=null)return match;
                    y+=2;
                }
            }
            return null;
        }

        object ShopEdge(int middle,int top,double unit) {
            var band=new Rectangle(middle,top,width-middle,Math.Max(48,Pixel(52*unit)));
            using(var image=capture(band)) {
                var p=new Pixels(image,band);
                int edge=middle;
                for(int x=middle;x<width && x-edge<5;x++){
                    if(p.Gold(x,top)||p.Gold(x,top+1)||p.Gold(x,top+2))edge=x+1;
                }
                if(edge-middle<180*unit || width-edge<40*unit)return null;
                // Require the native close glyph. A scoreboard frame alone is not enough.
                for(int scale=60;scale<=150;scale+=5) {
                    double size=unit*scale/100;
                    int tx=edge-Pixel(20*size),ty=top+Pixel(19*size),r=Math.Max(3,Pixel(6*size));
                    if(top+size*500>height || !CloseMark(p,tx,ty,r))continue;
                    int bottom=Math.Min(height,top+Pixel(560*size));
                    return new {x=(double)edge/width,y=(double)top/height,w=(double)(width-edge)/width,h=(double)(bottom-top)/height,
                        covered=Tooltip(edge,top,bottom,size)};
                }
            }
            return null;
        }

        bool Tooltip(int edge,int top,int bottom,double scale) {
            var region=Rectangle.FromLTRB(edge-Pixel(20*scale),top+Pixel(22*scale),edge,bottom);
            using(var image=capture(region)){
                var p=new Pixels(image,region);
                int gap=0;
                for(int y=region.Top;y<region.Bottom;y++){
                    bool seam=false;
                    for(int x=edge-1;x>=edge-Pixel(4*scale)-2;x--)seam|=p.Gold(x,y);
                    gap=seam?0:gap+1;
                    if(gap>42*scale && p.Dark(region.Left+1,y) && p.Green(edge-3,y)<30)return true;
                }
            }
            return false;
        }
    }
}
