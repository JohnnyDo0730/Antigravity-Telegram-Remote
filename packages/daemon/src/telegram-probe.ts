import { t, type SupportedLocale, type TelegramTestResult } from '@agy-tg/shared';

interface TgApiResponse<T> {
  ok: boolean;
  result?: T;
  description?: string;
}

export async function testTelegramConfig(
  botToken: string,
  chatId?: string,
  locale: SupportedLocale = 'en'
): Promise<TelegramTestResult> {
  const token = botToken.trim();
  if (!token) {
    return { ok: false, error: t(locale, 'probe.noToken') };
  }

  try {
    const meRes = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/getMe`, {
      signal: AbortSignal.timeout(10_000)
    });
    const meJson = (await meRes.json()) as TgApiResponse<{ id: number; username?: string }>;
    if (!meJson.ok || !meJson.result) {
      return { ok: false, error: meJson.description || `getMe failed (HTTP ${meRes.status})` };
    }

    const result: TelegramTestResult = {
      ok: true,
      botId: meJson.result.id,
      botUsername: meJson.result.username
    };

    const trimmedChatId = chatId?.trim();
    if (trimmedChatId) {
      const chatRes = await fetch(
        `https://api.telegram.org/bot${encodeURIComponent(token)}/getChat?chat_id=${encodeURIComponent(trimmedChatId)}`,
        { signal: AbortSignal.timeout(10_000) }
      );
      const chatJson = (await chatRes.json()) as TgApiResponse<{
        title?: string;
        type?: string;
        is_forum?: boolean;
      }>;
      if (!chatJson.ok || !chatJson.result) {
        return {
          ...result,
          ok: false,
          error: t(locale, 'probe.chatReadFail', {
            username: result.botUsername || '',
            chatId: trimmedChatId,
            detail: chatJson.description || `HTTP ${chatRes.status}`
          })
        };
      }
      result.chatTitle = chatJson.result.title;
      result.chatType = chatJson.result.type;
      result.isForum = Boolean(chatJson.result.is_forum);
    }

    return result;
  } catch (err) {
    const base = err instanceof Error ? err.message : String(err);
    const cause = err instanceof Error && 'cause' in err && err.cause ? ` (${String(err.cause)})` : '';
    return {
      ok: false,
      error: `${base}${cause}`
    };
  }
}
