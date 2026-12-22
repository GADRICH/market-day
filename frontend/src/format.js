export const naira = (n) => `${n < 0 ? '−' : ''}₦${Math.abs(Math.round(n)).toLocaleString()}`;
export const signedNaira = (n) => `${n >= 0 ? '+' : '−'}₦${Math.abs(Math.round(n)).toLocaleString()}`;
export const plural = (n, one, many) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
