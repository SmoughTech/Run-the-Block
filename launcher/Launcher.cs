// Run the Block launcher. Small enough to send around: it fetches the game, keeps it up to
// date and starts it. Built with the C# compiler that is part of Windows (see build.ps1).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

[assembly: AssemblyTitle("Run the Block")]
[assembly: AssemblyProduct("Run the Block")]
[assembly: AssemblyVersion("1.0.0.0")]

class Item { public string url; public string sha256; public long size; public string version; }
class Latest { public string version; public string server; public Item game; public Item runtime; }

class Launcher : Form
{
    const string FEED = "https://raw.githubusercontent.com/SmoughTech/Run-the-Block/main/release/latest.json";
    static readonly Color INK = Color.FromArgb(11, 14, 21), PAPER = Color.FromArgb(233, 230, 223), DIM = Color.FromArgb(150, 155, 168), RED = Color.FromArgb(232, 64, 47), GREEN = Color.FromArgb(47, 198, 106);
    readonly string feed, dir; readonly bool auto;
    Latest latest; string status = "Checking for updates", detail = ""; double part = -1; bool ready, busy;
    readonly Button play = new Button();
    readonly Stopwatch paint = Stopwatch.StartNew();

    Launcher(string feed, string dir, bool auto)
    {
        this.feed = feed; this.dir = dir; this.auto = auto;
        Text = "Run the Block"; AutoScaleMode = AutoScaleMode.Dpi; AutoScaleDimensions = new SizeF(96, 96); ClientSize = new Size(560, 300); FormBorderStyle = FormBorderStyle.FixedSingle; MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen; BackColor = INK; ForeColor = PAPER; DoubleBuffered = true; Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        play.Text = "Play"; play.SetBounds(400, 226, 132, 46); play.FlatStyle = FlatStyle.Flat; play.FlatAppearance.BorderSize = 0; play.Font = new Font("Segoe UI", 13f, FontStyle.Bold); play.Enabled = false; Look();
        play.Click += delegate { if (ready) Start(); else Check(); };
        Controls.Add(play); AcceptButton = play;
        Shown += delegate { Check(); };
        FormClosing += delegate(object o, FormClosingEventArgs e) { if (busy && e.CloseReason == CloseReason.UserClosing && MessageBox.Show(this, "The download is not finished. Close anyway?", "Run the Block", MessageBoxButtons.YesNo) == DialogResult.No) e.Cancel = true; };
    }
    void Look() { play.BackColor = play.Enabled ? PAPER : Color.FromArgb(40, 45, 58); play.ForeColor = INK; }
    void Say(string s, string d, double p) { status = s; detail = d; part = p; Invalidate(); }
    void Button(string text, bool on) { play.Text = text; play.Enabled = on; Look(); }

    protected override void OnPaint(PaintEventArgs e)
    {
        Graphics g = e.Graphics; g.SmoothingMode = SmoothingMode.AntiAlias; g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.ClearTypeGridFit;
        float k = ClientSize.Width / 560f; g.ScaleTransform(k, k); float z = 96f / g.DpiX; // sizes below are for a 560-wide window at any screen scaling
        using (Brush r = new SolidBrush(RED)) g.FillRectangle(r, 0, 0, 280, 4); using (Brush r = new SolidBrush(GREEN)) g.FillRectangle(r, 280, 0, 280, 4);
        using (Font big = new Font("Segoe UI", 30f * z, FontStyle.Bold)) using (Font mid = new Font("Segoe UI", 11.5f * z)) using (Font small = new Font("Segoe UI", 9f * z)) using (Brush p = new SolidBrush(PAPER)) using (Brush d = new SolidBrush(DIM))
        {
            g.DrawString("Run the Block", big, p, 20, 34);
            g.DrawString("Two gangs, one precinct, sixty-four players.", mid, d, 26, 92);
            g.DrawString(status, mid, p, new RectangleF(26, 158, 508, 24));
            g.DrawString(detail, small, d, new RectangleF(26, 226, 362, 48));
        }
        using (Brush b = new SolidBrush(Color.FromArgb(40, 45, 58))) g.FillRectangle(b, 28, 190, 504, 8);
        if (part >= 0) using (Brush b = new SolidBrush(PAPER)) g.FillRectangle(b, 28, 190, (float)(504 * Math.Min(1, part)), 8);
    }

