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
    return '<CONTEXTO_DOCUMENTAL_LOCAL>\n(No se seleccionaron fragmentos locales adicionales.)\n</CONTEXTO_DOCUMENTAL_LOCAL>';
  }
  const items = sources.map((s, idx) => {
    const loc = [s.page ? `pág. ${s.page}` : null, s.section ? `sección: ${s.section}` : null]
      .filter(Boolean)
      .join(', ');
    const refLine = s.citationReference ? `\nReferencia bibliográfica: ${s.citationReference}` : '';
    return `[${idx + 1}] Documento: ${s.documentName}${loc ? ` (${loc})` : ''}${refLine}\n${s.excerpt}`;
  });
  return `<CONTEXTO_DOCUMENTAL_LOCAL>\n${items.join('\n\n')}\n</CONTEXTO_DOCUMENTAL_LOCAL>`;
}

export interface StreamCallbacks {
  onStatus: (message: string) => void;
  onDelta: (text: string) => void;
  onDone: (fullText: string) => void;
  onError: (friendlyMessage: string) => void;
}

export function stripReasoningText(text: string): string {
  let cleaned = text;
  cleaned = cleaned.replace(/<\s*(?:think|analysis)\b[^>]*>[\s\S]*?<\s*\/\s*(?:think|analysis)\s*>/gi, '');
  cleaned = cleaned.replace(/<\s*(?:think|analysis)\b[^>]*>[\s\S]*$/gi, '');
  cleaned = cleaned.replace(/<\s*\/\s*(?:think|analysis)\s*>/gi, '');
  return cleaned.trim();
}

export class ReasoningTextFilter {
  private buffer = '';
  private hidden = false;

  push(text: string): string {
    this.buffer += text;
    let visibleOutput = '';

    while (this.buffer.length > 0) {
      const tagRe = /<\s*\/?\s*(?:think|analysis)\b[^>]*>/gi;
      const match = tagRe.exec(this.buffer);

      if (!match) break;

      const before = this.buffer.slice(0, match.index);
      const tag = match[0];
      this.buffer = this.buffer.slice(match.index + tag.length);

      if (/^<\s*\//.test(tag)) {
        this.hidden = false;
      } else if (!before && !this.hidden) {
        this.hidden = true;
      } else if (before && !this.hidden) {
        visibleOutput += before;
        this.hidden = true;
      } else if (this.hidden && /^<\s*\//.test(tag)) {
        this.hidden = false;
      }
    }

    const partialStart = this.buffer.lastIndexOf('<');
    if (partialStart >= 0 && !this.buffer.slice(partialStart).includes('>')) {
      if (!this.hidden) visibleOutput += this.buffer.slice(0, partialStart);
      this.buffer = this.buffer.slice(partialStart);
    } else {
      if (!this.hidden) visibleOutput += this.buffer;
      this.buffer = '';
    }
    return visibleOutput;
  }

  finish(): string {
    if (this.hidden) {
      this.buffer = '';
      this.hidden = false;
      return '';
    }
    const output = stripReasoningText(this.buffer);
    this.buffer = '';
    return output;
  }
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

    // 1. Modo principal de producción: AnythingLLM con streaming
    if (config.anythingLLM.baseUrl) {
      callbacks.onStatus('Escribiendo...');

      const primaryMessages = [
        { role: 'system', content: systemPrompt },
        ...recentHistory,
        { role: 'user', content: userPrompt },
      ];

      const buildBody = (messages: Array<{ role: string; content: string }>) => {
        const payload: Record<string, unknown> = {
          model: config.anythingLLM.chatModel,
          messages,
          stream: true,
          temperature: config.anythingLLM.temperature,
        };
        return JSON.stringify(payload);
      };

      const apiRoot = config.anythingLLM.baseUrl.replace(/\/api(?:\/v1)?$/i, '');
      const endpoint = `${apiRoot}/api/v1/openai/chat/completions`;
      let res = await fetchOllamaWithRetry(
        endpoint,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${config.anythingLLM.apiKey}`,
          },
          body: buildBody(primaryMessages),
        },
        signal,
        callbacks.onStatus,
      );

      if (!res.ok || !res.body) {
        const errBody = await res.text().catch(() => '');
        let detail = errBody;
        try {
          const parsed = JSON.parse(errBody) as { error?: string };
          if (parsed?.error) detail = parsed.error;
        } catch {
          // conservar texto plano
        }
        const errMsg = `AnythingLLM HTTP ${res.status}${detail ? `: ${detail}` : ''}`;
        console.error('[anythingLLM/stream]', errMsg);
        callbacks.onError(
          `No se pudo conectar con AnythingLLM. Verifica la URL y la API Key.`,
        );
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullText = '';
      const textFilter = new ReasoningTextFilter();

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
          if (!trimmed.startsWith('data:')) continue;
          const content = trimmed.slice('data:'.length).trim();
          if (!content || content === '[DONE]') continue;
          try {
            const chunk = JSON.parse(content) as {
              choices?: Array<{ delta?: { content?: string; reasoning_content?: string } }>;
            };
            const delta = chunk.choices?.[0]?.delta?.content ?? '';
            if (delta) {
              const visible = textFilter.push(delta);
              if (visible) {
                fullText += visible;
                callbacks.onDelta(visible);
              }
            }
          } catch {
            // Ignorar eventos SSE que no sean JSON.
          }
        }
      }

      const finalChunk = textFilter.finish();
      if (finalChunk) {
        fullText += finalChunk;
        callbacks.onDelta(finalChunk);
      }
      const cleanedText = stripReasoningText(fullText).trim();
      callbacks.onDone(cleanedText || 'No encontré información sobre esto en los documentos cargados del proyecto.');
      return;
    }

    // 2. Modo preview cuando ANYTHINGLLM_BASE_URL no está configurado: fallback server-side con Gemini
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
      const textFilter = new ReasoningTextFilter();
      for await (const event of stream) {
        if (signal.aborted) return;
        if (event.event_type === 'step.delta' && 'delta' in event && event.delta && 'text' in event.delta) {
          const text = String(event.delta.text ?? '');
          if (text) {
            const visible = textFilter.push(text);
            if (visible) {
              fullText += visible;
              callbacks.onDelta(visible);
            }
          }
        }
      }

      const finalChunk = textFilter.finish();
      if (finalChunk) {
        fullText += finalChunk;
        callbacks.onDelta(finalChunk);
      }
      const cleanedText = stripReasoningText(fullText).trim();
      callbacks.onDone(cleanedText || 'No encontré información sobre esto en los documentos cargados del proyecto.');
      return;
    }

    // 3. Respuesta extractiva segura cuando no hay ni AnythingLLM ni API key configurada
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
    console.error('[anythingLLM/stream] Error generando respuesta:', err);
    callbacks.onError(
      'No fue posible obtener respuesta del asistente en este momento. Intenta de nuevo en unos segundos.',
    );
  } finally {
    release();
  }
}
