using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

namespace Akari.Hextech {
    internal static class Observer {
        [StructLayout(LayoutKind.Sequential)]
        struct Box { public int left, top, right, bottom; }
        [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll", CharSet=CharSet.Unicode)]
        static extern int GetClassName(IntPtr window,StringBuilder name,int size);
        [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr window,out Box box);
        [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr window,ref Point point);
        [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
        [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr value);
        [DllImport("user32.dll")] static extern bool SetProcessDPIAware();

        static readonly object output=new object();
        static readonly JavaScriptSerializer json=new JavaScriptSerializer();
        static readonly ControlPointer pointer=new ControlPointer();
        static volatile int options=0;
        static volatile int generation=0;
        static volatile bool paused=true;

        static void Send(object item) {
            lock(output) Console.WriteLine(json.Serialize(item));
        }

        static Rectangle Game(IntPtr window) {
            var name=new StringBuilder(128);
            Box box;
            var origin=Point.Empty;
            if (window==IntPtr.Zero || IsIconic(window) || GetClassName(window,name,128)==0 ||
                name.ToString()!="RiotWindowClass" || !GetClientRect(window,out box) ||
                !ClientToScreen(window,ref origin) || box.right<800 || box.bottom<510) return Rectangle.Empty;
            return new Rectangle(origin,new Size(box.right,box.bottom));
        }

        static void WatchKeys() {
            int previous=-1;
            bool lastVisual=false,lastPaging=false,lastConflict=false;
            var last=Rectangle.Empty;
            IntPtr lastWindow=IntPtr.Zero;
            var scoreboard=new ScoreboardProbe();
            GameInput input=null;
            input = new GameInput(Game, (window, bounds, keys) => {
                bool visual=scoreboard.Check(bounds,(options&16)!=0 && (keys&3)==0,
                    ()=>GetForegroundWindow()==window);
                if(visual)keys|=1;
                bool paging=input.Paging.Active, conflict=input.Paging.Conflict;
                if(bounds!=last || window!=lastWindow || keys!=previous || visual!=lastVisual ||
                    paging!=lastPaging || conflict!=lastConflict) {
                    if(bounds!=last || window!=lastWindow || ((keys^previous)&3)!=0) generation++;
                    paused=bounds.IsEmpty || (keys&3)!=0;
                    Send(new {type="keys", generation, keys, visual, paging, conflict,
                        area=new[]{bounds.X,bounds.Y,bounds.Width,bounds.Height}});
                    previous=keys;
                    lastVisual=visual;
                    lastPaging=paging;
                    lastConflict=conflict;
                    last=bounds;
                    lastWindow=window;
                }
                pointer.Sample(window!=IntPtr.Zero && (keys&1)==0, (handle,x,y,at)=>{
                    if(GetForegroundWindow()==window)
                        Send(new {type="press", generation, target=handle.ToString(), x, y, at});
                });
            },()=> (options&32)!=0, direction=>Send(new {type="page", generation, direction}));
            try { input.Run(); }
            catch (System.ComponentModel.Win32Exception) { input.PollOnly(); }
        }

        static void ReadSettings() {
            string input;
            while((input=Console.ReadLine())!=null) {
                int next;
                long target;
                if(Int32.TryParse(input,out next)) options=next;
                else if(input.StartsWith("controls=") && Int64.TryParse(input.Substring(9),out target))
                    pointer.SetTarget(target);
            }
            Environment.Exit(0);
        }

        static Bitmap Capture(IntPtr window,Rectangle bounds,Rectangle rect,int token) {
            if(paused || token!=generation || GetForegroundWindow()!=window)throw new OperationCanceledException();
            var image=new Bitmap(rect.Width,rect.Height,PixelFormat.Format32bppArgb);
            try {
                using(var graphics=Graphics.FromImage(image))
                    graphics.CopyFromScreen(bounds.X+rect.X,bounds.Y+rect.Y,0,0,rect.Size,CopyPixelOperation.SourceCopy);
                return image;
            } catch {
                image.Dispose();
                throw;
            }
        }

        [MTAThread]
        static void Main() {
            Console.OutputEncoding=new UTF8Encoding(false);
            try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch(EntryPointNotFoundException) { SetProcessDPIAware(); }
            var engine=new Recognition();
            Send(new {type="ready",ocr=engine.Available});
            new Thread(ReadSettings){IsBackground=true}.Start();
            var controls = new Thread(WatchKeys) { IsBackground = true };
            controls.SetApartmentState(ApartmentState.STA);
            controls.Start();
            var nextAnnouncement=DateTime.UtcNow;
            int errors=0;
            while(true) {
                Thread.Sleep(140);
                if(paused || (options&15)==0)continue;
                int token=generation;
                IntPtr window=GetForegroundWindow();
                Rectangle bounds=Game(window);
                if(bounds.IsEmpty)continue;
                try {
                    var vision=new Vision(bounds.Width,bounds.Height,rect=>Capture(window,bounds,rect,token),engine);
                    var shop=(options&2)!=0?vision.Shop():null;
                    var cards=(options&1)!=0 && shop==null?vision.Cards((options&8)!=0):new object[0];
                    if(!paused && token==generation && GetForegroundWindow()==window)
                        Send(new {type="frame",generation=token,cards,shop,bonus=vision.Bonus});
                    if((options&4)!=0 && DateTime.UtcNow>=nextAnnouncement && cards.Length==0 && shop==null) {
                        nextAnnouncement=DateTime.UtcNow.AddSeconds(1.2);
                        // The notification area excludes the lower-left player chat and HUD.
                        var zone=new Rectangle(bounds.Width/4,bounds.Height/12,bounds.Width/2,bounds.Height*2/3);
                        using(var image=Capture(window,bounds,zone,token)) {
                            int height=Math.Max(830,Math.Min(zone.Height,1150));
                            string message=engine.Read(image,new Rectangle(Point.Empty,zone.Size),height,false);
                            if(!paused && token==generation)Send(new {type="event",generation=token,message});
                        }
                    }
                    errors=0;
                } catch(OperationCanceledException) {
                    continue;
                } catch(Exception) {
                    Send(new {type="frame",generation=token,cards=new object[0],shop=(object)null});
                    if(++errors>=5)Environment.Exit(2);
                    Thread.Sleep(400);
                }
            }
        }
    }
}
