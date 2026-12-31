using System;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Threading;

namespace AgentServer.Network.Connections
{
    /// <summary>
    /// Durable, low-volume diagnostics for R188607 protocol investigations.
    /// Independent from the interactive console and Serilog sinks.
    /// </summary>
    internal static class R188607DiagnosticLog
    {
        private const long MaxFileBytes = 8L * 1024L * 1024L;
        private const int MaxArchiveFiles = 4;
        private static readonly object Sync = new object();
        private static readonly Encoding Utf8NoBom = new UTF8Encoding(false);
        private static long _lastFailureUtcTicks;

        public static void Write(string eventName, string details)
        {
            try
            {
                DateTime now = DateTime.Now;
                string fileName = "diagnostics-" + now.ToString("yyyyMMdd") + ".log";
                string line = string.Format(
                    "{0:yyyy-MM-dd HH:mm:ss.fff} [{1}] {2}{3}",
                    now,
                    OneLine(string.IsNullOrEmpty(eventName) ? "EVENT" : eventName),
                    OneLine(details ?? string.Empty),
                    Environment.NewLine);

                string primaryDirectory = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "log", "R188607");
                string primaryPath = Path.Combine(primaryDirectory, fileName);
                string localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
                string fallbackPath = string.IsNullOrWhiteSpace(localAppData)
                    ? null
                    : Path.Combine(localAppData, "TRServer", "AgentServer", "log", "R188607", fileName);

                lock (Sync)
                {
                    Exception primaryError;
                    if (TryAppend(primaryPath, line, out primaryError))
                    {
                        return;
                    }

                    Exception fallbackError = null;
                    string fallbackLine = line.Substring(0, line.Length - Environment.NewLine.Length) +
                        " sink=fallback" + Environment.NewLine;
                    if (!string.IsNullOrEmpty(fallbackPath) &&
                        !string.Equals(Path.GetFullPath(primaryPath), Path.GetFullPath(fallbackPath), StringComparison.OrdinalIgnoreCase) &&
                        TryAppend(fallbackPath, fallbackLine, out fallbackError))
                    {
                        ReportFailure("Primary R188607 diagnostic path failed; using LocalAppData fallback. primary=" +
                            primaryPath + " error=" + primaryError.Message, primaryError);
                        return;
                    }

                    ReportFailure("All R188607 diagnostic paths failed. primary=" + primaryPath +
                        " primaryError=" + (primaryError == null ? "unknown" : primaryError.Message) +
                        " fallback=" + (fallbackPath ?? "unavailable") +
                        " fallbackError=" + (fallbackError == null ? "unavailable" : fallbackError.Message),
                        fallbackError ?? primaryError);
                }
            }
            catch (Exception ex)
            {
                ReportFailure("Unexpected R188607 diagnostic logger failure.", ex);
            }
        }

        private static bool TryAppend(string path, string line, out Exception error)
        {
            try
            {
                byte[] bytes = Utf8NoBom.GetBytes(line);
                Directory.CreateDirectory(Path.GetDirectoryName(path));
                RotateIfRequired(path, bytes.Length);
                using (FileStream stream = new FileStream(
                    path,
                    FileMode.Append,
                    FileAccess.Write,
                    FileShare.ReadWrite | FileShare.Delete))
                {
                    stream.Write(bytes, 0, bytes.Length);
                    stream.Flush(true);
                }
                error = null;
                return true;
            }
            catch (Exception ex)
            {
                error = ex;
                return false;
            }
        }

        private static void RotateIfRequired(string path, int appendBytes)
        {
            if (!File.Exists(path))
            {
                return;
            }

            long currentBytes = new FileInfo(path).Length;
            if (currentBytes + appendBytes <= MaxFileBytes)
            {
                return;
            }

            string oldest = path + "." + MaxArchiveFiles.ToString("D3");
            if (File.Exists(oldest))
            {
                File.Delete(oldest);
            }

            for (int index = MaxArchiveFiles - 1; index >= 1; index--)
            {
                string source = path + "." + index.ToString("D3");
                string destination = path + "." + (index + 1).ToString("D3");
                if (File.Exists(source))
                {
                    if (File.Exists(destination))
                    {
                        File.Delete(destination);
                    }
                    File.Move(source, destination);
                }
            }

            File.Move(path, path + ".001");
        }

        private static string OneLine(string value)
        {
            return (value ?? string.Empty)
                .Replace("\r", " ")
                .Replace("\n", " ")
                .Replace("\t", " ");
        }

        private static void ReportFailure(string message, Exception exception)
        {
            long now = DateTime.UtcNow.Ticks;
            long previous = Interlocked.Read(ref _lastFailureUtcTicks);
            if (now - previous < TimeSpan.FromMinutes(1).Ticks ||
                Interlocked.CompareExchange(ref _lastFailureUtcTicks, now, previous) != previous)
            {
                return;
            }

            string report = "[R188607DiagnosticLog] " + message +
                (exception == null ? string.Empty : " exception=" + exception);
            try
            {
                Trace.WriteLine(report);
            }
            catch
            {
                // Last-resort diagnostic reporting must never affect AgentServer.
            }
        }
    }
}