    string Mark(string name) { try { return File.ReadAllText(Path.Combine(dir, name)).Trim(); } catch { return ""; } }
    string GameDir(Item i) { return Path.Combine(dir, "game-" + i.sha256.Substring(0, 12)); }
    string RunDir(Item i) { return Path.Combine(dir, "window-" + i.sha256.Substring(0, 12)); }
    string Exe(Item i) { return Path.Combine(RunDir(i), "Run the Block.exe"); }
    bool Have(Latest l) { return l != null && File.Exists(Path.Combine(GameDir(l.game), "desktop", "main.cjs")) && File.Exists(Exe(l.runtime)); }

    static bool Safe(string url) // downloads must come over https; this machine itself is allowed for testing
    {
        Uri u; return Uri.TryCreate(url, UriKind.Absolute, out u) && (u.Scheme == "https" || (u.Scheme == "http" && u.IsLoopback));
    }
    static Latest Parse(string json)
    {
        Latest l = new JavaScriptSerializer().Deserialize<Latest>(json); Uri s;
        if (l == null || l.game == null || l.runtime == null) throw new InvalidDataException("The update information is incomplete.");
        foreach (Item i in new[] { l.game, l.runtime }) if (!Safe(i.url) || i.sha256 == null || !System.Text.RegularExpressions.Regex.IsMatch(i.sha256, "^[0-9a-f]{64}$")) throw new InvalidDataException("The update information is not valid.");
        if (!Uri.TryCreate(l.server, UriKind.Absolute, out s) || (s.Scheme != "http" && s.Scheme != "https")) throw new InvalidDataException("The server address is not valid.");
        l.server = s.GetLeftPart(UriPartial.Authority); return l;
    }

    async void Check()
    {
        if (busy) return; busy = true; ready = false; Button("Play", false); Say("Checking for updates", "", -1); string json = null; Exception wrong = null;
        try
        {
            Directory.CreateDirectory(dir);
            try { using (WebClient w = Web()) json = await w.DownloadStringTaskAsync(new Uri(feed + "?t=" + DateTime.UtcNow.Ticks)); latest = Parse(json); }
            catch (Exception e) { wrong = e; json = null; string old = Mark("latest.json"); latest = null; if (old != "") latest = Parse(old); if (!Have(latest)) throw; } // offline: play what is here
            string same = await Match(); if (same != null) { latest = Parse(same); json = same; wrong = null; }
            if (!Directory.Exists(GameDir(latest.game))) await Get(latest.game, "Downloading the game", GameDir(latest.game), null);
            if (!File.Exists(Exe(latest.runtime))) await Get(latest.runtime, "Downloading the game window (first time only)", RunDir(latest.runtime), "electron.exe");
            if (json != null) { File.WriteAllText(Path.Combine(dir, "latest.json"), json); Tidy(); }
            ready = true; busy = false; Button("Play", true);
            Say(wrong == null ? "Ready" : "Ready, but updates could not be checked", "Version " + latest.version, 1); if (auto) Start();
        }
        catch (Exception e)
        {
            busy = false; Button("Try again", true); Exception x = wrong ?? e; WebException w = x as WebException;
            Say(x is InvalidDataException ? "The download did not pass its safety check" : "The game could not be downloaded", w != null ? "Check your internet connection. (" + w.Message + ")" : x.Message, -1);
        }
    }
    // For a few minutes after a release, GitHub may still hand out the last latest.json, and the server turns away any
    // version but its own. So ask the server which one it runs, and get that one's own file, which is never out of date.
    // The server is only believed about the number: the links and fingerprints still come from the feed, over https.
    async Task<string> Match()
    {
        try
        {
            string health = await Soon(latest.server + "/health"); Latest s = new JavaScriptSerializer().Deserialize<Latest>(health);
            if (s == null || s.version == null || s.version == latest.version || !System.Text.RegularExpressions.Regex.IsMatch(s.version, "^[0-9]{1,4}\\.[0-9]{1,4}\\.[0-9]{1,4}$")) return null;
            string json = await Soon(new Uri(new Uri(feed), s.version + ".json").AbsoluteUri); return Parse(json).version == s.version ? json : null;
        }
        catch { return null; } // no answer, or no such file: go on with what the feed said
    }
    static async Task<string> Soon(string url) // gives up after five seconds
    {
        using (WebClient w = Web()) { Task<string> t = w.DownloadStringTaskAsync(new Uri(url)); if (await Task.WhenAny(t, Task.Delay(5000)) != t) { w.CancelAsync(); throw new TimeoutException(); } return await t; }
    }
    static WebClient Web() { WebClient w = new WebClient(); w.Encoding = Encoding.UTF8; w.Headers[HttpRequestHeader.UserAgent] = "run-the-block-launcher"; w.Headers[HttpRequestHeader.CacheControl] = "no-cache"; return w; }

