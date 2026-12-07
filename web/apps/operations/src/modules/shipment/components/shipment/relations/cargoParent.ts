import type { InjectionKey, Ref } from "vue";

/**
 * Cargo desde cuya ficha se está viendo la expedición (panel lateral de un tramo). Allí la etiqueta que enlaza con
 * ese mismo cargo sobra.
 */
export const HOST_CARGO_ID: InjectionKey<Readonly<Ref<number>>> = Symbol("host-cargo-id");
