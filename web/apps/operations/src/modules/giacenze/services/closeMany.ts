import { giacenzeService } from "./giacenze.service";

/** Cierra una a una y devuelve las que fallan. */
export async function closeMany(ids: readonly number[]): Promise<number[]> {
  const failed: number[] = [];
  for (const id of ids) {
    try {
      await giacenzeService.close(id);
    } catch {
      failed.push(id);
    }
  }
  return failed;
}
