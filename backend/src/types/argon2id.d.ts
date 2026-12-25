declare module 'argon2id/lib/setup.js' {
  type Loader = (imports: never) => Promise<{ instance: unknown }>;
  // The same shape as Argon2idFunction in utils/password.ts (a declared module cannot import it).
  type ComputeHash = (params: {
    password: Uint8Array;
    salt: Uint8Array;
    parallelism: number;
    passes: number;
    memorySize: number;
    tagLength: number;
  }) => Uint8Array;
  export default function setupWasm(simd: Loader, plain: Loader): Promise<ComputeHash>;
}
