using System;

namespace AgentServer.Function
{
	public static class Session
	{
		// Reuse one generator: creating Random per connection can repeat the same
		// time-based seed for connections accepted in the same clock tick.
		private static readonly Random RandomSource = new Random();
		private static readonly object RandomLock = new object();

		public static int Generate(int ServerID = 0)
		{
			lock (RandomLock)
			{
				return RandomSource.Next(255)
					+ (ServerID << 8)
					+ (RandomSource.Next(255) << 16)
					+ (RandomSource.Next(255) << 24);
			}
		}
	}
}
