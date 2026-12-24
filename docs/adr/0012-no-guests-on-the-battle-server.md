# There are no guests on the Battle Server

Someone on the **Battle Server** is logged in as a **Coach**, or they aren't on it (Zach, 2026-12-23). Showdown's protocol connects first and logs in second, so a short guest moment can't be removed. Instead a connection that hasn't been admitted under ADR 0010 is **held**: it joins no rooms, sees no users, chat or **Battles**, and what it sends is kept back and run once it's admitted. It has 2 minutes to log in, then it's disconnected. Logging out puts a Coach back in the same state.

A registered name with a link request waiting (ADR 0010) is held too, but gets 10 minutes and a "Link your name" chat tab that only it sees, where the Coach types the code. The official client has nowhere else to type, because a held name is in no room.

Showdown has no plugin hook for "may this user join a room or run a command", so the plugin wraps three methods of its `User` class: `joinRoom`, `chat` and `resetName`. The end-to-end tests run the real pinned server, so an upgrade that changes them shows up there.

## Considered Options

- Leave guests in the lobby, kept out of battles. This was the first version. People sharing a Coach's network or VPN could still look around.
- Refuse the connection until login. The official client can't do that: the login needs a challenge that Showdown sends over the open connection.
- Showdown's own room settings (private or invite-only rooms). They'd cover the lobby, but not room lists, user lookups, messages or each new battle.
