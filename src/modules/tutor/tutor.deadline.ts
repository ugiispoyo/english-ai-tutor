import { TutorCancelledError, TutorDeadlineError } from './tutor.errors.js';

export async function executeWithDeadline<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  deadlineMs: number,
  parentSignal?: AbortSignal,
): Promise<T> {
  if (!Number.isFinite(deadlineMs) || deadlineMs <= 0) {
    throw new RangeError('Invalid deadline');
  }

  if (parentSignal?.aborted) {
    throw new TutorCancelledError();
  }

  const controller = new AbortController();

  let timer: ReturnType<typeof setTimeout> | undefined;

  let onParentAbort: (() => void) | undefined;

  const cancellation = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const error = new TutorDeadlineError();

      reject(error);

      controller.abort(error);
    }, deadlineMs);

    onParentAbort = () => {
      const error = new TutorCancelledError();

      reject(error);

      controller.abort(error);
    };

    parentSignal?.addEventListener('abort', onParentAbort, { once: true });

    if (parentSignal?.aborted) {
      onParentAbort();
    }
  });

  const task = Promise.resolve().then(() => {
    if (controller.signal.aborted) {
      throw controller.signal.reason;
    }

    return operation(controller.signal);
  });

  try {
    return await Promise.race([cancellation, task]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }

    if (onParentAbort) {
      parentSignal?.removeEventListener('abort', onParentAbort);
    }
  }
}