    async Task Get(Item item, string what, string dest, string rename)
    {
        string file = Path.Combine(dir, "download.part"), temp = dest + ".new"; if (File.Exists(file)) File.Delete(file); if (Directory.Exists(temp)) Directory.Delete(temp, true);
        try
        {
            using (WebClient w = Web())
            {
                Stopwatch t = Stopwatch.StartNew(); Say(what, "", 0);
                w.DownloadProgressChanged += delegate(object o, DownloadProgressChangedEventArgs p)
                {
                    if (paint.ElapsedMilliseconds < 80) return; paint.Restart(); double mb = p.BytesReceived / 1048576.0, all = item.size / 1048576.0, speed = mb / Math.Max(0.1, t.Elapsed.TotalSeconds);
                    Say(what, string.Format("{0:0.0} of {1:0.0} MB, {2:0.0} MB/s", mb, all, speed), item.size > 0 ? (double)p.BytesReceived / item.size : -1);
                };
                await w.DownloadFileTaskAsync(new Uri(item.url), file);
            }
            Say("Installing", "", 1);
            await Task.Run(delegate
            {
                using (SHA256 sha = SHA256.Create()) using (FileStream s = File.OpenRead(file))
                    if (BitConverter.ToString(sha.ComputeHash(s)).Replace("-", "").ToLowerInvariant() != item.sha256) throw new InvalidDataException("The file was damaged or changed on the way. Nothing was installed.");
                ZipFile.ExtractToDirectory(file, temp); if (rename != null) File.Move(Path.Combine(temp, rename), Path.Combine(temp, "Run the Block.exe"));
                if (Directory.Exists(dest)) Directory.Delete(dest, true); Directory.Move(temp, dest);
            });
        }
        finally { try { File.Delete(file); } catch { } }
    }
    void Tidy() // versions no longer used; one still running is left for next time
    {
        HashSet<string> keep = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { GameDir(latest.game), RunDir(latest.runtime) };
        foreach (string pattern in new[] { "game-*", "window-*" }) foreach (string d in Directory.GetDirectories(dir, pattern)) if (!keep.Contains(d)) try { Directory.Delete(d, true); } catch { }
    }
    void Start()
    {
        try
        {
            ProcessStartInfo i = new ProcessStartInfo(Exe(latest.runtime), "\"" + Path.Combine(GameDir(latest.game), "desktop") + "\" --server=" + latest.server + " \"--data=" + Path.Combine(dir, "player") + "\"");
            i.UseShellExecute = false; i.WorkingDirectory = dir; i.EnvironmentVariables.Remove("ELECTRON_RUN_AS_NODE"); Process.Start(i); Close();
        }
        catch (Exception e) { Say("The game would not start", e.Message, -1); Button("Try again", true); ready = false; }
    }

    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [STAThread]
    static void Main(string[] args)
    {
        string feed = FEED, dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "RunTheBlock"); bool auto = false;
        foreach (string a in args) { if (a.StartsWith("--feed=") && Safe(a.Substring(7))) feed = a.Substring(7); else if (a.StartsWith("--dir=")) dir = Path.GetFullPath(a.Substring(6)); else if (a == "--auto") auto = true; }
        ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12; SetProcessDPIAware(); Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false); Application.Run(new Launcher(feed, dir, auto));
    }
}
