import type { AgentEvent } from '@/features/types'

/**
 * Encode an AgentEvent as a Server-Sent Event string.
 */
export function encodeSSE(event: AgentEvent): string {
  return `data: ${JSON.stringify(event)}\n\n`
}

/**
 * Create a SSE ReadableStream that pushes agent events.
 * Returns { stream, emit } — call emit() from your async agent pipeline.
 */
export function createSSEStream(): {
  stream: ReadableStream<Uint8Array>
  emit: (event: AgentEvent) => void
  close: () => void
} {
  const encoder = new TextEncoder()
  let controller: ReadableStreamDefaultController<Uint8Array>

  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c
    },
    cancel() {
      // Client disconnected
    },
  })

  return {
    stream,
    emit(event: AgentEvent) {
      try {
        controller.enqueue(encoder.encode(encodeSSE(event)))
      } catch {
        // Stream may have been cancelled by client disconnect
      }
    },
    close() {
      try {
        controller.close()
      } catch {
        // Already closed
      }
    },
  }
}

/**
 * Standard SSE response headers for Next.js App Router.
 */
export const SSE_HEADERS = {
  'Content-Type': 'text/event-stream',
  'Cache-Control': 'no-cache, no-transform',
  Connection: 'keep-alive',
  'X-Accel-Buffering': 'no', // Disable nginx buffering
} as const
