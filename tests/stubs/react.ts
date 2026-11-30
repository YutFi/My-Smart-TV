export const useEffect = () => undefined;
export const useRef = <T>(v: T) => ({ current: v });
export const useState = <T>(v: T) => [v, () => undefined] as const;
