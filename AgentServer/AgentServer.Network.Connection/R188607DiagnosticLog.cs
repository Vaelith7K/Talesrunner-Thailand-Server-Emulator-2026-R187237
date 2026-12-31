using System;
using System.IO;

namespace AgentServer.Network.Connections
{
    /// <summary>
    /// Durable, low-volume diagnostics for R188607 protocol investigations.
    /// Kept separate from the console/Serilog sinks so important packet evidence
    /// is not lost when the interactive log window scrolls or filters messages.
    /// </summary>
    internal static class R188607DiagnosticLog
    {
        private static readonly object Sync = new object();

        public static void Write(string eventName, string details)
        {
            try
            {
                string directory = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "log", "R188607");
                string path = Path.Combine(directory, "diagnostics-" + DateTime.Now.ToString("yyyyMMdd") + ".log");
                string line = string.Format(
                    "{0:yyyy-MM-dd HH:mm:ss.fff} [{1}] {2}{3}",
                    DateTime.Now,
                    string.IsNullOrEmpty(eventName) ? "EVENT" : eventName,
                    details ?? string.Empty,
                    Environment.NewLine);

                lock (Sync)
                {
                    Directory.CreateDirectory(directory);
                    File.AppendAllText(path, line);
                }
            }
            catch
            {
                // Diagnostics must never interrupt packet processing.
            }
        }
    }
}
