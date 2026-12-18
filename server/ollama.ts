import { GoogleGenAI } from '@google/genai';
import { config } from './config.ts';
import { buildSystemPrompt } from './rag.ts';
import type { MessageRecord, SourceCitation } from './types.ts';

interface QueueWaiter {
  resolve: () => void;
  position: number;
  onPosition?: (pos: number) => void;
}

class ConcurrencyQueue {
  private active = 0;
  private waiters: QueueWaiter[] = [];

  constructor(private readonly maxParallel: number) {}

  async acquire(onQueuePosition?: (position: number) => void): Promise<() => void> {
    if (this.active < this.maxParallel) {
      this.active += 1;
      return () => this.release();
    }

    return new Promise((resolve) => {
      const waiter: QueueWaiter = {
        resolve: () => {
          this.active += 1;
          resolve(() => this.release());
        },
        position: this.waiters.length + 1,
        onPosition: onQueuePosition,
      };
      this.waiters.push(waiter);
      onQueuePosition?.(waiter.position);
    });
  }

  private release(): void {
    this.active = Math.max(0, this.active - 1);
    const next = this.waiters.shift();
    if (next) {
      this.waiters.forEach((w, idx) => {
        w.position = idx + 1;
        w.onPosition?.(w.position);
      });
      next.resolve();
    }
  }
}

const generationQueue = new ConcurrencyQueue(config.ollama.numParallel);

function formatContextBlock(sources: SourceCitation[]): string {
  if (sources.length === 0) {
    return '<CONTEXTO_DOCUMENTAL>\n(No se encontraron fragmentos relevantes en las fuentes seleccionadas.)\n</CONTEXTO_DOCUMENTAL>';
  }
  const items = sources.map((s, idx) => {
    const loc = [s.page ? `pág. ${s.page}` : null, s.section ? `sección: ${s.section}` : null]
      .filter(Boolean)
      .join(', ');
    const refLine = s.citationReference ? `\nReferencia bibliográfica: ${s.citationReference}` : '';
    return `[${idx + 1}] Documento: ${s.documentName}${loc ? ` (${loc})` : ''}${refLine}\n${s.excerpt}`;
  });
  return `<CONTEXTO_DOCUMENTAL>\n${items.join('\n\n')}\n</CONTEXTO_DOCUMENTAL>`;
}

export interface StreamCallbacks {
  onStatus: (message: string) => void;
  onDelta: (text: string) => void;
  onDone: (fullText: string) => void;
  onError: (friendlyMessage: string) => void;
}

async function fetchOllamaWithRetry(
  url: string,
  init: RequestInit,
  signal: AbortSignal,
  onStatus: (msg: string) => void,
  retries = 2,
): Promise<Response> {
  let attempt = 0;
  while (true) {
    try {
      const res = await fetch(url, { ...init, signal });
      if (res.status === 503 && attempt < retries) {
        attempt += 1;
        onStatus('El asistente se está cargando en memoria, reintentando...');
        await new Promise((r) => setTimeout(r, 800 * Math.pow(2, attempt)));
        continue;
      }
      return res;
    } catch (err) {
      if (signal.aborted) throw err;
      if (attempt < retries) {
        attempt += 1;
        onStatus('Reintentando conexión con el modelo local...');
        await new Promise((r) => setTimeout(r, 800 * Math.pow(2, attempt)));
        continue;
      }
      throw err;
    }
  }
}

