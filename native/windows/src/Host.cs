// The panel is the parent of Deepfall's own headless DSH host: one private Node process, in a job that
// ends it with the panel, talking JSON lines over one private named pipe. No port, service or driver.
using System;
using System.Diagnostics;
using System.IO;
using System.IO.Pipes;
using System.Linq;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;

namespace Deepfall
{
    sealed class Host : IDisposable
    {
        static readonly string App = AppDomain.CurrentDomain.BaseDirectory;
        // Node and the DSH folder in the runtime (Runtime.Ensure), known once it is ready.
        string nodeExe = "", dshDir = "";
        string Dsh => Path.Combine(dshDir, "node_modules", "@deepseek-ai", "dsh", "lib", "bin.js");
        readonly IntPtr job = Native.CreateKillOnCloseJob();
        readonly SynchronizationContext ui;
        readonly object gate = new object();
        readonly SemaphoreSlim installing = new SemaphoreSlim(1);
        Task<string[]>? preparing;
        CancellationTokenSource cancel = new CancellationTokenSource();
        Process? node;
        NamedPipeServerStream? pipe;
        StreamWriter? writer;
        int generation;
        public event Action<JObject>? Message;
        public event Action<FormattableString>? Failed;
        // The runtime's preparation, step by step, for the status line and the account page.
        public event Action<FormattableString>? Progress;

        public Host(SynchronizationContext ui) { this.ui = ui; }

        public void Start()
        {
            int mine;
            lock (gate) mine = ++generation;
            Task.Run(async () =>
            {
                try { await Launch(mine); }
                catch (Exception e) { if (mine == generation) ui.Post(_ => Failed?.Invoke(e is OperationCanceledException ? $"已取消，点「重试」从断点接着准备。" : Refusal.Of(e)), null); }
            });
        }

        async Task Launch(int mine)
        {
            Directory.CreateDirectory(Path.Combine(Paths.Home, "logs"));
            Directory.CreateDirectory(Path.Combine(Paths.Home, "agents"));
            var ready = await Prepare();
            if (mine != generation) return;
            (nodeExe, dshDir) = (ready[0], ready[1]);
            await InstallPlugin(mine);
            if (mine != generation) return;
            var name = Lines.PipeName();
            var security = new PipeSecurity();
            security.AddAccessRule(new PipeAccessRule(WindowsIdentity.GetCurrent().User!, PipeAccessRights.FullControl, AccessControlType.Allow));
            // Room for what the panel says: without it a host that has stopped reading holds up the panel's own window too.
            var server = new NamedPipeServerStream(name, PipeDirection.InOut, 1, PipeTransmissionMode.Byte, PipeOptions.Asynchronous, 0, 65536, security);
            var process = Run(new[] { Dsh, "--profile", "deepfall" }, name);
            lock (gate) { if (mine != generation) { server.Dispose(); Kill(process); return; } node = process; pipe = server; }
            var connected = server.WaitForConnectionAsync();
            if (await Task.WhenAny(connected, Task.Delay(120_000), Task.Run(() => process.WaitForExit())) != connected || process.HasExited)
                throw new Refusal($"后台没有启动起来，看一眼日志：{Paths.Log}");
            var output = new StreamWriter(server, new UTF8Encoding(false)) { AutoFlush = true, NewLine = "\n" };
            lock (gate) { if (mine != generation) return; writer = output; }
            // The interface's language first, so everything the host says from here on is in it.
            Send(new { action = "lang", text = Lang.Now }, mine);
            Send(new { action = "ready" }, mine);
            using var reader = new StreamReader(server, new UTF8Encoding(false));
            string? line;
            while ((line = await reader.ReadLineAsync()) != null)
            {
                var message = Lines.Decode(line);
                if (message != null && mine == generation) ui.Post(_ => { if (mine == generation) Message?.Invoke(message); }, null);
            }
            if (mine == generation) ui.Post(_ => Failed?.Invoke($"后台已退出。"), null);
        }

        // One preparation for the whole panel: a restart while it runs (a key saved or deleted) waits for the same one, and
        // the host started after it reads the newest key anyway. A finished one runs again, which takes a moment when all is there.
        Task<string[]> Prepare()
        {
            lock (gate)
            {
                if (preparing != null && !preparing.IsCompleted) return preparing;
                if (cancel.IsCancellationRequested) cancel = new CancellationTokenSource();
                var token = cancel.Token;
                return preparing = Task.Run(() => Runtime.Ensure(App, Runtime.Root, text => ui.Post(_ => Progress?.Invoke(text), null), token));
            }
        }
        public void Cancel() { lock (gate) cancel.Cancel(); }

