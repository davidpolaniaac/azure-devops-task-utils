export interface RetryOptions {
  continueOnError?: boolean;
  retryCount?: number;
  shouldRetry?: (error: unknown, attempt: number) => boolean;
}

export interface RetryPromiseOptions {
  /** Base delay in ms before retrying (default: 0 for backward compatibility) */
  delayMs?: number;
  /** Exponential backoff multiplier (default: 1 = fixed delay) */
  backoffFactor?: number;
  /** Maximum delay cap in ms when using exponential backoff */
  maxDelayMs?: number;
  /** Optional AbortSignal to cancel pending delays or retries */
  signal?: AbortSignal;
  /** Predicate to decide whether a given error should be retried */
  shouldRetry?: (error: unknown, attempt: number) => boolean;
  /** When true, rejects with the original error instead of err.message (default: false for backward compatibility) */
  preserveError?: boolean;
}

function normalizeRetryCount(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.floor(value));
}

function formatLegacyRejection(err: unknown): unknown {
  if (err !== null && typeof err === 'object' && 'message' in err) {
    const message = (err as { message?: unknown }).message;
    if (message !== undefined) {
      return message;
    }
  }
  return err;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new Error('Operation aborted'));
      return;
    }

    const onAbort = (): void => {
      clearTimeout(timer);
      reject(signal?.reason ?? new Error('Operation aborted'));
    };

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function retryPromise<TArgs extends unknown[] = any[], TResult = any>(
  fn: (...args: TArgs) => Promise<TResult> | TResult,
  args: TArgs = [] as unknown as TArgs,
  retries: number = 0,
  options: RetryPromiseOptions = {}
): Promise<TResult> {
  const maxRetries = normalizeRetryCount(retries);
  const baseDelay =
    typeof options.delayMs === 'number' && Number.isFinite(options.delayMs) ? Math.max(0, options.delayMs) : 0;
  const backoffFactor =
    typeof options.backoffFactor === 'number' && Number.isFinite(options.backoffFactor) && options.backoffFactor >= 1
      ? options.backoffFactor
      : 1;
  const maxDelay =
    typeof options.maxDelayMs === 'number' && Number.isFinite(options.maxDelayMs)
      ? Math.max(0, options.maxDelayMs)
      : Number.POSITIVE_INFINITY;
  const { signal, shouldRetry, preserveError = false } = options;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (signal?.aborted) {
      throw signal.reason ?? new Error('Operation aborted');
    }

    try {
      return await fn(...args);
    } catch (err: unknown) {
      const canRetry = attempt < maxRetries && (!shouldRetry || shouldRetry(err, attempt));
      if (!canRetry) {
        throw preserveError ? err : formatLegacyRejection(err);
      }

      if (baseDelay > 0) {
        const computedDelay = Math.min(baseDelay * backoffFactor ** attempt, maxDelay);
        await sleep(computedDelay, signal);
      }
    }
  }

  throw new Error('Retry loop terminated unexpectedly');
}

export function retryFunction<TArgs extends unknown[] = any[], TResult = any>(
  func: (...args: TArgs) => TResult,
  args?: TArgs,
  retryOptions?: RetryOptions & { continueOnError?: false }
): TResult;
export function retryFunction<TArgs extends unknown[] = any[], TResult = any>(
  func: (...args: TArgs) => TResult,
  args: TArgs | undefined,
  retryOptions: RetryOptions & { continueOnError: true }
): TResult | undefined;
export function retryFunction<TArgs extends unknown[] = any[], TResult = any>(
  func: (...args: TArgs) => TResult,
  args?: TArgs,
  retryOptions?: RetryOptions
): TResult | undefined;
export function retryFunction<TArgs extends unknown[] = any[], TResult = any>(
  func: (...args: TArgs) => TResult,
  args: TArgs = [] as unknown as TArgs,
  retryOptions: RetryOptions = {}
): TResult | undefined {
  const maxRetries = normalizeRetryCount(retryOptions?.retryCount);
  const continueOnError = retryOptions?.continueOnError ?? false;
  const shouldRetry = retryOptions?.shouldRetry;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return func(...args);
    } catch (e: unknown) {
      const canRetry = attempt < maxRetries && (!shouldRetry || shouldRetry(e, attempt));
      if (!canRetry) {
        if (continueOnError) {
          return undefined;
        }
        throw e;
      }
    }
  }

  return undefined;
}
