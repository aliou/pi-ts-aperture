export const hooks = {
  beforePacking(manifest) {
    const { pi, ...publishConfig } = manifest.publishConfig ?? {};
    const { devDependencies, ...packed } = manifest;
    return {
      ...packed,
      ...(pi ? { pi } : {}),
      publishConfig,
    };
  },
};
