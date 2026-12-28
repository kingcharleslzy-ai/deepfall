// Opt-in native-side trail for the overlay lifecycle. The TypeScript debug log records what was sent;
// this tiny companion records what the panel actually accepted, drew and cleared. Off unless the same
// DEEPFALL_DEBUG_LOG switch used by the host is enabled.
using System;
using System.IO;
using System.Text;

namespace Deepfall
{
    static class GuideDiagnostics
    {
        static readonly object Gate = new object();
        static readonly bool Enabled = IsEnabled(Environment.GetEnvironmentVariable("DEEPFALL_DEBUG_LOG"));
        static readonly string Folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Deepfall", "Data", "logs", "debug");
        static readonly string FilePath = Path.Combine(Folder, "native-guide-" + DateTime.Now.ToString("yyyyMMdd-HHmmss") + ".log");

        static bool IsEnabled(string? value) => value == "1" || value == "true" || value == "on" || value == "full";

        public static void Log(string message)
        {
            if (!Enabled) return;
            try
            {
                lock (Gate)
                {
                    Directory.CreateDirectory(Folder);
                    System.IO.File.AppendAllText(FilePath, DateTime.Now.ToString("HH:mm:ss.fff") + " " + message + Environment.NewLine, new UTF8Encoding(false));
                }
            }
            catch { /* diagnostics never interfere with the overlay */ }
        }
    }
}
