const executionQueues = new Map<string, Promise<void>>();

export const withSerializedExecution = async <Value>(
  key: string,
  effect: () => Promise<Value>,
): Promise<Value> => {
  const previous = executionQueues.get(key) ?? Promise.resolve();
  let release: () => void = () => undefined;

  const tail = new Promise<void>((resolve) => {
    release = resolve;
  });

  const queued = previous.catch(() => undefined).then(() => tail);
  executionQueues.set(key, queued);

  await previous.catch(() => undefined);

  try {
    return await effect();
  } finally {
    release();

    if (executionQueues.get(key) === queued) {
      executionQueues.delete(key);
    }
  }
};
