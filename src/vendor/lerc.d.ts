declare const Lerc: { decode(b: ArrayBuffer): { width: number; height: number; pixels: ArrayLike<number>[]; maskData: Uint8Array | null } };
export default Lerc;
