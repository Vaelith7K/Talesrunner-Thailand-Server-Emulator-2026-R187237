using System.Collections.Generic;
using TRCommon;

namespace AgentServer.Database
{
	/// <summary>
	/// Read-only access to the per-character Avatar inventory rows used by the Client ownership
	/// predicate and the AgentServer inventory packet. Keeps the stored-procedure projection and
	/// NetItemInfo mapping in one place.
	/// </summary>
	public static class CharacterAvatarItemRepository
	{
		public static Dictionary<int, List<NetItemInfo>> LoadCharacterAvatarItems(int userNum, int character, int position)
		{
			Dictionary<int, List<NetItemInfo>> items = new Dictionary<int, List<NetItemInfo>>();
			using MySqlCommandHelper command = new MySqlCommandHelper("usp_getCharacterAvatarItem");
			command.AddParamInt("usernum", userNum);
			command.AddParamInt("pcharacter", character);
			command.AddParamInt("position", position);
			command.Execute();
			while (command.HasResult())
			{
				NetItemInfo item = new NetItemInfo();
				item.m_iItemDescNum = command.GetInt("itemdescnum");
				item.m_character = command.GetInt("character");
				item.m_position = command.GetInt("position");
				item.m_kind = command.GetInt("kind");
				item.m_count = command.GetInt("count");
				item.m_exp = command.GetInt("exp");
				item.m_bUsing = command.GetBoolean("using");
				item.m_tGot = command.GetDateTime("gotDateTime", 0L);
				if (command.IsDBNull("expireTime"))
				{
					item.m_bHasExpireTime = false;
				}
				else
				{
					item.m_bHasExpireTime = true;
					item.m_expireTime = command.GetDateTime("expiretime", 0L);
				}

				if (items.TryGetValue(item.m_character, out List<NetItemInfo> characterItems))
				{
					characterItems.Add(item);
				}
				else
				{
					items.Add(item.m_character, new List<NetItemInfo> { item });
				}
			}
			return items;
		}
	}
}