export async function streamRagAnswer(params: {
  question: string;
  history: MessageRecord[];
  sources: SourceCitation[];
  signal: AbortSignal;
  callbacks: StreamCallbacks;
}): Promise<void> {
  const { question, history, sources, signal, callbacks } = params;

  const release = await generationQueue.acquire((pos) => {
    callbacks.onStatus(`Tu consulta está en turno ${pos} de atención. Espera un momento...`);
  });

  try {
    if (signal.aborted) return;

    const systemPrompt = buildSystemPrompt();
    const contextBlock = formatContextBlock(sources);
    const recentHistory = history.slice(-6).map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content,
    }));
    const userPrompt = `${contextBlock}\n\n<PREGUNTA_USUARIO>\n${question}\n</PREGUNTA_USUARIO>`;

    // 1. Modo principal de producción: Ollama local (gemma4:12b) con streaming NDJSON
    if (config.ollama.baseUrl) {
      callbacks.onStatus('Escribiendo...');

      const primaryMessages = [
        { role: 'system', content: systemPrompt },
        ...recentHistory,
        { role: 'user', content: userPrompt },
      ];

      const buildBody = (messages: Array<{ role: string; content: string }>, includeKeepAlive: boolean) => {
        const payload: Record<string, unknown> = {
          model: config.ollama.chatModel,
          stream: true,
          options: {
            temperature: config.ollama.temperature,
            num_ctx: config.ollama.numCtx,
          },
          messages,
        };
        if (includeKeepAlive && config.ollama.keepAlive) {
          payload.keep_alive = config.ollama.keepAlive;
        }
        return JSON.stringify(payload);
      };

      let res = await fetchOllamaWithRetry(
        `${config.ollama.baseUrl}/api/chat`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: buildBody(primaryMessages, true),
        },
        signal,
        callbacks.onStatus,
      );

      // Si Ollama responde HTTP 400 (p. ej. keep_alive inválido o plantilla sin soporte de rol system),
      // registramos el detalle exacto y reintentamos con el formato más compatible.
      if (res.status === 400) {
        const firstErrBody = await res.text().catch(() => '');
        console.warn('[ollama/stream] HTTP 400 detalle:', firstErrBody || '(sin detalle)');

        const compatibleMessages = [
          ...recentHistory,
          { role: 'user', content: `${systemPrompt}\n\n${userPrompt}` },
        ];
        res = await fetchOllamaWithRetry(
          `${config.ollama.baseUrl}/api/chat`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: buildBody(compatibleMessages, false),
          },
          signal,
          callbacks.onStatus,
          0,
        );
      }

      if (!res.ok || !res.body) {
        const errBody = await res.text().catch(() => '');
        let detail = errBody;
        try {
          const parsed = JSON.parse(errBody) as { error?: string };
          if (parsed?.error) detail = parsed.error;
        } catch {
          // conservar texto plano
        }
        const errMsg = `Ollama HTTP ${res.status}${detail ? `: ${detail}` : ''}`;
        if (res.status === 404 || /not found/i.test(detail)) {
          callbacks.onError(
            `El modelo "${config.ollama.chatModel}" no está disponible en Ollama. Verifica que esté descargado con: ollama pull ${config.ollama.chatModel}`,
          );
          console.error('[ollama/stream]', errMsg);
          return;
        }
        throw new Error(errMsg);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullText = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (signal.aborted) {
          await reader.cancel();
          return;
        }
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            const chunk = JSON.parse(trimmed) as { message?: { content?: string }; done?: boolean };
            const delta = chunk.message?.content ?? '';
            if (delta) {
              fullText += delta;
              callbacks.onDelta(delta);
            }
          } catch {
            // ignorar fragmentos parciales inválidos
          }
        }
      }

      callbacks.onDone(fullText.trim() || 'No encontré información sobre esto en los documentos cargados del proyecto.');
      return;
    }

    // 2. Modo preview cuando OLLAMA_BASE_URL no está configurado: fallback server-side con Gemini
    if (config.geminiApiKey && config.geminiApiKey !== 'MY_GEMINI_API_KEY') {
      callbacks.onStatus('Escribiendo...');
      const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });
      const stream = await ai.interactions.create({
        model: 'gemini-3-flash-preview',
        system_instruction: systemPrompt,
        input: userPrompt,
        stream: true,
        generation_config: {
          temperature: config.ollama.temperature,
        },
      });

      let fullText = '';
      for await (const event of stream) {
        if (signal.aborted) return;
        if (event.event_type === 'step.delta' && 'delta' in event && event.delta && 'text' in event.delta) {
          const text = String(event.delta.text ?? '');
          if (text) {
            fullText += text;
            callbacks.onDelta(text);
          }
        }
      }

      callbacks.onDone(fullText.trim() || 'No encontré información sobre esto en los documentos cargados del proyecto.');
      return;
    }

    // 3. Respuesta extractiva segura cuando no hay ni Ollama ni API key configurada
    callbacks.onStatus('Escribiendo...');
    let responseText = '';
    if (sources.length === 0) {
      responseText =
        'No encontré información sobre esto en las fuentes seleccionadas. Puedes activar más archivos en el panel de Fuentes o agregar un nuevo PDF o referencia bibliográfica.';
    } else {
      const bullets = sources.slice(0, 4).map((s, idx) => {
        const snippet = s.excerpt.length > 340 ? `${s.excerpt.slice(0, 340).trim()}...` : s.excerpt;
        return `- ${snippet} [${idx + 1}]`;
      });
      responseText = `Con base en las fuentes seleccionadas, encontré la siguiente información verificable:\n\n${bullets.join('\n\n')}`;
    }

    const words = responseText.split(' ');
    let built = '';
    for (let i = 0; i < words.length; i++) {
      if (signal.aborted) return;
      const chunk = (i === 0 ? '' : ' ') + words[i];
      built += chunk;
      callbacks.onDelta(chunk);
      await new Promise((r) => setTimeout(r, 18));
    }
    callbacks.onDone(built.trim());
  } catch (err) {
    if (signal.aborted) return;
    console.error('[ollama/stream] Error generando respuesta:', err);
    callbacks.onError(
      'No fue posible obtener respuesta del asistente en este momento. Intenta de nuevo en unos segundos.',
    );
  } finally {
    release();
  }
}
