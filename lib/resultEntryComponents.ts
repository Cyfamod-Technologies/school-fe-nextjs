interface ComponentContext {
  sessionId: string;
  termId: string;
  subjectId: string;
}

// Share the current subject's request between prefetching and Load Students.
export function createResultComponentLoader<T>(
  fetchComponents: (context: ComponentContext) => Promise<T[]>,
) {
  let current: { key: string; promise: Promise<T[]> } | undefined;
  return {
    reset() {
      current = undefined;
    },
    load(context: ComponentContext): Promise<T[]> {
      const key = JSON.stringify(context);
      if (current?.key === key) return current.promise;
      const promise = fetchComponents(context).catch((error) => {
        if (current?.promise === promise) current = undefined;
        throw error;
      });
      current = { key, promise };
      return promise;
    },
  };
}
