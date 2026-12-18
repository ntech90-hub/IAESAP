#!/bin/sh
set -eu

CHAT_MODEL="${OLLAMA_CHAT_MODEL:-gemma4:12b}"
EMBED_MODEL="${OLLAMA_EMBED_MODEL:-bge-m3}"

echo "Verificando modelos en Ollama (${OLLAMA_HOST:-http://ollama:11434})..."

if ! ollama list | awk '{print $1}' | grep -qx "${CHAT_MODEL}"; then
  echo "Descargando modelo de chat: ${CHAT_MODEL}"
  ollama pull "${CHAT_MODEL}"
else
  echo "Modelo de chat ya disponible: ${CHAT_MODEL}"
fi

if ! ollama list | awk '{print $1}' | grep -qx "${EMBED_MODEL}"; then
  echo "Descargando modelo de embeddings: ${EMBED_MODEL}"
  ollama pull "${EMBED_MODEL}"
else
  echo "Modelo de embeddings ya disponible: ${EMBED_MODEL}"
fi

echo "Modelos listos."
