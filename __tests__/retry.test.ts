import { afterEach, describe, expect, it, vi } from 'vitest';
import { retryFunction, retryPromise } from '../src/utils';

afterEach(() => {
  vi.useRealTimers();
});

describe('retryPromise', () => {
  it('should resolve immediately on first attempt', async () => {
    const fn = vi.fn(async (a: number, b: number) => a + b);

    const result = await retryPromise(fn, [2, 3], 2);

    expect(result).toBe(5);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith(2, 3);
  });

  it('should retry failed promises and resolve when a later attempt succeeds', async () => {
    let calls = 0;
    const fn = vi.fn(async (label: string) => {
      calls++;
      if (calls < 3) {
        throw new Error(`fail-${calls}`);
      }
      return `ok-${label}`;
    });

    const result = await retryPromise(fn, ['task'], 3);

    expect(result).toBe('ok-task');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('should reject with err.message by default when retries are exhausted (legacy compatibility)', async () => {
    const fn = vi.fn(async () => {
      throw new Error('permanent failure');
    });

    await expect(retryPromise(fn, [], 2)).rejects.toBe('permanent failure');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('should retry synchronous throws inside fn', async () => {
    let calls = 0;
    const fn = vi.fn(() => {
      calls++;
      if (calls === 1) {
        throw new Error('sync throw');
      }
      return Promise.resolve('recovered');
    });

    const result = await retryPromise(fn, [], 1);

    expect(result).toBe('recovered');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('should safely handle string, null, and undefined rejections without TypeError', async () => {
    await expect(retryPromise(() => Promise.reject('raw string error'), [], 0)).rejects.toBe('raw string error');
    await expect(retryPromise(() => Promise.reject(null), [], 0)).rejects.toBeNull();
    await expect(retryPromise(() => Promise.reject(undefined), [], 0)).rejects.toBeUndefined();
  });

  it('should normalize invalid retry counts (NaN, Infinity, negative, float) without infinite loops', async () => {
    const fnNaN = vi.fn(async () => {
      throw new Error('boom');
    });
    await expect(retryPromise(fnNaN, [], Number.NaN)).rejects.toBe('boom');
    expect(fnNaN).toHaveBeenCalledTimes(1);

    const fnInf = vi.fn(async () => {
      throw new Error('boom');
    });
    await expect(retryPromise(fnInf, [], Number.POSITIVE_INFINITY)).rejects.toBe('boom');
    expect(fnInf).toHaveBeenCalledTimes(1);

    const fnNeg = vi.fn(async () => {
      throw new Error('boom');
    });
    await expect(retryPromise(fnNeg, [], -5)).rejects.toBe('boom');
    expect(fnNeg).toHaveBeenCalledTimes(1);

    const fnFloat = vi.fn(async () => {
      throw new Error('boom');
    });
    await expect(retryPromise(fnFloat, [], 2.9)).rejects.toBe('boom');
    expect(fnFloat).toHaveBeenCalledTimes(3);
  });

  it('should default args to empty array when omitted', async () => {
    const fn = vi.fn(async () => 'no-args');
    await expect(retryPromise(fn)).resolves.toBe('no-args');
  });

  it('should preserve the original Error when preserveError is true', async () => {
    const original = new Error('detailed error');
    const fn = vi.fn(async () => {
      throw original;
    });

    await expect(retryPromise(fn, [], 1, { preserveError: true })).rejects.toBe(original);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('should stop retrying early when shouldRetry returns false', async () => {
    const fn = vi.fn(async () => {
      throw new Error('401 unauthorized');
    });

    await expect(
      retryPromise(fn, [], 5, {
        shouldRetry: (err) => !(err instanceof Error && err.message.includes('401'))
      })
    ).rejects.toBe('401 unauthorized');

    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('should support exponential backoff with maxDelayMs', async () => {
    vi.useFakeTimers();
    const delays: number[] = [];
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');

    let calls = 0;
    const fn = vi.fn(async () => {
      calls++;
      if (calls <= 3) {
        throw new Error(`attempt-${calls}`);
      }
      return 'done';
    });

    const promise = retryPromise(fn, [], 3, {
      delayMs: 100,
      backoffFactor: 2,
      maxDelayMs: 250
    });

    await vi.runAllTimersAsync();
    const result = await promise;

    for (const call of setTimeoutSpy.mock.calls) {
      delays.push(Number(call[1]));
    }

    expect(result).toBe('done');
    expect(fn).toHaveBeenCalledTimes(4);
    expect(delays).toEqual([100, 200, 250]);
  });

  it('should abort immediately when signal is already aborted or aborts during delay', async () => {
    const alreadyAborted = new AbortController();
    alreadyAborted.abort(new Error('cancelled-early'));

    const fn1 = vi.fn(async () => 'never');
    await expect(retryPromise(fn1, [], 2, { signal: alreadyAborted.signal })).rejects.toThrow('cancelled-early');
    expect(fn1).not.toHaveBeenCalled();

    vi.useFakeTimers();
    const controller = new AbortController();
    const fn2 = vi.fn(async () => {
      throw new Error('transient');
    });

    const promise = retryPromise(fn2, [], 3, { delayMs: 1000, signal: controller.signal });
    // Wait for first attempt to fail and enter sleep
    await Promise.resolve();
    await Promise.resolve();
    controller.abort(new Error('cancelled-mid-sleep'));

    await expect(promise).rejects.toThrow('cancelled-mid-sleep');
    expect(fn2).toHaveBeenCalledTimes(1);
  });
});

describe('retryFunction', () => {
  it('should return result on first attempt', () => {
    const fn = vi.fn((x: number) => x * 2);

    const result = retryFunction(fn, [21]);

    expect(result).toBe(42);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('should retry and succeed without mutating caller retryOptions', () => {
    let calls = 0;
    const fn = vi.fn(() => {
      calls++;
      if (calls < 3) {
        throw new Error('temp');
      }
      return 'success';
    });

    const options = { continueOnError: false, retryCount: 3 };
    const result = retryFunction(fn, [], options);

    expect(result).toBe('success');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(options.retryCount).toBe(3);
  });

  it('should execute func when partial retryOptions omits retryCount', () => {
    const fn = vi.fn(() => 'ran');

    const result = retryFunction(fn, [], { continueOnError: true });

    expect(result).toBe('ran');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('should return undefined when continueOnError is true and all attempts fail', () => {
    const fn = vi.fn(() => {
      throw new Error('always fails');
    });

    const result = retryFunction(fn, [], { continueOnError: true, retryCount: 2 });

    expect(result).toBeUndefined();
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('should throw when continueOnError is false and all attempts fail', () => {
    const fn = vi.fn(() => {
      throw new Error('fatal');
    });

    expect(() => retryFunction(fn, [], { continueOnError: false, retryCount: 1 })).toThrow('fatal');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('should execute once even when retryCount is negative or NaN', () => {
    const fnNeg = vi.fn(() => 'ok-neg');
    expect(retryFunction(fnNeg, [], { retryCount: -3 })).toBe('ok-neg');
    expect(fnNeg).toHaveBeenCalledTimes(1);

    const fnNaN = vi.fn(() => 'ok-nan');
    expect(retryFunction(fnNaN, [], { retryCount: Number.NaN })).toBe('ok-nan');
    expect(fnNaN).toHaveBeenCalledTimes(1);
  });

  it('should respect shouldRetry predicate', () => {
    const fn = vi.fn(() => {
      throw new Error('do-not-retry');
    });

    expect(() =>
      retryFunction(fn, [], {
        retryCount: 5,
        shouldRetry: () => false
      })
    ).toThrow('do-not-retry');
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
