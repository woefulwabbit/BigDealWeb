declare module 'bridge-dds/dist/lib/dds.js' {
  export interface DdsWasmModule {
    _malloc(size: number): number;
    _free(ptr: number): void;
    ccall(
      ident: string,
      returnType: 'number' | null,
      argTypes: string[],
      args: number[],
    ): number;
    getValue(ptr: number, type: 'i32'): number;
    stringToUTF8(str: string, outPtr: number, maxBytesToWrite: number): void;
  }

  const loadDdsWasm: () => Promise<DdsWasmModule>;
  export default loadDdsWasm;
}