        // DSH's own plugin install, offline from the package this release carries, only when it has to go in again; one at a time.
        async Task InstallPlugin(int mine)
        {
            await installing.WaitAsync();
            try
            {
                var tgz = Directory.GetFiles(Path.Combine(App, "plugin"), "dsh-flash-control-*.tgz").Single();
                var version = Path.GetFileNameWithoutExtension(tgz).Substring("dsh-flash-control-".Length);
                var profile = Path.Combine(Paths.Home, "profiles", "deepfall");
                var sha = Runtime.Sha256(tgz).Substring(0, 16);
                if (mine != generation || !Modules.Prepare(profile, Paths.Pnpm, version, sha)) return;
                ui.Post(_ => Progress?.Invoke($"准备中 3/3：启用 Deepfall 插件…"), null);
                var add = Run(new[] { Dsh, "plugin", "--profile", "deepfall", "add", tgz, "--config.update-notifier=false" }, null);
                await Task.Run(() => add.WaitForExit(300_000));
                if (!add.HasExited || add.ExitCode != 0) { Kill(add); throw new Refusal($"Deepfall 插件没装上，看一眼日志：{Paths.Log}"); }
                File.WriteAllText(Path.Combine(profile, "node_modules", Modules.Stamp), sha);
            }
            finally { installing.Release(); }
        }

        Process Run(string[] args, string? pipeName)
        {
            var start = new ProcessStartInfo(nodeExe, string.Join(" ", args.Select(Quote))) { WorkingDirectory = Paths.Data };
            var env = start.EnvironmentVariables;
            env["DSH_HOME"] = Paths.Home;
            env["DSH_AGENTS_HOME"] = Path.Combine(Paths.Home, "agents");
            env["DEEPFALL_DATA"] = Paths.Data;
            // pnpm 11 keeps its store at $PNPM_HOME/store and its metadata cache where pnpm_config_cache_dir says:
            // both inside the data folder, not the shared %LOCALAPPDATA%\pnpm and pnpm-cache.
            env["PNPM_HOME"] = Paths.Pnpm;
            env["pnpm_config_cache_dir"] = Path.Combine(Paths.Pnpm, "cache");
            env["PATH"] = Path.GetDirectoryName(nodeExe) + ";" + Path.Combine(dshDir, "node_modules", ".bin") + ";" + env["PATH"];
            Maker.DropKeys(env);
            if (pipeName != null)
            {
                env["DEEPFALL_PANEL_PIPE"] = @"\\.\pipe\" + pipeName;
                // Every stored key goes from Credential Manager into the host's environment alone (the plugin's install gets
                // none), never an argument or a file.
                foreach (var m in Maker.All) if (m != Maker.Custom && Native.ReadSecret(m.Target) is { Length: > 0 } key) env[m.Env] = key;
                if (Maker.Kept() is var (route, _, _, secret)) (env["DEEPFALL_CUSTOM_ROUTE"], env[Maker.Custom.Env]) = (route, secret);
                if (Maker.Relay.Length > 0) env["DEEPFALL_TRIAL_URL"] = Maker.Relay;
            }
            return Spawn(start, job);
        }

        // Hidden, its output in the host log, inside the given job.
        internal static Process Spawn(ProcessStartInfo start, IntPtr job)
        {
            (start.UseShellExecute, start.CreateNoWindow, start.RedirectStandardOutput, start.RedirectStandardError) = (false, true, true, true);
            (start.StandardOutputEncoding, start.StandardErrorEncoding) = (Encoding.UTF8, Encoding.UTF8);
            Directory.CreateDirectory(Path.GetDirectoryName(Paths.Log)!);
            var process = new Process { StartInfo = start };
            var log = TextWriter.Synchronized(new StreamWriter(new FileStream(Paths.Log, FileMode.Append, FileAccess.Write, FileShare.ReadWrite), new UTF8Encoding(false)) { AutoFlush = true });
            process.OutputDataReceived += (_, e) => { if (e.Data != null) log.WriteLine(e.Data); };
            process.ErrorDataReceived += (_, e) => { if (e.Data != null) log.WriteLine(e.Data); };
            process.Start();
            // Node needs several hundred ms before its first child; assigning right after start is in time.
            if (!Native.AssignProcessToJobObject(job, process.Handle)) { Kill(process); throw new System.ComponentModel.Win32Exception(); }
            process.BeginOutputReadLine();
            process.BeginErrorReadLine();
            return process;
        }

        internal static string Quote(string arg) => arg.Length > 0 && arg.IndexOfAny(new[] { ' ', '\t', '"' }) < 0 ? arg : "\"" + arg.Replace("\"", "\\\"") + "\"";

        public void Send(object message) { lock (gate) Send(message, generation); }
        void Send(object message, int mine)
        {
            lock (gate)
            {
                if (mine != generation || writer == null) return;
                try { writer.Write(Lines.Encode(message)); } catch (Exception e) when (e is IOException or InvalidOperationException) { }   // broken, or closed already
            }
        }

        // Closing the pipe lets the plugin run DSH's own shutdown; the job ends whatever is left.
        public void Stop(int waitMs = 3000)
        {
            Process? old;
            lock (gate) { generation++; old = node; node = null; writer = null; pipe?.Dispose(); pipe = null; }
            if (old != null) old.WaitForExit(waitMs);
            // Whatever is left of this host (Node, its commands) ends; DSH's shared helper broke away and stays.
            Native.TerminateJobObject(job, 0);
            old?.WaitForExit(waitMs);   // a moment, but until it is gone the job takes no new process in
        }
        public void Restart() { Stop(); Start(); }
        static void Kill(Process p) { try { if (!p.HasExited) p.Kill(); } catch { } }
        public void Dispose() => Stop();
    }
}
