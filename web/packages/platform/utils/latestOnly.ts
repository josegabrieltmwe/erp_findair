/** Devuelve, por cada petición, un test "¿sigue siendo la última?". */
export function latestOnly(): () => () => boolean {
  let seq = 0;
  return () => {
    const mine = ++seq;
    return () => mine === seq;
  };
}
