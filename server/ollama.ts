import { GoogleGenAI } from '@google/genai';
import { config } from './config.ts';
import { buildSystemPrompt, type PromptContextItem } from './rag.ts';
import { anythingLLMRoot, type AnythingLLMAttachment } from './anythingllm.ts';
import { validateOutboundUrl } from './security.ts';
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

function formatContextBlock(
  sources: SourceCitation[],
  contextItems?: PromptContextItem[],
  mode: 'full' | 'targeted' = 'targeted',
): string {
  const entries =
    contextItems && contextItems.length > 0
      ? contextItems.map((c) => ({
          documentName: c.documentName,
          page: c.page,
          section: c.section,
          citationReference: c.citationReference,
          text: c.content,
        }))
      : sources.map((s) => ({
          documentName: s.documentName,
          page: s.page,
          section: s.section,
          citationReference: s.citationReference ?? null,
          text: s.excerpt,
        }));

  if (entries.length === 0) {
    return '<CONTEXTO_DOCUMENTAL_LOCAL>\n(No se enviaron fragmentos locales adicionales; utiliza los documentos adheridos y fijados en el workspace de AnythingLLM.)\n</CONTEXTO_DOCUMENTAL_LOCAL>';
  }

  const headerNote =
    mode === 'full'
      ? '<!-- Contenido completo y ordenado de los documentos seleccionados para análisis integral -->\n'
      : '';
  const items = entries.map((s, idx) => {
    const loc = [s.page ? `pág. ${s.page}` : null, s.section ? `sección: ${s.section}` : null]
      .filter(Boolean)
      .join(', ');
    const refLine = s.citationReference ? `\nReferencia bibliográfica: ${s.citationReference}` : '';
    return `[${idx + 1}] Documento: ${s.documentName}${loc ? ` (${loc})` : ''}${refLine}\n${s.text}`;
  });
  return `<CONTEXTO_DOCUMENTAL_LOCAL>\n${headerNote}${items.join('\n\n')}\n</CONTEXTO_DOCUMENTAL_LOCAL>`;
}

export interface StreamCallbacks {
  onStatus: (message: string) => void;
  onDelta: (text: string) => void;
  onSources?: (sources: SourceCitation[]) => void;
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
  contextItems?: PromptContextItem[];
  contextMode?: 'full' | 'targeted';
  workspaceSlug?: string;
  sessionId?: string;
  attachments?: AnythingLLMAttachment[];
  signal: AbortSignal;
  callbacks: StreamCallbacks;
}): Promise<void> {
  const {
    question,
    sources,
    contextItems,
    contextMode = 'targeted',
    workspaceSlug,
    sessionId,
    attachments,
    signal,
    callbacks,
  } = params;

  const release = await generationQueue.acquire((pos) => {
    callbacks.onStatus(`Tu consulta está en turno ${pos} de atención. Espera un momento...`);
  });

  try {
    if (signal.aborted) return;

    const systemPrompt = buildSystemPrompt();
    const contextBlock = formatContextBlock(sources, contextItems, contextMode);
    const hasLocalContext = (contextItems?.length ?? 0) > 0 || sources.length > 0;
    const userPrompt = `${contextBlock}\n\n<PREGUNTA_USUARIO>\n${question}\n</PREGUNTA_USUARIO>`;

    // 1. Modo principal de producción: AnythingLLM /api/v1/workspace/{slug}/stream-chat
    if (config.anythingLLM.baseUrl && config.anythingLLM.apiKey) {
      const slug = (workspaceSlug || config.anythingLLM.chatModel || '').trim();
      if (!slug || slug === 'default') {
        callbacks.onError(
          'No hay un workspace de AnythingLLM configurado. Crea o asigna uno en el panel administrativo.',
        );
        return;
      }

      callbacks.onStatus(
        attachments && attachments.length > 0
          ? `Analizando el workspace y ${attachments.length} archivo(s) adjunto(s)...`
          : contextMode === 'full'
            ? 'Analizando el contenido completo de los documentos...'
            : 'Consultando el workspace de AnythingLLM...',
      );

      const messageText = hasLocalContext
        ? `${question}\n\n${
            contextMode === 'full'
              ? 'Instrucción: Analiza la totalidad de los documentos del workspace y todos los fragmentos completos incluidos a continuación antes de responder.\n\n'
              : ''
          }${contextBlock}`
        : question;

      const endpoint = validateOutboundUrl(
        `${anythingLLMRoot()}/api/v1/workspace/${encodeURIComponent(slug)}/stream-chat`,
      );
      const payload: Record<string, unknown> = {
        message: messageText,
        mode: 'chat',
        sessionId: sessionId || undefined,
        reset: false,
      };
      if (attachments && attachments.length > 0) {
        payload.attachments = attachments;
      }

      const res = await fetchOllamaWithRetry(
        endpoint.toString(),
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${config.anythingLLM.apiKey}`,
          },
          redirect: 'manual',
          body: JSON.stringify(payload),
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
        console.error('[anythingLLM/stream-chat]', `HTTP ${res.status}${detail ? `: ${detail}` : ''}`);
        callbacks.onError(
          'No se pudo conectar con el workspace de AnythingLLM. Verifica la URL, la API Key y el slug del workspace.',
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
          const raw = trimmed.slice('data:'.length).trim();
          if (!raw || raw === '[DONE]') continue;

          try {
            const chunk = JSON.parse(raw) as {
              type?: string;
              textResponse?: string | null;
              sources?: Array<{
                id?: string;
                title?: string;
                chunk?: string;
                text?: string;
                score?: number;
                page?: number | null;
              }>;
              error?: string | null;
              close?: boolean;
            };

            if (chunk.error) {
              console.error('[anythingLLM/stream-chat] chunk error:', chunk.error);
              callbacks.onError(`Error del asistente: ${chunk.error}`);
              return;
            }

            if (chunk.textResponse) {
              const visible = textFilter.push(chunk.textResponse);
              if (visible) {
                fullText += visible;
                callbacks.onDelta(visible);
              }
            }

            if (Array.isArray(chunk.sources) && chunk.sources.length > 0 && callbacks.onSources) {
              const mapped: SourceCitation[] = chunk.sources.map((src, idx) => ({
                documentId: src.id || `anythingllm-src-${idx}`,
                documentName: src.title || 'Fuente del workspace AnythingLLM',
                citationReference: null,
                page: typeof src.page === 'number' ? src.page : null,
                section: null,
                score: typeof src.score === 'number' ? Number(src.score.toFixed(3)) : 1,
                excerpt: (src.chunk || src.text || '').slice(0, 900),
              }));
              callbacks.onSources(mapped);
            }
          } catch {
            // Ignorar eventos SSE no JSON
          }
        }
      }

      const finalChunk = textFilter.finish();
      if (finalChunk) {
        fullText += finalChunk;
        callbacks.onDelta(finalChunk);
      }
      const cleanedText = stripReasoningText(fullText).trim();
      callbacks.onDone(
        cleanedText || 'No encontré información sobre esto en las fuentes cargadas del proyecto.',
      );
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
