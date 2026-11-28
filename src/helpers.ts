export const choice = <T>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)]
export const rand_int = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;